/**
 * React hooks for the chat import engine
 */

import { useState, useEffect, useCallback, useRef } from 'react';

import {
  getAllChats,
  getChat,
  getLatestMessages,
  getMessagesBefore,
  getMessagesAfter,
  getMessagesAround,
  deleteChat as dbDeleteChat,
  deleteAllChats as dbDeleteAllChats,
  type StoredChatMeta,
  type StoredMessage,
} from './db';

import {
  importChatExport,
  cancelImport,
  resumeImport,
  type ImportProgress,
} from './importer';

import {
  deleteChatStorageOPFS,
  deleteAllChatStorageOPFS,
} from './storage';

import {
  getMediaBlobUrl,
  clearMediaCache,
  clearAllMediaCache,
} from './mediaLoader';

// ============================================
// useChats - Load and manage chat list
// ============================================

export interface UseChatsResult {
  chats: StoredChatMeta[];
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  deleteChat: (chatId: string) => Promise<void>;
  deleteAllChats: () => Promise<void>;
}

export function useChats(): UseChatsResult {
  const [chats, setChats] = useState<StoredChatMeta[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setIsLoading(true);
      const loadedChats = await getAllChats();
      setChats(loadedChats);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load chats');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const deleteChat = useCallback(async (chatId: string) => {
    try {
      // Clear media cache
      clearMediaCache(chatId);
      
      // Delete from DB
      await dbDeleteChat(chatId);
      
      // Delete from storage
      await deleteChatStorageOPFS(chatId);
      
      // Update state
      setChats(prev => prev.filter(c => c.id !== chatId));
    } catch (e) {
      console.error('Failed to delete chat:', e);
      throw e;
    }
  }, []);

  const deleteAllChats = useCallback(async () => {
    try {
      // Clear all media cache
      clearAllMediaCache();
      
      // Delete from DB
      await dbDeleteAllChats();
      
      // Delete from storage
      await deleteAllChatStorageOPFS();
      
      // Update state
      setChats([]);
    } catch (e) {
      console.error('Failed to delete all chats:', e);
      throw e;
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return {
    chats,
    isLoading,
    error,
    refresh,
    deleteChat,
    deleteAllChats,
  };
}

// ============================================
// useImport - Handle file import
// ============================================

export interface UseImportResult {
  isImporting: boolean;
  progress: ImportProgress | null;
  error: string | null;
  startImport: (file: File) => Promise<string | null>; // Returns chatId on success
  cancel: () => void;
}

export function useImport(onComplete?: (chatId: string) => void): UseImportResult {
  const [isImporting, setIsImporting] = useState(false);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const onCompleteRef = useRef(onComplete);
  
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const startImport = useCallback(async (file: File): Promise<string | null> => {
    setIsImporting(true);
    setError(null);
    setProgress({ stage: 'checking', percent: 0, message: 'Starting...' });

    try {
      const result = await importChatExport(file, setProgress);

      if (result.success && result.chatId) {
        onCompleteRef.current?.(result.chatId);
        return result.chatId;
      } else {
        setError(result.error || 'Import failed');
        return null;
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Import failed';
      setError(message);
      setProgress({ stage: 'error', percent: 0, message });
      return null;
    } finally {
      setIsImporting(false);
    }
  }, []);

  const cancel = useCallback(() => {
    cancelImport();
    setIsImporting(false);
    setProgress(null);
  }, []);

  return {
    isImporting,
    progress,
    error,
    startImport,
    cancel,
  };
}

// ============================================
// useMessages - Windowed message loading
// ============================================

export interface UseMessagesResult {
  messages: StoredMessage[];
  isLoading: boolean;
  isLoadingOlder: boolean;
  isLoadingNewer: boolean;
  hasOlder: boolean;
  hasNewer: boolean;
  /** Absolute index of first message in window (for Virtuoso firstItemIndex) */
  firstItemIndex: number;
  loadOlder: () => Promise<void>;
  loadNewer: () => Promise<void>;
  jumpToOffset: (offset: number) => Promise<void>;
  refresh: () => Promise<void>;
}

const PAGE_SIZE = 50;
const MAX_WINDOW_SIZE = 200; // Max messages to keep in memory
const TRIM_SIZE = 150; // Size to trim to when exceeding max

export function useMessages(chatId: string | null, isImportComplete: boolean = true): UseMessagesResult {
  const [messages, setMessages] = useState<StoredMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [isLoadingNewer, setIsLoadingNewer] = useState(false);
  const isLoadingOlderRef = useRef(false);
  const isLoadingNewerRef = useRef(false);
  const [hasOlder, setHasOlder] = useState(true);
  const [hasNewer, setHasNewer] = useState(false);
  const [retryTrigger, setRetryTrigger] = useState(0);
  const lastRetryTriggerRef = useRef(0);
  const oldestLoadedOffset = useRef<number>(Number.MAX_SAFE_INTEGER);
  const newestLoadedOffset = useRef<number>(0);
  const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  
  // Track absolute index of first item for Virtuoso stability
  // Start with a large number so we can prepend without going negative
  const [firstItemIndex, setFirstItemIndex] = useState(10000);

  const refresh = useCallback(async () => {
    if (!chatId) {
      setMessages([]);
      return;
    }

    setIsLoading(true);
    try {
      const latest = await getLatestMessages(chatId, PAGE_SIZE);
      setMessages(latest);
      
      if (latest.length > 0) {
        oldestLoadedOffset.current = latest[0].offset;
        newestLoadedOffset.current = latest[latest.length - 1].offset;
        setHasOlder(latest.length === PAGE_SIZE);
        setHasNewer(false); // At the end of the chat
      } else {
        oldestLoadedOffset.current = Number.MAX_SAFE_INTEGER;
        newestLoadedOffset.current = 0;
        setHasOlder(false);
        setHasNewer(false);
      }
    } catch (e) {
      console.error('Failed to load messages:', e);
    } finally {
      setIsLoading(false);
    }
  }, [chatId]);

  const loadOlder = useCallback(async () => {
    if (!chatId || isLoadingOlderRef.current || !hasOlder) return;

    isLoadingOlderRef.current = true;
    setIsLoadingOlder(true);
    try {
      const older = await getMessagesBefore(
        chatId,
        oldestLoadedOffset.current,
        PAGE_SIZE
      );
      
      if (older.length > 0) {
        // Decrement firstItemIndex by number of prepended messages
        setFirstItemIndex(prev => prev - older.length);
        
        setMessages(prev => {
          const combined = [...older, ...prev];
          // Trim from the end (newer messages) if exceeding max window
          if (combined.length > MAX_WINDOW_SIZE) {
            const trimmed = combined.slice(0, TRIM_SIZE);
            newestLoadedOffset.current = trimmed[trimmed.length - 1].offset;
            setHasNewer(true); // There are now newer messages not loaded
            return trimmed;
          }
          return combined;
        });
        oldestLoadedOffset.current = older[0].offset;
        // If import is still in progress, always assume there could be more
        setHasOlder(older.length === PAGE_SIZE || !isImportComplete);
      } else {
        // No older messages found, but if import is in progress, retry after a delay
        if (!isImportComplete) {
          retryTimeoutRef.current = setTimeout(() => {
            setHasOlder(true); // Re-enable to allow retry
            setRetryTrigger(c => c + 1); // Trigger retry effect
          }, 2000);
        } else {
          setHasOlder(false);
        }
      }
    } catch (e) {
      console.error('Failed to load older messages:', e);
    } finally {
      isLoadingOlderRef.current = false;
      setIsLoadingOlder(false);
    }
  }, [chatId, hasOlder, isImportComplete]);

  const loadNewer = useCallback(async () => {
    if (!chatId || isLoadingNewerRef.current || !hasNewer) return;

    isLoadingNewerRef.current = true;
    setIsLoadingNewer(true);
    try {
      const newer = await getMessagesAfter(
        chatId,
        newestLoadedOffset.current,
        PAGE_SIZE
      );
      
      if (newer.length > 0) {
        setMessages(prev => {
          const combined = [...prev, ...newer];
          // Trim from the start (older messages) if exceeding max window
          if (combined.length > MAX_WINDOW_SIZE) {
            const trimCount = combined.length - TRIM_SIZE;
            const trimmed = combined.slice(-TRIM_SIZE);
            oldestLoadedOffset.current = trimmed[0].offset;
            setHasOlder(true); // There are now older messages not loaded
            // Increment firstItemIndex by number of trimmed messages
            setFirstItemIndex(prev => prev + trimCount);
            return trimmed;
          }
          return combined;
        });
        newestLoadedOffset.current = newer[newer.length - 1].offset;
        setHasNewer(newer.length === PAGE_SIZE);
      } else {
        setHasNewer(false);
      }
    } catch (e) {
      console.error('Failed to load newer messages:', e);
    } finally {
      isLoadingNewerRef.current = false;
      setIsLoadingNewer(false);
    }
  }, [chatId, hasNewer]);

  // Retry loading older messages if triggered
  useEffect(() => {
    if (retryTrigger > lastRetryTriggerRef.current && hasOlder && !isLoadingOlderRef.current) {
      lastRetryTriggerRef.current = retryTrigger;
      loadOlder();
    }
  }, [retryTrigger, hasOlder, loadOlder]);

  const jumpToOffset = useCallback(async (offset: number) => {
    if (!chatId) return;

    setIsLoading(true);
    try {
      // Load messages around the target offset (replaces current window)
      const around = await getMessagesAround(chatId, offset, PAGE_SIZE, PAGE_SIZE);
      setMessages(around);
      
      if (around.length > 0) {
        oldestLoadedOffset.current = around[0].offset;
        newestLoadedOffset.current = around[around.length - 1].offset;
        setHasOlder(true); // Assume there might be older
        setHasNewer(true); // Assume there might be newer
      }
    } catch (e) {
      console.error('Failed to jump to offset:', e);
    } finally {
      setIsLoading(false);
    }
  }, [chatId]);

  // Cleanup retry timeout
  useEffect(() => {
    return () => {
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return {
    messages,
    isLoading,
    isLoadingOlder,
    isLoadingNewer,
    hasOlder,
    hasNewer,
    firstItemIndex,
    loadOlder,
    loadNewer,
    jumpToOffset,
    refresh,
  };
}

// ============================================
// useMediaUrl - Load media on demand
// ============================================

export function useMediaUrl(
  chatId: string | null,
  mediaFilename: string | undefined
): { url: string | null; isLoading: boolean } {
  const [state, setState] = useState<{ url: string | null; isLoading: boolean }>({
    url: null,
    isLoading: false,
  });

  useEffect(() => {
    if (!chatId || !mediaFilename) {
      return;
    }

    let cancelled = false;
    
    // Start loading - use functional update to batch state
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(prev => ({ ...prev, url: null, isLoading: true }));

    getMediaBlobUrl(chatId, mediaFilename)
      .then(loadedUrl => {
        if (!cancelled) {
          setState({ url: loadedUrl, isLoading: false });
        }
      })
      .catch(e => {
        console.error('Failed to load media:', e);
        if (!cancelled) {
          setState({ url: null, isLoading: false });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [chatId, mediaFilename]);

  // Return null for URL when inputs are invalid
  if (!chatId || !mediaFilename) {
    return { url: null, isLoading: false };
  }

  return state;
}

// ============================================
// useResumeImport - Resume incomplete imports on mount
// ============================================

export function useResumeImport(): {
  pendingImports: string[];
  resumeAll: () => Promise<void>;
} {
  const [pendingImports, setPendingImports] = useState<string[]>([]);

  useEffect(() => {
    // Check for incomplete imports on mount
    getAllChats().then(chats => {
      const incomplete = chats
        .filter(c => !c.isImportComplete)
        .map(c => c.id);
      setPendingImports(incomplete);
    });
  }, []);

  const resumeAll = useCallback(async () => {
    for (const chatId of pendingImports) {
      const chat = await getChat(chatId);
      if (chat && !chat.isImportComplete) {
        await resumeImport(chatId, (progress) => {
          // Could update UI here if needed
          console.log(`Resuming ${chatId}:`, progress);
        });
      }
    }
    setPendingImports([]);
  }, [pendingImports]);

  return { pendingImports, resumeAll };
}
