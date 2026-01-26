/**
 * Upload Modal - Uses the streaming import engine
 * 
 * Shows storage status and import progress.
 */

import { useState, useRef, useCallback } from 'react';
import { useImport, checkStorageStatus, type StorageStatus } from '../../lib/import';

interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportComplete: (chatId: string) => void;
  onOpenHelp: () => void;
}

export default function UploadModal({ isOpen, onClose, onImportComplete, onOpenHelp }: UploadModalProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [storageStatus, setStorageStatus] = useState<StorageStatus | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const { isImporting, progress, error, startImport, cancel } = useImport((chatId) => {
    onImportComplete(chatId);
  });

  // Check storage on mount
  useState(() => {
    checkStorageStatus().then(setStorageStatus);
  });

  const handleFile = useCallback(async (file: File) => {
    const validExtensions = ['.zip', '.txt'];
    const hasValidExtension = validExtensions.some(ext =>
      file.name.toLowerCase().endsWith(ext)
    );

    if (!hasValidExtension) {
      return;
    }

    const chatId = await startImport(file);
    if (chatId) {
      onImportComplete(chatId);
      onClose();
    }
  }, [startImport, onImportComplete, onClose]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const file = e.dataTransfer.files[0];
    if (file) {
      handleFile(file);
    }
  }, [handleFile]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  if (!isOpen) return null;

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  return (
    <div className="wa-modal-overlay">
      <div className="wa-modal flex flex-col">
        {/* Header */}
        <div className="wa-modal__header">
          <h2 className="wa-modal__title">Add WhatsApp Chat</h2>
          <button
            onClick={() => { cancel(); onClose(); }}
            disabled={isImporting && progress?.stage === 'saving'}
            className="wa-modal__close-btn"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="wa-modal__body flex-1 overflow-y-auto">
          {/* Storage Status */}
          {storageStatus && (
            <div className="mb-4 p-3 bg-[var(--wa-bg-chat)] rounded-lg text-sm">
              <div className="flex justify-between text-[var(--wa-text-secondary)]">
                <span>Available storage:</span>
                <span className={storageStatus.remaining > 1024 * 1024 * 1024 ? 'text-[var(--wa-accent)]' : 'text-yellow-500'}>
                  {formatBytes(storageStatus.remaining)}
                </span>
              </div>
              {!storageStatus.persistent && (
                <div className="mt-1 text-xs text-yellow-500">
                  Storage may be cleared by browser. Grant storage permission for persistence.
                </div>
              )}
            </div>
          )}

          {/* Dropzone */}
          <div
            onClick={() => !isImporting && fileInputRef.current?.click()}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            className={`
              wa-dropzone
              ${isDragging ? 'wa-dropzone--active' : ''}
              ${isImporting ? 'wa-dropzone--loading' : ''}
            `}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".zip,.txt"
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
              className="hidden"
            />

            <div className="wa-dropzone__content">
              {isImporting ? (
                <>
                  <div className="wa-dropzone__progress">
                    <div className="wa-dropzone__progress-bar">
                      <div
                        className="wa-dropzone__progress-fill"
                        style={{ width: `${progress?.percent || 0}%` }}
                      />
                    </div>
                    <p className="wa-dropzone__progress-text">{progress?.percent || 0}%</p>
                  </div>
                  <p className="wa-dropzone__status">{progress?.message || 'Processing...'}</p>
                  {progress?.messageCount && (
                    <p className="text-[var(--wa-text-secondary)] text-xs">
                      {progress.messageCount.toLocaleString()} messages indexed
                    </p>
                  )}
                </>
              ) : (
                <>
                  <svg
                    className="wa-dropzone__icon w-12 h-12"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                    />
                  </svg>
                  <div className="wa-dropzone__text">
                    <p className="wa-dropzone__title">
                      Drop your chat export here
                    </p>
                    <p className="wa-dropzone__subtitle">
                      or click to browse (.zip or .txt)
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="wa-modal__help">
            <button
              onClick={onOpenHelp}
              className="wa-modal__help-link"
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
                <line x1="12" y1="17" x2="12.01" y2="17"></line>
              </svg>
              Need help exporting your chat?
            </button>
          </div>

          {/* Error */}
          {error && (
            <div className="wa-modal__error">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="wa-modal__footer">
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
          </svg>
          All processing happens locally. Your data never leaves your device.
        </div>
      </div>
    </div>
  );
}
