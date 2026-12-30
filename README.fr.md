# TidyDrop

*[English](README.md) · Français*

Extension Chrome qui range et renomme vos téléchargements avec Claude ou OpenAI.

À chaque téléchargement, TidyDrop reprend les dossiers où il a déjà rangé des fichiers et propose le plus pertinent, avec un nouveau nom. Si aucun ne convient, elle propose d'en créer un et l'annonce par « Nouveau dossier ». La proposition s'affiche dans la mini-page, sous l'icône de l'extension. Sans réaction, elle est appliquée 15 s environ après le début du téléchargement, car Chrome n'attend pas plus longtemps. Vous pouvez aussi :

- **corriger** le dossier ou le nom, ou retirer le dossier avec la ✕ : le fichier reste alors dans Téléchargements, renommé. Le compte à rebours continue et applique ce que vous avez saisi ;
- **refuser** : le fichier va dans Téléchargements avec son nom d'origine ;
- **enregistrer sous…** : la boîte de dialogue habituelle s'ouvre, pour n'importe quel dossier du PC.

Chrome ferme la mini-page dès que vous cliquez ailleurs. Cela ne vaut pas refus : la proposition, avec vos corrections, est appliquée à la fin du compte à rebours. D'ici là, l'icône affiche le nombre de fichiers en attente et un clic rouvre la proposition. Si Chrome ne peut pas ouvrir la mini-page, une petite fenêtre la remplace.

## Langue

L'extension suit la langue de Chrome : français si Chrome est en français, anglais sinon. Les consignes par défaut, donc les dossiers et noms proposés, suivent la même langue.

## Noms

Quand le nom comporte une date, elle est placée en tête au format AAAAMMJJ, par exemple « 20261219 Facture EDF » (AAAAMM ou AAAA si le jour ou le mois manque). Les dossiers créés ne contiennent jamais de date.

## Mini-page

Sans téléchargement en cours, un clic sur l'icône de TidyDrop montre les 3 derniers téléchargements : le nom du fichier, et dessous, en plus petit, son sous-dossier (rien s'il est à la racine de Téléchargements, le chemin complet s'il est ailleurs). En haut, l'état (« Rangement actif » ou « En pause ») avec les icônes ⏸ et ⚙ (options) ; le lien Téléchargements est à côté de la liste.

## Dossiers mémorisés

TidyDrop retient chaque dossier où il range un fichier, et le propose de nouveau quand il convient. Il l'oublie quand Chrome signale que les fichiers qu'il y a rangés n'existent plus, par exemple si vous avez supprimé le dossier. Avec l'accès aux URL de fichier, il voit aussi les dossiers que vous avez créés vous-même dans Téléchargements.

## Installation

1. Ouvrez `chrome://extensions` et activez le **Mode développeur**.
2. Cliquez sur **Charger l'extension non empaquetée** et choisissez ce dossier.
3. Dans les options, qui s'ouvrent seules, saisissez votre clé API ([Claude](https://platform.claude.com/settings/keys) ou [OpenAI](https://platform.openai.com/api-keys)), choisissez un modèle dans la liste de votre compte, cochez l'accord sous « Données envoyées », puis **Enregistrer**.

Facultatif : « Autoriser l'accès aux URL de fichier », dans la page de l'extension, permet de voir tous vos dossiers, de lire le contenu des fichiers et de ranger un fichier validé après 15 s ou « Enregistré sous… ». Sans lui, ces fichiers restent dans Téléchargements. Désactivez aussi « Toujours demander où enregistrer les fichiers » dans les réglages de Chrome, sinon la question sera posée deux fois et TidyDrop peut ne pas trouver vos dossiers.

## Ce qui est envoyé au LLM

Nom du fichier, type, taille, adresse sans ses paramètres et noms des dossiers mémorisés ou présents dans Téléchargements (3 niveaux, 400 au plus ; jamais les noms des autres fichiers). Le **contenu** des fichiers n'est envoyé que si vous activez l'option, pour les PDF, images et textes jusqu'à 5 Mo.

Rien n'est envoyé avant d'avoir coché l'accord dans les options, ni pour les sites et extensions exclus, en pause ou en navigation privée. Rien n'est envoyé à l'auteur de TidyDrop. La clé API est enregistrée sans chiffrement dans le profil Chrome. Détails dans la [politique de confidentialité](PRIVACY.fr.md).

## Limites

- Le rangement automatique reste dans Téléchargements et ses sous-dossiers : c'est une règle de Chrome.
- Chrome n'attend un nom que 15 s. Si la proposition arrive trop tard, ou si TidyDrop lit le contenu, le fichier arrive d'abord dans Téléchargements, puis TidyDrop le déplace après 15 s.
- « Enregistrer sous… » s'ouvre une fois le téléchargement terminé, ce qui se remarque sur les gros fichiers.
- Si une autre extension lance un téléchargement en imposant un nom, Chrome peut ignorer ce nom tant que TidyDrop est installée.

## Développement

JavaScript sans dépendance ni étape de build. Fonctionnement détaillé dans [docs/PLAN.fr.md](docs/PLAN.fr.md).

```
python tests/run.py                          # vrai Chrome sans affichage, faux LLM
HEADED=1 ONLY=dialogue python tests/run.py   # vraie mini-page et vraie boîte « Enregistrer sous » (Windows)
```

Publication sur le Chrome Web Store : textes, justifications et étapes dans [store/FICHE.md](store/FICHE.md).

```
python tools/store-images.py   # captures et vignettes du store en anglais (store/images/en), faux site et faux LLM
LANG_STORE=fr python tools/store-images.py   # les mêmes en français (store/images/fr)
python tools/package.py        # dist/tidydrop-<version>.zip, à envoyer sur le store
```

`main` reste installable. Chaque évolution passe par une branche `feat/…` ou `fix/…`.
