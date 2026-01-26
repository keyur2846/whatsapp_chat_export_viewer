/**
 * IndexedDB database schema for the chat import engine.
 * 
 * Stores:
 * - chats: Chat metadata and import state
 * - messages: Individual messages with indexes for efficient querying
 * - dateIndex: Quick lookup for "jump to date" feature
 */

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { formatDateKey } from './dateUtils';

// Database name and version
const DB_NAME = 'whatsapp_viewer_v2';
const DB_VERSION = 1;

// Message type stored in IndexedDB
export interface StoredMessage {
  id: string; // `${chatId}:${offset}`
  chatId: string;
  offset: number; // Byte offset in chat.txt (stable ID for dedupe)
  dateMs: number; // Timestamp as milliseconds
  author: string | null;
  text: string;
  isSystem: boolean;
  mediaFilename?: string;
  mediaType?: 'image' | 'video' | 'audio' | 'document';
}

// Chat metadata stored in IndexedDB
export interface StoredChatMeta {
  id: string;
  name: string;
  participants: string[];
  messageCount: number;
  mediaCount: number;
  lastMessageText: string;
  lastMessageDateMs: number;
  firstMessageDateMs: number;
  createdAt: number;
  
  // Import state
  isImportComplete: boolean;
  importProgress: number; // 0-100
  chatTxtSize: number;
  lastIndexedOffset: number; // For reverse import: tracks how far back we've gone
  detectedFormat: 'android' | 'ios' | 'unknown';
  
  // Date index version - incremented when we change date key format
  // Version 2 = local time keys (was UTC in version 1)
  dateIndexVersion?: number;
}

// Backwards-compatible type for ChatListItem/ChatListPanel components
export interface StoredChat {
  id: string;
  name: string;
  participants: string[];
  messageCount: number;
  mediaCount: number;
  lastMessage: string;
  lastMessageDate: string;
  dateRange: { start: string; end: string } | null;
  createdAt: string;
}

// Date index entry for fast "jump to date"
export interface DateIndexEntry {
  id: string; // `${chatId}:${dateStr}`
  chatId: string;
  dateStr: string; // YYYY-MM-DD
  firstOffset: number;
  lastOffset: number;
  firstDateMs: number;
  lastDateMs: number;
  messageCount: number;
}

// Define the database schema
interface ChatDBSchema extends DBSchema {
  chats: {
    key: string;
    value: StoredChatMeta;
    indexes: {
      'by-created': number;
    };
  };
  messages: {
    key: string;
    value: StoredMessage;
    indexes: {
      'by-chat': string;
      'by-chat-offset': [string, number];
      'by-chat-date': [string, number];
    };
  };
  dateIndex: {
    key: string;
    value: DateIndexEntry;
    indexes: {
      'by-chat': string;
      'by-chat-date': [string, string];
    };
  };
}

// Database instance (singleton)
let dbInstance: IDBPDatabase<ChatDBSchema> | null = null;

/**
 * Open (or create) the database
 */
export async function getDB(): Promise<IDBPDatabase<ChatDBSchema>> {
  if (dbInstance) {
    return dbInstance;
  }

  dbInstance = await openDB<ChatDBSchema>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      // Chats store
      if (!db.objectStoreNames.contains('chats')) {
        const chatStore = db.createObjectStore('chats', { keyPath: 'id' });
        chatStore.createIndex('by-created', 'createdAt');
      }

      // Messages store
      if (!db.objectStoreNames.contains('messages')) {
        const msgStore = db.createObjectStore('messages', { keyPath: 'id' });
        msgStore.createIndex('by-chat', 'chatId');
        msgStore.createIndex('by-chat-offset', ['chatId', 'offset']);
        msgStore.createIndex('by-chat-date', ['chatId', 'dateMs']);
      }

      // Date index store
      if (!db.objectStoreNames.contains('dateIndex')) {
        const dateStore = db.createObjectStore('dateIndex', { keyPath: 'id' });
        dateStore.createIndex('by-chat', 'chatId');
        dateStore.createIndex('by-chat-date', ['chatId', 'dateStr']);
      }
    },
  });

  return dbInstance;
}

/**
 * Close the database connection
 */
export function closeDB(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

// ============================================
// Chat operations
// ============================================

export async function createChat(chat: StoredChatMeta): Promise<void> {
  const db = await getDB();
  await db.put('chats', chat);
}

export async function getChat(chatId: string): Promise<StoredChatMeta | undefined> {
  const db = await getDB();
  return db.get('chats', chatId);
}

export async function getAllChats(): Promise<StoredChatMeta[]> {
  const db = await getDB();
  const chats = await db.getAllFromIndex('chats', 'by-created');
  // Return newest first
  return chats.reverse();
}

export async function updateChat(chatId: string, updates: Partial<StoredChatMeta>): Promise<void> {
  const db = await getDB();
  const existing = await db.get('chats', chatId);
  if (existing) {
    await db.put('chats', { ...existing, ...updates });
  }
}

export async function deleteChat(chatId: string): Promise<void> {
  const db = await getDB();
  
  // Delete chat metadata
  await db.delete('chats', chatId);
  
  // Delete all messages for this chat
  const tx = db.transaction('messages', 'readwrite');
  const index = tx.store.index('by-chat');
  let cursor = await index.openCursor(IDBKeyRange.only(chatId));
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }
  await tx.done;
  
  // Delete date index entries
  const tx2 = db.transaction('dateIndex', 'readwrite');
  const index2 = tx2.store.index('by-chat');
  let cursor2 = await index2.openCursor(IDBKeyRange.only(chatId));
  while (cursor2) {
    await cursor2.delete();
    cursor2 = await cursor2.continue();
  }
  await tx2.done;
}

export async function deleteAllChats(): Promise<void> {
  const db = await getDB();
  await db.clear('chats');
  await db.clear('messages');
  await db.clear('dateIndex');
}

// ============================================
// Message operations
// ============================================

/**
 * Add messages in a batch (used by importer)
 */
export async function addMessages(messages: StoredMessage[]): Promise<void> {
  if (messages.length === 0) return;
  
  const db = await getDB();
  const tx = db.transaction('messages', 'readwrite');
  
  for (const msg of messages) {
    await tx.store.put(msg);
  }
  
  await tx.done;
}

/**
 * Get the latest N messages for a chat (for initial view)
 */
export async function getLatestMessages(chatId: string, limit: number): Promise<StoredMessage[]> {
  const db = await getDB();
  const index = db.transaction('messages', 'readonly').store.index('by-chat-offset');
  
  // Get messages in reverse order (highest offset = newest)
  const messages: StoredMessage[] = [];
  let cursor = await index.openCursor(
    IDBKeyRange.bound([chatId, 0], [chatId, Number.MAX_SAFE_INTEGER]),
    'prev' // Reverse order
  );
  
  while (cursor && messages.length < limit) {
    messages.push(cursor.value);
    cursor = await cursor.continue();
  }
  
  // Return in chronological order (oldest first within the batch)
  return messages.reverse();
}

/**
 * Get messages before a given offset (for scrolling up / loading older)
 */
export async function getMessagesBefore(
  chatId: string,
  beforeOffset: number,
  limit: number
): Promise<StoredMessage[]> {
  const db = await getDB();
  const index = db.transaction('messages', 'readonly').store.index('by-chat-offset');
  
  const messages: StoredMessage[] = [];
  let cursor = await index.openCursor(
    IDBKeyRange.bound([chatId, 0], [chatId, beforeOffset], false, true), // exclusive end
    'prev'
  );
  
  while (cursor && messages.length < limit) {
    messages.push(cursor.value);
    cursor = await cursor.continue();
  }
  
  return messages.reverse();
}

/**
 * Get messages after a given offset (for loading newer)
 */
export async function getMessagesAfter(
  chatId: string,
  afterOffset: number,
  limit: number
): Promise<StoredMessage[]> {
  const db = await getDB();
  const index = db.transaction('messages', 'readonly').store.index('by-chat-offset');
  
  const messages: StoredMessage[] = [];
  let cursor = await index.openCursor(
    IDBKeyRange.bound([chatId, afterOffset], [chatId, Number.MAX_SAFE_INTEGER], true, false), // exclusive start
    'next'
  );
  
  while (cursor && messages.length < limit) {
    messages.push(cursor.value);
    cursor = await cursor.continue();
  }
  
  return messages;
}

/**
 * Get messages around a specific offset (for jumping to a message)
 */
export async function getMessagesAround(
  chatId: string,
  targetOffset: number,
  beforeCount: number,
  afterCount: number
): Promise<StoredMessage[]> {
  const before = await getMessagesBefore(chatId, targetOffset, beforeCount);
  const after = await getMessagesAfter(chatId, targetOffset - 1, afterCount + 1); // +1 to include target
  return [...before, ...after];
}

/**
 * Get the message count for a chat
 */
export async function getMessageCount(chatId: string): Promise<number> {
  const db = await getDB();
  return db.countFromIndex('messages', 'by-chat', chatId);
}

/**
 * Get the highest (newest) offset we have stored
 */
export async function getNewestOffset(chatId: string): Promise<number> {
  const db = await getDB();
  const index = db.transaction('messages', 'readonly').store.index('by-chat-offset');
  
  const cursor = await index.openCursor(
    IDBKeyRange.bound([chatId, 0], [chatId, Number.MAX_SAFE_INTEGER]),
    'prev'
  );
  
  if (cursor) {
    return cursor.value.offset;
  }
  return 0;
}

/**
 * Get the lowest (oldest) offset we have stored
 */
export async function getOldestOffset(chatId: string): Promise<number> {
  const db = await getDB();
  const index = db.transaction('messages', 'readonly').store.index('by-chat-offset');
  
  const cursor = await index.openCursor(
    IDBKeyRange.bound([chatId, 0], [chatId, Number.MAX_SAFE_INTEGER]),
    'next'
  );
  
  if (cursor) {
    return cursor.value.offset;
  }
  return Number.MAX_SAFE_INTEGER;
}

// ============================================
// Date index operations
// ============================================

/**
 * Update or create date index entry
 */
export async function updateDateIndex(entry: DateIndexEntry): Promise<void> {
  const db = await getDB();
  await db.put('dateIndex', entry);
}

/**
 * Get all dates that have messages for a chat
 */
export async function getAvailableDates(chatId: string): Promise<string[]> {
  const db = await getDB();
  const entries = await db.getAllFromIndex('dateIndex', 'by-chat', chatId);
  return entries.map(e => e.dateStr).sort().reverse(); // Newest first
}

/**
 * Get the first message offset for a specific date (for "jump to date")
 */
export async function getDateOffset(chatId: string, dateStr: string): Promise<number | null> {
  const db = await getDB();
  const entry = await db.get('dateIndex', `${chatId}:${dateStr}`);
  return entry ? entry.firstOffset : null;
}

// Current date index version - increment when changing date key format
export const DATE_INDEX_VERSION = 2;

/**
 * Rebuild date index for a chat using local time keys.
 * This migrates old UTC-based keys to local time.
 */
export async function rebuildDateIndex(chatId: string): Promise<void> {
  const db = await getDB();
  
  // Step 1: Delete existing date index entries for this chat
  const tx1 = db.transaction('dateIndex', 'readwrite');
  const existingEntries = await tx1.store.index('by-chat').getAllKeys(chatId);
  for (const key of existingEntries) {
    await tx1.store.delete(key);
  }
  await tx1.done;
  
  // Step 2: Cursor through all messages and rebuild date stats
  const dateStats = new Map<string, DateIndexEntry>();
  
  const tx2 = db.transaction('messages', 'readonly');
  const index = tx2.store.index('by-chat');
  let cursor = await index.openCursor(IDBKeyRange.only(chatId));
  
  while (cursor) {
    const msg = cursor.value;
    const dateStr = formatDateKey(msg.dateMs);
    
    const existing = dateStats.get(dateStr);
    if (existing) {
      // Update range
      if (msg.offset < existing.firstOffset) {
        existing.firstOffset = msg.offset;
        existing.firstDateMs = msg.dateMs;
      }
      if (msg.offset > existing.lastOffset) {
        existing.lastOffset = msg.offset;
        existing.lastDateMs = msg.dateMs;
      }
      existing.messageCount++;
    } else {
      dateStats.set(dateStr, {
        id: `${chatId}:${dateStr}`,
        chatId,
        dateStr,
        firstOffset: msg.offset,
        lastOffset: msg.offset,
        firstDateMs: msg.dateMs,
        lastDateMs: msg.dateMs,
        messageCount: 1,
      });
    }
    
    cursor = await cursor.continue();
  }
  
  // Step 3: Write new date index entries
  const tx3 = db.transaction('dateIndex', 'readwrite');
  for (const entry of dateStats.values()) {
    await tx3.store.put(entry);
  }
  await tx3.done;
  
  // Step 4: Update chat metadata with new version
  const chat = await db.get('chats', chatId);
  if (chat) {
    chat.dateIndexVersion = DATE_INDEX_VERSION;
    await db.put('chats', chat);
  }
}

/**
 * Ensure date index is up-to-date for a chat.
 * Returns true if rebuild was needed.
 */
export async function ensureDateIndex(chatId: string): Promise<boolean> {
  const db = await getDB();
  const chat = await db.get('chats', chatId);
  
  if (!chat) return false;
  
  // Check if version is current
  if (chat.dateIndexVersion === DATE_INDEX_VERSION) {
    return false; // Already up to date
  }
  
  // Rebuild needed
  await rebuildDateIndex(chatId);
  return true;
}

// ============================================
// Search (cursor-based, runs in worker)
// ============================================

export interface SearchResult {
  message: StoredMessage;
  matchIndex: number;
}

/**
 * Search messages - designed to be called from a worker
 * Returns an async generator for progressive results
 */
export async function* searchMessages(
  chatId: string,
  query: string,
  onProgress?: (scanned: number, total: number) => void
): AsyncGenerator<SearchResult> {
  const db = await getDB();
  const normalizedQuery = query.toLowerCase();
  
  const total = await getMessageCount(chatId);
  let scanned = 0;
  
  const tx = db.transaction('messages', 'readonly');
  const index = tx.store.index('by-chat');
  let cursor = await index.openCursor(IDBKeyRange.only(chatId));
  
  while (cursor) {
    const msg = cursor.value;
    const text = msg.text.toLowerCase();
    const matchIndex = text.indexOf(normalizedQuery);
    
    if (matchIndex !== -1) {
      yield { message: msg, matchIndex };
    }
    
    scanned++;
    if (onProgress && scanned % 1000 === 0) {
      onProgress(scanned, total);
    }
    
    cursor = await cursor.continue();
  }
  
  if (onProgress) {
    onProgress(total, total);
  }
}

// ============================================
// Utility
// ============================================

export function generateChatId(): string {
  return `chat_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
}

export function formatMessageId(chatId: string, offset: number): string {
  return `${chatId}:${offset}`;
}
