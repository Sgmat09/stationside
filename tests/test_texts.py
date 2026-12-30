"""Every text shown on screen has its translation, and no translation is left over."""
import glob
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VALUE = r'\$\{(?:[^{}`]|`[^`]*`|\{[^{}]*\})*\}'


def read(*path):
    with open(os.path.join(ROOT, *path), encoding='utf-8') as f:
        return f.read()


def page_texts():
    found = set()
    for f in glob.glob(os.path.join(ROOT, 'web', '*.js')):
        s = '\n'.join(line for line in read(f).split('\n') if not line.startswith('//'))
        found |= {m.replace("\\'", "'") for m in re.findall(r"\bT\('((?:[^'\\]|\\.)*)'\)", s)}
        for m in re.findall(r'\bT`((?:[^`$]|' + VALUE + ')*)`', s):
            parts = re.split(VALUE, m)
            found.add(''.join(p + (f'{{{i}}}' if i < len(parts) - 1 else '') for i, p in enumerate(parts)))
    for tag, text in re.findall(r'<\w+([^>]*data-t[^>]*)>([^<]*)', read('web', 'index.html')):
        found |= set(re.findall(r'(?:title|aria-label)="([^"]*)"', tag)) | ({text} if re.search('[A-Za-z]', text) else set())
    return found


def engine_texts():
    found = set()
    for f in glob.glob(os.path.join(ROOT, 'engine', '**', '*.py'), recursive=True):
        for a, b in re.findall(r"""\bt\((?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")""", read(f)):
            if (a or b) != '{0} of {1}':  # the example of texts.py
                found.add((a or b).replace("\\'", "'"))
    return found


class Texts(unittest.TestCase):
    def test_page(self):
        used, demo = page_texts(), read('web', 'exemple.js')
        self.assertGreater(len(used), 150)
        for f in glob.glob(os.path.join(ROOT, 'web', 'lang', '*.json')):
            d = json.loads(read(f))
            left = {k for k in set(d) - used if k.replace('\n', '\\n') not in demo}  # the made-up sessions are translated too
            self.assertEqual((sorted(used - set(d)), sorted(left)), ([], []), f)
            self.same_values(d)

    def test_guide(self):
        """Each little story asked by the guide exists in the demo."""
        asked = set(re.findall(r'montre=(\w+)', read('web', 'guide.js')))
        told = read('web', 'exemple.js').split('const DEMONSTRATIONS = {')[1].split('};')[0]
        self.assertGreater(len(asked), 4)
        self.assertEqual([s for s in asked if not re.search(rf'\b{s}:', told)], [])

    def test_engine(self):
        used = engine_texts()
        for f in glob.glob(os.path.join(ROOT, 'engine', 'lang', '*.json')):
            d = json.loads(read(f))
            self.assertEqual(sorted(used - set(d)), [], f)
            self.same_values(d)

    def same_values(self, d):
        for a, b in d.items():
            self.assertTrue(b, a)
            self.assertLessEqual(set(re.findall(r'\{\d\}', b)), set(re.findall(r'\{\d\}', a)), a)


if __name__ == '__main__':
    unittest.main()
