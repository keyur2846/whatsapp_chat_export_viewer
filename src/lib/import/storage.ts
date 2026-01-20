/**
 * Storage abstraction layer for persisting zip files and extracted chat text.
 * 
 * Tiered strategy:
 * 1. OPFS (Origin Private File System) - best for large files, works offline
 * 2. IndexedDB chunked storage - fallback for browsers without OPFS
 * 
 * This module handles:
 * - Checking storage availability and quota
 * - Persisting uploaded zip files
 * - Storing extracted chat text
 * - Reading back stored files with random access (for reverse parsing)
 */

// Check if OPFS is available
export function isOPFSAvailable(): boolean {
  return 'storage' in navigator && 'getDirectory' in navigator.storage;
}

// Check storage quota and request persistence
export interface StorageStatus {
  available: boolean;
  persistent: boolean;
  quota: number;
  usage: number;
  remaining: number;
}

export async function checkStorageStatus(): Promise<StorageStatus> {
  const result: StorageStatus = {
    available: false,
    persistent: false,
    quota: 0,
    usage: 0,
    remaining: 0,
  };

  if (!navigator.storage) {
    return result;
  }

  try {
    // Check if storage is persistent
    result.persistent = await navigator.storage.persisted();
    
    // Get quota estimate
    const estimate = await navigator.storage.estimate();
    result.quota = estimate.quota ?? 0;
    result.usage = estimate.usage ?? 0;
    result.remaining = result.quota - result.usage;
    result.available = result.remaining > 0;
  } catch (e) {
    console.warn('Failed to check storage status:', e);
  }

  return result;
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) {
    return false;
  }
  
  try {
    return await navigator.storage.persist();
  } catch (e) {
    console.warn('Failed to request persistent storage:', e);
    return false;
  }
}

// Check if we have enough storage for a file of given size
export async function hasEnoughStorage(requiredBytes: number): Promise<{ ok: boolean; message: string }> {
  const status = await checkStorageStatus();
  
  if (!status.available) {
    return { ok: false, message: 'Storage API not available in this browser.' };
  }
  
  // We need space for: zip + extracted chat text (estimate 2x for safety)
  const neededBytes = requiredBytes * 2;
  
  if (status.remaining < neededBytes) {
    const neededMB = Math.ceil(neededBytes / 1024 / 1024);
    const availableMB = Math.floor(status.remaining / 1024 / 1024);
    return {
      ok: false,
      message: `Not enough storage. Need ~${neededMB} MB but only ${availableMB} MB available. Try clearing old chats or browser data.`,
    };
  }
  
  return { ok: true, message: '' };
}

/**
 * OPFS-based file storage
 */
async function getOPFSRoot(): Promise<FileSystemDirectoryHandle> {
  return await navigator.storage.getDirectory();
}

async function getOrCreateDirectory(
  parent: FileSystemDirectoryHandle,
  name: string
): Promise<FileSystemDirectoryHandle> {
  return await parent.getDirectoryHandle(name, { create: true });
}

export async function getChatDirectory(chatId: string): Promise<FileSystemDirectoryHandle> {
  const root = await getOPFSRoot();
  const chatsDir = await getOrCreateDirectory(root, 'chats');
  return await getOrCreateDirectory(chatsDir, chatId);
}

/**
 * Store a file (zip or extracted text) in OPFS
 */
export async function storeFileOPFS(
  chatId: string,
  filename: string,
  data: Blob | File,
  onProgress?: (percent: number) => void
): Promise<void> {
  const chatDir = await getChatDirectory(chatId);
  const fileHandle = await chatDir.getFileHandle(filename, { create: true });
  
  // Use createWritable for streaming writes
  const writable = await fileHandle.createWritable();
  
  const totalSize = data.size;
  let written = 0;
  
  // Write in chunks for progress reporting
  const CHUNK_SIZE = 4 * 1024 * 1024; // 4MB chunks
  
  for (let offset = 0; offset < totalSize; offset += CHUNK_SIZE) {
    const chunk = data.slice(offset, Math.min(offset + CHUNK_SIZE, totalSize));
    await writable.write(chunk);
    written += chunk.size;
    
    if (onProgress) {
      onProgress(Math.round((written / totalSize) * 100));
    }
  }
  
  await writable.close();
}

/**
 * Get a file from OPFS as a File object (for random access reading)
 */
export async function getFileOPFS(chatId: string, filename: string): Promise<File | null> {
  try {
    const chatDir = await getChatDirectory(chatId);
    const fileHandle = await chatDir.getFileHandle(filename);
    return await fileHandle.getFile();
  } catch {
    // File doesn't exist
    return null;
  }
}

/**
 * Check if a file exists in OPFS
 */
export async function fileExistsOPFS(chatId: string, filename: string): Promise<boolean> {
  try {
    const chatDir = await getChatDirectory(chatId);
    await chatDir.getFileHandle(filename);
    return true;
  } catch {
    return false;
  }
}

/**
 * Delete a chat's entire directory from OPFS
 */
export async function deleteChatStorageOPFS(chatId: string): Promise<void> {
  try {
    const root = await getOPFSRoot();
    const chatsDir = await getOrCreateDirectory(root, 'chats');
    await chatsDir.removeEntry(chatId, { recursive: true });
  } catch (e) {
    console.warn(`Failed to delete chat storage for ${chatId}:`, e);
  }
}

/**
 * Delete all chat storage from OPFS
 */
export async function deleteAllChatStorageOPFS(): Promise<void> {
  try {
    const root = await getOPFSRoot();
    await root.removeEntry('chats', { recursive: true });
  } catch (e) {
    console.warn('Failed to delete all chat storage:', e);
  }
}

/**
 * Read a byte range from a stored file (for reverse parsing)
 * Returns the bytes as a Uint8Array
 */
export async function readFileRangeOPFS(
  chatId: string,
  filename: string,
  start: number,
  end: number
): Promise<Uint8Array> {
  const file = await getFileOPFS(chatId, filename);
  if (!file) {
    throw new Error(`File not found: ${filename}`);
  }
  
  const slice = file.slice(start, end);
  const buffer = await slice.arrayBuffer();
  return new Uint8Array(buffer);
}

/**
 * Get the size of a stored file
 */
export async function getFileSizeOPFS(chatId: string, filename: string): Promise<number> {
  const file = await getFileOPFS(chatId, filename);
  if (!file) {
    return 0;
  }
  return file.size;
}

// File names used in storage
export const STORAGE_FILES = {
  ZIP: 'source.zip',
  CHAT_TEXT: 'chat.txt',
  MEDIA_INDEX: 'media-index.json',
  IMPORT_STATE: 'import-state.json',
} as const;

/**
 * Import state tracking (for resume after refresh)
 */
export interface ImportState {
  chatId: string;
  chatTxtSize: number;
  lastIndexedOffset: number;
  isComplete: boolean;
  messageCount: number;
  participants: string[];
  detectedFormat: 'android' | 'ios' | 'unknown';
  startedAt: string;
  completedAt?: string;
}

export async function saveImportState(chatId: string, state: ImportState): Promise<void> {
  const chatDir = await getChatDirectory(chatId);
  const fileHandle = await chatDir.getFileHandle(STORAGE_FILES.IMPORT_STATE, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(JSON.stringify(state, null, 2));
  await writable.close();
}

export async function getImportState(chatId: string): Promise<ImportState | null> {
  try {
    const file = await getFileOPFS(chatId, STORAGE_FILES.IMPORT_STATE);
    if (!file) return null;
    const text = await file.text();
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Media index (maps media filenames to zip entry info)
 */
export interface MediaIndexEntry {
  zipEntryName: string;
  size: number;
  mimeType: string;
}

export type MediaIndex = Record<string, MediaIndexEntry>;

export async function saveMediaIndex(chatId: string, index: MediaIndex): Promise<void> {
  const chatDir = await getChatDirectory(chatId);
  const fileHandle = await chatDir.getFileHandle(STORAGE_FILES.MEDIA_INDEX, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(JSON.stringify(index));
  await writable.close();
}

export async function getMediaIndex(chatId: string): Promise<MediaIndex | null> {
  try {
    const file = await getFileOPFS(chatId, STORAGE_FILES.MEDIA_INDEX);
    if (!file) return null;
    const text = await file.text();
    return JSON.parse(text);
  } catch {
    return null;
  }
}
