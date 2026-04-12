# WhatsApp Chat Export Viewer

A privacy-first web app for viewing your exported WhatsApp chats. All processing happens locally in your browser - no data is ever uploaded to any server.

![WhatsApp Chat Viewer](https://img.shields.io/badge/React-19-blue) ![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue) ![Vite](https://img.shields.io/badge/Vite-7-purple)

## 🚀 Try It Now

[**Open WhatsApp Chat Export Viewer**](https://whatsappexport.app/) - Live demo hosted and ready to use!

## Features

- **100% Client-Side** - No backend server needed. Your data never leaves your device.
- **Large File Support** - Handles exports up to 5GB using streaming zip processing.
- **Persistent Storage** - Chats are saved locally and persist after browser refresh.
- **Fast Loading** - Shows newest messages instantly while importing continues in the background.
- **Media Support** - View images, videos, and audio from your chat exports.
- **Search** - Full-text search across all messages.
- **Dark/Light Theme** - Matches WhatsApp's native look.
- **Multi-Chat Support** - Import and switch between multiple chat exports.

## How It Works

1. **Export your chat** from WhatsApp (Settings > Chats > Export Chat)
2. **Upload the .zip file** to this viewer
3. **Browse your messages** with full media support

### Technical Architecture

The app uses modern browser APIs for optimal performance:

- **[Origin Private File System (OPFS)](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system)** - Stores the zip file and extracted chat text persistently
- **[IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)** - Stores parsed messages with indexes for fast date-based queries
- **[Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API)** - Background parsing keeps the UI responsive
- **[@zip.js/zip.js](https://github.com/nicksarafa/lz-string-zip.js)** - Streaming zip extraction without loading entire file into memory
- **[react-virtuoso](https://virtuoso.dev/)** - Virtualized list rendering for smooth scrolling through millions of messages

```
Upload .zip
    ↓
Save to OPFS (persistent)
    ↓
Extract _chat.txt
    ↓
Tail-parse for instant view ← You see latest messages immediately
    ↓
Background worker parses full history
    ↓
Messages saved to IndexedDB
    ↓
Media extracted on-demand with LRU cache
```

## Getting Started

### Prerequisites

- Node.js 18+
- npm 9+

### Installation

```bash
# Clone the repository
git clone https://github.com/anomalyco/whatsapp_chat_export_viewer.git
cd whatsapp_chat_export_viewer

# Install dependencies
npm install

# Start development server
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

### Build for Production

```bash
npm run build
npm run preview
```

## Browser Compatibility

| Browser | Status | Notes |
|---------|--------|-------|
| Chrome 102+ | Fully supported | Best performance with OPFS |
| Edge 102+ | Fully supported | |
| Firefox 111+ | Fully supported | |
| Safari 15.2+ | Partial | OPFS support limited, falls back to IndexedDB |

## Privacy

**Your data stays on your device.** This app:

- Runs entirely in your browser
- Never uploads your chats or media to any server
- Stores data only in your browser's local storage (OPFS + IndexedDB)
- Can be run offline after initial load

To clear all stored data, click the **Logout** button in the sidebar or clear your browser's site data.

## Development

### Project Structure

```
src/
├── App.tsx                 # Root component, state management
├── main.tsx                # Entry point
├── components/
│   ├── ChatViewer.tsx      # Virtualized message list with search
│   ├── ChatListPanel.tsx   # Sidebar with chat list
│   ├── UploadModal.tsx     # File upload with storage status
│   ├── CalendarPicker.tsx  # Date navigation
│   └── ...
├── lib/import/
│   ├── importer.ts         # Main import orchestration
│   ├── parser.ts           # WhatsApp text format parser
│   ├── storage.ts          # OPFS storage abstraction
│   ├── db.ts               # IndexedDB schema and queries
│   ├── mediaLoader.ts      # On-demand media with LRU cache
│   ├── importWorker.ts     # Background parsing worker
│   └── hooks.ts            # React hooks for data access
└── context/
    └── ThemeContext.tsx    # Dark/light theme provider
```

### Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Type-check and build for production |
| `npm run preview` | Preview production build |
| `npm run lint` | Run ESLint |

### Tech Stack

- **Frontend**: React 19, TypeScript 5.9
- **Build**: Vite 7
- **Styling**: Tailwind CSS v4
- **Storage**: OPFS, IndexedDB
- **Zip Processing**: @zip.js/zip.js
- **Virtualization**: react-virtuoso

## Exporting Chats from WhatsApp

### Android

1. Open the chat you want to export
2. Tap the three dots menu (⋮) > **More** > **Export chat**
3. Choose **Include media** for photos/videos
4. Save or share the .zip file

### iOS

1. Open the chat you want to export
2. Tap the contact/group name at the top
3. Scroll down and tap **Export Chat**
4. Choose **Attach Media** for photos/videos
5. Save the .zip file to Files

## License

MIT License - see [LICENSE](LICENSE) for details.

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.
