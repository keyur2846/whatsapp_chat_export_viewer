/**
 * Reverse Importer Worker
 * 
 * Reads chat.txt from end to start, parsing messages in reverse order.
 * This allows the UI to show the newest messages first while import continues.
 * 
 * Communication protocol:
 * - Main -> Worker: { type: 'start', chatId, chatTxtSize }
 * - Main -> Worker: { type: 'cancel' }
 * - Worker -> Main: { type: 'progress', percent, messageCount, oldestDateMs }
 * - Worker -> Main: { type: 'messages', messages: StoredMessage[] }
 * - Worker -> Main: { type: 'complete', totalMessages, participants, format }
 * - Worker -> Main: { type: 'error', message }
 */

import {
  addMessages,
  updateDateIndex,
  formatMessageId,
  type StoredMessage,
  type DateIndexEntry,
} from './db';
import { formatDateKey } from './dateUtils';
import {
  getFileOPFS,
  STORAGE_FILES,
} from './storage';
import {
  ReverseParser,
  splitBytesIntoLinesReverse,
  type ChatFormat,
} from './parser';

// Message types for worker communication
export interface WorkerStartMessage {
  type: 'start';
  chatId: string;
  chatTxtSize: number;
  startFromOffset?: number; // Offset to start reading from (reading backwards)
  format?: ChatFormat;
  mediaFilenames?: string[];
}

export interface WorkerCancelMessage {
  type: 'cancel';
}

export type WorkerInMessage = WorkerStartMessage | WorkerCancelMessage;

export interface WorkerProgressMessage {
  type: 'progress';
  percent: number;
  messageCount: number;
  currentOffset: number; // Current reading position
  oldestDateMs: number | null;
}

export interface WorkerMessagesMessage {
  type: 'messages';
  messages: StoredMessage[];
}

export interface WorkerCompleteMessage {
  type: 'complete';
  totalMessages: number;
  participants: string[];
  format: ChatFormat;
}

export interface WorkerErrorMessage {
  type: 'error';
  message: string;
}

export type WorkerOutMessage =
  | WorkerProgressMessage
  | WorkerMessagesMessage
  | WorkerCompleteMessage
  | WorkerErrorMessage;

// Chunk size for reading (4MB)
const CHUNK_SIZE = 4 * 1024 * 1024;

// Batch size for DB writes
const BATCH_SIZE = 2000;

// Progress report interval (messages)
const PROGRESS_INTERVAL = 500;

let cancelled = false;

/**
 * Main import function
 */
async function runImport(
  chatId: string,
  chatTxtSize: number,
  initialFormat?: ChatFormat,
  mediaFilenames?: string[],
  startFromOffset?: number
) {
  cancelled = false;
  
  const decoder = new TextDecoder('utf-8');
  const availableMedia = mediaFilenames && mediaFilenames.length > 0
    ? new Set(mediaFilenames)
    : undefined;
  const parser = new ReverseParser(initialFormat, availableMedia);
  
  let pendingMessages: StoredMessage[] = [];
  let totalMessages = 0;
  const participants = new Set<string>();
  const dateStats = new Map<string, DateIndexEntry>();
  
  let oldestDateMs: number | null = null;
  let bytesProcessed = startFromOffset !== undefined ? (chatTxtSize - startFromOffset) : 0;
  
  // Carry bytes from previous chunk (for lines split across chunks)
  let carryBytes: Uint8Array | null = null;

  try {
    // Get the chat.txt file
    const chatFile = await getFileOPFS(chatId, STORAGE_FILES.CHAT_TEXT);
    if (!chatFile) {
      throw new Error('Chat text file not found. Please re-import the chat.');
    }

    const fileSize = chatFile.size;
    let currentEnd = startFromOffset !== undefined ? startFromOffset : fileSize;

    // Read chunks from end to start
    while (currentEnd > 0 && !cancelled) {
      const chunkStart = Math.max(0, currentEnd - CHUNK_SIZE);
      const chunkEnd = currentEnd;
      
      // Read the chunk
      const slice = chatFile.slice(chunkStart, chunkEnd);
      let chunkBytes = new Uint8Array(await slice.arrayBuffer());
      
      // Prepend carry bytes from previous chunk
      if (carryBytes) {
        const combined = new Uint8Array(chunkBytes.length + carryBytes.length);
        combined.set(chunkBytes);
        combined.set(carryBytes, chunkBytes.length);
        chunkBytes = combined;
        carryBytes = null;
      }

      // Split into lines (reverse)
      const isFirstChunk = chunkStart === 0;
      const { lines, lineEndOffsets, carryBytes: newCarry } = splitBytesIntoLinesReverse(
        chunkBytes,
        decoder,
        isFirstChunk
      );
      
      carryBytes = newCarry;

      // Process lines in reverse order (they're already reversed from splitBytesIntoLinesReverse)
      for (let i = 0; i < lines.length; i++) {
        if (cancelled) break;
        
        const line = lines[i];
        // Calculate actual offset in file
        const lineOffset = chunkStart + lineEndOffsets[i];
        
        const message = parser.feedLineReverse(line, lineOffset);
        
        if (message) {
          // Create stored message
          const storedMsg: StoredMessage = {
            id: formatMessageId(chatId, message.offset),
            chatId,
            offset: message.offset,
            dateMs: message.dateMs,
            author: message.author,
            text: message.text,
            isSystem: message.isSystem,
            mediaFilename: message.mediaFilename,
            mediaType: message.mediaType,
          };
          
          pendingMessages.push(storedMsg);
          totalMessages++;
          
          // Track participants
          if (message.author) {
            participants.add(message.author);
          }
          
          // Track oldest date
          if (oldestDateMs === null || message.dateMs < oldestDateMs) {
            oldestDateMs = message.dateMs;
          }
          
          // Update date stats (use local time for user-expected calendar)
          const dateStr = formatDateKey(message.dateMs);
          const existing = dateStats.get(dateStr);
          if (existing) {
            // Since we're going backwards, this message is older
            existing.firstOffset = message.offset;
            existing.firstDateMs = message.dateMs;
            existing.messageCount++;
          } else {
            dateStats.set(dateStr, {
              id: `${chatId}:${dateStr}`,
              chatId,
              dateStr,
              firstOffset: message.offset,
              lastOffset: message.offset,
              firstDateMs: message.dateMs,
              lastDateMs: message.dateMs,
              messageCount: 1,
            });
          }
          
          // Batch write to DB
          if (pendingMessages.length >= BATCH_SIZE) {
            await addMessages(pendingMessages);
            
            // Send messages to main thread for immediate display
            self.postMessage({
              type: 'messages',
              messages: pendingMessages,
            } as WorkerMessagesMessage);
            
            pendingMessages = [];
          }
          
          // Report progress
          if (totalMessages % PROGRESS_INTERVAL === 0) {
            const percent = Math.round((bytesProcessed / chatTxtSize) * 100);
            self.postMessage({
              type: 'progress',
              percent,
              messageCount: totalMessages,
              currentOffset: lineOffset, // Pass current reading position
              oldestDateMs,
            } as WorkerProgressMessage);
          }
        }
      }

      bytesProcessed += (chunkEnd - chunkStart);
      currentEnd = chunkStart;
    }

    // Write remaining messages
    if (pendingMessages.length > 0 && !cancelled) {
      await addMessages(pendingMessages);
      self.postMessage({
        type: 'messages',
        messages: pendingMessages,
      } as WorkerMessagesMessage);
    }

    // Write date index entries
    if (!cancelled) {
      for (const entry of dateStats.values()) {
        await updateDateIndex(entry);
      }
    }

    // Report completion
    if (!cancelled) {
      self.postMessage({
        type: 'complete',
        totalMessages,
        participants: Array.from(participants),
        format: parser.getFormat(),
      } as WorkerCompleteMessage);
    }

  } catch (error) {
    self.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : 'Import failed',
    } as WorkerErrorMessage);
  }
}

// Handle messages from main thread
self.onmessage = async (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;
  
  switch (msg.type) {
    case 'start':
      await runImport(
        msg.chatId,
        msg.chatTxtSize,
        msg.format,
        msg.mediaFilenames,
        msg.startFromOffset
      );
      break;
      
    case 'cancel':
      cancelled = true;
      break;
  }
};

export {};
