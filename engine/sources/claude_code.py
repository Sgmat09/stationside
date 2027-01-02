"""Source: the sessions of Claude Code, read from its own files. Nothing is asked of the AI, nothing is ever written there.

Folder: CLAUDE_CONFIG_DIR, else ~/.claude.
- sessions/<pid>.json                      one card per open session (a closed one may leave its card behind)
- projects/<project>/<id>.jsonl            its conversation, sometimes 1 GB: its end is read once, then only what is added
- projects/<project>/<id>/subagents        its helpers: agent-<id>.meta.json and .jsonl, workflows/wf_*/journal.jsonl
- projects/<project>/<id>/workflows        wf_*.json once a workflow is over; scripts/<name>-wf_*.js: what it was asked to do

These files are not a published format: every field may be missing, and a missing one only makes the room less precise."""
import json
import os
import re
import time
from datetime import datetime

from .. import processes
from ..texts import duration, t

TWICE = 60  # seconds: a session started again may have two programs for a while
SEARCH = 15                                # seconds between two searches for new files
TAIL, TAIL_MAX = 1_500_000, 100_000_000    # bytes read at the end of a conversation seen for the first time
SILENT, TOOL_SILENT = 20 * 60, 65 * 60     # nothing written for so long: stopped; the same while a tool is running
BACKGROUND_MAX = 12 * 3600                 # a command left in the background is not believed longer
KIND_STAYS = 45                            # a finished command still counts for so long
MESSAGES = 600                             # messages older than that are not told
WORKFLOW_TOLD = 30 * 60                    # a finished workflow is told for so long: time to reach the archives
HELPERS_MAX = 16


def folder():
    return os.environ.get('CLAUDE_CONFIG_DIR') or os.path.join(os.path.expanduser('~'), '.claude')


def read_json(path):
    """A dictionary, or None when it is missing, broken or half written."""
    try:
        with open(path, encoding='utf-8-sig') as f:
            d = json.load(f)
    except (OSError, ValueError, RecursionError):
        return None
    return d if isinstance(d, dict) else None


def modified(path):
    try:
        return os.stat(path).st_mtime
    except OSError:
        return 0


def date_of(stamp):
    """"2030-01-31T12:00:00.000Z" in seconds since 1970, or 0. (Python 3.9 does not know the "Z".)"""
    try:
        return datetime.fromisoformat(re.sub(r'Z$', '+00:00', stamp)).timestamp()
    except (TypeError, ValueError):
        return 0


# --- Texts -------------------------------------------------------------------------------------------------------------

LINKING = re.compile(r"(?:\s+(?:a|an|the|of|to|in|on|at|for|from|with|by|and|or|that|which|"
                     r"de|du|des|la|le|les|et|à|au|aux|en|un|une|sur|pour|par|avec|ou|qui|que|dans|l['’]|d['’]))+$", re.I)
QUESTION = '?？؟'


def plain(text):
    """A sentence without its Markdown marks."""
    text = re.sub(r'!?\[([^\]]*)\]\([^)]*\)', r'\1', text)
    text = re.sub(r'^\s*(?:#{1,6}\s+|[-*•]\s+|\d+[.)]\s+)', '', text)
    return ' '.join(re.sub(r'\*\*|__|`|(?<!\w)[*_](?=\S)|(?<=\S)[*_](?!\w)', '', text).split())


def cut(text, n):
    """At most n characters, cut between two words."""
    text = ' '.join(str(text).split())
    if len(text) <= n:
        return text
    text = text[:n - 1]
    if ' ' in text[n // 2:]:
        text = text[:text.rfind(' ')]
    return LINKING.sub('', text).rstrip(' ,;:.—–-(«“') + '…'


def whole(text, n=420):
    """The beginning of a message on one line, without its Markdown, its code nor its tables."""
    text = re.sub(r'```.*?(?:```|$)', '\n', text, flags=re.S)
    return cut(' '.join(plain(re.sub(r'^\s*>\s?', '', l)) for l in text.split('\n') if not re.match(r'\s*\|.*\|\s*$', l)), n)


def capital(text):
    return text[:1].upper() + text[1:]


def sentences(text):
    """Cut after . ! ? … : when what follows starts like a sentence (any alphabet), and after the full stops of Chinese and Japanese."""
    out, start = [], 0
    for m in re.finditer(r'[.!?…:؟]\s+|[。！？]\s*', text):
        after = text[m.end():m.end() + 1]
        if after and (after.isupper() or after in '«“"「¿¡' or after.lower() == after.upper() and after.isalpha()):
            out.append(text[start:m.end()].strip())
            start = m.end()
    return out + [text[start:].strip()]


BULLET = re.compile(r'\s*(?:[-*•]|\d+[.)]|[A-Da-d][.)])\s')
ENDS_ASKING = re.compile(r'[?？؟](?:\s*:)?\s*(?:\([^()]*\)\s*\.?)?["”»」)\s]*$')
ASKS_THEN_ADDS = re.compile(r'[?？؟]\s*[^?？؟«»“”]{1,110}$')


def final_question(text):
    """The question asked to the human at the end of a message, or ''. Whatever the language, it ends with a question mark.
    A question in the middle, quoted, or followed by something else does not wait for an answer."""
    text = re.sub(r'```.*?(```|$)', '', text, flags=re.S)
    blocks = [[l for l in b.split('\n') if l.strip()] for b in re.split(r'\n\s*\n', text)]
    blocks = [b for b in blocks if b and not all(re.fullmatch(r'\W*', l) for l in b)]
    if not blocks:
        return ''
    asks = lambda line: plain(line)[-1:] in tuple(QUESTION)
    lines = blocks[-1]
    if all(BULLET.match(l) for l in lines) and len(blocks) > 1 and not asks(lines[-1]):
        lines = blocks[-2]  # a question, then its choices
        if BULLET.match(lines[-1]):
            return ''
    else:
        while len(lines) > 1 and BULLET.match(lines[-1]) and not asks(lines[-1]):
            lines = lines[:-1]
    if lines[-1].lstrip().startswith('>'):  # a text prepared for someone else
        return ''
    line = plain(lines[-1])
    if not ENDS_ASKING.search(line) or any(line.endswith(b) and a in line for a, b in ('«»', '“”', '「」')):
        # "Shall I publish it? I would." : one short sentence may follow.
        m = ASKS_THEN_ADDS.search(line)
        if not m or m.start() < 15:
            return ''
        line = line[:m.start() + 1]
    parts = sentences(line)
    question = parts[-1]
    if len(question) < 25 and len(parts) > 1:
        question = parts[-2] + ' ' + question
    return cut(question, 200)


# --- What a command does -----------------------------------------------------------------------------------------------
# A kind: 'build', 'tests', 'simulation', 'game', 'images', 'push', or '' when it is not known.

TESTERS = re.compile(r'(testhost|vstest|pytest|py\.test|jest|vitest|mocha|ava|karma|playwright|cypress|phpunit|rspec|ctest|tox|nox|nunit|xunit|unittest)')
BUILDERS = re.compile(r'(msbuild|vbcscompiler|csc|rustc|cl|link|lld|ld|clang|clang\+\+|gcc|g\+\+|cc|c\+\+|scons|cmake|make|gmake|nmake|mingw32-make|ninja|meson|iscc|makensis'
                      r'|tsc|webpack|rollup|esbuild|parcel|turbo|xcodebuild|swiftc|javac|kotlinc|gradle|gradlew|mvn|mvnw|ant|bazel|bazelisk|sbt|pyinstaller|nuitka|unrealbuildtool'
                      r'|pdflatex|xelatex|latexmk)$')
DRAWERS = re.compile(r'(blender|magick|ffmpeg|ffprobe|inkscape|gimp|krita|povray|manim|aseprite|rsvg-convert)')
SIMULATORS = re.compile(r'(gazebo|gzserver|ngspice|k6|locust|wrk|hyperfine)$')
BROWSERS = re.compile(r'(msedge|chrome|google-chrome\S*|chromium\S*|brave\S*|vivaldi\S*|opera|firefox)$')
WITH_TASKS = re.compile(r'(dotnet|cargo|go|swift|npm|pnpm|yarn|bun|deno|flutter|mix|zig|docker|podman|gradlew?|mvnw?|make|gmake|ninja|bazel|bazelisk|sbt|rake|just|task|xcodebuild|turbo)$')
WRAPPERS = re.compile(r'(npx|bunx|uvx|pipx|xvfb-run|winpty|sudo|env|rtk|caffeinate|stdbuf)$')
SHELLS = re.compile(r'(python[\d.]*w?|py|pypy\d*|node|tsx|ts-node|ruby|perl|php|lua|bash|sh|zsh|fish|cmd|powershell|pwsh)$')
SCRIPT = re.compile(r'([\w.-]{1,80})\.(?:pyw?|sh|cmd|bat|ps1|[cm]?js|ts|rb|pl|php|lua)(?=["\s]|$)')
TEST_TASK = re.compile(r'\s(?:run\s+|exec\s+)?(?:\S*:)?(?:test|tests|vstest|nextest|check|verify|e2e|integrationtest|connectedcheck)(?![\w./\\-])|\s(?:run\s+)?test:\S|\s-dtest=')
BUILD_TASK = re.compile(r'\s(?:run\s+|compose\s+|buildx\s+|image\s+)?(?:\S*:)?(?:build|publish|msbuild|pack|restore|compile|assemble\w*|bundle|package|install|clippy|vet|dist)(?![\w./\\-])|\s(?:run\s+)?build:\S')
EXPORTS = re.compile(r'\s--?(?:export\S*|import|build-solutions|build\w*|executemethod)\b|\s-run=cook\b')
FILMS = re.compile(r'\s--?(?:write-movie|render-frame|render-anim|render-output|screenshot\S*)\b')
SCRIPT_WORDS = [(re.compile(a), b) for a, b in (  # from the name of a script; the first one that fits
    (r'^(?:run[_-]?)?(?:tests?|essais?|spec)(?![a-z])|(?<![a-z])(?:tests?|essais?|spec)$', 'tests'),
    (r'simul|bench|stress|(?<![a-z])(?:load[_-]?test|monte[_-]?carlo|banc)', 'simulation'),
    (r'photo|screenshot|captur|thumbnail|render|montage|sprite|(?<![a-z])(?:images?|icons?|films?|videos?|movie)(?![a-z])', 'images'),
    (r'build|compil|export|bundl|packag|install(?:er|ateur)', 'build'),
    (r'(?<![a-z])(?:game|jeu)(?![a-z])', 'game'),
    (r'(?<![a-z])(?:run)?tests?(?![a-z])|(?<![a-z])(?:essais?|suite)(?![a-z])', 'tests'))]
SAID = [(re.compile(a, re.I), b) for a, b in (  # from the sentence a session gives with its command, in English or in French
    (r'(?:re)?(?:build|compil)|packag|construi[st]', 'build'), (r'(?:re)?(?:run|launch|execut|lance)\w*\b.*\b(?:tests?|test suite|specs?|essais|suite)\b|tests? ', 'tests'),
    (r'(?:re)?(?:photograph|film|captur|render|draw|dessine)|take\w* .*screenshot', 'images'), (r'(?:re)?(?:simul|benchmark)', 'simulation'),
    (r'(?:play|try|launch|start|essaye?|lance)\w*\b.*\b(?:game|jeu)\b', 'game'))]
QUOTED = re.compile(r'"((?:\\.|[^"\\])*)"|\'([^\']*)\'', re.S)
HEREDOC = re.compile(r'''<<-?\s*(['"]?)(\w+)\1.*?(?:\n[ \t]*\2(?=\s|$)|\Z)''', re.S)
BEFORE_PROGRAM = re.compile(r'(?:[\s({!]|&\s|(?:nohup|nice(?:\s+-n\s*\d+)?|time|exec|start|do|then|else|if|while|until)(?=\s)|timeout\s+(?:-\S+\s+)*[\d.]+\w?(?=\s)'
                            r'|(?:\$env:)?\w+\s?=\S*(?=\s))+')
GIT_PUSH = re.compile(r'(?:-[cC]\s+\S+\s+|-[\w-]+(?:=\S+)?\s+)*push\b(?!.*--dry-run)')
PUSHES = re.compile(r'(?:gh(?:\.exe)?\s+(?:pr|release)\s+create|(?:npm|pnpm|yarn|cargo)(?:\.cmd|\.exe)?\s+publish|(?:docker|podman)(?:\.exe)?\s+push|twine\s+upload)\b(?!.*--dry-run)')
ENDLESS = re.compile(r'\s(?:run\s+)?(?:dev|serve|start|preview|watch)(?![\w.-])|\s--watch\b|http\.server|\btail\s+-[fF]|\buvicorn\b|\bnodemon\b|\brunserver\b|\blive-server\b')


def program_name(word):
    return re.sub(r'\.(?:exe|cmd|bat)$', '', re.split(r'[\\/]', word.strip('"\''))[-1].lower())


def kind_of_program(name, line, depth=0):
    """From the name of a program and its command line."""
    n, l = program_name(name), ' ' + line.lower() + ' '
    if TESTERS.match(n):
        return 'tests'
    if WITH_TASKS.match(n):
        inside = re.search(r'\s(?:exec|dlx|x)\s+(?:--\s+)?(\S+)(.*)', l) if n in ('npm', 'pnpm', 'yarn', 'bun') else None
        if inside and depth < 3:
            return kind_of_program(inside.group(1), inside.group(1) + inside.group(2), depth + 1)
        if re.search(r'vstest\.console|\.tests?\.dll\b', l) or TEST_TASK.search(l) or n in ('npm', 'pnpm', 'yarn') and re.search(r'^\s*\S+\s+t\s', l):
            return 'tests'
        if n in ('npm', 'pnpm', 'yarn', 'bun') and re.search(r'^\s*\S+\s+(?:install|ci|i|add)\s', l):
            return ''
        return 'build' if BUILDERS.match(n) or BUILD_TASK.search(l) or re.search(r'msbuild\.dll|csc\.dll', l) else ''
    if BUILDERS.match(n):
        return 'build'
    if SIMULATORS.match(n):
        return 'simulation'
    if DRAWERS.match(n):
        return 'images'
    if BROWSERS.match(n):
        return 'images' if '--headless' in l and '--screenshot' in l else ''
    if re.match(r'godot|unity(?!\s?hub)|unrealeditor|ue4editor|love$|renpy', n):
        return 'tests' if re.search(r'\s-runtests\b|gut_cmdln|gdunit|\s--test\b', l) else 'build' if EXPORTS.search(l) or '-batchmode' in l and n.startswith('unity') else \
            'images' if FILMS.search(l) else 'game'
    if depth >= 3:
        return ''
    if WRAPPERS.match(n) or n in ('uv', 'poetry', 'pipenv', 'bundle', 'hatch', 'rye', 'conda', 'mamba', 'wsl'):
        m = re.match(r'\s*\S+\s+(?:(?:run|exec|-e|--)\s+)?((?:-\S+\s+|\w+=\S*\s+)*)(\S+)(.*)', l)
        return kind_of_program(m.group(2), m.group(2) + m.group(3), depth + 1) if m else ''
    if SHELLS.match(n):
        m = re.search(r'\s-m\s+([\w.]+)(.*)', l) if n.startswith('py') else re.search(r'\s/c\s+(\S+)(.*)', l) if n == 'cmd' else None
        if m:
            return 'build' if m.group(1) == 'build' else kind_of_program(m.group(1), m.group(1) + m.group(2), depth + 1)
        m = SCRIPT.search(l)
        if not m:
            return ''
        if m.group(1) in ('manage', 'setup', 'noxfile'):  # the task is said after the script
            return 'tests' if TEST_TASK.search(l[m.end():]) else 'build' if BUILD_TASK.search(l[m.end():]) else ''
        return 'tests' if TESTERS.match(m.group(1)) else next((g for a, g in SCRIPT_WORDS if a.search(m.group(1))), '')
    return ''


def kind_of_command(command, said=''):
    """(kind, it also pushes work) of a command typed by a session. Only the programs it starts count: not what it reads, writes or
    looks for. The last one of a chain is usually the longest."""
    c = HEREDOC.sub(' ', command[:20_000])
    # A quoted text is not a program, unless it looks like a path.
    c = QUOTED.sub(lambda m: re.sub(r'[\s;|&]', '_', m.group(1) or m.group(2) or '') if len(m.group(0)) < 300 and '\n' not in m.group(0)
                   and re.search(r'^[$~]|^[A-Za-z]:|^\.{0,2}[\\/]|\.\w{2,4}$|^--', m.group(0)[1:-1]) else 'x', c)
    kind, push = '', False
    for part in re.split(r'&&|\|\||[;|\n]|(?<![>&\d])&(?![>&\d])', c):
        m = BEFORE_PROGRAM.match(part)
        part = part[m.end():] if m else part.strip()
        if not part:
            continue
        word, _, rest = part.partition(' ')
        name = program_name(word)
        if name == 'git':
            push = push or bool(GIT_PUSH.match(rest.lstrip()))
            continue
        if PUSHES.match(part[:500]):
            push = True
            continue
        if SCRIPT.fullmatch(name) or re.search(r'\.(?:cmd|bat)$', word, re.I) and not WITH_TASKS.match(name):  # a script started by its name alone
            name, part = 'bash', 'bash ' + part
        elif name.startswith('$'):  # "$GODOT", "${BLENDER}": the variable often has the name of the program
            name = name.strip('${}')
        kind = kind_of_program(name, part[:4000]) or kind
    if not kind and not push and said:
        kind = next((g for a, g in SAID if a.match(said)), '')
    return kind, push


READS = re.compile(r'^\s*(cat|sed|grep|rg|ls|head|tail|find|wc|tree|Get-Content|Select-String|Get-ChildItem|dir|type)\b', re.I)
SHELL_TOOLS = ('Bash', 'PowerShell')


def command_activity(command):
    """What a command does, when the session gives no sentence with it."""
    c = re.sub(r'''^\s*(?:(?:cd|Set-Location)\s+(?:"[^"]*"|'[^']*'|\S+)\s*(?:&&|;)\s*|\w+=\S*\s+)*''', '', command)[:3000]
    kind, push = kind_of_command(c)
    if kind:
        return {'tests': t('Runs tests'), 'build': t('Builds'), 'simulation': t('Runs a simulation'), 'game': t('Tries the game'), 'images': t('Works on images')}[kind]
    if push:
        return t('Pushes its work')
    if re.search(r'\bgit\b[^|;&]*\s(commit|merge|add|rebase|cherry-pick|worktree)\b', c):
        return t('Saves its work')
    if re.search(r'^\s*git\b', c):
        return t('Looks at the changes')
    if re.search(r'(cat|tee)\s*>|<<\s*[\'"]?\w+|\bsed\s+-i', c):
        return t('Writes code')
    if re.search(r'^\s*(until|while|sleep|Start-Sleep)\b', c, re.I):
        return t('Waits for a program')
    if READS.search(c):
        return t('Reads files')
    if re.search(r'^\s*(?:npm|pnpm|yarn|bun|pip3?|uv|apt|apt-get|brew|winget)\s+(?:install|ci|i|add|sync|pip)\b', c):
        return t('Installs packages')
    return t('Runs a program')


def tool_activity(name, inp):
    """What a tool does, in two or three words. The sentence a session gives with its command is shown as it is."""
    said = inp.get('description')
    if name not in ('Agent', 'Task', 'Workflow') and isinstance(said, str) and said.strip():
        return cut(capital(plain(said)), 70)
    if name in SHELL_TOOLS:
        return command_activity(str(inp.get('command') or ''))
    if name in ('Read', 'Edit', 'Write', 'MultiEdit'):
        file = str(inp.get('file_path') or '').lower()
        if file.endswith(('.png', '.jpg', '.jpeg', '.webp', '.gif')):
            return t('Looks at an image')
        document = file.endswith(('.md', '.txt', '.rst', '.pdf', '.docx'))
        if name == 'Read':
            return t('Reads a document') if document else t('Reads the code')
        return t('Writes a document') if document else t('Writes code')
    for pattern, text in (
            (r'^NotebookEdit$', t('Writes code')), (r'^(Grep|Glob|LS|LSP)$', t('Searches the files')), (r'^Web', t('Searches the web')),
            (r'^(Agent|Task|Workflow)$', t('Gives work to its helpers')), (r'SendMessage|send_message', t('Writes a message')),
            (r'^(Monitor|TaskOutput|BashOutput)$', t('Watches a program')), (r'^(StructuredOutput|SubagentHandback)$', t('Hands in its work')),
            (r'rowser|chrome|computer-use|playwright', t('Looks at a page')), (r'rtifact', t('Updates a page')), (r'^SendUserFile$', t('Sends you a file')),
            (r'^Skill$', t('Follows a guide')), (r'^mcp__', t('Uses a tool'))):
        if re.search(pattern, name):
            return text
    return t('Prepares the next step')


# --- Conversations -----------------------------------------------------------------------------------------------------

ANSWERS = re.compile(rb'"tool_use_id":\s?"([^"]+)"')
STAMP = re.compile(rb'"timestamp":\s?"([\d:.TZ+-]+)"')
LEFT_BEHIND = re.compile(rb'"(?:content|text)":\s?"Command [^"]{0,200}?background(?:ed)?\b[^"]{0,20}ID: (\w+)')
NOTIFIED = re.compile(rb'<(?:task-id|tool-use-id)>([\w-]+)</')
QUEUED, BY_HUMAN = re.compile(rb'"type":\s?"queued_command"'), re.compile(rb'"origin":\s?\{"kind":\s?"human"\}')
AUTOMATIC = re.compile(r'\s*<(?:task-notification|system-reminder|artifact-content|local-command|command-)|This session is being continued')
TITLES = {'custom-title': 'customTitle', 'agent-name': 'agentName', 'ai-title': 'aiTitle', 'summary': 'summary'}  # best first
TITLE = re.compile(rb'"type":\s?"(custom-title|agent-name|ai-title|summary)"')
KEPT = ('description', 'command', 'file_path', 'questions', 'task_id', 'shell_id', 'bash_id')


class Conversation:
    """The end of a conversation (of a session or a helper): read once, then only what is added to it."""

    def __init__(self, path, helper=False):
        self.path, self.helper = path, helper
        self.clear()

    def clear(self):
        self.position, self.rest, self.written = 0, b'', 0
        self.last = 0            # date of the last real message, from the human or from the session
        self.turn = 0            # when the work in progress started
        self.finished = False    # the turn is over: the session has given the floor back
        self.final = ''          # its last message, if nothing followed it
        self.error = ''
        self.said_at = 0         # date of that message or error
        self.human = 0           # date of the last message of the human
        self.open = {}           # tools without an answer yet: id → (name, input)
        self.tool = None         # the last tool called
        self.plan, self.plan_turn = [], 0   # [id, text, status]
        self.creating = {}       # steps being created: id of the call → text
        self.sent = {}           # messages written to other sessions
        self.names = set()       # names given to its own helpers
        self.background = {}     # commands left in the background: id of the call → dict
        self.command = None      # the last command whose kind is known: [kind, id, start, end or None]
        self.pushed = 0          # last push
        self.push_after = None   # id of a command that will end with a push
        self.titles = {}

    def read(self):
        """True when something was added."""
        s = os.stat(self.path)
        if s.st_size < self.position:
            self.clear()
        self.written = s.st_mtime
        if s.st_size == self.position:
            return False
        with open(self.path, 'rb') as f:
            if self.position and s.st_size - self.position <= TAIL_MAX:
                f.seek(self.position)
                block = f.read(s.st_size - self.position)
                self.position += len(block)
                self.take(block)
                return True
            size = TAIL
            while True:  # from the end, further and further back until the last real message is found
                self.clear()
                self.written = s.st_mtime
                start = max(0, s.st_size - size)
                f.seek(start)
                block = f.read(s.st_size - start)
                self.position = start + len(block)
                if start:
                    block = block[block.find(b'\n') + 1:]
                self.take(block)
                if self.helper or self.last or not start or size * 4 > TAIL_MAX:
                    return True
                size *= 4

    def take(self, block):
        lines = (self.rest + block).split(b'\n')
        self.rest = lines.pop()  # half written: for the next time
        for l in lines:
            self.line(l)

    def line(self, l):
        mine = b'"type":"assistant"' in l
        if not mine and b'</task-id>' in l:
            self.notified(l)
        if not mine and b'"type":"user"' not in l:
            if b'"subtype":"stop_hook_summary"' in l or b'"subtype":"turn_duration"' in l:
                self.finished = True
            elif len(l) < 2000 and TITLE.search(l):
                self.titled(l)
            elif QUEUED.search(l) and BY_HUMAN.search(l):  # written while the session works
                stamp = STAMP.search(l)
                self.human = max(self.human, date_of(stamp.group(1).decode()) if stamp else 0)
            return
        if not self.helper and b'"isSidechain":true' in l:
            return
        if not mine and b'"type":"tool_result"' in l:  # sometimes huge (images): what counts is the tool it answers
            for i in ANSWERS.findall(l):
                self.answered(i.decode('ascii', 'replace'), l)
            return
        try:
            d = json.loads(l)
            content = d['message']['content']
        except (ValueError, KeyError, TypeError):
            return
        blocks = [b for b in content if isinstance(b, dict)] if isinstance(content, list) else [{'type': 'text', 'text': str(content)}]
        if d.get('type') == 'user':
            self.received(d, ' '.join(str(b.get('text') or '') for b in blocks), date_of(d.get('timestamp')))
        elif d.get('type') == 'assistant':
            self.said(d, blocks, date_of(d.get('timestamp')))

    def titled(self, l):
        try:
            d = json.loads(l)
            title = d.get(TITLES.get(d.get('type')))
        except (ValueError, AttributeError):
            return
        if isinstance(title, str) and title.strip():
            self.titles[d['type']] = title

    def title(self):
        return next((self.titles[k] for k in TITLES if k in self.titles), '')

    def notified(self, l):
        """A command left in the background has ended."""
        if self.background and b'<status>' in l:
            for i in NOTIFIED.findall(l):
                self.stop_background(i.decode())

    def stop_background(self, i):
        for call in [c for c, b in self.background.items() if i in (c, b['task'])]:
            del self.background[call]
            if self.command and self.command[1] == call:
                self.command[3] = self.written

    def answered(self, i, l):
        """A tool has given its result."""
        tool = self.open.pop(i, None)
        failed = b'"is_error":true' in l
        stamp = STAMP.search(l)
        date = date_of(stamp.group(1).decode()) if stamp else self.written
        name, inp = tool or ('', {})
        if name in SHELL_TOOLS and not failed:
            m = LEFT_BEHIND.search(l)
            if (m or inp.get('run_in_background')) and not ENDLESS.search(' ' + str(inp.get('command') or '')):
                self.background[i] = dict(task=m.group(1).decode() if m else '', start=date, tool=tool)
                return  # still running
        if name in ('TaskStop', 'KillShell', 'KillBash') and not failed or name in ('TaskOutput', 'BashOutput') and b'<status>' in l and b'<status>running' not in l:
            self.stop_background(str(inp.get('task_id') or inp.get('shell_id') or inp.get('bash_id') or '-'))
        if i in self.creating:
            m = re.search(rb'[Tt]ask #?(\w+) created', l)
            text = self.creating.pop(i)
            if m and not failed:
                self.plan.append([m.group(1).decode(), text, 'pending'])
        if i in self.sent and (failed or re.search(rb'success\\":\s?false', l)):
            del self.sent[i]
        if self.command and self.command[1] == i:
            self.command[3] = date
        if self.push_after == i:
            self.push_after = None
            if not failed:
                self.pushed = max(self.pushed, date)

    def received(self, d, text, date):
        origin = d['origin'].get('kind') if isinstance(d.get('origin'), dict) else ''
        if d.get('isMeta') and origin != 'peer':
            return
        cut_short = self.finished or bool(self.error)  # nothing tells the end of a turn stopped by an error
        self.open, self.error, self.final = {}, '', ''
        if text.startswith('[Request interrupted by user'):
            self.last, self.human, self.finished = max(self.last, date), max(self.human, date), True
            return
        if cut_short or not self.turn:
            self.turn, self.finished = date, False
        if origin == 'human' or origin != 'task-notification' and not d.get('isCompactSummary') and not AUTOMATIC.match(text):
            self.last = max(self.last, date)
            if origin != 'peer':
                self.human = max(self.human, date)

    def said(self, d, blocks, date):
        self.error = ''
        for b in blocks:
            if b.get('type') == 'text' and str(b.get('text') or '').strip():
                if d.get('isApiErrorMessage'):
                    self.error, self.final, self.said_at = str(b['text']), '', date
                else:
                    self.said_at = date
                    self.final, self.last = str(b['text']), max(self.last, date)
            elif b.get('type') == 'tool_use':
                self.final, self.finished = '', False
                self.called(str(b.get('name')), b['input'] if isinstance(b.get('input'), dict) else {}, str(b.get('id')), date)
        if d['message'].get('stop_reason') == 'end_turn' and self.final:
            self.finished = True

    def called(self, name, inp, i, date):
        if name in ('TodoWrite', 'TaskCreate', 'TaskUpdate') or name.endswith('update_plan'):
            self.follow_plan(name, inp, i)
            self.plan_turn = self.turn
            return
        self.tool = self.open[i] = name, {k: inp[k] for k in KEPT + ('run_in_background',) if k in inp}
        if name in ('Agent', 'Task') and isinstance(inp.get('name'), str):
            self.names.add(inp['name'].lower())
        elif name in SHELL_TOOLS:
            self.typed(str(inp.get('command') or ''), str(inp.get('description') or ''), i, date)
        elif name == 'SendMessage' or name.endswith('__send_message'):
            text = next((inp[k] for k in ('summary', 'message', 'text') if isinstance(inp.get(k), str) and inp[k].strip()), '')
            self.sent[i] = dict(to=str(inp.get('to') or inp.get('session_id') or ''), text=text, date=date)
            for old in list(self.sent)[:-30]:
                del self.sent[old]

    def typed(self, command, said, i, date):
        """What a command does, when it is recognized. A push that follows tests only happens at the end of the command."""
        kind, push = kind_of_command(command, said)
        if kind:
            self.command = [kind, i, date, None]
            self.push_after = i if push else self.push_after
        elif push:
            self.pushed = max(self.pushed, date)

    def follow_plan(self, name, inp, i):
        """The list of steps the session keeps for itself."""
        items = inp.get('todos') if name == 'TodoWrite' else inp.get('items') if name.endswith('update_plan') else None
        if isinstance(items, list):
            self.plan = [[str(n), str(x.get('activeForm') or x.get('content') or ''), str(x.get('status') or '')] for n, x in enumerate(items, 1) if isinstance(x, dict)]
        if name == 'TaskCreate':
            self.creating[i] = str(inp.get('activeForm') or inp.get('subject') or '')
        elif name == 'TaskUpdate':
            for p in self.plan:
                if p[0] == str(inp.get('taskId')):
                    p[2] = str(inp.get('status') or p[2])
        elif name.endswith('update_plan'):
            if inp.get('advance') is True:
                now = next((p for p in self.plan if p[2] == 'in_progress'), None)
                if now:
                    now[2] = 'completed'
                following = next((p for p in self.plan if p[2] not in ('completed', 'in_progress')), None)
                if following:
                    following[2] = 'in_progress'
            for n in inp['done'] if isinstance(inp.get('done'), list) else []:
                if isinstance(n, int) and 0 < n <= len(self.plan):
                    self.plan[n - 1][2] = 'completed'
            if isinstance(inp.get('start'), int) and 0 < inp['start'] <= len(self.plan):
                self.plan[inp['start'] - 1][2] = 'in_progress'

    def activity(self):
        step = next((p[1] for p in self.plan if p[2] == 'in_progress'), '') if self.plan_turn == self.turn else ''
        if step:
            return cut(capital(plain(step)), 70)
        tool = next(reversed(list(self.open.values())), None) or self.tool
        return tool_activity(*tool) if tool else t('Thinks')

    def kind_now(self, now):
        """(still running, date, kind) of its last recognized command, or None when it is too old."""
        if not self.command:
            return None
        kind, i, start, end = self.command
        if i in self.background or i in self.open and now - start < SILENT:  # beyond, it was stopped without a word
            return True, start, kind
        return (False, end or start, kind) if now - (end or start) < KIND_STAYS else None

    def question(self, waiting, idle):
        """The question the human must answer, or ''. waiting, idle: what the card of the session says."""
        for name, inp in reversed(list(self.open.values())):
            if name == 'AskUserQuestion':
                asked = [str(q.get('question') or '') for q in inp.get('questions') or [] if isinstance(q, dict)] if isinstance(inp.get('questions'), list) else []
                if not asked or not asked[0]:
                    return t('A question is waiting for you')
                return t('{0} (and {1} more)', cut(plain(asked[0]), 180), len(asked) - 1) if len(asked) > 1 else cut(plain(asked[0]), 200)
            if name == 'ExitPlanMode':
                return t('A plan is waiting for your approval')
        if waiting:
            tool = next(reversed(list(self.open.values())), None)
            return t('Asks for your permission: {0}', tool_activity(*tool)) if tool else t('Asks for your permission')
        return final_question(self.final) if self.finished or idle else ''

    def guess(self, now):
        """The status, when the card does not give it."""
        return 'idle' if self.finished or now - self.written > (TOOL_SILENT if self.open else SILENT) else 'busy'


# --- Helpers -----------------------------------------------------------------------------------------------------------


def script_meta(path):
    """{name, description, phases} from the "export const meta = {…}" of a workflow script."""
    try:
        with open(path, encoding='utf-8', errors='replace') as f:
            text = f.read(65536)
    except OSError:
        return {}
    m = re.search(r'\bmeta\s*=\s*\{', text)
    if not m:
        return {}
    end, depth = m.end(), 1
    for x in re.finditer(r'''(['"`])(?:\\.|(?!\1).)*\1|[{}]''', text[m.end():], re.S):
        depth += {'{': 1, '}': -1}.get(x.group(0), 0)
        if not depth:
            end += x.start()
            break
    values = [(k, re.sub(r'\\(.)', r'\1', v)) for k, _, v in re.findall(r'''\b(name|description|title)\s*:\s*(['"`])((?:\\.|(?!\2).)*)\2''', text[m.end():end], re.S)]
    first = lambda key: next((v for k, v in values if k == key), '')
    return dict(name=first('name'), description=first('description'), phases=[v for k, v in values if k == 'title'])


class Workflow:
    """A group of helpers started by a script: its journal says who started and who is done."""

    def __init__(self, path, session):
        self.path, self.id = path, os.path.basename(path)
        self.journal = os.path.join(path, 'journal.jsonl')
        self.end = os.path.join(session, 'workflows', self.id + '.json')
        self.scripts = os.path.join(session, 'workflows', 'scripts')
        self.position, self.rest = 0, b''
        self.agents = {}   # id → dict(name, phase, done)
        self.meta, self.started, self.over = None, 0, None

    def read(self):
        try:
            with open(self.journal, 'rb') as f:
                f.seek(self.position)
                block = f.read()
        except OSError:
            return
        self.position += len(block)
        lines = (self.rest + block).split(b'\n')
        self.rest = lines.pop()
        for l in lines:
            try:
                d = json.loads(l)
                i = d.get('agentId')
            except (ValueError, AttributeError):
                continue
            if d.get('type') == 'started' and i:
                self.agents[str(i)] = dict(name=str(d.get('label') or ''), phase=str(d.get('phase') or ''), done=False)
            elif str(i) in self.agents:
                self.agents[str(i)]['done'] = True

    def running(self):
        return {i: a for i, a in self.agents.items() if not a['done']}

    def alive(self, since, now):
        """It has written something lately, and since the program of the session started."""
        written = max([modified(self.journal)] + [modified(os.path.join(self.path, f'agent-{i}.jsonl')) for i in self.running()])
        return written >= since and now - written < TOOL_SILENT

    def describe(self):
        if self.meta is None:
            script = ''
            try:
                script = next((os.path.join(self.scripts, n) for n in os.listdir(self.scripts) if n.endswith(f'-{self.id}.js')), '')
            except OSError:
                pass
            self.meta = script_meta(script) if script else {}
            self.started = min((d for d in (modified(script) if script else 0, modified(self.journal)) if d), default=0)
        return self.meta

    def task(self):
        """As in a report. How many helpers will be needed is not known before the end: no progress is made up, only the counts are told."""
        meta = self.describe()
        title = plain(meta.get('description') or '') or capital((meta.get('name') or '').replace('-', ' ')) or t('Workflow')
        task = dict(id=self.id, title=cut(title, 90), state='running', progress=None, count=None, detail='', end=None, result='', log=[], started=self.started or None, ended=None)
        if self.over:
            return dict(task, progress=1.0 if self.over['state'] == 'done' else None, **self.over)
        phases = list(meta.get('phases') or [])
        for a in self.agents.values():
            if a['phase'] and a['phase'] not in phases:
                phases.append(a['phase'])
        reached = [phases.index(a['phase']) for a in (self.running() or self.agents).values() if a['phase']]
        done = sum(a['done'] for a in self.agents.values())
        detail = [phases[max(reached)] if reached else '', t('{0} of {1} helpers done', done, len(self.agents)) if self.agents else '']
        return dict(task, count=[max(reached) + 1, len(phases)] if reached and len(phases) > 1 else None, detail=' · '.join(d for d in detail if d))

    def close(self):
        """Reads its end card."""
        d = read_json(self.end)
        if d is None:
            return
        self.read()
        number = lambda k: d[k] / 1000 if isinstance(d.get(k), (int, float)) and not isinstance(d[k], bool) and d[k] > 0 else 0
        self.describe()
        self.started = number('startTime') or self.started
        ended = self.started + number('durationMs') if number('startTime') and number('durationMs') else modified(self.end)
        status, n = d.get('status') or 'completed', d.get('agentCount') or len(self.agents)
        result = {'completed': t('Done'), 'killed': t('Stopped')}.get(status, t('Failed'))
        if n:
            result += ' · ' + (t('1 helper') if n == 1 else t('{0} helpers', n))
        if self.started and ended - self.started >= 60:
            result += ' · ' + duration(ended - self.started)
        self.over = dict(state='done' if status == 'completed' else 'failed', result=result, ended=ended)


class Helpers:
    """The helpers of a session, started one by one or by a workflow: only those at work now."""

    def __init__(self, path):
        self.session, self.path = path, os.path.join(path, 'subagents')
        self.seen, self.finished, self.workflows, self.closed = {}, set(), {}, set()
        self.dates = None
        self.active = []

    def search(self):
        """The newcomers; folders are only listed again when they have changed."""
        groups = os.path.join(self.path, 'workflows')
        dates = modified(self.path), modified(groups)
        if dates == self.dates:
            return
        self.dates = dates
        for name in os.listdir(self.path) if dates[0] else []:
            if name.startswith('agent-') and name.endswith('.meta.json'):
                i = name[6:-10]
                if i not in self.finished and i not in self.seen:
                    self.seen[i] = dict(card=os.path.join(self.path, name), date=None, name='', journal=os.path.join(self.path, f'agent-{i}.jsonl'))
        for name in os.listdir(groups) if dates[1] else []:
            if name.startswith('wf_') and name not in self.closed and name not in self.workflows:
                self.workflows[name] = Workflow(os.path.join(groups, name), self.session)

    def read(self, since, now):
        """(helpers, tasks). since: when the program of the session started; what is older died with the previous one."""
        self.search()
        candidates, tasks = {}, []
        for i, a in list(self.seen.items()):
            date = modified(a['card'])
            if date != a['date']:
                d = read_json(a['card']) or {}
                a['date'], a['name'] = date, str(d.get('description') or '')
                if d.get('finished'):
                    self.finished.add(i)
                    del self.seen[i]
                    continue
            candidates[i] = a
        for name, w in list(self.workflows.items()):
            if not w.over:
                ended = modified(w.end)
                if ended and now - ended > WORKFLOW_TOLD:
                    self.closed.add(name)
                    del self.workflows[name]
                    continue
                if ended:
                    w.close()
            if w.over:
                if now - w.over['ended'] > WORKFLOW_TOLD + 60:
                    self.closed.add(name)
                    del self.workflows[name]
                else:
                    tasks.append(w.task())
                continue
            w.read()
            if w.alive(since, now):
                tasks.append(w.task())
                for i, a in w.running().items():
                    candidates[i] = dict(name=a['name'], journal=os.path.join(w.path, f'agent-{i}.jsonl'))
        before = {a['id']: a['conversation'] for a in self.active}
        self.active = []
        for i, a in candidates.items():
            written = modified(a['journal'])
            if written < since or now - written > TOOL_SILENT:
                continue
            c = before.get(i) or Conversation(a['journal'], helper=True)
            try:
                c.read()
            except OSError:
                continue
            if now - written > SILENT and not c.open or c.finished and now - written > 60:
                continue
            self.active.append(dict(id=i, name=a['name'], conversation=c))
        return [dict(id=a['id'], name=cut(capital(plain(a['name'])), 40) or t('Helper'), activity=a['conversation'].activity()) for a in self.active[:HELPERS_MAX]], tasks


# --- Sessions ----------------------------------------------------------------------------------------------------------


def read_card(path):
    """An open session, from its card, or None when it is broken."""
    d = read_json(path)
    try:
        seconds = lambda k: float(d.get(k) or 0) / 1000
        text = lambda k: str(d.get(k) or '')
        return dict(pid=int(d['pid']), id=str(d['sessionId']), host=text('hostSessionId'), channel=text('messagingSocketPath'), name=' '.join(text('name').split()),
                    folder=text('cwd'), status=text('status'), waiting=text('waitingFor'), program=text('procStart'), started=seconds('startedAt'), updated=seconds('updatedAt'))
    except (AttributeError, KeyError, TypeError, ValueError):
        return None


def is_open(card):
    """Its program lives, and it is not another one that was given the same number since."""
    if not processes.alive(card['pid']):
        return False
    started = processes.started(card['pid'])
    if not started:
        return True
    if re.fullmatch(r'\d{17,19}', card['program']):  # Windows: tenths of microseconds since 1601
        return abs(int(card['program']) / 1e7 - 11644473600 - started) < 2
    return not card['started'] or started < card['started'] + 60


class Source:
    name = 'claude_code'

    def __init__(self, settings, home):
        self.folder = folder()
        self.cards, self.open = {}, {}
        self.conversations, self.helpers = {}, {}
        self.searched = 0

    def read(self, now):
        known = set(self.open)
        self.read_cards()
        if set(self.open) - known or not 0 <= now - self.searched < SEARCH - 1:
            self.searched = now
            self.search()
        return [self.session(card, now) for card in self.open.values()]

    def read_cards(self):
        cards = {}
        try:
            entries = [e for e in os.scandir(os.path.join(self.folder, 'sessions')) if e.name.endswith('.json')]
        except FileNotFoundError:  # Claude Code has never been used here
            entries = []
        for e in entries:
            try:
                date = os.stat(e.path).st_mtime_ns
            except OSError:
                continue
            before = self.cards.get(e.path)
            card = before[1] if before and before[0] == date else read_card(e.path)
            cards[e.path] = (date, card) if card or not before else (0, before[1])  # half written: the last good one, and read again
        was_open, self.cards, self.open = self.open, cards, {}
        for _, card in cards.values():
            if card and is_open(card) and (card['id'] not in self.open or self.open[card['id']]['started'] < card['started']):
                self.open[card['id']] = card
        for i, card in list(self.open.items()):  # started again while its old program takes its time to close: one room, the old one until then
            if card['host'] and i not in was_open and 0 <= time.time() - card['started'] < TWICE and any(c['host'] == card['host'] and c['started'] < card['started'] for c in self.open.values()):
                del self.open[i]
        for d in (self.conversations, self.helpers):
            for i in [i for i in d if i not in self.open]:
                del d[i]

    def search(self):
        """Where the conversations are: one folder per project, which may change on the way."""
        try:
            projects = [e.path for e in os.scandir(os.path.join(self.folder, 'projects')) if e.is_dir()]
        except FileNotFoundError:
            return
        for i in self.open:
            if not re.fullmatch(r'[\w.-]+', i):
                continue
            found = [(modified(p), p) for p in (os.path.join(d, i + '.jsonl') for d in projects)]
            date, path = max(found, default=(0, ''))
            if date and (i not in self.conversations or self.conversations[i].path != path):
                self.conversations[i] = Conversation(path)
            for d in projects:
                own = os.path.join(d, i)
                if own not in self.helpers.setdefault(i, {}) and os.path.isdir(own):
                    self.helpers[i][own] = Helpers(own)

    def session(self, card, now):
        i, c = card['id'], self.conversations.get(card['id'])
        try:
            if c:
                c.read()
        except OSError:  # being replaced: it keeps what it said
            pass
        c = c or Conversation('')
        agents, tasks = [], []
        for h in self.helpers.get(i, {}).values():
            try:
                a, w = h.read(card['started'] - 5, now)
            except OSError:
                continue
            agents += a
            tasks += w
        for call, b in list(c.background.items()):  # died with the previous program, or stopped without a word
            if b['start'] < card['started'] - 5 or now - b['start'] > BACKGROUND_MAX:
                del c.background[call]
        status = card['status'] or (c.guess(now) if c.path else 'idle')
        question = c.question(status == 'waiting' or bool(card['waiting']), status == 'idle')
        last = c.last or card['started']
        since, activity = last, ''
        if question:
            state, activity = 'waiting', t('Waits for your answer')
        elif status != 'idle' or agents:
            state, since = 'working', c.turn or last
            if not c.finished:
                activity = c.activity()
            elif agents:
                activity = t('Follows its helpers') if len(agents) > 1 else t('Follows its helper')
            else:
                activity = t('Finishes a step')
        elif c.background:
            state, latest = 'running', max(c.background.values(), key=lambda b: b['start'])
            since, activity = latest['start'], tool_activity(*latest['tool'])
        elif any(x['state'] == 'running' for x in tasks):
            state = 'running'
        else:
            state, activity = 'idle', t('Stopped on an error') if c.error else ''
        name = card['name'] or c.title() or re.split(r'[\\/]', card['folder'].rstrip('\\/'))[-1] or 'Claude Code'
        return dict(id=i, name=cut(name, 80), state=state, activity=activity, question=question, kind=self.kind(i, c, state, now), agents=agents, tasks=tasks,
                    messages=self.messages(i, c, now), pid=card['pid'], since=since or now, updated=max(card['updated'], c.written, card['started']) or now,
                    last=dict(text=whole(c.final), error=bool(c.error), date=c.said_at, turn=c.turn, over=c.finished, human=c.human) if c.path else None,
                    started=card['started'], host=card['host'] or f"{card['pid']}-{card['started']:.0f}", aliases=[a for a in (card['host'], card['channel']) if a])

    def kind(self, i, c, state, now):
        """What the session and its helpers have started: first what is still running, and the most common; else the last one. At rest,
        nothing, except a push just made: it often ends the work."""
        everyone = [c] + [a['conversation'] for h in self.helpers.get(i, {}).values() for a in h.active]
        if any(0 <= now - x.pushed < KIND_STAYS for x in everyone):
            return 'push'
        seen = [v for v in (x.kind_now(now) for x in everyone) if v] if state in ('working', 'running') else []
        running = [k for still, _, k in seen if still]
        return max(running, key=running.count) if running else max(seen)[2] if seen else ''

    def messages(self, i, c, now):
        """What it has just written to other sessions, not to its own helpers."""
        own = c.names | {'main'} | {n.lower() for h in self.helpers.get(i, {}).values() for a in h.active for n in (a['id'], a['name'])}
        out = []
        for n, m in c.sent.items():
            to = re.sub(r'\s*\[[0-9a-f]+\]$', '', re.sub(r'^uds:', '', m['to'])).strip()
            if to and to.lower() not in own and now - m['date'] < MESSAGES:
                out.append(dict(id=n, to=to, text=cut(plain(m['text'].strip().split('\n')[0]), 140), date=m['date']))
        return out
