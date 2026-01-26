import { WhatsAppIcon, LockIcon } from '../icons';

interface EmptyStateProps {
  hasChats: boolean;
  onAddChat: () => void;
  onOpenHelp: () => void;
}

// Help icon (question mark in circle)
const HelpIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
);

// Plus icon
const PlusIcon = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
  </svg>
);

export default function EmptyState({ hasChats, onAddChat, onOpenHelp }: EmptyStateProps) {
  return (
    <div className="empty-state wa-chat-bg">
      <div className="empty-state__content">
        {/* WhatsApp Icon */}
        <div className="empty-state__icon">
          <WhatsAppIcon className="w-10 h-10" />
        </div>

        {/* Title */}
        <h2 className="empty-state__title">
          WhatsApp Chat Viewer
        </h2>
        
        {/* Subtitle */}
        <p className="empty-state__subtitle">
          {hasChats 
            ? 'Select a chat from the sidebar to view messages'
            : 'Upload your WhatsApp chat export to get started. Your data stays 100% private - everything is processed locally in your browser.'
          }
        </p>

        {/* Add chat button - prominent for first-time users */}
        {!hasChats && (
          <div className="empty-state__actions">
            <button onClick={onAddChat} className="empty-state__primary-btn">
              <PlusIcon />
              Add Your First Chat
            </button>

            <button onClick={onOpenHelp} className="empty-state__help-link">
              <HelpIcon />
              How to export chat?
            </button>
          </div>
        )}

        {/* Privacy badge */}
        <div className="empty-state__privacy">
          <LockIcon className="w-4 h-4" />
          <span>End-to-end privacy - Your data never leaves your device</span>
        </div>
      </div>
    </div>
  );
}
