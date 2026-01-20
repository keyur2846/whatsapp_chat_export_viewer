# WhatsApp Export Parsing Logic (Simple Guide)

This document explains, in plain language, how this app turns a WhatsApp export into something the UI can render.

The main code is in `src/utils/whatsappParser.ts`.

## What the parser outputs

All parsing paths return a `ParsedChat` object:

- `messages`: list of `Message` items
  - `date`: JavaScript `Date`
  - `author`: sender name, or `null` for system messages
  - `message`: the text content
  - `isSystem`: `true` when `author === null`
  - optional media fields: `mediaFilename`, `mediaType`, `mediaUrl`
- `participants`: unique list of authors found in the messages
- `chatName`: name shown in the UI
- `dateRange`: start/end date (first + last message)
- media lookup (depends on input type):
  - `mediaFiles: Map<string, string>` (filename -> blob URL) for small `.zip` parsing in the browser
  - `mediaFileHandles: Map<string, File>` (filename -> File handle) for folder uploads
  - `sessionId?: string` when parsing is done via the backend

## Inputs the app supports

1) Single file upload via UI

- `.txt` export
- `.zip` export (chat text + media)

2) Folder upload (`webkitdirectory`)

- a folder containing a `.txt` chat file plus media files

## The big decision: backend vs browser

Entry point: `parseWhatsAppExport(file)`.

- If the input is a `.zip` and larger than 500MB:
  - the app uses the backend server to extract files (`parseWithBackend`)
  - this avoids the browser running out of memory
- Otherwise:
  - parsing happens fully in the browser (JSZip + text parsing)

Folder uploads always parse in the browser (`parseWhatsAppFolder`).

## The core idea: parse chat text into structured messages

Regardless of which path is used, the heart of parsing is:

```ts
parseString(chatText)
```

This comes from the `whatsapp-chat-parser` library. Conceptually, it:

- reads the exported WhatsApp text file
- splits it into individual messages
- returns objects like:
  - `date`
  - `author` (or `null`)
  - `message` (the text)

Then this app maps those objects into its own `Message` type and adds media linking.

## Path A: parsing a plain `.txt`

When the user uploads a `.txt`:

1) read the whole file into a string: `chatText = await file.text()`
2) run `parseString(chatText)`
3) build `messages`, `participants`, and `dateRange`

There is no media extraction in this path.

## Path B: parsing a small `.zip` in the browser

When the user uploads a `.zip` (and it is not huge):

1) load the zip in memory:

- `const zip = await JSZip.loadAsync(arrayBuffer)`

2) find the chat `.txt` inside the zip

- picks the first `.txt` that is not under `__MACOSX`

3) read the chat `.txt` to get `chatText`

4) find media files inside the zip and extract a limited number

- determines media by extension (`jpg`, `mp4`, `pdf`, etc.)
- extracts up to `MAX_MEDIA_FILES = 200`
- stores each extracted file as a blob URL:
  - `mediaFiles.set(basename, URL.createObjectURL(blob))`

5) run `parseString(chatText)`
6) for each parsed message, try to link it to a media file (details below)

Why the 200 file limit exists: extracting everything in a big zip can freeze or crash the browser.

## Path C: parsing a folder upload

When the user uploads a folder:

1) find the `.txt` file in the folder (ignoring `__MACOSX`)
2) read it into `chatText`
3) index media files by name:

- for each file in the folder, if its extension looks like media, store it:
  - `mediaFileHandles.set(file.name, file)`

4) run `parseString(chatText)`
5) link messages to media filenames

Note: in this path, the actual media bytes are not loaded up front. The UI loads a media file lazily (only when needed).

## Path D: parsing a large `.zip` via backend

If a `.zip` is larger than 500MB, `parseWhatsAppExport` uses `parseWithBackend`.

1) upload the zip to the backend (`uploadToBackend`)
2) backend extracts the zip and returns:

- `chatText` (or indicates it is too large and must be fetched separately)
- list of media filenames
- a `sessionId`

3) run `parseString(chatText)` in the browser
4) for each message, build `mediaUrl` as an HTTP URL:

- `getMediaUrl(sessionId, filename)`

This means the UI loads media by requesting `http://localhost:3001/api/media/<sessionId>/<filename>`.

## How media is linked to messages

After `parseString` returns basic messages, the app tries to detect whether a message references an attachment.

### Step 1: find the filename mentioned in the message

Function: `findMediaFilename(messageText, availableFiles)`.

It tries two strategies:

1) Simple check:

- if the message text contains an exact filename from `availableFiles`, use it

2) Pattern check (regex):

- looks for common WhatsApp attachment naming patterns, such as:
  - `IMG-...WA....jpg`
  - `VID-...WA....mp4`
  - `PTT-...WA....opus`
  - etc.

If a match is found and that file exists in `availableFiles`, it is considered the attachment for that message.

### Step 2: decide the media type

Function: `getMediaType(filename)`.

- reads the file extension
- maps it to one of: `image`, `video`, `audio`, `document`

### Step 3: attach a URL (or handle)

- Browser zip path: `mediaUrl` is a blob URL (created from extracted blobs)
- Folder path: the UI loads blob URLs later using `mediaFileHandles`
- Backend path: `mediaUrl` is an HTTP URL using `sessionId`

## How system messages are handled

System messages are detected by:

- `isSystem = msg.author === null`

System messages are still included in `messages`, but the UI renders them differently.

## Known limitations (current behavior)

- Most timestamp/locale parsing is delegated to `whatsapp-chat-parser`. If that library cannot recognize a format, the app does not yet have a fallback parser.
- Browser zip parsing only extracts up to 200 media files.
- Media linking is filename-based, so unusual export formats (or changed WhatsApp wording) can prevent media from being attached to messages.

## Quick pointers to the exact code

- Main entry:
  - `src/utils/whatsappParser.ts` (`parseWhatsAppExport`)
- Folder entry:
  - `src/utils/whatsappParser.ts` (`parseWhatsAppFolder`)
- Media detection helpers:
  - `src/utils/whatsappParser.ts` (`findMediaFilename`, `getMediaType`)
- Backend upload + media URL format:
  - `src/utils/backendApi.ts` (`uploadToBackend`, `getMediaUrl`)
