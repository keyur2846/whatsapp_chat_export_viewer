import { useState } from 'react';
import {
  SmileyIcon,
  AttachIcon,
  MicrophoneIcon,
  SendIcon,
  CancelIcon,
  GifIcon,
  StickerIcon,
  AttachRoomsIcon,
  AttachContactsIcon,
  AttachDocumentIcon,
  AttachCameraIcon,
  AttachImageIcon,
} from '../icons';

const attachButtons = [
  { Icon: AttachRoomsIcon, label: 'Choose room' },
  { Icon: AttachContactsIcon, label: 'Choose contact' },
  { Icon: AttachDocumentIcon, label: 'Choose document' },
  { Icon: AttachCameraIcon, label: 'Use camera' },
  { Icon: AttachImageIcon, label: 'Choose image' },
];

interface ChatInputProps {
  disabled?: boolean;
}

export default function ChatInput({ disabled = false }: ChatInputProps) {
  const [showAttach, setShowAttach] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const [inputValue, setInputValue] = useState('');

  const handleAttachClick = () => {
    setShowAttach(!showAttach);
    setShowEmojis(false);
  };

  const handleEmojiClick = () => {
    setShowEmojis(!showEmojis);
    setShowAttach(false);
  };

  return (
    <div className="chat__footer">
      <div className="chat__input-wrapper">
        {/* Close emoji button - only shown when emoji panel is open */}
        {showEmojis && (
          <button
            aria-label="Close emojis"
            onClick={() => setShowEmojis(false)}
            className="chat__input-btn"
          >
            <CancelIcon className="chat__input-icon" />
          </button>
        )}

        {/* Emoji button */}
        <button
          aria-label="Emojis"
          onClick={handleEmojiClick}
          className="chat__input-btn"
          disabled={disabled}
        >
          <SmileyIcon
            className={`chat__input-icon ${showEmojis ? 'chat__input-icon--highlight' : ''}`}
          />
        </button>

        {/* GIF and Sticker buttons - only shown when emoji panel is open */}
        {showEmojis && (
          <>
            <button aria-label="Choose GIF" className="chat__input-btn">
              <GifIcon className="chat__input-icon" />
            </button>
            <button aria-label="Choose sticker" className="chat__input-btn">
              <StickerIcon className="chat__input-icon" />
            </button>
          </>
        )}

        {/* Attach button with popup */}
        <div className="chat__attach-wrapper">
          <button
            aria-label="Attach"
            onClick={handleAttachClick}
            className="chat__input-btn"
            disabled={disabled}
          >
            <AttachIcon
              className={`chat__input-icon ${showAttach ? 'chat__input-icon--pressed' : ''}`}
            />
          </button>

          {/* Attach popup */}
          <div className={`chat__attach ${showAttach ? 'chat__attach--active' : ''}`}>
            {attachButtons.map((btn, index) => (
              <button
                className="chat__attach-btn"
                aria-label={btn.label}
                key={btn.label}
                style={{ transitionDelay: `${(attachButtons.length - 1 - index) * 0.05}s` }}
              >
                <btn.Icon className="chat__attach-icon" />
              </button>
            ))}
          </div>
        </div>

        {/* Text input */}
        <input
          className="chat__input"
          placeholder="Type a message"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          disabled={disabled}
        />

        {/* Mic/Send button toggle */}
        {inputValue.trim() ? (
          <button
            aria-label="Send message"
            className="chat__input-btn"
            disabled={disabled}
          >
            <SendIcon className="chat__input-icon" />
          </button>
        ) : (
          <button
            aria-label="Record voice note"
            className="chat__input-btn"
            disabled={disabled}
          >
            <MicrophoneIcon className="chat__input-icon" />
          </button>
        )}
      </div>
    </div>
  );
}
