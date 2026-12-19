# TidyDrop

Extension Chrome qui range et renomme vos téléchargements avec Claude ou OpenAI.

À chaque téléchargement, TidyDrop lit les dossiers présents dans Téléchargements et propose le plus pertinent, avec un nouveau nom. Si aucun ne convient, elle propose d'en créer un et l'annonce par « Nouveau dossier ». La proposition s'affiche dans la mini-page, sous l'icône de l'extension. Sans réaction sous 10 s, elle est appliquée. Vous pouvez aussi :

- **corriger** le dossier ou le nom : le compte à rebours s'arrête ;
- **refuser** : le fichier va dans Téléchargements avec son nom d'origine ;
- **enregistrer sous…** : la boîte de dialogue habituelle s'ouvre, pour n'importe quel dossier du PC.

Chrome ferme la mini-page dès que vous cliquez ailleurs. Cela ne vaut pas refus : la proposition, avec vos corrections, est appliquée à la fin du compte à rebours. D'ici là, l'icône affiche le nombre de fichiers en attente et un clic rouvre la proposition. Si Chrome ne peut pas ouvrir la mini-page, une petite fenêtre la remplace.

## Noms

Quand le nom comporte une date, elle est placée en tête au format AAAAMMJJ, par exemple « 20261219 Facture EDF » (AAAAMM ou AAAA si le jour ou le mois manque). Les dossiers créés ne contiennent jamais de date.

## Mini-page

Sans téléchargement en cours, un clic sur l'icône de TidyDrop montre les 3 derniers téléchargements : le nom du fichier, et dessous, en plus petit, son sous-dossier (rien s'il est à la racine de Téléchargements, le chemin complet s'il est ailleurs). En haut, l'état (« Rangement actif » ou « En pause ») avec les icônes ⏸ et ⚙ (options) ; le lien Téléchargements est à côté de la liste et le tri en bas.

**Trier les fichiers existants** ouvre une page qui liste les fichiers posés directement dans Téléchargements, sans toucher aux sous-dossiers. Après l'analyse, vous vérifiez chaque dossier et chaque nom, puis lancez le rangement. Les raccourcis, les fichiers de plus de 1 Go et vos exclusions sont laissés en place. Les fichiers déplacés prennent la date du jour, car Chrome les réenregistre.

## Installation

1. Ouvrez `chrome://extensions` et activez le **Mode développeur**.
2. Cliquez sur **Charger l'extension non empaquetée** et choisissez ce dossier.
3. Dans les options, qui s'ouvrent seules, saisissez votre clé API ([Claude](https://platform.claude.com/settings/keys) ou [OpenAI](https://platform.openai.com/api-keys)), choisissez un modèle dans la liste de votre compte, puis **Enregistrer**.

Si les options signalent que l'accès aux fichiers manque, activez « Autoriser l'accès aux URL de fichier » dans la page de l'extension. Désactivez aussi « Toujours demander où enregistrer les fichiers » dans les réglages de Chrome, sinon la question sera posée deux fois et TidyDrop peut ne pas trouver vos dossiers.

## Ce qui est envoyé au LLM

Nom du fichier, type, taille, adresse sans ses paramètres, titre de la page et noms des dossiers présents dans Téléchargements (3 niveaux, 400 au plus ; jamais les noms des autres fichiers, sauf ceux que vous faites analyser avec **Trier les fichiers existants**). Le **contenu** des fichiers n'est envoyé que si vous activez l'option, pour les PDF, images et textes jusqu'à 5 Mo.

Rien n'est envoyé pour les sites et extensions exclus, en pause ou en navigation privée. La clé API est enregistrée sans chiffrement dans le profil Chrome.

## Limites

- Le rangement automatique reste dans Téléchargements et ses sous-dossiers : c'est une règle de Chrome.
- Chrome n'attend un nom que 15 s. Au-delà, le fichier arrive dans Téléchargements, puis TidyDrop le déplace.
- « Enregistrer sous… » s'ouvre une fois le téléchargement terminé, ce qui se remarque sur les gros fichiers.
- Si une autre extension lance un téléchargement en imposant un nom, Chrome peut ignorer ce nom tant que TidyDrop est installée.

## Développement

JavaScript sans dépendance ni étape de build. Fonctionnement détaillé dans [docs/PLAN.md](docs/PLAN.md).

```
python tests/run.py                          # vrai Chrome sans affichage, faux LLM
HEADED=1 ONLY=dialogue python tests/run.py   # vraie mini-page et vraie boîte « Enregistrer sous » (Windows)
```

`main` reste installable. Chaque évolution passe par une branche `feat/…` ou `fix/…`.
