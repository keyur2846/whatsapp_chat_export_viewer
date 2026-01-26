/**
 * Chat Import Engine - Public API
 * 
 * This module provides a complete solution for importing large WhatsApp exports
 * without a backend server. Key features:
 * 
 * - Streaming zip processing (handles 5GB+ files)
 * - Persistent storage (survives page refresh)
 * - Reverse parsing (newest messages first)
 * - On-demand media extraction
 * - Full-text search via worker
 */

// Main importer
export {
  importChatExport,
  cancelImport,
  resumeImport,
  isImportComplete,
  type ImportProgress,
  type ImportProgressCallback,
  type ImportResult,
} from './importer';

// Database operations
export {
  getDB,
  closeDB,
  createChat,
  getChat,
  getAllChats,
  updateChat,
  deleteChat,
  deleteAllChats,
  addMessages,
  getLatestMessages,
  getMessagesBefore,
  getMessagesAfter,
  getMessagesAround,
  getMessageCount,
  getNewestOffset,
  getOldestOffset,
  getAvailableDates,
  getDateOffset,
  rebuildDateIndex,
  ensureDateIndex,
  DATE_INDEX_VERSION,
  searchMessages,
  generateChatId,
  formatMessageId,
  type StoredMessage,
  type StoredChatMeta,
  type StoredChat,
  type DateIndexEntry,
  type SearchResult,
} from './db';

// Storage operations
export {
  isOPFSAvailable,
  checkStorageStatus,
  requestPersistentStorage,
  hasEnoughStorage,
  deleteChatStorageOPFS,
  deleteAllChatStorageOPFS,
  getImportState,
  type StorageStatus,
  type ImportState,
} from './storage';

// Media loading
export {
  getMediaBlobUrl,
  preloadMedia,
  clearMediaCache,
  clearAllMediaCache,
  getMediaCacheStats,
} from './mediaLoader';

// Parser utilities (for advanced use)
export {
  detectFormat,
  getMediaType,
  findMediaFilename,
  parseMessagesForward,
  type ParsedMessage,
  type ChatFormat,
} from './parser';

// React hooks
export {
  useChats,
  useImport,
  useMessages,
  useMediaUrl,
  useResumeImport,
  type UseChatsResult,
  type UseImportResult,
  type UseMessagesResult,
} from './hooks';

// Date utilities
export {
  formatDateKey,
  parseDateKey,
  getTodayKey,
} from './dateUtils';
