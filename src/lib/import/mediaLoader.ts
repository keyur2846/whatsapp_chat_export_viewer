/**
 * Media Loader - On-demand extraction from stored zip
 * 
 * Extracts individual media files from the stored zip when needed.
 * Implements LRU caching to keep memory bounded.
 */

import { BlobReader, ZipReader, BlobWriter } from '@zip.js/zip.js';

import {
  getFileOPFS,
  getMediaIndex,
  STORAGE_FILES,
} from './storage';

// LRU Cache for blob URLs
const MAX_CACHE_SIZE = 50; // Max number of cached URLs
const urlCache = new Map<string, { url: string; chatId: string; accessTime: number }>();
const cacheOrder: string[] = [];

/**
 * Get a blob URL for a media file
 * Returns cached URL if available, otherwise extracts from zip
 */
export async function getMediaBlobUrl(
  chatId: string,
  mediaFilename: string
): Promise<string | null> {
  const cacheKey = `${chatId}:${mediaFilename}`;

  // Check cache
  const cached = urlCache.get(cacheKey);
  if (cached) {
    // Update access time
    cached.accessTime = Date.now();
    // Move to end of order
    const idx = cacheOrder.indexOf(cacheKey);
    if (idx > -1) {
      cacheOrder.splice(idx, 1);
    }
    cacheOrder.push(cacheKey);
    return cached.url;
  }

  // Extract from zip
  try {
    const url = await extractMediaFile(chatId, mediaFilename);
    if (!url) return null;

    // Add to cache
    urlCache.set(cacheKey, {
      url,
      chatId,
      accessTime: Date.now(),
    });
    cacheOrder.push(cacheKey);

    // Evict old entries if cache is full
    while (cacheOrder.length > MAX_CACHE_SIZE) {
      const oldestKey = cacheOrder.shift();
      if (oldestKey) {
        const entry = urlCache.get(oldestKey);
        if (entry) {
          URL.revokeObjectURL(entry.url);
          urlCache.delete(oldestKey);
        }
      }
    }

    return url;
  } catch (error) {
    console.error(`Failed to extract media ${mediaFilename}:`, error);
    return null;
  }
}

/**
 * Extract a single media file from the stored zip
 */
async function extractMediaFile(
  chatId: string,
  mediaFilename: string
): Promise<string | null> {
  // Get media index
  const mediaIndex = await getMediaIndex(chatId);
  if (!mediaIndex) {
    console.warn('Media index not found for chat:', chatId);
    return null;
  }

  // Case-insensitive lookup in media index
  let entry = mediaIndex[mediaFilename];
  if (!entry) {
    // Try case-insensitive match
    const lowerFilename = mediaFilename.toLowerCase();
    for (const [key, value] of Object.entries(mediaIndex)) {
      if (key.toLowerCase() === lowerFilename) {
        entry = value;
        break;
      }
    }
  }
  
  if (!entry) {
    console.warn('Media file not in index:', mediaFilename);
    return null;
  }

  // Get stored zip
  const zipFile = await getFileOPFS(chatId, STORAGE_FILES.ZIP);
  if (!zipFile) {
    console.warn('Stored zip not found for chat:', chatId);
    return null;
  }

  // Open zip and find entry
  const zipReader = new ZipReader(new BlobReader(zipFile));
  
  try {
    const entries = await zipReader.getEntries();
    const zipEntry = entries.find(e => e.filename === entry.zipEntryName);

    if (!zipEntry || zipEntry.directory) {
      console.warn('Entry not found in zip:', entry.zipEntryName);
      return null;
    }

    // Extract to blob - getData exists on FileEntry (non-directory)
    const getData = zipEntry.getData;
    if (!getData) {
      console.warn('Entry has no getData method:', entry.zipEntryName);
      return null;
    }

    const blob = await getData.call(zipEntry, new BlobWriter(entry.mimeType)) as Blob;
    return URL.createObjectURL(blob);
  } finally {
    await zipReader.close();
  }
}

/**
 * Preload media for a list of filenames (for visible messages)
 */
export async function preloadMedia(
  chatId: string,
  filenames: string[]
): Promise<void> {
  // Filter to ones not already cached
  const toLoad = filenames.filter(f => !urlCache.has(`${chatId}:${f}`));
  
  // Load in parallel (with concurrency limit)
  const CONCURRENCY = 3;
  for (let i = 0; i < toLoad.length; i += CONCURRENCY) {
    const batch = toLoad.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map(f => getMediaBlobUrl(chatId, f)));
  }
}

/**
 * Clear all cached media URLs for a chat
 */
export function clearMediaCache(chatId: string): void {
  const keysToDelete: string[] = [];
  
  for (const [key, entry] of urlCache.entries()) {
    if (entry.chatId === chatId) {
      URL.revokeObjectURL(entry.url);
      keysToDelete.push(key);
    }
  }
  
  for (const key of keysToDelete) {
    urlCache.delete(key);
    const idx = cacheOrder.indexOf(key);
    if (idx > -1) {
      cacheOrder.splice(idx, 1);
    }
  }
}

/**
 * Clear entire media cache
 */
export function clearAllMediaCache(): void {
  for (const entry of urlCache.values()) {
    URL.revokeObjectURL(entry.url);
  }
  urlCache.clear();
  cacheOrder.length = 0;
}

/**
 * Get cache stats (for debugging)
 */
export function getMediaCacheStats(): { size: number; maxSize: number } {
  return {
    size: urlCache.size,
    maxSize: MAX_CACHE_SIZE,
  };
}
