# Politique de confidentialité de TidyDrop

Dernière mise à jour : 20 décembre 2026. *(English version below.)*

TidyDrop est une extension Chrome qui propose un dossier et un nom pour chaque fichier téléchargé, à l'aide d'un modèle de langage (Claude d'Anthropic ou OpenAI) appelé avec **votre propre clé API**.

## Ce que l'auteur de TidyDrop reçoit

Rien. TidyDrop n'a ni serveur, ni statistiques d'usage, ni publicité, ni traceur. L'auteur ne reçoit aucune donnée, aucune clé, aucun nom de fichier.

## Ce qui est envoyé au fournisseur que vous choisissez

Seulement après avoir saisi votre clé API et coché l'accord dans les options, et pour chaque téléchargement, TidyDrop envoie directement depuis votre navigateur à Anthropic (`api.anthropic.com`) ou à OpenAI (`api.openai.com`), selon votre choix :

- le nom du fichier, son type et sa taille ;
- l'adresse du téléchargement, sans ses paramètres (rien après « ? » ni « # ») et le nom du site ;
- les noms des dossiers de votre dossier Téléchargements : ceux où TidyDrop a déjà rangé des fichiers et, si vous avez autorisé l'accès aux URL de fichier, les autres sous-dossiers (3 niveaux, 400 au plus). Jamais les noms de vos autres fichiers ;
- vos consignes de nommage et de rangement ;
- **le contenu du fichier**, uniquement si vous activez l'option « Envoyer le contenu au fournisseur », pour les types cochés (PDF, images, textes) et jusqu'à 5 Mo.

Rien n'est envoyé en navigation privée, quand le rangement est en pause, ni pour les sites et extensions de fichier que vous excluez.

Ces données sont traitées par le fournisseur selon ses propres conditions, liées à votre compte : [politique d'Anthropic](https://www.anthropic.com/legal/privacy), [politique d'OpenAI](https://openai.com/policies/privacy-policy). Les requêtes OpenAI sont envoyées avec `store: false`.

## Ce qui reste sur votre ordinateur

Dans le stockage local de l'extension, dans votre profil Chrome :

- vos réglages, dont **la clé API, enregistrée sans chiffrement**. Elle n'est envoyée qu'au fournisseur choisi ;
- les dossiers où TidyDrop a rangé des fichiers, avec quelques identifiants de téléchargement pour savoir s'ils existent encore ;
- l'historique des 30 derniers fichiers rangés (nom d'origine et nouveau chemin).

Tout est effacé quand vous désinstallez l'extension.

## Permissions

| Permission | Pourquoi |
|---|---|
| `downloads` | Proposer un nom et un dossier au moment du téléchargement, puis déplacer le fichier. |
| `storage` | Garder vos réglages, les dossiers mémorisés et l'historique. |
| `notifications` | Vous prévenir quand un fichier n'a pas pu être rangé. |
| `offscreen` | Copier un fichier téléchargé et adapter l'icône au thème clair ou sombre. |
| `https://api.anthropic.com/*`, `https://api.openai.com/*` | Appeler le fournisseur que vous avez choisi. |
| `file:///*` | Facultatif, actif seulement si vous cochez « Autoriser l'accès aux URL de fichier » : voir les dossiers de Téléchargements, lire le contenu d'un fichier si vous l'avez demandé, et déplacer un fichier déjà enregistré. |

TidyDrop ne lit pas vos onglets, votre historique de navigation ni le contenu des pages.

## Vos choix

Vous pouvez à tout moment mettre en pause le rangement, retirer votre accord ou votre clé dans les options, exclure des sites, ou désinstaller l'extension.

## Contact

Questions ou signalements : [ouvrez une issue sur GitHub](https://github.com/tom-fougere/TidyDrop/issues).

---

# TidyDrop privacy policy (English)

Last updated: December 20, 2026.

TidyDrop is a Chrome extension that suggests a folder and a name for each downloaded file, using a language model (Anthropic's Claude or OpenAI) called with **your own API key**.

**The developer receives nothing.** There is no TidyDrop server, no analytics, no ads, no tracking.

**Sent to the provider you choose**, only after you enter your API key and tick the consent box in the options, directly from your browser to `api.anthropic.com` or `api.openai.com`: the file name, type and size; the download URL without its query string or fragment, and the site name; the names of the folders in your Downloads folder (never the names of your other files); your naming rules; and the **file content** only if you enable that option (PDF, images, text, up to 5 MB). Nothing is sent in incognito windows, while paused, or for excluded sites and file extensions. The provider processes this data under its own terms ([Anthropic](https://www.anthropic.com/legal/privacy), [OpenAI](https://openai.com/policies/privacy-policy)).

**Stored locally** in your Chrome profile: your settings, including the API key (stored unencrypted, only ever sent to the chosen provider), the folders TidyDrop used, and the last 30 moves. Everything is removed when you uninstall the extension.

TidyDrop does not read your tabs, browsing history or page content. Contact: [GitHub issues](https://github.com/tom-fougere/TidyDrop/issues).
