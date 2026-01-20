/**
 * App - WhatsApp Chat Export Viewer
 * 
 * Features:
 * - Uses IndexedDB for all chat data
 * - Supports large file imports without backend (streaming)
 * - Persists across page refresh
 * - Includes logout/clear data feature
 */

import { useState, useEffect, useCallback } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import SidebarNavigation from './components/SidebarNavigation';
import ChatListPanel from './components/ChatListPanel';
import ChatViewer from './components/ChatViewer';
import EmptyState from './components/EmptyState';
import UploadModal from './components/UploadModal';
import HowToExportModal from './components/HowToExportModal';
import { useChats, useResumeImport, type StoredChatMeta } from './lib/import';
import { useMediaQuery } from './hooks/useMediaQuery';

function AppContent() {
  const { chats, isLoading, deleteChat, deleteAllChats, refresh } = useChats();
  const { pendingImports, resumeAll } = useResumeImport();
  
  const [selectedChat, setSelectedChat] = useState<StoredChatMeta | null>(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const isMobile = useMediaQuery('(max-width: 768px)');

  // Resume any incomplete imports on mount
  useEffect(() => {
    if (pendingImports.length > 0) {
      resumeAll();
    }
  }, [pendingImports.length, resumeAll]);

  // Handle selecting a chat
  const handleSelectChat = useCallback((id: string) => {
    const chat = chats.find(c => c.id === id);
    setSelectedChat(chat || null);
  }, [chats]);

  // Handle import complete
  const handleImportComplete = useCallback(async (chatId: string) => {
    await refresh();
    const chat = chats.find(c => c.id === chatId);
    if (chat) {
      setSelectedChat(chat);
    } else {
      // Chat may not be in state yet, refresh will update it
      setTimeout(async () => {
        await refresh();
      }, 100);
    }
    setIsUploadModalOpen(false);
  }, [chats, refresh]);

  // Handle deleting a chat
  const handleDeleteChat = useCallback(async (id: string) => {
    await deleteChat(id);
    if (selectedChat?.id === id) {
      setSelectedChat(null);
    }
  }, [deleteChat, selectedChat]);

  // Handle closing chat viewer
  const handleCloseChat = useCallback(() => {
    setSelectedChat(null);
  }, []);

  // Handle logout (clear all data)
  const handleLogout = useCallback(async () => {
    if (confirm('This will delete all chats and data stored on this device. Continue?')) {
      await deleteAllChats();
      setSelectedChat(null);
    }
  }, [deleteAllChats]);

  if (isLoading) {
    return (
      <div className="h-full flex items-center justify-center" style={{ backgroundColor: 'var(--wa-bg-app)' }}>
        <div className="flex flex-col items-center gap-4">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center"
            style={{ backgroundColor: 'var(--wa-bg-sidebar-header)' }}
          >
            <svg viewBox="0 0 24 24" height="24" width="24" style={{ color: 'var(--wa-icon-lighter)' }} fill="currentColor">
              <path d="M12.015,3c-4.969,0-8.986,3.923-8.986,8.773c0,2.375,0.963,4.529,2.529,6.136l1.233-1.42 c-1.125-1.171-1.822-2.748-1.822-4.48c0-3.675,3.09-6.666,6.892-6.666c3.801,0,6.892,2.991,6.892,6.666 c0,1.769-0.722,3.374-1.884,4.558l1.246,1.407c1.579-1.603,2.55-3.766,2.55-6.155C20.665,6.923,16.782,3,12.015,3z"></path>
            </svg>
          </div>
          <div
            className="w-32 h-1 rounded overflow-hidden"
            style={{ backgroundColor: 'var(--wa-bg-sidebar-header)' }}
          >
            <div
              className="h-full animate-progress-indeterminate"
              style={{ backgroundColor: 'var(--wa-accent)', width: '25%' }}
            ></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="h-full flex overflow-hidden"
      style={{
        backgroundColor: 'var(--wa-bg-app)',
        color: 'var(--wa-text-primary)'
      }}
    >
      {/* 1. Left Navigation Strip */}
      <SidebarNavigation onLogout={handleLogout} />

      {/* 2. Chat List Panel */}
      <ChatListPanel
        chats={chats.map(c => ({
          id: c.id,
          name: c.name,
          participants: c.participants,
          messageCount: c.messageCount,
          mediaCount: c.mediaCount,
          lastMessage: c.lastMessageText,
          lastMessageDate: new Date(c.lastMessageDateMs).toISOString(),
          dateRange: c.firstMessageDateMs ? {
            start: new Date(c.firstMessageDateMs).toISOString(),
            end: new Date(c.lastMessageDateMs).toISOString(),
          } : null,
          createdAt: new Date(c.createdAt).toISOString(),
        }))}
        selectedChatId={selectedChat?.id || null}
        onSelectChat={handleSelectChat}
        onAddChat={() => setIsUploadModalOpen(true)}
        onDeleteChat={handleDeleteChat}
        isCollapsed={!isMobile && isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(prev => !prev)}
        className={isMobile && selectedChat ? 'sidebar--hidden' : ''}
      />

      {/* 3. Main Chat Viewer */}
      {selectedChat ? (
        <ChatViewer
          chat={selectedChat}
          onClose={handleCloseChat}
        />
      ) : (
        !isMobile && (
          <EmptyState
            hasChats={chats.length > 0}
            onAddChat={() => setIsUploadModalOpen(true)}
            onOpenHelp={() => setIsHelpModalOpen(true)}
          />
        )
      )}

      {/* Modals */}
      <UploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onImportComplete={handleImportComplete}
        onOpenHelp={() => {
          setIsUploadModalOpen(false);
          setIsHelpModalOpen(true);
        }}
      />

      <HowToExportModal
        isOpen={isHelpModalOpen}
        onClose={() => setIsHelpModalOpen(false)}
      />
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

export default App;
