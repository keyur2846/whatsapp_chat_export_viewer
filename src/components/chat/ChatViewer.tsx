/**
 * Virtualized Chat Viewer
 * 
 * Uses react-virtuoso for efficient rendering of large message lists.
 * Messages are loaded from IndexedDB on demand.
 */

import { useState, useEffect, useRef, useMemo, useCallback, forwardRef } from 'react';
import { Virtuoso, type VirtuosoHandle } from 'react-virtuoso';

import { useMessages, useMediaUrl } from '../../lib/import/hooks';
import { getAvailableDates, getDateOffset, ensureDateIndex, type StoredMessage, type StoredChatMeta } from '../../lib/import';
import CalendarPicker from '../ui/CalendarPicker';
import ImageLightbox from '../ui/ImageLightbox';
import { SearchIcon, BackIcon } from '../icons';

interface ChatViewerProps {
  chat: StoredChatMeta;
  onClose: () => void;
}

// WhatsApp participant colors
const PARTICIPANT_COLORS = [
  '#00a884', '#53bdeb', '#e9a03c', '#d95cd9',
  '#7fcd91', '#e76e6e', '#78c4fa', '#f5b849',
  '#9fa8da', '#ce93d8', '#80cbc4', '#ffab91',
];

// Memoized Virtuoso List component with padding (defined outside to prevent remounts)
const VirtuosoList = forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ style, children, ...props }, ref) => (
    <div
      ref={ref}
      style={{ ...style, padding: '20px 5%' }}
      {...props}
    >
      {children}
    </div>
  )
);
VirtuosoList.displayName = 'VirtuosoList';

export default function ChatViewer({ chat, onClose }: ChatViewerProps) {
  const { messages, isLoading, isLoadingOlder, isLoadingNewer, hasOlder, hasNewer, firstItemIndex, loadOlder, loadNewer, jumpToOffset } = useMessages(chat.id, chat.isImportComplete);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [isRebuildingDates, setIsRebuildingDates] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  
  const virtuosoRef = useRef<VirtuosoHandle>(null);
  const [atBottom, setAtBottom] = useState(true);
  // Track if initial scroll has happened to avoid followOutput fighting
  const [initialScrollDone, setInitialScrollDone] = useState(false);

  // Focus search input when shown
  useEffect(() => {
    if (showSearch && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [showSearch]);

  // Detect "me" (the user who exported the chat)
  const detectedUser = useMemo(() => {
    const counts: Record<string, number> = {};
    messages.forEach(m => {
      if (m.author) {
        counts[m.author] = (counts[m.author] || 0) + 1;
      }
    });
    
    const authors = Object.entries(counts);
    if (authors.length === 0) return null;
    
    if (authors.length === 2) {
      authors.sort((a, b) => a[1] - b[1]); // Sort ascending
      return authors[0][0]; // Least frequent = "me"
    }
    
    let maxCount = 0;
    let user: string | null = null;
    for (const [author, count] of authors) {
      if (count > maxCount) {
        maxCount = count;
        user = author;
      }
    }
    return user;
  }, [messages]);

  // Assign colors to participants
  const participantColors = useMemo(() => {
    const colors: Record<string, string> = {};
    chat.participants.forEach((p: string, i: number) => {
      colors[p] = PARTICIPANT_COLORS[i % PARTICIPANT_COLORS.length];
    });
    return colors;
  }, [chat.participants]);

  // Load available dates for calendar (and rebuild index if needed)
  useEffect(() => {
    let cancelled = false;
    
    const loadDates = async () => {
      // First, ensure date index is up to date (migrates UTC to local time)
      setIsRebuildingDates(true);
      try {
        await ensureDateIndex(chat.id);
      } catch (e) {
        console.error('Failed to ensure date index:', e);
      }
      
      if (cancelled) return;
      
      // Now load the available dates
      const dates = await getAvailableDates(chat.id);
      if (!cancelled) {
        setAvailableDates(dates);
        setIsRebuildingDates(false);
      }
    };
    
    loadDates();
    
    return () => { cancelled = true; };
  }, [chat.id]);

  // Handle date selection
  const handleDateSelect = useCallback(async (dateStr: string) => {
    setSelectedDate(dateStr);
    setShowCalendar(false);
    
    if (!dateStr) return;
    
    const offset = await getDateOffset(chat.id, dateStr);
    if (offset !== null) {
      await jumpToOffset(offset);
    }
  }, [chat.id, jumpToOffset]);

  // Filter messages by search
  const filteredMessages = useMemo(() => {
    if (!searchQuery.trim()) return messages;
    const query = searchQuery.toLowerCase();
    return messages.filter(m =>
      m.text.toLowerCase().includes(query) ||
      m.author?.toLowerCase().includes(query)
    );
  }, [messages, searchQuery]);

  // Group messages with date separators
  const itemsWithSeparators = useMemo(() => {
    const result: { type: 'date' | 'message'; data: StoredMessage | Date; key: string }[] = [];
    let lastDate: string | null = null;

    filteredMessages.forEach((msg) => {
      const dateStr = new Date(msg.dateMs).toDateString();
      if (dateStr !== lastDate) {
        result.push({
          type: 'date',
          data: new Date(msg.dateMs),
          key: `date-${msg.offset}`,
        });
        lastDate = dateStr;
      }
      result.push({
        type: 'message',
        data: msg,
        key: `msg-${msg.offset}`,
      });
    });
    return result;
  }, [filteredMessages]);

  // Load more when scrolling to top
  const handleStartReached = useCallback(() => {
    if (hasOlder && !isLoadingOlder) {
      loadOlder();
    }
  }, [hasOlder, isLoadingOlder, loadOlder]);

  // Load more when scrolling to bottom (after date jump)
  const handleEndReached = useCallback(() => {
    if (hasNewer && !isLoadingNewer) {
      loadNewer();
    }
  }, [hasNewer, isLoadingNewer, loadNewer]);

  // Fallback: trigger loadOlder when near the top of the visible range
  const handleRangeChanged = useCallback((range: { startIndex: number; endIndex: number }) => {
    // If the first visible item is within 5 items of the start, load older
    if (range.startIndex <= firstItemIndex + 5 && hasOlder && !isLoadingOlder) {
      loadOlder();
    }
  }, [firstItemIndex, hasOlder, isLoadingOlder, loadOlder]);

  // Memoize Virtuoso components to prevent remounts on every render
  const virtuosoComponents = useMemo(() => ({
    List: VirtuosoList,
    Header: () => (
      isLoadingOlder ? (
        <div className="flex justify-center py-4">
          <div className="flex items-center gap-2 bg-[var(--wa-bg-sidebar-header)] px-4 py-2 rounded-lg shadow-lg">
            <div className="w-4 h-4 border-2 border-[var(--wa-accent)] border-t-transparent rounded-full animate-spin" />
            <span className="text-[var(--wa-text-secondary)] text-sm">Loading older messages...</span>
          </div>
        </div>
      ) : hasOlder && !chat.isImportComplete ? (
        <div className="flex justify-center py-4">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 border-2 border-[var(--wa-accent)] border-t-transparent rounded-full animate-spin" />
            <span className="text-[var(--wa-text-secondary)] text-xs">Importing older messages...</span>
          </div>
        </div>
      ) : null
    ),
    Footer: () => (
      isLoadingNewer ? (
        <div className="flex justify-center py-4">
          <div className="flex items-center gap-2 bg-[var(--wa-bg-sidebar-header)] px-4 py-2 rounded-lg shadow-lg">
            <div className="w-4 h-4 border-2 border-[var(--wa-accent)] border-t-transparent rounded-full animate-spin" />
            <span className="text-[var(--wa-text-secondary)] text-sm">Loading newer messages...</span>
          </div>
        </div>
      ) : null
    ),
  }), [isLoadingOlder, isLoadingNewer, hasOlder, chat.isImportComplete]);

  return (
    <div className="chat__body">
      {/* Header */}
      <div className="chat__header">
        {/* Back Button (Mobile Only via CSS display: none on desktop) */}
        <button className="chat__back-btn md:hidden" onClick={onClose}>
          <BackIcon className="w-6 h-6" />
        </button>

        <div className="chat__avatar-wrapper">
          <div className="chat__avatar">
            <svg viewBox="0 0 212 212" height="24" width="24">
              <path fill="currentColor" d="M106.251,168.414c25.48,0,49.969-5.584,70.52-15.062c-3.159-26.679-24.167-48.169-51.533-52.541 c16.949-6.326,29.088-22.61,29.088-41.914c0-24.792-20.098-44.89-44.89-44.89s-44.89,20.098-44.89,44.89 c0,19.304,12.139,35.589,29.088,41.914c-27.366,4.372-48.374,25.862-51.533,52.541C63.093,163.639,83.966,168.414,106.251,168.414z"></path>
            </svg>
          </div>
        </div>

        <div className="chat__contact-wrapper">
          <h2 className="chat__contact-name">{chat.name}</h2>
          <p className="chat__contact-desc">
            {chat.messageCount.toLocaleString()} messages
            {!chat.isImportComplete && ' (importing...)'}
          </p>
        </div>

        <div className="chat__actions">
          <button
            onClick={() => { setShowSearch(!showSearch); setShowCalendar(false); }}
            className={`chat__action ${showSearch ? 'chat__action--active' : ''}`}
            title="Search"
          >
            <SearchIcon className="w-6 h-6" />
          </button>
          <button
            onClick={() => { setShowCalendar(!showCalendar); setShowSearch(false); }}
            className={`chat__action ${showCalendar ? 'chat__action--active' : ''}`}
            title="Jump to date"
          >
            <svg viewBox="0 0 24 24" height="24" width="24" fill="none" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </button>
          <div className="w-[1px] h-[24px] bg-[var(--wa-border)] mx-1 hidden md:block"></div>
          <button
            onClick={onClose}
            className="chat__action hidden md:flex"
            title="Close chat"
          >
            <svg viewBox="0 0 24 24" height="24" width="24">
              <path fill="currentColor" d="M19.1 17.2l-5.3-5.3 5.3-5.3-1.8-1.8-5.3 5.4-5.3-5.3-1.8 1.8 5.3 5.3-5.3 5.3 1.8 1.8 5.3-5.3 5.3 5.3z"></path>
            </svg>
          </button>
        </div>
      </div>

      {/* Search bar */}
      {showSearch && (
        <div className="chat__search-panel">
          <div className="wa-search-wrapper w-full">
            <button 
              className="wa-search-icon-btn"
              onClick={() => setShowSearch(false)}
            >
              <BackIcon className="w-6 h-6 text-[var(--wa-accent)]" />
            </button>
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search messages..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="wa-search-input"
            />
          </div>
        </div>
      )}

      {/* Calendar dropdown */}
      {showCalendar && (
        <div className="chat__calendar-dropdown">
          {isRebuildingDates ? (
            <div className="flex items-center justify-center p-8 bg-[#233138]">
              <div className="flex items-center gap-3 text-[var(--wa-text-secondary)]">
                <div className="w-5 h-5 border-2 border-[var(--wa-accent)] border-t-transparent rounded-full animate-spin" />
                <span className="text-sm">Preparing calendar...</span>
              </div>
            </div>
          ) : (
            <CalendarPicker
              availableDates={availableDates}
              selectedDate={selectedDate}
              onDateSelect={handleDateSelect}
            />
          )}
        </div>
      )}

      {/* Loading indicator for initial load */}
      {isLoading && messages.length === 0 && (
        <div className="absolute top-[60px] left-1/2 -translate-x-1/2 z-40 bg-[var(--wa-bg-sidebar-header)] px-4 py-2 rounded-lg shadow-lg">
          <div className="flex items-center gap-2 text-[var(--wa-text-secondary)] text-sm">
            <div className="w-4 h-4 border-2 border-[var(--wa-accent)] border-t-transparent rounded-full animate-spin" />
            Loading messages...
          </div>
        </div>
      )}

      {/* Messages with Virtuoso */}
      <div
        className="chat__content wa-chat-bg"
        onClick={() => { setShowCalendar(false); setShowSearch(false); }}
      >
        <Virtuoso
          ref={virtuosoRef}
          style={{ height: '100%', width: '100%' }}
          data={itemsWithSeparators}
          firstItemIndex={firstItemIndex}
          startReached={handleStartReached}
          endReached={handleEndReached}
          rangeChanged={handleRangeChanged}
          followOutput={initialScrollDone && atBottom && !hasNewer ? 'smooth' : false}
          atBottomStateChange={(bottom) => {
            setAtBottom(bottom);
            if (!initialScrollDone) setInitialScrollDone(true);
          }}
          initialTopMostItemIndex={itemsWithSeparators.length - 1}
          increaseViewportBy={{ top: 200, bottom: 200 }}
          components={virtuosoComponents}
          itemContent={(_index, item) => {
            if (item.type === 'date') {
              return <DateSeparator date={item.data as Date} />;
            }
            const msg = item.data as StoredMessage;
            const isMe = detectedUser ? msg.author === detectedUser : false;
            return (
              <MessageBubbleV2
                message={msg}
                chatId={chat.id}
                isMe={isMe}
                participantColor={msg.author ? participantColors[msg.author] : '#8696a0'}
              />
            );
          }}
        />
      </div>

      {/* Input Area (Visual Only) */}
      <div className="chat__footer">
        <div className="chat__input-wrapper w-full">
          <button className="chat__input-btn">
            <svg viewBox="0 0 24 24" height="24" width="24" className="chat__input-icon">
              <path fill="currentColor" d="M19,11h-6V5h-2v6H5v2h6v6h2v-6h6V11z"></path>
            </svg>
          </button>
          <div className="flex-1 bg-[var(--wa-bg-input)] rounded-lg h-[42px] flex items-center px-4">
            <span className="text-[var(--wa-text-secondary)] text-[15px]">Type a message</span>
          </div>
          <button className="chat__input-btn">
            <svg viewBox="0 0 24 24" height="24" width="24" className="chat__input-icon">
              <path fill="currentColor" d="M11.999,14.942c2.001,0,3.531-1.53,3.531-3.531V4.35c0-2.001-1.53-3.531-3.531-3.531 S8.469,2.35,8.469,4.35v7.061C8.469,13.412,9.999,14.942,11.999,14.942z M18.237,11.412c0,3.531-2.942,6.002-6.237,6.002 s-6.237-2.471-6.237-6.002H3.761c0,4.001,3.178,7.297,7.061,7.885v3.884h2.354v-3.884c3.884-0.588,7.061-3.884,7.061-7.885 L18.237,11.412z"></path>
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================
// Date Separator
// ============================================

function DateSeparator({ date }: { date: Date }) {
  const formatDate = (d: Date) => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (d.toDateString() === today.toDateString()) {
      return 'TODAY';
    } else if (d.toDateString() === yesterday.toDateString()) {
      return 'YESTERDAY';
    }
    return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase();
  };

  return (
    <div className="wa-date-separator">
      <div className="wa-date-pill">
        {formatDate(date)}
      </div>
    </div>
  );
}

// ============================================
// Message Bubble (with on-demand media loading)
// ============================================

interface MessageBubbleV2Props {
  message: StoredMessage;
  chatId: string;
  isMe: boolean;
  participantColor: string;
}

function MessageBubbleV2({ message, chatId, isMe, participantColor }: MessageBubbleV2Props) {
  const { url: mediaUrl, isLoading: isLoadingMedia } = useMediaUrl(
    message.mediaFilename ? chatId : null,
    message.mediaFilename
  );
  const [showLightbox, setShowLightbox] = useState(false);

  const formatTime = (dateMs: number) => {
    return new Date(dateMs).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  };

  // System messages
  if (message.isSystem) {
    return (
      <div className="wa-msg-system-wrapper">
        <div className="wa-msg-system">
          {message.text}
        </div>
      </div>
    );
  }

  const hasImage = mediaUrl && message.mediaType === 'image';

  // Check if this is a media-only message (no meaningful text)
  const isMediaOnly = message.mediaFilename && (!message.text || message.text.includes('(file attached)') || message.text.includes('<attached:'));

  return (
    <div className={`wa-msg-wrapper ${isMe ? 'wa-msg-wrapper--out' : 'wa-msg-wrapper--in'}`}>
      <div
        className={`wa-msg ${isMe ? 'wa-msg--out' : 'wa-msg--in'} ${hasImage ? 'wa-msg--media' : 'wa-msg--tail'}`}
      >
        {/* Sender name - show for non-image messages from others */}
        {!hasImage && !isMe && message.author && (
          <div className="wa-msg-author" style={{ color: participantColor }}>
            {message.author}
          </div>
        )}

        {/* Sender name overlay for images from others */}
        {hasImage && !isMe && message.author && (
          <div className="wa-msg-image-author" style={{ color: participantColor }}>
            {message.author}
          </div>
        )}

        {/* Loading indicator for media */}
        {isLoadingMedia && message.mediaFilename && (
          <div className="wa-msg-loading">
            <div className="wa-msg-loading-spinner" />
          </div>
        )}

        {/* Image */}
        {mediaUrl && message.mediaType === 'image' && (
          <div className="wa-msg-image-wrapper">
            <img
              src={mediaUrl}
              alt="Shared image"
              className="wa-msg-image"
              onClick={() => setShowLightbox(true)}
              loading="lazy"
            />
            <div className="wa-msg-image-footer">
              <span className="wa-msg-footer" style={{ float: 'none', marginLeft: 0 }}>
                {formatTime(message.dateMs)}
                {isMe && <DoubleCheck read />}
              </span>
            </div>
          </div>
        )}

        {/* Lightbox */}
        {showLightbox && mediaUrl && message.mediaType === 'image' && (
          <ImageLightbox
            imageUrl={mediaUrl}
            senderName={message.author || undefined}
            timestamp={new Date(message.dateMs)}
            onClose={() => setShowLightbox(false)}
          />
        )}

        {/* Video */}
        {mediaUrl && message.mediaType === 'video' && (
          <div className="wa-msg-video-wrapper">
            <video src={mediaUrl} controls preload="metadata" className="wa-msg-video" />
          </div>
        )}

        {/* Audio */}
        {mediaUrl && message.mediaType === 'audio' && (
          <div className="wa-msg-audio-wrapper">
            <div className="wa-msg-audio-icon">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
                <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
              </svg>
            </div>
            <audio src={mediaUrl} controls preload="metadata" className="wa-msg-audio" />
          </div>
        )}

        {/* Document */}
        {mediaUrl && message.mediaType === 'document' && (
          <a
            href={mediaUrl}
            download={message.mediaFilename}
            className="wa-msg-document"
          >
            <div className="wa-msg-document-icon">
              <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z" />
                <path d="M14 2v6h6" />
              </svg>
            </div>
            <div className="wa-msg-document-info">
              <div className="wa-msg-document-name">{message.mediaFilename || 'Document'}</div>
              <div className="wa-msg-document-type">Document</div>
            </div>
          </a>
        )}

        {/* Placeholder for media that couldn't load */}
        {message.mediaFilename && !mediaUrl && !isLoadingMedia && (
          <div className="wa-msg-media-placeholder">
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
              <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z" />
            </svg>
            {message.mediaFilename}
          </div>
        )}

        {/* Text content - only show if not a media-only message or if there's actual text */}
        {!hasImage && !isMediaOnly && (
          <div className="wa-msg-text">
            {message.text}
            <span className="wa-msg-footer">
              {formatTime(message.dateMs)}
              {isMe && <DoubleCheck read />}
            </span>
          </div>
        )}

        {/* Media-only message timestamp */}
        {!hasImage && isMediaOnly && (
          <div className="wa-msg-footer" style={{ float: 'none', marginLeft: 0, display: 'flex', justifyContent: 'flex-end' }}>
            {formatTime(message.dateMs)}
            {isMe && <DoubleCheck read />}
          </div>
        )}
      </div>
    </div>
  );
}

// Checkmark component
const DoubleCheck = ({ read = false }: { read?: boolean }) => (
  <svg viewBox="0 0 16 15" width="16" height="15" className="inline-block ml-1">
    <path fill={read ? "#53bdeb" : "currentColor"} d="M15.01 3.316l-.478-.372a.365.365 0 0 0-.51.063L8.666 9.879a.32.32 0 0 1-.484.033l-.358-.325a.319.319 0 0 0-.484.032l-.378.483a.418.418 0 0 0 .036.541l1.32 1.266c.143.14.361.125.484-.033l6.272-8.048a.365.365 0 0 0-.063-.51zm-4.1 0l-.478-.372a.365.365 0 0 0-.51.063L4.566 9.879a.32.32 0 0 1-.484.033L1.891 7.769a.366.366 0 0 0-.515.006l-.423.433a.364.364 0 0 0 .006.514l3.258 3.185c.143.14.361.125.484-.033l6.272-8.048a.365.365 0 0 0-.063-.51z" />
  </svg>
);
