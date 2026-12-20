# Publication sur le Chrome Web Store

Tout ce qu'il faut coller dans le [tableau de bord développeur](https://chrome.google.com/webstore/devconsole), onglet par onglet. Les images sont dans [`images/`](images/) et se régénèrent avec `python tools/store-images.py` (anglais) et `LANG_STORE=fr python tools/store-images.py` (français).

## Ce qu'il reste à faire (compte et paiement)

1. Créer le compte développeur avec un compte Google : frais uniques de **5 $**. L'adresse e-mail de contact ne peut plus être changée ensuite.
2. Activer la validation en deux étapes sur ce compte Google (exigée pour publier).
3. Déclarer le statut **non-commerçant** (particulier, extension gratuite, règle européenne DSA).
4. `python tools/package.py`, puis **Ajouter un élément** et envoyer `dist/tidydrop-<version>.zip`.
5. Remplir les onglets ci-dessous, puis **Envoyer pour examen**.

## Fiche de l'extension

La langue par défaut de la fiche est **l'anglais** (`default_locale` du manifest). Ajoute ensuite le **français** dans le menu des langues de la fiche : Chrome montre la fiche française aux utilisateurs dont Chrome est en français. Le nom et le résumé viennent du manifest, déjà traduits dans `_locales/`.

**Nom** : TidyDrop

**Résumé** (repris du manifest) :
- en : Tidies and renames your downloads with Claude or OpenAI, under your control.
- fr : Range et renomme vos téléchargements avec Claude ou OpenAI, sous votre contrôle.

**Catégorie** : Productivité › Outils (Productivity › Tools)

**Description, anglais (par défaut)** :

```
TidyDrop tidies your downloads as they arrive. For each file, it suggests a folder and a clear name that you accept, edit or decline.

HOW IT WORKS
• A file arrives: the suggestion appears under the extension icon, for example "Invoices / 20261212 Electricity bill.pdf".
• With no action, it is applied after about 15 seconds. Edit the folder or the name before then: your version is the one applied.
• "Decline" keeps the file as is in Downloads. "Save as…" opens the usual dialog.
• TidyDrop remembers the folders it already used and suggests them first, instead of creating new ones.
• Dates go at the start of the name (YYYYMMDD) so your files sort themselves.
• Click the icon to see your last three files, grouped by folder. One button pauses sorting.
• The interface follows Chrome's language: English or French.

WHAT YOU NEED
A Claude (Anthropic) or OpenAI API key. The provider bills it based on your usage; a low-cost model such as Claude Haiku is plenty. TidyDrop itself is free.

YOUR DATA
• Nothing is sent to the TidyDrop developer: no server, no analytics, no ads.
• For each download, only the file name, type, size, its address without parameters and the names of your folders go to the provider you chose, and only after you agree in the options.
• File content is only sent if you turn on that option.
• Nothing is sent in incognito windows, while paused, or for the sites you exclude.

OPTION
"Allow access to file URLs" (on the extension's page) lets TidyDrop see all your folders in Downloads. Without it, everything works with the folders already used.

FILE CONTENT (OPTIONAL, OFF BY DEFAULT)
Turn it on and the whole file goes to the provider with its name, so the model can read a bill and find its date and issuer. It only applies to the types you pick (PDF and images in full, text files up to their first 8,000 characters), never beyond 5 MB, and needs "Allow access to file URLs". Each request costs a little more at the provider.

TidyDrop is not affiliated with Anthropic or OpenAI. Source code: https://github.com/tom-fougere/TidyDrop
```

**Description, français** :

```
TidyDrop range vos téléchargements au fil de l'eau. À chaque fichier, il propose un dossier et un nom clair, que vous validez, corrigez ou refusez.

COMMENT ÇA MARCHE
• Un fichier arrive : la proposition s'affiche sous l'icône de l'extension, par exemple « Factures / 20261212 Facture électricité.pdf ».
• Sans réaction, elle s'applique au bout de 15 secondes environ. Corrigez le dossier ou le nom d'ici là : c'est votre version qui s'applique.
• « Refuser » garde le fichier tel quel dans Téléchargements. « Enregistrer sous… » ouvre la boîte de dialogue habituelle.
• TidyDrop se souvient des dossiers déjà utilisés et les propose en priorité, au lieu d'en créer de nouveaux.
• Les dates sont placées en tête du nom (AAAAMMJJ) pour que vos fichiers se trient tout seuls.
• Un clic sur l'icône montre les trois derniers fichiers, regroupés par dossier. Un bouton met le rangement en pause.
• L'interface suit la langue de Chrome : français ou anglais.

CE QU'IL VOUS FAUT
Une clé API Claude (Anthropic) ou OpenAI. Elle est facturée par le fournisseur selon votre usage ; un modèle économique comme Claude Haiku suffit largement. TidyDrop lui-même est gratuit.

VOS DONNÉES
• Rien n'est envoyé à l'auteur de TidyDrop : pas de serveur, pas de statistiques, pas de publicité.
• Pour chaque téléchargement, seuls le nom du fichier, son type, sa taille, son adresse sans paramètres et les noms de vos dossiers partent chez le fournisseur choisi, et seulement après votre accord dans les options.
• Le contenu des fichiers n'est envoyé que si vous activez l'option.
• Rien n'est envoyé en navigation privée, en pause, ni pour les sites que vous excluez.

OPTION
« Autoriser l'accès aux URL de fichier » (page de l'extension) permet à TidyDrop de voir tous vos dossiers de Téléchargements. Sans cet accès, tout fonctionne avec les dossiers déjà utilisés.

CONTENU DES FICHIERS (FACULTATIF, DÉSACTIVÉ PAR DÉFAUT)
Activé, le fichier entier part chez le fournisseur avec son nom : le modèle peut lire une facture et y trouver la date et l'émetteur. Seulement pour les types choisis (PDF et images en entier, textes limités à leurs 8 000 premiers caractères), jamais au-delà de 5 Mo, et avec « Autoriser l'accès aux URL de fichier ». Chaque appel coûte un peu plus cher chez le fournisseur.

TidyDrop n'est ni affilié à Anthropic ni à OpenAI. Code source : https://github.com/tom-fougere/TidyDrop
```

**Icône** : reprise du paquet (`src/icons/128.png`, dessin de 96 px avec marge).

**Images** : une série par langue, dans `images/en/` (fiche anglaise) et `images/fr/` (fiche française).
- Captures d'écran 1280×800, dans cet ordre : `1-suggestion.png`, `2-existing-folder.png`, `3-latest-files.png`, `4-data-sent.png`
- Petite vignette promotionnelle 440×280 : `tile-440x280.png`
- Vignette promotionnelle en haut de page 1400×560 (facultative) : `marquee-1400x560.png`

**Site officiel** : https://github.com/tom-fougere/TidyDrop
**URL d'assistance** : https://github.com/tom-fougere/TidyDrop/issues

## Confidentialité

Ces champs n'existent qu'en une langue : les textes sont en anglais pour l'examinateur.

**Objectif unique** :
> Sort and rename downloaded files: for each download, TidyDrop suggests a folder and a name, which the user accepts, edits or declines.

**Justification des autorisations** :

| Autorisation | Texte à coller |
|---|---|
| `downloads` | Core feature: suggest a name and a subfolder when a download starts (onDeterminingFilename), move a file accepted later, and show the latest downloads. |
| `storage` | Store locally the settings, the user's API key, the folders already used and the history of the last 30 sorted files. |
| `notifications` | Tell the user when a file could not be moved or renamed. |
| `offscreen` | Hidden document used to copy a downloaded file (blob URL) before moving it, and to follow the light or dark theme to adapt the icon, which a service worker cannot do. |
| Host permissions `api.anthropic.com`, `api.openai.com` | Call the API of the provider chosen by the user, with the user's own key, to get the folder and name suggestion. |
| Host permission `file:///*` | Optional feature, only active if the user ticks "Allow access to file URLs": list the subfolders of Downloads to suggest them, read a file's content when the user turned that option on, and move a file already saved. No other disk access. |

**Code distant** : « No, I am not using remote code ». (Tout le JavaScript est dans le paquet ; les API appelées renvoient du JSON, jamais du code.)

**Utilisation des données**, cases à cocher :
- ☑ Historique Web : l'adresse du fichier téléchargé, sans paramètres, est envoyée au fournisseur choisi.
- ☑ Informations d'authentification : la clé API de l'utilisateur, stockée localement et envoyée uniquement au fournisseur.
- ☑ Autres données utilisateur : noms de fichiers et de dossiers, et contenu des fichiers si l'option est activée.
- Tout le reste : non coché.

Puis cocher les trois certifications (pas de vente à des tiers, pas d'usage sans rapport avec l'objectif unique, pas d'usage pour évaluer la solvabilité).

**URL des règles de confidentialité** : https://github.com/tom-fougere/TidyDrop/blob/main/PRIVACY.md (anglais, avec un lien vers la version française)

## Distribution

- **Paiements** : gratuit.
- **Visibilité** : *Public*, ou *Non répertorié* pour ne la partager que par lien (même examen).
- **Pays** : tous.

## Instructions de test (pour l'examinateur)

```
TidyDrop needs an Anthropic (Claude) or OpenAI API key, entered in the options page that opens after installation, plus ticking the consent box under "Data sent". Then download any file (for example a PDF): a suggestion card appears under the toolbar icon with a folder and a new name; it is applied after about 15 seconds, with your edits if any, unless you decline or use "Save as…". Without a key the badge shows "!" and downloads are left untouched. No account or server on our side.
```

Facultatif et payant : fournir dans ce champ une clé API à budget plafonné pour que l'examinateur n'ait pas à utiliser la sienne.
