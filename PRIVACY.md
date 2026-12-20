# TidyDrop privacy policy

*English · [Français](PRIVACY.fr.md)*

Last updated: December 20, 2026.

TidyDrop is a Chrome extension that suggests a folder and a name for each downloaded file, using a language model (Anthropic's Claude or OpenAI) called with **your own API key**.

## What the TidyDrop developer receives

Nothing. TidyDrop has no server, no usage analytics, no ads and no trackers. The developer receives no data, no key and no file names.

## What is sent to the provider you choose

Only after you enter your API key and tick the consent box in the options, and for each download, TidyDrop sends directly from your browser to Anthropic (`api.anthropic.com`) or OpenAI (`api.openai.com`), as you choose:

- the file name, type and size;
- the download address, without its parameters (nothing after "?" or "#"), and the site name;
- the names of the folders in your Downloads folder: those where TidyDrop already placed files and, if you allowed access to file URLs, the other subfolders (3 levels, 400 at most). Never the names of your other files;
- your naming and sorting rules;
- **the file content**, only if you turn on "Send the content to the provider", for the selected types (PDF, images, text) and up to 5 MB.

Nothing is sent in incognito windows, while sorting is paused, or for the sites and file extensions you exclude.

The provider processes this data under its own terms, tied to your account: [Anthropic privacy policy](https://www.anthropic.com/legal/privacy), [OpenAI privacy policy](https://openai.com/policies/privacy-policy). OpenAI requests are sent with `store: false`.

## What stays on your computer

In the extension's local storage, in your Chrome profile:

- your settings, including **the API key, stored unencrypted**. It is only ever sent to the chosen provider;
- the folders where TidyDrop placed files, with a few download IDs to know whether they still exist;
- the history of the last 30 sorted files (original name and new path).

Everything is deleted when you uninstall the extension.

## Permissions

| Permission | Why |
|---|---|
| `downloads` | Suggest a name and a folder when a download starts, then move the file. |
| `storage` | Keep your settings, remembered folders and history. |
| `notifications` | Tell you when a file couldn't be sorted. |
| `offscreen` | Copy a downloaded file and match the icon to the light or dark theme. |
| `https://api.anthropic.com/*`, `https://api.openai.com/*` | Call the provider you chose. |
| `file:///*` | Optional, only active if you tick "Allow access to file URLs": see the folders in Downloads, read a file's content if you asked for it, and move a file already saved. |

TidyDrop does not read your tabs, your browsing history or page content.

## Your choices

At any time you can pause sorting, withdraw your consent or remove your key in the options, exclude sites, or uninstall the extension.

## Contact

Questions or reports: [open an issue on GitHub](https://github.com/tom-fougere/TidyDrop/issues).
