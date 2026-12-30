# TidyDrop : plan

*[English](PLAN.md) · Français*

## Besoin

Au lieu de tout déverser dans Téléchargements, TidyDrop demande à un LLM (Claude ou OpenAI) un dossier et un nom de fichier adaptés, puis les soumet à l'utilisateur. Sans réaction, la proposition est appliquée environ 15 s après le début du téléchargement.

## Décisions

| Sujet | Choix | Origine |
|---|---|---|
| Emplacement | Sous-dossiers de Téléchargements | Utilisateur |
| Données envoyées | Métadonnées ; contenu en option, désactivé par défaut | Utilisateur |
| Affichage | Mini-page de l'extension ; petite fenêtre si Chrome ne peut pas l'ouvrir | Utilisateur |
| Refus | Téléchargements, nom d'origine | Utilisateur |
| « Enregistrer sous… » | Disponible dès l'ouverture, à côté de « Refuser » | Utilisateur |
| Nom | TidyDrop | Utilisateur |
| Classement | Dossier déjà utilisé par TidyDrop (ou lu sur le disque si l'accès est autorisé) le plus pertinent ; sinon nouveau dossier, annoncé comme tel | Utilisateur |
| Installation | Rien d'autre à faire qu'installer l'extension ; pas de tri des fichiers existants | Utilisateur |
| Langue | Celle de Chrome : français si Chrome est en français, anglais sinon (interface et consignes par défaut) | Utilisateur |
| Nommage | Lisible, consignes modifiables, une pour les fichiers et une pour les nouveaux dossiers | Par défaut, à confirmer |
| Périmètre | Tous les fichiers, avec exclusions et pause | Par défaut, à confirmer |
| Diffusion | Chrome Web Store (fiche dans `store/FICHE.md`) ; envoi au fournisseur seulement après accord explicite | Utilisateur |

## Contraintes de Chrome

- Une extension ne peut écrire automatiquement que sous Téléchargements.
- Aucune API ne liste les dossiers, et une extension ne peut pas activer seule l'accès aux URL de fichier. TidyDrop mémorise donc les dossiers qu'il utilise (`src/lib/known.js`). Avec cet accès, `fetch('file:///dossier/')` renvoie en plus la page d'index de Chrome, que `src/lib/folders.js` analyse.
- Une extension ne peut ni supprimer ni renommer un dossier : un tri complet des fichiers existants (aplatir puis reclasser) laisserait des dossiers vides. Il a été abandonné.
- `onDeterminingFilename` n'attend que **15 s** (mesuré sur Chrome 159), puis Chrome garde le nom d'origine.
- Pour une source `file://`, Chrome ignore le nom et le dossier demandés : la copie passe donc par une URL `blob:`.
- Chrome refuse d'écrire des raccourcis (`.lnk`, `.url`) : un dossier « 0. Récent » demanderait un programme compagnon.
- `suggest()` ne sait pas ouvrir « Enregistrer sous ».

## Fonctionnement

1. Interception du téléchargement, ouverture de la mini-page et appel au LLM.
2. Proposition reçue : compte à rebours jusqu'à la limite de Chrome, sans pause ; il applique ce que l'utilisateur a saisi. S'il reste moins de 5 s, ou si le fichier est déjà enregistré, il dure 15 s.
3. Décision avant 14 s : Chrome enregistre directement au bon endroit.
4. Décision plus tardive, « Enregistrer sous… » ou lecture du contenu : le fichier arrive dans Téléchargements, puis TidyDrop relit le fichier local, l'enregistre à destination et supprime l'original une fois la copie terminée et sa taille vérifiée.

En cas d'erreur (clé, réseau, LLM), le fichier reste toujours dans Téléchargements.

## Étapes

- [x] Socle git et plan
- [x] `feat/classement-llm` : réglages, chemins sûrs, Claude et OpenAI
- [x] `feat/interception` : service worker, déplacement
- [x] `feat/interface` : fenêtre de validation, options, menu
- [x] `test/navigateur` : tests dans un vrai Chrome
- [x] Documentation
- [x] Préparation du Chrome Web Store, version anglaise

## Pistes ensuite

- Programme compagnon pour ranger hors de Téléchargements
- Annuler un rangement depuis l'historique
- Règles sans LLM (« les factures EDF vont toujours ici »)
