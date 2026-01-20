# AGENTS.md - Coding Agent Guidelines

## Project Overview

WhatsApp Chat Export Viewer - A React/TypeScript web application for viewing exported WhatsApp chat archives. Features a Vite-powered frontend with an optional Express.js backend for handling large file uploads (500MB+).

## Tech Stack

- **Frontend**: React 19, TypeScript 5.9, Vite 7
- **Styling**: Tailwind CSS v4 (via @tailwindcss/vite plugin)
- **Backend**: Express.js 5 (Node.js, ES modules)
- **Build**: Vite with @vitejs/plugin-react
- **Linting**: ESLint 9 with typescript-eslint, react-hooks, react-refresh plugins
- **Package Manager**: npm
- **Module System**: ES Modules (`"type": "module"` in package.json)

## Development Commands

```bash
# Start frontend dev server (port 5173)
npm run dev

# Start backend server (port 3001) - needed for large files
npm run server

# Start both frontend and backend concurrently
npm run start

# Type-check and build for production
npm run build

# Run ESLint
npm run lint

# Preview production build
npm run preview
```

### Testing

No test framework is currently configured. When adding tests, consider Vitest for consistency with the Vite ecosystem.

## Project Structure

```
src/
├── main.tsx              # App entry point
├── App.tsx               # Root component, state management
├── index.css             # Global styles, Tailwind imports, CSS variables
├── App.css               # (unused)
├── components/
│   ├── ChatViewer.tsx    # Main chat display with search/calendar
│   ├── ChatListPanel.tsx # Sidebar with chat list
│   ├── MessageBubble.tsx # Individual message rendering
│   ├── UploadModal.tsx   # File upload dialog
│   ├── CalendarPicker.tsx# Date navigation
│   ├── Dropzone.tsx      # Drag-and-drop zone
│   └── EmptyState.tsx    # No-chat-selected state
├── utils/
│   ├── whatsappParser.ts # Chat parsing logic, media handling
│   ├── chatStore.ts      # IndexedDB persistence
│   └── backendApi.ts     # Backend API client
server.js                 # Express backend for large file processing
```

## Code Style Guidelines

### TypeScript

- **Strict mode enabled** - all strict checks active in tsconfig
- Use `type` keyword for type-only imports (verbatimModuleSyntax enabled):
  ```typescript
  import type { ParsedChat } from '../utils/whatsappParser';
  import { parseWhatsAppExport } from '../utils/whatsappParser';
  ```
- Define interfaces at the top of files or export from utility modules
- Prefer `interface` over `type` for object shapes
- Use explicit return types for exported functions
- Avoid `any` - use proper types or `unknown` when necessary

### React Components

- **Functional components only** - no class components
- Use hooks: `useState`, `useEffect`, `useCallback`, `useMemo`, `useRef`
- Wrap callbacks in `useCallback` when passed as props
- Wrap expensive computations in `useMemo`
- Define prop interfaces above component:
  ```typescript
  interface ComponentProps {
    value: string;
    onChange: (value: string) => void;
  }

  export default function Component({ value, onChange }: ComponentProps) {
    // ...
  }
  ```
- Use default exports for components, named exports for utilities

### Imports Organization

Order imports as follows (with blank lines between groups):
1. React and React hooks
2. Third-party libraries
3. Local components (relative paths)
4. Local utilities (relative paths)
5. Types (using `import type`)

```typescript
import { useState, useEffect, useCallback } from 'react';

import JSZip from 'jszip';

import ChatViewer from './components/ChatViewer';
import { parseWhatsAppExport } from './utils/whatsappParser';
import type { ParsedChat } from './utils/whatsappParser';
```

### Naming Conventions

- **Components**: PascalCase (`ChatViewer`, `MessageBubble`)
- **Files**: Match export name (`ChatViewer.tsx`, `chatStore.ts`)
- **Functions/variables**: camelCase (`handleFile`, `selectedChatId`)
- **Interfaces/Types**: PascalCase (`ParsedChat`, `StoredChat`)
- **Constants**: SCREAMING_SNAKE_CASE for true constants (`BACKEND_URL`, `DB_NAME`)
- **Event handlers**: prefix with `handle` (`handleClick`, `handleDrop`)
- **Boolean state**: use `is`/`has`/`show` prefix (`isLoading`, `hasChats`, `showSearch`)

### Formatting

- Use semicolons at end of statements
- Use single quotes for strings
- 2-space indentation
- Template literals for string interpolation
- Trailing commas in multiline arrays/objects

### Error Handling

- Use try/catch for async operations
- Log errors with `console.error()` for debugging
- Display user-friendly error messages in UI
- Clean up resources (URLs, handles) in finally blocks or useEffect cleanup

```typescript
try {
  const data = await parseWhatsAppExport(file);
  onSuccess(data);
} catch (err) {
  console.error('File parsing error:', err);
  setError(err instanceof Error ? err.message : 'Failed to parse file');
} finally {
  setIsLoading(false);
}
```

### Styling (Tailwind CSS)

- Use Tailwind utility classes directly in JSX
- WhatsApp dark theme colors defined as CSS variables in `index.css`
- Common colors:
  - Background: `bg-[#0b141a]`, `bg-[#111b21]`, `bg-[#202c33]`
  - Text: `text-[#e9edef]` (primary), `text-[#8696a0]` (secondary)
  - Accent: `bg-[#00a884]`, `text-[#00a884]`
  - Borders: `border-[#222d34]`
- Use template literals for conditional classes:
  ```typescript
  className={`base-classes ${condition ? 'active-class' : 'inactive-class'}`}
  ```

## Common Patterns

### State Management
- Local state with `useState` for component-specific data
- Props drilling for shared state (no Redux/Context currently)
- IndexedDB for persistent storage (`chatStore.ts`)
- `sessionStorage` for session-scoped chat data

### Async Data Flow
- Parse files client-side for small files (<500MB)
- Use backend API for large files (server.js handles extraction)
- Clean up blob URLs with `URL.revokeObjectURL()` on unmount

### File Handling
- Support `.zip` and `.txt` file uploads
- Handle folder uploads via `webkitdirectory` attribute
- Extract media from zip archives (limit 200 files client-side)

## Important Notes

- Backend server is optional - only needed for files >500MB
- All data processing happens locally - no external API calls
- Media files are loaded lazily to improve performance
- The app auto-detects the chat exporter based on message frequency
- Use `// @ts-ignore` sparingly and only for known browser API gaps (e.g., `webkitdirectory`)
