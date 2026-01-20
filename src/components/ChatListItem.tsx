import { useState, useRef, useEffect, useCallback } from 'react';
import { DownArrowIcon } from './icons';
import type { StoredChat } from '../lib/import';

interface ChatListItemProps {
  chat: StoredChat;
  isSelected: boolean;
  onSelect: () => void;
  onDelete: () => void;
}

export default function ChatListItem({ chat, isSelected, onSelect, onDelete }: ChatListItemProps) {
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const firstMenuItemRef = useRef<HTMLButtonElement>(null);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowMenu(false);
      }
    };
    if (showMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      // Focus first menu item when menu opens
      firstMenuItemRef.current?.focus();
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showMenu]);

  // Handle keyboard navigation for the chat item
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect();
    }
  }, [onSelect]);

  // Handle keyboard navigation for the menu
  const handleMenuKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setShowMenu(false);
      menuButtonRef.current?.focus();
    } else if (e.key === 'Tab' && !e.shiftKey) {
      // Trap focus within menu
      const menuItems = menuRef.current?.querySelectorAll('button');
      if (menuItems && document.activeElement === menuItems[menuItems.length - 1]) {
        e.preventDefault();
        (menuItems[0] as HTMLElement).focus();
      }
    } else if (e.key === 'Tab' && e.shiftKey) {
      const menuItems = menuRef.current?.querySelectorAll('button');
      if (menuItems && document.activeElement === menuItems[0]) {
        e.preventDefault();
        (menuItems[menuItems.length - 1] as HTMLElement).focus();
      }
    }
  }, []);

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    } else if (date.toDateString() === yesterday.toDateString()) {
      return 'Yesterday';
    }
    return date.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: '2-digit' });
  };

  // Generate avatar initials
  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(word => word[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  };

  // Generate consistent color from name
  const getAvatarColor = (name: string) => {
    const colors = [
      '#00a884', '#53bdeb', '#ff6b6b', '#feca57', '#5f27cd',
      '#00d2d3', '#ff9ff3', '#54a0ff', '#c8d6e5', '#ff7f50'
    ];
    const index = name.charCodeAt(0) % colors.length;
    return colors[index];
  };

  return (
    <div
      className={`sidebar-contact group ${isSelected ? 'sidebar-contact--active' : ''} ${showMenu ? 'sidebar-contact--menu-open' : ''}`}
      onClick={onSelect}
      onKeyDown={handleKeyDown}
      role="option"
      aria-selected={isSelected}
      tabIndex={0}
      aria-label={`Chat with ${chat.name}. Last message: ${chat.lastMessage || `${chat.messageCount} messages`}. ${formatDate(chat.lastMessageDate)}`}
    >
      {/* Avatar */}
      <div className="sidebar-contact__avatar" aria-hidden="true">
        <div 
          className="w-[49px] h-[49px] rounded-full flex items-center justify-center text-white font-medium text-lg"
          style={{ backgroundColor: getAvatarColor(chat.name) }}
        >
          {getInitials(chat.name)}
        </div>
      </div>
      
      {/* Content */}
      <div className="sidebar-contact__content">
        <div className="sidebar-contact__row">
          <span className="sidebar-contact__name">{chat.name}</span>
          <span className="sidebar-contact__time" aria-label={`Last message ${formatDate(chat.lastMessageDate)}`}>
            {formatDate(chat.lastMessageDate)}
          </span>
        </div>
        
        <div className="sidebar-contact__row">
          <p className="sidebar-contact__message">
            {chat.lastMessage || `${chat.messageCount} messages`}
          </p>
          
          {/* Icons and dropdown */}
          <div className="sidebar-contact__icons">
            {/* Dropdown trigger */}
            <div className="relative" ref={menuRef} onKeyDown={handleMenuKeyDown}>
              <button
                ref={menuButtonRef}
                onClick={(e) => {
                  e.stopPropagation();
                  setShowMenu(!showMenu);
                }}
                className="sidebar-contact__dropdown-btn"
                aria-label={`Options for ${chat.name}`}
                aria-expanded={showMenu}
                aria-haspopup="menu"
              >
                <DownArrowIcon className="w-[18px] h-[18px]" />
              </button>
              
              {/* Dropdown menu */}
              {showMenu && (
                <div 
                  className="wa-dropdown right-0 top-6" 
                  role="menu"
                  aria-label="Chat options"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button 
                    ref={firstMenuItemRef}
                    className="wa-dropdown__item"
                    role="menuitem"
                    onClick={() => {
                      setShowMenu(false);
                      // Archive action placeholder
                    }}
                  >
                    Archive chat
                  </button>
                  <button 
                    className="wa-dropdown__item"
                    role="menuitem"
                    onClick={() => {
                      setShowMenu(false);
                      // Mute action placeholder
                    }}
                  >
                    Mute notifications
                  </button>
                  <button 
                    className="wa-dropdown__item text-red-400 hover:text-red-300"
                    role="menuitem"
                    onClick={() => {
                      setShowMenu(false);
                      onDelete();
                    }}
                  >
                    Delete chat
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
