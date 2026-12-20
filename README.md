# TidyDrop

*English · [Français](README.fr.md)*

Chrome extension that sorts and renames your downloads with Claude or OpenAI.

For each download, TidyDrop looks at the folders where it has already placed files and suggests the most relevant one, with a new name. If none fits, it suggests creating one and labels it "New folder". The suggestion appears in the popup under the extension icon. With no action, it is applied about 15 s after the download starts, because Chrome does not wait any longer. You can also:

- **edit** the folder or the name, or remove the folder with the ✕: the file then stays in Downloads, renamed. The countdown keeps running and applies what you typed;
- **decline**: the file goes to Downloads with its original name;
- **save as…**: the usual dialog opens, for any folder on your computer.

Chrome closes the popup as soon as you click elsewhere. That does not count as declining: the suggestion, with your edits, is applied when the countdown ends. Until then, the icon shows the number of pending files and a click reopens the suggestion. If Chrome can't open the popup, a small window replaces it.

## Language

The extension follows Chrome's language: French if Chrome is in French, English otherwise. The default rules, and therefore the suggested folders and names, use the same language.

## Names

When a name includes a date, it goes first as YYYYMMDD, for example "20261219 Electricity bill" (YYYYMM or YYYY if the day or month is missing). Created folders never contain a date.

## Popup

With no download in progress, clicking the TidyDrop icon shows the last 3 downloads, grouped by folder: the folder once (nothing at the root of Downloads, the full path elsewhere), then its files. At the top, the state ("Sorting on" or "Paused") with the ⏸ and ⚙ (options) icons; the Downloads link sits next to the list.

## Remembered folders

TidyDrop remembers each folder where it places a file and suggests it again when it fits. It forgets it when Chrome reports that the files it placed there no longer exist, for example if you deleted the folder. With access to file URLs, it also sees the folders you created yourself in Downloads.

## Installation

From the Chrome Web Store, or for development:

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick this folder.

Then, in the options page that opens by itself, enter your API key ([Claude](https://platform.claude.com/settings/keys) or [OpenAI](https://platform.openai.com/api-keys)), pick a model from your account's list, tick the consent box under "Data sent", then **Save**.

Optional: "Allow access to file URLs", on the extension's page, lets TidyDrop see all your folders, read file content and sort a file accepted after 15 s or "Saved as…". Without it, those files stay in Downloads. Also turn off "Ask where to save each file before downloading" in Chrome settings, otherwise you will be asked twice and TidyDrop may not find your folders.

## What is sent to the LLM

File name, type, size, address without its parameters, and the names of remembered folders or folders in Downloads (3 levels, 400 at most; never the names of other files). File **content** is only sent if you turn on the option, for PDFs, images and text files up to 5 MB.

Nothing is sent before you tick the consent box in the options, nor for excluded sites and extensions, while paused or in incognito windows. Nothing is sent to the TidyDrop developer. The API key is stored unencrypted in the Chrome profile. Details in the [privacy policy](PRIVACY.md).

## Limits

- Automatic sorting stays inside Downloads and its subfolders: that's a Chrome rule.
- Chrome only waits 15 s for a name. If the suggestion comes too late, or if TidyDrop reads the content, the file first lands in Downloads, then TidyDrop moves it after 15 s.
- "Save as…" opens once the download is finished, which shows on large files.
- If another extension starts a download with a forced name, Chrome may ignore that name while TidyDrop is installed.

## Development

Plain JavaScript, no dependencies, no build step. Interface texts live in `_locales/en` and `_locales/fr`. How it works: [docs/PLAN.md](docs/PLAN.md).

```
python tests/run.py                          # real headless Chrome (in French), fake LLM
HEADED=1 ONLY=dialogue python tests/run.py   # real popup and real "Save as" dialog (Windows)
```

Publishing on the Chrome Web Store: texts, permission justifications and steps in [store/FICHE.md](store/FICHE.md) (in French).

```
python tools/store-images.py                 # store screenshots and tiles in English (store/images/en), fake site and fake LLM
LANG_STORE=fr python tools/store-images.py   # the same in French (store/images/fr)
python tools/package.py                      # dist/tidydrop-<version>.zip, to upload to the store
```

`main` always stays installable. Each change goes through a `feat/…` or `fix/…` branch.
