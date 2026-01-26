import { useTheme } from '../../hooks/useTheme';
import { BackIcon } from '../icons';

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

// Sun icon for light theme
const SunIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
    <path d="M12 7c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zM2 13h2c.55 0 1-.45 1-1s-.45-1-1-1H2c-.55 0-1 .45-1 1s.45 1 1 1zm18 0h2c.55 0 1-.45 1-1s-.45-1-1-1h-2c-.55 0-1 .45-1 1s.45 1 1 1zM11 2v2c0 .55.45 1 1 1s1-.45 1-1V2c0-.55-.45-1-1-1s-1 .45-1 1zm0 18v2c0 .55.45 1 1 1s1-.45 1-1v-2c0-.55-.45-1-1-1s-1 .45-1 1zM5.99 4.58a.996.996 0 00-1.41 0 .996.996 0 000 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41L5.99 4.58zm12.37 12.37a.996.996 0 00-1.41 0 .996.996 0 000 1.41l1.06 1.06c.39.39 1.03.39 1.41 0a.996.996 0 000-1.41l-1.06-1.06zm1.06-10.96a.996.996 0 000-1.41.996.996 0 00-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06zM7.05 18.36a.996.996 0 000-1.41.996.996 0 00-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06z" />
  </svg>
);

// Moon icon for dark theme
const MoonIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
    <path d="M12 3a9 9 0 109 9c0-.46-.04-.92-.1-1.36a5.389 5.389 0 01-4.4 2.26 5.403 5.403 0 01-3.14-9.8c-.44-.06-.9-.1-1.36-.1z" />
  </svg>
);

export default function SettingsPanel({ isOpen, onClose }: SettingsPanelProps) {
  const { theme, setTheme, isDark } = useTheme();

  if (!isOpen) return null;

  return (
    <div className="settings-panel">
      {/* Header */}
      <div className="settings-panel__header">
        <button onClick={onClose} className="settings-panel__back-btn">
          <BackIcon />
        </button>
        <h2 className="settings-panel__title">Settings</h2>
      </div>

      {/* Content */}
      <div className="settings-panel__content">
        {/* Theme Section */}
        <div className="settings-section">
          <h3 className="settings-section__title">Theme</h3>
          <p className="settings-section__desc">
            Choose how the app looks. Current: {isDark ? 'Dark' : 'Light'}
          </p>

          <div className="settings-theme-options">
            <button
              onClick={() => setTheme('light')}
              className={`settings-theme-btn ${theme === 'light' ? 'settings-theme-btn--active' : ''}`}
            >
              <SunIcon />
              <span>Light</span>
            </button>

            <button
              onClick={() => setTheme('dark')}
              className={`settings-theme-btn ${theme === 'dark' ? 'settings-theme-btn--active' : ''}`}
            >
              <MoonIcon />
              <span>Dark</span>
            </button>
          </div>
        </div>

        {/* About Section */}
        <div className="settings-section">
          <h3 className="settings-section__title">About</h3>
          <div className="settings-about">
            <p className="settings-about__text">
              WhatsApp Chat Export Viewer is a privacy-focused tool for viewing your exported WhatsApp conversations.
            </p>
            <ul className="settings-about__list">
              <li>100% local processing - your data never leaves your device</li>
              <li>Supports .zip and .txt exports</li>
              <li>View messages, images, videos, and documents</li>
              <li>Search through your chat history</li>
              <li>Jump to specific dates</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
