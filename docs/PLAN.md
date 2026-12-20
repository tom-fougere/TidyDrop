# TidyDrop: plan

*English · [Français](PLAN.fr.md)*

## Need

Instead of dumping everything into Downloads, TidyDrop asks an LLM (Claude or OpenAI) for a suitable folder and file name, then shows them to the user. With no action, the suggestion is applied about 15 s after the download starts.

## Decisions

| Topic | Choice | Source |
|---|---|---|
| Location | Subfolders of Downloads | User |
| Data sent | Metadata; content optional, off by default | User |
| Display | Extension popup; small window if Chrome can't open it | User |
| Decline | Downloads, original name | User |
| "Save as…" | Available from the start, next to "Decline" | User |
| Name | TidyDrop | User |
| Sorting | Most relevant folder already used by TidyDrop (or read from disk if access is allowed); otherwise a new folder, labeled as such | User |
| Installation | Nothing to do but install the extension; no sorting of existing files | User |
| Language | Chrome's: French if Chrome is in French, English otherwise (interface and default rules) | User |
| Naming | Readable, editable rules, one for files and one for new folders | Default, to confirm |
| Scope | All files, with exclusions and pause | Default, to confirm |
| Distribution | Chrome Web Store (listing in `store/FICHE.md`); data sent to the provider only after explicit consent | User |

## Chrome constraints

- An extension can only write automatically under Downloads.
- No API lists folders, and an extension can't turn on access to file URLs by itself. TidyDrop therefore remembers the folders it uses (`src/lib/known.js`). With that access, `fetch('file:///folder/')` also returns Chrome's index page, which `src/lib/folders.js` parses.
- An extension can neither delete nor rename a folder: a full re-sort of existing files (flatten, then re-sort) would leave empty folders. It was dropped.
- `onDeterminingFilename` only waits **15 s** (measured on Chrome 159), then Chrome keeps the original name.
- For a `file://` source, Chrome ignores the requested name and folder: the copy therefore goes through a `blob:` URL.
- Chrome refuses to write shortcuts (`.lnk`, `.url`): a "0. Recent" folder would need a companion program.
- `suggest()` can't open "Save as".

## How it works

1. Intercept the download, open the popup and call the LLM.
2. Suggestion received: countdown up to Chrome's limit, with no pause; it applies what the user typed. If less than 5 s remain, or if the file is already saved, it lasts 15 s.
3. Decision before 14 s: Chrome saves directly in the right place.
4. Later decision, "Save as…" or content reading: the file lands in Downloads, then TidyDrop reads the local file, saves it at the destination and deletes the original once the copy is finished and its size checked.

On any error (key, network, LLM), the file always stays in Downloads.

## Steps

- [x] Git base and plan
- [x] `feat/classement-llm`: settings, safe paths, Claude and OpenAI
- [x] `feat/interception`: service worker, moving files
- [x] `feat/interface`: review popup, options, menu
- [x] `test/navigateur`: tests in a real Chrome
- [x] Documentation
- [x] Chrome Web Store preparation, English version

## Next ideas

- Companion program to sort outside Downloads
- Undo a sort from the history
- Rules without an LLM ("EDF invoices always go here")
