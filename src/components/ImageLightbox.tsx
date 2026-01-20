import { useEffect, useCallback } from 'react';

interface ImageLightboxProps {
  imageUrl: string;
  senderName?: string;
  timestamp?: Date;
  onClose: () => void;
}

export default function ImageLightbox({ imageUrl, senderName, timestamp, onClose }: ImageLightboxProps) {
  const formatTime = (date: Date) => {
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    }
  }, [onClose]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [handleKeyDown]);

  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = imageUrl;
    link.download = 'image';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div 
      className="lightbox"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
    >
      {/* Header bar */}
      <div 
        className="lightbox__header"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-4">
          {/* Close button */}
          <button
            onClick={onClose}
            className="lightbox__btn"
            aria-label="Close"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          {/* Sender info */}
          <div className="flex items-center gap-3">
            <div className="lightbox__avatar">
              {senderName ? senderName.charAt(0).toUpperCase() : 'U'}
            </div>
            <div>
              <div className="lightbox__sender-name">
                {senderName || 'Unknown'}
              </div>
              {timestamp && (
                <div className="lightbox__timestamp">
                  {formatTime(timestamp)}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2">
          {/* Download button */}
          <button
            onClick={handleDownload}
            className="lightbox__btn"
            aria-label="Download"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
          </button>
        </div>
      </div>

      {/* Image container */}
      <div 
        className="lightbox__content"
        onClick={onClose}
      >
        <img
          src={imageUrl}
          alt="Full size preview"
          className="lightbox__image"
          onClick={(e) => e.stopPropagation()}
        />
      </div>
    </div>
  );
}
