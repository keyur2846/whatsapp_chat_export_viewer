import { useState, useRef, useCallback } from 'react';
import { SearchIcon, BackIcon, ChatIcon } from './icons';
import ChatListItem from './ChatListItem';
import { useTheme } from '../hooks/useTheme';
import type { StoredChat } from '../lib/import';

interface ChatListPanelProps {
  chats: StoredChat[];
  selectedChatId: string | null;
  onSelectChat: (id: string) => void;
  onAddChat: () => void;
  onDeleteChat: (id: string) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  className?: string;
}

// Expand icon (chevron right)
const ExpandIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
  </svg>
);

// Collapse icon (chevron left)
const CollapseIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
  </svg>
);

export default function ChatListPanel({
  chats,
  selectedChatId,
  onSelectChat,
  onAddChat,
  onDeleteChat,
  isCollapsed,
  onToggleCollapse,
  className = '',
}: ChatListPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | 'unread' | 'groups'>('all');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const chatListRef = useRef<HTMLDivElement>(null);
  const { toggleTheme, isDark } = useTheme();
  
  const isEmpty = chats.length === 0;

  const handleSearchFocus = useCallback(() => {
    setIsSearchFocused(true);
  }, []);

  const handleSearchBlur = useCallback(() => {
    if (!searchQuery) {
      setIsSearchFocused(false);
    }
  }, [searchQuery]);

  const handleBackClick = useCallback(() => {
    setSearchQuery('');
    setIsSearchFocused(false);
    searchInputRef.current?.blur();
  }, []);

  // Keyboard navigation for chat list
  const handleChatListKeyDown = useCallback((e: React.KeyboardEvent) => {
    const chatItems = chatListRef.current?.querySelectorAll('[role="option"]');
    if (!chatItems || chatItems.length === 0) return;

    const currentIndex = Array.from(chatItems).findIndex(
      item => item === document.activeElement
    );

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIndex = currentIndex < chatItems.length - 1 ? currentIndex + 1 : 0;
      (chatItems[nextIndex] as HTMLElement).focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIndex = currentIndex > 0 ? currentIndex - 1 : chatItems.length - 1;
      (chatItems[prevIndex] as HTMLElement).focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      (chatItems[0] as HTMLElement).focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      (chatItems[chatItems.length - 1] as HTMLElement).focus();
    }
  }, []);

  // Filter chats based on search query
  const filteredChats = chats.filter(chat => 
    chat.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Collapsed view - minimal sidebar
  if (isCollapsed) {
    return (
      <div className="sidebar sidebar--collapsed" role="navigation" aria-label="Chat list (collapsed)">
        <div className="sidebar-collapsed__content">
          <button
            onClick={onToggleCollapse}
            className="sidebar-collapsed__expand-btn hidden md:flex"
            title="Expand sidebar"
            aria-label="Expand sidebar"
          >
            <ExpandIcon />
          </button>
          
          <button
            onClick={onAddChat}
            className="sidebar-collapsed__action-btn"
            title="Add new chat"
            aria-label="Add new chat"
          >
            <ChatIcon className="w-6 h-6" />
          </button>
          
          <button
            onClick={toggleTheme}
            className="sidebar-collapsed__action-btn"
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {isDark ? (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
            ) : (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
              </svg>
            )}
          </button>

          {/* Show chat count if there are chats */}
          {chats.length > 0 && (
            <div className="sidebar-collapsed__chat-count">
              {chats.length}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`sidebar ${isEmpty ? 'sidebar--empty' : ''} ${className}`} role="navigation" aria-label="Chat list">
      {/* Header */}
      <header className="sidebar__header">
        <h1 className="sidebar__title">Chats</h1>
        <div className="sidebar__actions" role="toolbar" aria-label="Chat actions">
          <button
            onClick={onAddChat}
            className="wa-icon-btn"
            title="New chat"
            aria-label="Add new chat"
          >
            <ChatIcon className="w-6 h-6" />
          </button>
          
          <button
            onClick={toggleTheme}
            className="wa-icon-btn"
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-pressed={isDark}
          >
            {isDark ? (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
            ) : (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
              </svg>
            )}
          </button>
          
          {/* Collapse button - only show when there are no chats or user can collapse */}
          <button
            onClick={onToggleCollapse}
            className="wa-icon-btn hidden md:flex"
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <CollapseIcon />
          </button>
        </div>
      </header>

      {/* Search Bar */}
      <div className="sidebar__search" role="search">
        <div className={`wa-search-wrapper ${isSearchFocused ? 'wa-search-wrapper--focused' : ''}`}>
          <button 
            className={`wa-search-icon-btn ${isSearchFocused ? 'wa-search-icon-btn--back' : ''}`}
            onClick={isSearchFocused ? handleBackClick : undefined}
            aria-label={isSearchFocused ? 'Clear search' : 'Search'}
            tabIndex={isSearchFocused ? 0 : -1}
          >
            {isSearchFocused ? (
              <BackIcon className="w-6 h-6 text-[var(--wa-accent)]" />
            ) : (
              <SearchIcon className="w-6 h-6" aria-hidden="true" />
            )}
          </button>
          <input
            ref={searchInputRef}
            type="search"
            placeholder="Search or start new chat"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={handleSearchFocus}
            onBlur={handleSearchBlur}
            className="wa-search-input"
            aria-label="Search chats"
          />
        </div>
      </div>

      {/* Filter Chips */}
      <div className="sidebar__filters" role="tablist" aria-label="Filter chats">
        {(['all', 'unread', 'groups'] as const).map((filter) => (
          <button
            key={filter}
            onClick={() => setActiveFilter(filter)}
            className={`sidebar__filter-chip ${activeFilter === filter ? 'sidebar__filter-chip--active' : ''}`}
            role="tab"
            aria-selected={activeFilter === filter}
            aria-controls="chat-list"
          >
            {filter.charAt(0).toUpperCase() + filter.slice(1)}
          </button>
        ))}
      </div>

      {/* Chat list */}
      <div 
        ref={chatListRef}
        id="chat-list"
        className="sidebar__contacts" 
        role="listbox"
        aria-label={`${filteredChats.length} chats`}
        onKeyDown={handleChatListKeyDown}
        tabIndex={-1}
      >
        {filteredChats.length === 0 ? (
          <div className="sidebar__empty" role="status" aria-live="polite">
            {searchQuery ? (
              <p>No chats found for "{searchQuery}"</p>
            ) : (
              <>
                <p>No chats yet.</p>
                <p className="mt-1">
                  Click the <ChatIcon className="inline w-4 h-4 mx-1" aria-hidden="true" /> icon to add one.
                </p>
              </>
            )}
          </div>
        ) : (
          filteredChats.map(chat => (
            <ChatListItem
              key={chat.id}
              chat={chat}
              isSelected={selectedChatId === chat.id}
              onSelect={() => onSelectChat(chat.id)}
              onDelete={() => onDeleteChat(chat.id)}
            />
          ))
        )}
      </div>
    </div>
  );
}
