/**
 * Chat Importer - Main orchestration module
 * 
 * Handles the complete import flow:
 * 1. Check storage availability
 * 2. Save zip to OPFS
 * 3. Open zip and build media index
 * 4. Extract chat.txt to OPFS
 * 5. Quick-parse tail for immediate display
 * 6. Start reverse import worker for full indexing
 */

import { BlobReader, ZipReader, type Entry } from '@zip.js/zip.js';

import {
  hasEnoughStorage,
  requestPersistentStorage,
  storeFileOPFS,
  getFileOPFS,
  getMediaIndex,
  saveMediaIndex,
  saveImportState,
  getImportState,
  STORAGE_FILES,
  type MediaIndex,
  type ImportState,
} from './storage';

import {
  createChat,
  updateChat,
  generateChatId,
  addMessages,
  getMessageCount,
  type StoredChatMeta,
  type StoredMessage,
} from './db';

import {
  parseMessagesForward,
  getMediaType,
  type ChatFormat,
  type ParsedMessage,
} from './parser';

import type {
  WorkerStartMessage,
  WorkerOutMessage,
} from './importWorker';

// Import progress callback
export interface ImportProgress {
  stage: 'checking' | 'saving' | 'extracting' | 'indexing' | 'complete' | 'error';
  percent: number;
  message: string;
  messageCount?: number;
}

export type ImportProgressCallback = (progress: ImportProgress) => void;

// Import result
export interface ImportResult {
  success: boolean;
  chatId?: string;
  error?: string;
  initialMessages?: StoredMessage[];
}

// Worker instance (module-level for cleanup)
let activeWorker: Worker | null = null;

/**
 * Cancel any active import
 */
export function cancelImport(): void {
  if (activeWorker) {
    activeWorker.postMessage({ type: 'cancel' });
    activeWorker.terminate();
    activeWorker = null;
  }
}

/**
 * Main import function
 */
export async function importChatExport(
  file: File,
  onProgress: ImportProgressCallback
): Promise<ImportResult> {
  const chatId = generateChatId();
  
  try {
    // ========================================
    // Step 1: Check storage availability
    // ========================================
    onProgress({
      stage: 'checking',
      percent: 0,
      message: 'Checking storage availability...',
    });

    const storageCheck = await hasEnoughStorage(file.size);
    if (!storageCheck.ok) {
      return { success: false, error: storageCheck.message };
    }

    // Request persistent storage
    const isPersistent = await requestPersistentStorage();
    if (!isPersistent) {
      console.warn('Persistent storage not granted. Data may be cleared by browser.');
    }

    // ========================================
    // Step 2: Save zip to OPFS
    // ========================================
    onProgress({
      stage: 'saving',
      percent: 5,
      message: 'Saving file locally...',
    });

    await storeFileOPFS(chatId, STORAGE_FILES.ZIP, file, (percent) => {
      onProgress({
        stage: 'saving',
        percent: 5 + Math.round(percent * 0.2), // 5-25%
        message: `Saving file locally... ${percent}%`,
      });
    });

    // ========================================
    // Step 3: Open zip and build media index
    // ========================================
    onProgress({
      stage: 'extracting',
      percent: 25,
      message: 'Reading archive...',
    });

    const storedZip = await getFileOPFS(chatId, STORAGE_FILES.ZIP);
    if (!storedZip) {
      throw new Error('Failed to read stored zip file');
    }

    const zipReader = new ZipReader(new BlobReader(storedZip));
    const entries = await zipReader.getEntries();

    // Find chat.txt and build media index
    let chatTxtEntry: Entry | null = null;
    const mediaIndex: MediaIndex = {};
    const availableMedia = new Set<string>();

    for (const entry of entries) {
      if (entry.directory) continue;
      if (entry.filename.includes('__MACOSX')) continue;

      const basename = entry.filename.split('/').pop() || entry.filename;

      if (entry.filename.toLowerCase().endsWith('.txt') && !chatTxtEntry) {
        // First .txt file is likely the chat
        chatTxtEntry = entry;
      } else {
        // Check if it's a media file
        const mediaType = getMediaType(basename);
        if (mediaType) {
          mediaIndex[basename] = {
            zipEntryName: entry.filename,
            size: entry.uncompressedSize,
            mimeType: mediaType === 'image' ? 'image/jpeg' : 
                      mediaType === 'video' ? 'video/mp4' :
                      mediaType === 'audio' ? 'audio/mpeg' : 'application/octet-stream',
          };
          availableMedia.add(basename);
        }
      }
    }

    if (!chatTxtEntry) {
      await zipReader.close();
      throw new Error('No chat text file (.txt) found in the archive.');
    }

    // Save media index
    await saveMediaIndex(chatId, mediaIndex);

    onProgress({
      stage: 'extracting',
      percent: 35,
      message: 'Extracting chat text...',
    });

    // ========================================
    // Step 4: Extract chat.txt to OPFS
    // ========================================
    const chatTxtBlob = await chatTxtEntry.getData!(new (await import('@zip.js/zip.js')).BlobWriter());
    await zipReader.close();

    await storeFileOPFS(chatId, STORAGE_FILES.CHAT_TEXT, chatTxtBlob, (percent) => {
      onProgress({
        stage: 'extracting',
        percent: 35 + Math.round(percent * 0.15), // 35-50%
        message: `Extracting chat text... ${percent}%`,
      });
    });

    const chatTxtSize = chatTxtBlob.size;

    // ========================================
    // Step 5: Quick-parse tail for immediate display
    // ========================================
    onProgress({
      stage: 'extracting',
      percent: 50,
      message: 'Loading latest messages...',
    });

    const chatTxtFile = await getFileOPFS(chatId, STORAGE_FILES.CHAT_TEXT);
    if (!chatTxtFile) {
      throw new Error('Failed to read extracted chat text');
    }

    // Read last 2MB for tail preview
    const TAIL_SIZE = 2 * 1024 * 1024;
    const tailStart = Math.max(0, chatTxtSize - TAIL_SIZE);
    const tailSlice = chatTxtFile.slice(tailStart, chatTxtSize);
    const tailText = await tailSlice.text();

    // Find first valid message header in tail (skip partial first line)
    let tailParseStart = 0;
    if (tailStart > 0) {
      const firstNewline = tailText.indexOf('\n');
      if (firstNewline > 0) {
        tailParseStart = firstNewline + 1;
      }
    }

    const { messages: tailMessages, detectedFormat } = parseMessagesForward(
      tailText.substring(tailParseStart),
      tailStart + tailParseStart,
      undefined,
      availableMedia
    );

    // Convert to StoredMessage format
    const initialMessages: StoredMessage[] = tailMessages.map((msg: ParsedMessage) => ({
      id: `${chatId}:${msg.offset}`,
      chatId,
      offset: msg.offset,
      dateMs: msg.dateMs,
      author: msg.author,
      text: msg.text,
      isSystem: msg.isSystem,
      mediaFilename: msg.mediaFilename,
      mediaType: msg.mediaType,
    }));

    // Save initial messages to DB
    if (initialMessages.length > 0) {
      await addMessages(initialMessages);
    }

    // Get chat name from filename
    const chatName = file.name.replace(/\.(zip|txt)$/i, '');

    // Get participants from tail
    const participants = [...new Set(
      tailMessages
        .filter((m: ParsedMessage) => m.author)
        .map((m: ParsedMessage) => m.author as string)
    )];

    // Get date info
    const lastMsg = tailMessages[tailMessages.length - 1];
    const firstMsg = tailMessages[0];

    // ========================================
    // Step 6: Create chat metadata
    // ========================================
    const chatMeta: StoredChatMeta = {
      id: chatId,
      name: chatName,
      participants,
      messageCount: initialMessages.length,
      mediaCount: Object.keys(mediaIndex).length,
      lastMessageText: lastMsg?.text.substring(0, 100) || '',
      lastMessageDateMs: lastMsg?.dateMs || Date.now(),
      firstMessageDateMs: firstMsg?.dateMs || Date.now(),
      createdAt: Date.now(),
      isImportComplete: false,
      importProgress: 50,
      chatTxtSize,
      lastIndexedOffset: tailStart + tailParseStart,
      detectedFormat,
    };

    await createChat(chatMeta);

    // Save import state
    const importState: ImportState = {
      chatId,
      chatTxtSize,
      lastIndexedOffset: tailStart + tailParseStart,
      isComplete: false,
      messageCount: initialMessages.length,
      participants,
      detectedFormat,
      startedAt: new Date().toISOString(),
    };
    await saveImportState(chatId, importState);

    // ========================================
    // Step 7: Start reverse import worker
    // ========================================
    onProgress({
      stage: 'indexing',
      percent: 55,
      message: 'Indexing messages...',
      messageCount: initialMessages.length,
    });

    // Start worker for full reverse import
    await startReverseImportWorker(
      chatId,
      chatTxtSize,
      detectedFormat,
      onProgress,
      Array.from(availableMedia),
      tailStart + tailParseStart // Skip the tail we just parsed
    );

    return {
      success: true,
      chatId,
      initialMessages,
    };

  } catch (error) {
    console.error('Import error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Import failed',
    };
  }
}

/**
 * Start the reverse import worker
 */
async function startReverseImportWorker(
  chatId: string,
  chatTxtSize: number,
  format: ChatFormat,
  onProgress: ImportProgressCallback,
  mediaFilenames?: string[],
  startFromOffset?: number
): Promise<void> {
  let filenames = mediaFilenames;

  if (!filenames) {
    const index = await getMediaIndex(chatId);
    filenames = index ? Object.keys(index) : [];
  }

  // Create worker
  activeWorker = new Worker(
    new URL('./importWorker.ts', import.meta.url),
    { type: 'module' }
  );

  activeWorker.onmessage = async (event: MessageEvent<WorkerOutMessage>) => {
    const msg = event.data;

    switch (msg.type) {
      case 'progress':
        // Get actual message count from IndexedDB for accurate display
        const currentMessageCount = await getMessageCount(chatId);
        
        onProgress({
          stage: 'indexing',
          percent: 55 + Math.round(msg.percent * 0.4), // 55-95%
          message: `Indexing messages... ${currentMessageCount.toLocaleString()} found`,
          messageCount: currentMessageCount,
        });

        // Update chat metadata and import state periodically
        if (msg.messageCount % 2000 === 0) { // Save every 2000 messages
          // Update chat's messageCount so UI can poll and see updates
          await updateChat(chatId, {
            messageCount: currentMessageCount,
          });
          
          const currentState = await getImportState(chatId);
          if (currentState) {
            await saveImportState(chatId, {
              ...currentState,
              lastIndexedOffset: msg.currentOffset,
              messageCount: currentMessageCount,
            });
          }
        }
        break;

      case 'messages':
        // Messages are already saved by worker
        // Could notify UI for real-time updates if needed
        break;

      case 'complete':
        // Get actual message count from IndexedDB (includes both tail and worker-parsed messages)
        const actualMessageCount = await getMessageCount(chatId);
        
        // Update chat metadata
        await updateChat(chatId, {
          isImportComplete: true,
          importProgress: 100,
          messageCount: actualMessageCount,
          participants: msg.participants,
          detectedFormat: msg.format,
        });

        // Update import state
        await saveImportState(chatId, {
          chatId,
          chatTxtSize,
          lastIndexedOffset: 0,
          isComplete: true,
          messageCount: actualMessageCount,
          participants: msg.participants,
          detectedFormat: msg.format,
          startedAt: new Date().toISOString(),
          completedAt: new Date().toISOString(),
        });

        onProgress({
          stage: 'complete',
          percent: 100,
          message: `Import complete! ${actualMessageCount.toLocaleString()} messages indexed.`,
          messageCount: actualMessageCount,
        });

        activeWorker?.terminate();
        activeWorker = null;
        break;

      case 'error':
        onProgress({
          stage: 'error',
          percent: 0,
          message: msg.message,
        });

        activeWorker?.terminate();
        activeWorker = null;
        break;
    }
  };

  activeWorker.onerror = (error) => {
    console.error('Worker error:', error);
    onProgress({
      stage: 'error',
      percent: 0,
      message: 'Import worker failed',
    });
    activeWorker = null;
  };

  // Start the import
  const startMsg: WorkerStartMessage = {
    type: 'start',
    chatId,
    chatTxtSize,
    format,
    mediaFilenames: filenames,
    startFromOffset, // Pass the offset to start from
  };
  activeWorker.postMessage(startMsg);
}

/**
 * Resume an incomplete import
 */
export async function resumeImport(
  chatId: string,
  onProgress: ImportProgressCallback
): Promise<boolean> {
  const importState = await getImportState(chatId);
  
  if (!importState) {
    return false;
  }

  if (importState.isComplete) {
    return true; // Already complete
  }

  // Resume reverse import from where we left off
  onProgress({
    stage: 'indexing',
    percent: 50,
    message: 'Resuming import...',
    messageCount: importState.messageCount,
  });

  await startReverseImportWorker(
    chatId,
    importState.chatTxtSize,
    importState.detectedFormat,
    onProgress,
    undefined, // filenames will be fetched inside
    importState.lastIndexedOffset // Resume from last checkpoint
  );

  return true;
}

/**
 * Check if a chat import is complete
 */
export async function isImportComplete(chatId: string): Promise<boolean> {
  const state = await getImportState(chatId);
  return state?.isComplete ?? false;
}
