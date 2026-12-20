# Publication sur le Chrome Web Store

Tout ce qu'il faut coller dans le [tableau de bord développeur](https://chrome.google.com/webstore/devconsole), onglet par onglet. Les images sont dans [`images/`](images/) et se régénèrent avec `python tools/store-images.py`.

## Ce qu'il reste à faire (compte et paiement)

1. Créer le compte développeur avec un compte Google : frais uniques de **5 $**. L'adresse e-mail de contact ne peut plus être changée ensuite.
2. Activer la validation en deux étapes sur ce compte Google (exigée pour publier).
3. Déclarer le statut **non-commerçant** (particulier, extension gratuite, règle européenne DSA).
4. `python tools/package.py`, puis **Ajouter un élément** et envoyer `dist/tidydrop-<version>.zip`.
5. Remplir les onglets ci-dessous, puis **Envoyer pour examen**.

## Fiche Play Store → Fiche de l'extension

**Nom** : TidyDrop (repris du manifest)

**Résumé** (132 caractères max, repris du manifest) :
> Range et renomme vos téléchargements avec Claude ou OpenAI, sous votre contrôle.

**Catégorie** : Productivité › Outils · **Langue** : français

**Description** :

```
TidyDrop range vos téléchargements au fil de l'eau. À chaque fichier, il propose un dossier et un nom clair, que vous validez, corrigez ou refusez.

COMMENT ÇA MARCHE
• Un fichier arrive : la proposition s'affiche sous l'icône de l'extension, par exemple « Factures / 20261212 Facture électricité.pdf ».
• Sans réaction, elle s'applique au bout de 10 secondes. Corrigez le dossier ou le nom, et le compte à rebours s'arrête.
• « Refuser » garde le fichier tel quel dans Téléchargements. « Enregistrer sous… » ouvre la boîte de dialogue habituelle.
• TidyDrop se souvient des dossiers déjà utilisés et les propose en priorité, au lieu d'en créer de nouveaux.
• Les dates sont placées en tête du nom (AAAAMMJJ) pour que vos fichiers se trient tout seuls.
• Un clic sur l'icône montre les trois derniers fichiers, regroupés par dossier. Un bouton met le rangement en pause.

CE QU'IL VOUS FAUT
Une clé API Claude (Anthropic) ou OpenAI. Elle est facturée par le fournisseur selon votre usage ; un modèle économique comme Claude Haiku suffit largement. TidyDrop lui-même est gratuit.

VOS DONNÉES
• Rien n'est envoyé à l'auteur de TidyDrop : pas de serveur, pas de statistiques, pas de publicité.
• Pour chaque téléchargement, seuls le nom du fichier, son type, sa taille, son adresse sans paramètres et les noms de vos dossiers partent chez le fournisseur choisi, et seulement après votre accord dans les options.
• Le contenu des fichiers n'est envoyé que si vous activez l'option.
• Rien n'est envoyé en navigation privée, en pause, ni pour les sites que vous excluez.

OPTION
« Autoriser l'accès aux URL de fichier » (page de l'extension) permet à TidyDrop de voir tous vos dossiers de Téléchargements et de lire le contenu des fichiers si vous le souhaitez. Sans cet accès, tout fonctionne avec les dossiers déjà utilisés.

TidyDrop n'est ni affilié à Anthropic ni à OpenAI. Code source : https://github.com/tom-fougere/TidyDrop
```

**Icône** : reprise du paquet (`src/icons/128.png`, dessin de 96 px avec marge).

**Captures d'écran** (1280×800, dans cet ordre) :
1. `capture-1-proposition.png`
2. `capture-2-dossier-existant.png`
3. `capture-3-derniers-fichiers.png`
4. `capture-4-donnees.png`

**Petite vignette promotionnelle** (440×280) : `vignette-440x280.png`
**Vignette promotionnelle en haut de page** (1400×560, facultative) : `vignette-1400x560.png`

**Site officiel** : https://github.com/tom-fougere/TidyDrop
**URL d'assistance** : https://github.com/tom-fougere/TidyDrop/issues

## Confidentialité

**Objectif unique** :
> Ranger et renommer les fichiers téléchargés : pour chaque téléchargement, TidyDrop propose un dossier et un nom, que l'utilisateur valide, corrige ou refuse.

**Justification des autorisations** :

| Autorisation | Texte à coller |
|---|---|
| `downloads` | Cœur de l'extension : proposer un nom et un sous-dossier au moment du téléchargement (onDeterminingFilename), déplacer un fichier validé plus tard et afficher les derniers téléchargements. |
| `storage` | Enregistrer localement les réglages, la clé API de l'utilisateur, les dossiers déjà utilisés et l'historique des 30 derniers rangements. |
| `notifications` | Prévenir l'utilisateur quand un fichier n'a pas pu être déplacé ou renommé. |
| `offscreen` | Document invisible pour copier un fichier téléchargé (blob) avant de le déplacer, et suivre le thème clair ou sombre pour adapter l'icône, ce qu'un service worker ne peut pas faire. |
| Autorisations d'hôte `api.anthropic.com`, `api.openai.com` | Appeler l'API du fournisseur choisi par l'utilisateur, avec sa propre clé, pour obtenir la proposition de dossier et de nom. |
| Autorisation d'hôte `file:///*` | Fonction facultative, active seulement si l'utilisateur coche « Autoriser l'accès aux URL de fichier » : lister les sous-dossiers de Téléchargements pour les proposer, lire le contenu d'un fichier quand l'utilisateur a activé cette option, et déplacer un fichier déjà enregistré. Aucun autre accès au disque. |

**Code distant** : Non, je n'utilise pas de code distant. (Tout le JavaScript est dans le paquet ; les API appelées renvoient du JSON, jamais du code.)

**Utilisation des données**, cases à cocher :
- ☑ Historique Web : l'adresse du fichier téléchargé, sans paramètres, est envoyée au fournisseur choisi.
- ☑ Informations d'authentification : la clé API de l'utilisateur, stockée localement et envoyée uniquement au fournisseur.
- ☑ Autres données utilisateur : noms de fichiers et de dossiers, et contenu des fichiers si l'option est activée.
- Tout le reste : non coché.

Puis cocher les trois certifications (pas de vente à des tiers, pas d'usage sans rapport avec l'objectif unique, pas d'usage pour évaluer la solvabilité).

**URL des règles de confidentialité** : https://github.com/tom-fougere/TidyDrop/blob/main/PRIVACY.md

## Distribution

- **Paiements** : gratuit.
- **Visibilité** : *Public*, ou *Non répertorié* pour ne la partager que par lien (même examen).
- **Pays** : tous.

## Instructions de test (pour l'examinateur)

```
TidyDrop needs an Anthropic (Claude) or OpenAI API key, entered in the options page that opens after installation, plus ticking the consent box under "Données envoyées". Then download any file (for example a PDF): a suggestion card appears under the toolbar icon with a folder and a new name; it is applied after 10 seconds unless you edit, refuse or use "Enregistrer sous…". Without a key the badge shows "!" and downloads are left untouched. No account or server on our side.
```

Facultatif et payant : fournir dans ce champ une clé API à budget plafonné pour que l'examinateur n'ait pas à utiliser la sienne.
