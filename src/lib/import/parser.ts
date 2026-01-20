/**
 * Streaming WhatsApp chat parser.
 * 
 * Supports:
 * - Android format: "DD/MM/YYYY, HH:MM - Author: Message"
 * - iOS format: "[DD/MM/YYYY, HH:MM:SS] Author: Message"
 * - Multiline messages (continuation lines)
 * - System messages (no author)
 * - Media attachment detection
 * 
 * Designed for:
 * - Forward parsing (start to end)
 * - Reverse parsing (end to start) for the reverse importer
 */

export interface ParsedMessage {
  offset: number; // Byte offset where this message starts
  date: Date;
  dateMs: number;
  author: string | null;
  text: string;
  isSystem: boolean;
  mediaFilename?: string;
  mediaType?: 'image' | 'video' | 'audio' | 'document';
}

export type ChatFormat = 'android' | 'ios' | 'unknown';

// Media file extensions and their types
const MEDIA_EXTENSIONS: Record<string, 'image' | 'video' | 'audio' | 'document'> = {
  jpg: 'image',
  jpeg: 'image',
  png: 'image',
  gif: 'image',
  webp: 'image',
  mp4: 'video',
  mov: 'video',
  avi: 'video',
  webm: 'video',
  '3gp': 'video',
  mp3: 'audio',
  ogg: 'audio',
  opus: 'audio',
  wav: 'audio',
  m4a: 'audio',
  pdf: 'document',
  doc: 'document',
  docx: 'document',
};

/**
 * Detect media type from filename
 */
export function getMediaType(filename: string): 'image' | 'video' | 'audio' | 'document' | undefined {
  const ext = filename.split('.').pop()?.toLowerCase();
  return ext ? MEDIA_EXTENSIONS[ext] : undefined;
}

/**
 * Find media filename mentioned in message text
 */
export function findMediaFilename(text: string, availableFiles?: Set<string>): string | undefined {
  // Common WhatsApp media filename patterns
  const patterns = [
    /IMG-\d+-WA\d+\.\w+/i,
    /VID-\d+-WA\d+\.\w+/i,
    /DOC-\d+-WA\d+\.\w+/i,
    /PTT-\d+-WA\d+\.\w+/i,
    /AUD-\d+-WA\d+\.\w+/i,
    /PHOTO-\d+-\d+-\d+-\d+\.\w+/i,
    /VIDEO-\d+-\d+-\d+-\d+\.\w+/i,
    /STK-\d+-WA\d+\.\w+/i,
    // Generic: <attached: filename.ext>
    /<attached:\s*([^>]+)>/i,
    // iOS style: <attached: 00000001-PHOTO-2024-01-01-12-00-00.jpg>
    /\d+-(?:PHOTO|VIDEO|AUDIO|DOC)-[\d-]+\.\w+/i,
  ];

  // Helper to find case-insensitive match in availableFiles
  const findInAvailable = (filename: string): string | undefined => {
    if (!availableFiles) return filename;
    
    // Try exact match first
    if (availableFiles.has(filename)) return filename;
    
    // Try case-insensitive match
    const lowerFilename = filename.toLowerCase();
    for (const file of availableFiles) {
      if (file.toLowerCase() === lowerFilename) {
        return file; // Return the actual filename from available files
      }
    }
    return undefined;
  };

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      // Handle <attached: filename> format
      const filename = match[1] || match[0];
      const cleanFilename = filename.trim();
      
      // If we have a list of available files, check it (case-insensitive)
      const actualFilename = findInAvailable(cleanFilename);
      if (availableFiles && !actualFilename) {
        continue;
      }
      
      return actualFilename || cleanFilename;
    }
  }

  // Also check if any available file is directly mentioned (case-insensitive)
  if (availableFiles) {
    const lowerText = text.toLowerCase();
    for (const file of availableFiles) {
      if (lowerText.includes(file.toLowerCase())) {
        return file;
      }
    }
  }

  return undefined;
}

// ============================================
// Message header detection (format-specific)
// ============================================

// Android: "DD/MM/YYYY, HH:MM - "
// Variations: DD/MM/YY, MM/DD/YYYY, etc.
const ANDROID_HEADER_REGEX = /^(\d{1,2}\/\d{1,2}\/\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)\s*-\s*/;

// iOS: "[DD/MM/YYYY, HH:MM:SS] "
const IOS_HEADER_REGEX = /^\[(\d{1,2}\/\d{1,2}\/\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)\]\s*/;

/**
 * Detect the chat format from a sample of lines
 */
export function detectFormat(sampleLines: string[]): ChatFormat {
  let androidCount = 0;
  let iosCount = 0;

  for (const line of sampleLines) {
    if (ANDROID_HEADER_REGEX.test(line)) {
      androidCount++;
    } else if (IOS_HEADER_REGEX.test(line)) {
      iosCount++;
    }
  }

  if (iosCount > androidCount && iosCount > 0) {
    return 'ios';
  } else if (androidCount > 0) {
    return 'android';
  }
  return 'unknown';
}

/**
 * Parse a date string from the header
 */
function parseDate(dateStr: string, timeStr: string): Date {
  // Normalize date separators
  const dateParts = dateStr.split(/[/\-.]/);
  
  let day: number, month: number, year: number;
  
  // Try to detect format (DD/MM vs MM/DD)
  // Heuristic: if first number > 12, it's the day
  const first = parseInt(dateParts[0], 10);
  const second = parseInt(dateParts[1], 10);
  
  if (first > 12) {
    // DD/MM/YYYY
    day = first;
    month = second - 1;
  } else if (second > 12) {
    // MM/DD/YYYY
    month = first - 1;
    day = second;
  } else {
    // Assume DD/MM/YYYY (more common globally)
    day = first;
    month = second - 1;
  }
  
  year = parseInt(dateParts[2], 10);
  if (year < 100) {
    year += 2000; // Handle 2-digit years
  }

  // Parse time
  let hours = 0, minutes = 0, seconds = 0;
  const timeMatch = timeStr.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([APap][Mm]))?/);
  
  if (timeMatch) {
    hours = parseInt(timeMatch[1], 10);
    minutes = parseInt(timeMatch[2], 10);
    seconds = timeMatch[3] ? parseInt(timeMatch[3], 10) : 0;
    
    // Handle AM/PM
    const ampm = timeMatch[4]?.toUpperCase();
    if (ampm === 'PM' && hours < 12) {
      hours += 12;
    } else if (ampm === 'AM' && hours === 12) {
      hours = 0;
    }
  }

  return new Date(year, month, day, hours, minutes, seconds);
}

/**
 * Parse a single line and extract header info if present
 */
export interface HeaderParseResult {
  isHeader: boolean;
  date?: Date;
  dateMs?: number;
  author?: string | null;
  textStart?: number; // Index where message text starts
  format?: ChatFormat;
}

export function parseLineHeader(line: string, preferredFormat?: ChatFormat): HeaderParseResult {
  // Try iOS format first if preferred or unknown
  if (preferredFormat !== 'android') {
    const iosMatch = line.match(IOS_HEADER_REGEX);
    if (iosMatch) {
      const date = parseDate(iosMatch[1], iosMatch[2]);
      const afterHeader = line.substring(iosMatch[0].length);
      const colonIndex = afterHeader.indexOf(':');
      
      let author: string | null = null;
      let textStart = iosMatch[0].length;
      
      if (colonIndex > 0 && colonIndex < 50) {
        // Has author
        author = afterHeader.substring(0, colonIndex).trim();
        textStart = iosMatch[0].length + colonIndex + 1;
        
        // Skip leading space after colon
        if (line[textStart] === ' ') {
          textStart++;
        }
      }
      
      return {
        isHeader: true,
        date,
        dateMs: date.getTime(),
        author,
        textStart,
        format: 'ios',
      };
    }
  }

  // Try Android format
  const androidMatch = line.match(ANDROID_HEADER_REGEX);
  if (androidMatch) {
    const date = parseDate(androidMatch[1], androidMatch[2]);
    const afterHeader = line.substring(androidMatch[0].length);
    const colonIndex = afterHeader.indexOf(':');
    
    let author: string | null = null;
    let textStart = androidMatch[0].length;
    
    if (colonIndex > 0 && colonIndex < 50) {
      // Has author
      author = afterHeader.substring(0, colonIndex).trim();
      textStart = androidMatch[0].length + colonIndex + 1;
      
      // Skip leading space after colon
      if (line[textStart] === ' ') {
        textStart++;
      }
    }
    
    return {
      isHeader: true,
      date,
      dateMs: date.getTime(),
      author,
      textStart,
      format: 'android',
    };
  }

  return { isHeader: false };
}

/**
 * Check if a line is a message header (quick check without full parsing)
 */
export function isMessageHeader(line: string, format?: ChatFormat): boolean {
  if (format === 'ios') {
    return IOS_HEADER_REGEX.test(line);
  } else if (format === 'android') {
    return ANDROID_HEADER_REGEX.test(line);
  }
  // Unknown format: try both
  return ANDROID_HEADER_REGEX.test(line) || IOS_HEADER_REGEX.test(line);
}

// ============================================
// Forward parser (for tail preview)
// ============================================

/**
 * Parse a chunk of text into messages (forward direction)
 */
export function parseMessagesForward(
  text: string,
  startOffset: number,
  format?: ChatFormat,
  availableMedia?: Set<string>
): { messages: ParsedMessage[]; detectedFormat: ChatFormat } {
  const lines = text.split('\n');
  const messages: ParsedMessage[] = [];
  
  const encoder = new TextEncoder();
  
  let currentMessage: Partial<ParsedMessage> | null = null;
  let currentTextLines: string[] = [];
  let detectedFormat: ChatFormat = format || 'unknown';
  let lineOffset = startOffset;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineStart = lineOffset;
    lineOffset += encoder.encode(line).length + 1; // +1 for newline

    const headerResult = parseLineHeader(line, detectedFormat);


    // Start new message
    if (headerResult.isHeader) {
      // Finalize previous message if exists
      if (currentMessage && currentMessage.date) {
        currentMessage.text = currentTextLines.join('\n').trim();
        currentMessage.isSystem = currentMessage.author === null;
        
        // Detect media
        const mediaFilename = findMediaFilename(currentMessage.text, availableMedia);
        if (mediaFilename) {
          currentMessage.mediaFilename = mediaFilename;
          currentMessage.mediaType = getMediaType(mediaFilename);
        }
        
        messages.push(currentMessage as ParsedMessage);
      }

      // Update detected format
      if (headerResult.format && detectedFormat === 'unknown') {
        detectedFormat = headerResult.format;
      }

      // Start new message
      currentMessage = {
        offset: lineStart,
        date: headerResult.date,
        dateMs: headerResult.dateMs,
        author: headerResult.author ?? null,
      };
      currentTextLines = [line.substring(headerResult.textStart || 0)];
    } else if (currentMessage) {
      // Continuation line
      currentTextLines.push(line);
    }
  }

  // Don't forget the last message
  if (currentMessage && currentMessage.date) {
    currentMessage.text = currentTextLines.join('\n').trim();
    currentMessage.isSystem = currentMessage.author === null;
    
    const mediaFilename = findMediaFilename(currentMessage.text, availableMedia);
    if (mediaFilename) {
      currentMessage.mediaFilename = mediaFilename;
      currentMessage.mediaType = getMediaType(mediaFilename);
    }
    
    messages.push(currentMessage as ParsedMessage);
  }

  return { messages, detectedFormat };
}

// ============================================
// Reverse parser (for reverse importer)
// ============================================

/**
 * Reverse parser state - accumulates lines until a header is found
 */
export class ReverseParser {
  private format: ChatFormat;
  private availableMedia?: Set<string>;
  private pendingLines: string[] = [];
  private pendingOffset: number = 0;

  constructor(format: ChatFormat = 'unknown', availableMedia?: Set<string>) {
    this.format = format;
    this.availableMedia = availableMedia;
  }

  /**
   * Feed a line (in reverse order, from bottom to top)
   * Returns a parsed message if a complete message is found
   */
  feedLineReverse(line: string, lineStartOffset: number): ParsedMessage | null {
    const headerResult = parseLineHeader(line, this.format);

    if (headerResult.isHeader) {
      // Update format if we detect it
      if (headerResult.format && this.format === 'unknown') {
        this.format = headerResult.format;
      }

      // We found a header - this completes a message
      // The pending lines are continuations of THIS message
      const textParts = [line.substring(headerResult.textStart || 0)];
      
      // Add pending lines (they're already in reverse order, so reverse them back)
      textParts.push(...this.pendingLines.reverse());
      
      const text = textParts.join('\n').trim();
      
      const message: ParsedMessage = {
        offset: lineStartOffset,
        date: headerResult.date!,
        dateMs: headerResult.dateMs!,
        author: headerResult.author ?? null,
        text,
        isSystem: headerResult.author === null,
      };

      // Detect media
      const mediaFilename = findMediaFilename(text, this.availableMedia);
      if (mediaFilename) {
        message.mediaFilename = mediaFilename;
        message.mediaType = getMediaType(mediaFilename);
      }

      // Reset pending
      this.pendingLines = [];
      this.pendingOffset = 0;

      return message;
    } else {
      // This is a continuation line - add to pending
      this.pendingLines.push(line);
      if (this.pendingOffset === 0) {
        this.pendingOffset = lineStartOffset;
      }
      return null;
    }
  }

  /**
   * Get the detected format
   */
  getFormat(): ChatFormat {
    return this.format;
  }

  /**
   * Check if there are pending lines (incomplete message at start of file)
   */
  hasPending(): boolean {
    return this.pendingLines.length > 0;
  }
}

// ============================================
// Utilities for byte-level line splitting
// ============================================

const NEWLINE_BYTE = 0x0A; // \n

/**
 * Find all newline positions in a Uint8Array
 */
export function findNewlinePositions(bytes: Uint8Array): number[] {
  const positions: number[] = [];
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === NEWLINE_BYTE) {
      positions.push(i);
    }
  }
  return positions;
}

/**
 * Split bytes into lines at newline boundaries
 * Returns { lines, carry } where carry is partial line at the boundary
 */
export function splitBytesIntoLines(
  bytes: Uint8Array,
  decoder: TextDecoder,
  isLastChunk: boolean = false
): { lines: string[]; lineOffsets: number[]; carryBytes: Uint8Array | null } {
  const newlinePositions = findNewlinePositions(bytes);
  const lines: string[] = [];
  const lineOffsets: number[] = [];
  
  let start = 0;
  for (const nlPos of newlinePositions) {
    const lineBytes = bytes.slice(start, nlPos);
    // Handle \r\n
    const line = decoder.decode(lineBytes).replace(/\r$/, '');
    lines.push(line);
    lineOffsets.push(start);
    start = nlPos + 1;
  }

  // Handle remaining bytes (partial line)
  let carryBytes: Uint8Array | null = null;
  if (start < bytes.length) {
    if (isLastChunk) {
      // No more data coming, treat remainder as final line
      const line = decoder.decode(bytes.slice(start)).replace(/\r$/, '');
      lines.push(line);
      lineOffsets.push(start);
    } else {
      // Save for next chunk
      carryBytes = bytes.slice(start);
    }
  }

  return { lines, lineOffsets, carryBytes };
}

/**
 * For reverse reading: split bytes into lines from end to start
 */
export function splitBytesIntoLinesReverse(
  bytes: Uint8Array,
  decoder: TextDecoder,
  isFirstChunk: boolean = false
): { lines: string[]; lineEndOffsets: number[]; carryBytes: Uint8Array | null } {
  const newlinePositions = findNewlinePositions(bytes);
  const lines: string[] = [];
  const lineEndOffsets: number[] = [];

  // Process from end to start
  let end = bytes.length;
  
  for (let i = newlinePositions.length - 1; i >= 0; i--) {
    const nlPos = newlinePositions[i];
    const lineBytes = bytes.slice(nlPos + 1, end);
    const line = decoder.decode(lineBytes).replace(/\r$/, '');
    
    if (line.length > 0 || end !== bytes.length) { // Skip trailing empty line
      lines.push(line);
      lineEndOffsets.push(nlPos + 1);
    }
    
    end = nlPos;
  }

  // Handle remaining bytes at start (partial line that continues from previous chunk)
  let carryBytes: Uint8Array | null = null;
  if (end > 0) {
    if (isFirstChunk) {
      // This is the start of the file, treat as complete line
      const line = decoder.decode(bytes.slice(0, end)).replace(/\r$/, '');
      lines.push(line);
      lineEndOffsets.push(0);
    } else {
      // Save for previous chunk (will be prepended)
      carryBytes = bytes.slice(0, end);
    }
  }

  return { lines, lineEndOffsets, carryBytes };
}
