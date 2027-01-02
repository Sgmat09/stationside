# Stationside

**Regardez vos sessions d'IA travailler, dans une petite station spatiale en 3D.** Chaque session est une salle. Un développeur y est assis, avec un
robot par assistant ; l'avancement de ses longs travaux est écrit au-dessus de la porte. Quand une session a besoin de vous, son développeur vient à
votre bureau ; quand elle a fini, il y dépose une note.

![La station au travail : les sessions dans leurs salles, des messages portés dans le couloir, de petits drones](docs/fr/studio.webp)

*[Read in English](README.md)*

- **Toute IA peut s'y raccorder** : un petit fichier, une commande, une requête web ou un serveur MCP. Les sessions de Claude Code sont trouvées toutes seules.
- **La salle montre le travail** : une forge pour les compilations, un stand de tir pour les essais, une carte des étoiles pour les simulations, un
  plateau photo pour les images, une fusée pour un envoi.
- **La station suit votre ordinateur** : calme au repos, nuit quand plus personne ne travaille ni ne se trouve à la cafétéria, alerte jaune quand il est chargé, alerte rouge quand il est à fond.
  Processeur, carte graphique, mémoire, disques (et la place qu'il y reste) et réseau ont chacun leur machine dans la salle des machines ; les options choisissent
  celles que vous voyez.
- **Qui prend le plus ?** Un éclair d'or et un chiffre désignent la session qui prend le plus de ressources.
- **Un guide des animations** : bouton « Animations », en bas à droite. Chaque scène est jouée, avec ce qu'elle représente.
- **Des notes sur votre bureau** : une session qui a fini en dépose une, avec ses derniers mots. Elle y reste jusqu'à ce que vous la regardiez.
- **Les messages voyagent** : un développeur en porte un dans une autre salle ; de petits drones portent celui envoyé à plusieurs.
- **Vos autres ordinateurs peuvent aider** : `remote.py` fait faire un long calcul par un autre de vos ordinateurs et en rapporte les résultats. Chacun est une petite station
  voisine, avec sa navette. Éteint tant que vous n'en reliez pas : [docs/REMOTE.md](docs/REMOTE.md) (en anglais).
- **Effets sonores et options** : bouton en roue dentée, en haut à droite. Le son est éteint tant que vous ne l'allumez pas.
- **À vous de le changer** : rien à installer en plus, rien à compiler. Modifiez un fichier de `web/` et la fenêtre ouverte le montre.

<table>
<tr>
<td width="50%"><img src="docs/fr/doors.webp" alt="Un développeur sort de sa salle, suit le couloir et passe la porte de votre bureau"><br><b>Une question pour vous.</b> Le développeur vient à votre bureau. Chaque porte montre à quoi sert sa salle.</td>
<td width="50%"><img src="docs/fr/warp.webp" alt="Un vaisseau sort de distorsion près de la station, la longe, puis repart"><br><b>Un vaisseau de passage</b> sort de distorsion, puis repart. Juste pour le plaisir.</td>
</tr>
<tr>
<td colspan="2"><img src="docs/fr/computers.webp" alt="Trois petites stations voisines : une navette vient chercher une caisse dans une salle, une autre en rapporte une"><br><b>Vos autres ordinateurs peuvent aider.</b> Chacun est une petite station voisine. Sa navette vient chercher un long calcul, puis en rapporte les résultats. Voir <a href="docs/REMOTE.md">docs/REMOTE.md</a> (en anglais).</td>
</tr>
<tr>
<td colspan="2"><img src="docs/fr/red-alert.webp" alt="Toute la station devient rouge et chacun court à son poste"><br><b>Alerte rouge.</b> L'ordinateur est à fond : la station devient rouge, et ceux qui étaient en pause courent à leur poste.</td>
</tr>
</table>

*Filmé dans la démonstration, avec des sessions inventées.*

Tout reste sur votre ordinateur : la page est servie sur `127.0.0.1` derrière une adresse privée, et Stationside n'envoie rien nulle part, sauf aux autres
ordinateurs à vous que vous reliez vous-même, s'il y en a. Sa fenêtre
s'ouvre dans un profil de navigateur à part, coupé du réseau et sans vos comptes ; seuls Edge et Opera contactent encore leur fabricant à leur démarrage, comme pour toute
fenêtre. (Avec `"window": "browser"`, c'est un onglet de votre navigateur habituel, qui se comporte comme d'habitude.)

## Démarrer

Il faut [Python](https://www.python.org/downloads/) 3.9 ou plus récent et un navigateur ; de préférence Edge, Chrome, Brave, Chromium, Vivaldi ou Opera (fenêtre à part ; les options permettent de choisir). Essayé pour de vrai avec Edge et Opera GX ; si quelque chose cloche avec un autre, dites-le-nous.

```
python studio.py --demo      des sessions inventées, pour voir
python studio.py             vos sessions
```

Ou double-cliquez sur `Start (Windows).cmd`, `Start (Mac).command` ou `start-linux.sh`. Sous Linux et Mac, la commande est souvent `python3`.
La fenêtre prend la langue de l'ordinateur ; elle se change dans les options.

| Système | État |
|---|---|
| Windows 11 | essayé en entier ; sa première version y servait tous les jours |
| Linux | moteur et essais passés sous Ubuntu 24.04 ; la part de la carte graphique prise par chaque session n'y est pas connue ; la fenêtre elle-même pas essayée sur un bureau Linux |
| macOS | **écrit d'après la documentation, jamais essayé sur un Mac** : vos retours sont bienvenus. Les disques n'y sont pas lus, ni la part de la carte graphique prise par chaque session |

## Raccorder votre IA

Dites-lui :

> Lis `AGENTS.md` dans le dossier *(là où vous avez mis Stationside)* et signale ton travail au studio.

Ou collez vous-même, dans les consignes de votre IA, les quelques lignes données dans [AGENTS.md](AGENTS.md) sous « Lines to put in your permanent instructions ».
Claude Code n'a besoin de rien : ouvrez le studio, ses sessions sont là. Pour voir sans IA :

```
python report.py --id bonjour --name "Ma première salle" --activity "Dit bonjour" --task t1 --title "Compter jusqu'à huit" --progress 3/8
```

## Le modifier

Demandez à votre IA : *« Lis AGENTS.md, puis ajoute… »*. À la main : [docs/CHANGING.md](docs/CHANGING.md) (en anglais) donne le plan des fichiers et des
recettes. Réglages : la roue dentée, ou [docs/SETTINGS.md](docs/SETTINGS.md).

## Ce qu'il lit

- les comptes rendus que vos sessions envoient, dans `~/.stationside` ;
- si `claude_code` est allumé, les fichiers de session que Claude Code garde sur votre disque, en lecture seule, pour savoir ce que fait chacune ;
- la charge du processeur, de la carte graphique, de la mémoire, des disques et du réseau (combien, jamais quoi) ; la liste des programmes en marche et ce que chacun prend ;
- depuis quand la souris et le clavier n'ont pas bougé, si l'écran est verrouillé et si un programme le remplit. Jamais ce qui est tapé ni affiché.

## Licence et origine

[MIT](LICENSE) : utilisez-le, changez-le, vendez-le, partagez-le. Il est né pendant la création de *SOVO — Sovereigns of the Void Online*, un jeu spatial de
[Pinus Corp](https://pinus-corp.fr) : c'était la fenêtre où suivre ses sessions d'IA. La station a gardé un peu de son allure.
