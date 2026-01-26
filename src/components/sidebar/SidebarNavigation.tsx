interface NavItemProps {
  icon: React.ReactNode;
  isActive?: boolean;
  onClick?: () => void;
  title: string;
}

const NavItem = ({ icon, isActive, onClick, title }: NavItemProps) => (
  <button
    onClick={onClick}
    title={title}
    className={`sidebar-nav__item ${isActive ? 'sidebar-nav__item--active' : ''}`}
  >
    {isActive && <div className="sidebar-nav__indicator" />}
    <div className={`sidebar-nav__icon-wrapper ${!isActive ? 'sidebar-nav__icon-wrapper--hover' : ''}`}>
      {icon}
    </div>
  </button>
);

// Chat icon
const ChatNavIcon = () => (
  <svg viewBox="0 0 24 24" height="24" width="24" preserveAspectRatio="xMidYMid meet">
    <path fill="currentColor" d="M19.005,3.175H4.674C3.642,3.175,3,3.789,3,4.821V21.02 l3.544-3.514h12.461c1.033,0,2.064-1.06,2.064-2.093V4.821C21.068,3.789,20.037,3.175,19.005,3.175z M14.016,13.044H7.041V11.1 h6.975V13.044z M17.016,9.044H7.041V7.1h9.975V9.044z" />
  </svg>
);

// Settings icon
const SettingsNavIcon = () => (
  <svg viewBox="0 0 24 24" height="24" width="24" preserveAspectRatio="xMidYMid meet">
    <path fill="currentColor" d="M12 15.5A3.5 3.5 0 0 1 8.5 12 3.5 3.5 0 0 1 12 8.5a3.5 3.5 0 0 1 3.5 3.5 3.5 3.5 0 0 1-3.5 3.5m7.43-2.53c.04-.32.07-.64.07-.97 0-.33-.03-.66-.07-1l2.11-1.63c.19-.15.24-.42.12-.64l-2-3.46c-.12-.22-.39-.31-.61-.22l-2.49 1c-.52-.39-1.06-.73-1.69-.98l-.37-2.65A.506.506 0 0 0 14 2h-4c-.25 0-.46.18-.5.42l-.37 2.65c-.63.25-1.17.59-1.69.98l-2.49-1c-.22-.09-.49 0-.61.22l-2 3.46c-.13.22-.07.49.12.64L4.57 11c-.04.34-.07.67-.07 1 0 .33.03.65.07.97l-2.11 1.66c-.19.15-.25.42-.12.64l2 3.46c.12.22.39.3.61.22l2.49-1.01c.52.4 1.06.74 1.69.99l.37 2.65c.04.24.25.42.5.42h4c.25 0 .46-.18.5-.42l.37-2.65c.63-.26 1.17-.59 1.69-.99l2.49 1.01c.22.08.49 0 .61-.22l2-3.46c.12-.22.07-.49-.12-.64l-2.11-1.66z" />
  </svg>
);

// Logout icon
const LogoutNavIcon = () => (
  <svg viewBox="0 0 24 24" height="24" width="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

interface SidebarNavigationProps {
  onSettingsClick?: () => void;
  isSettingsOpen?: boolean;
  onLogout?: () => void;
}

export default function SidebarNavigation({ onSettingsClick, isSettingsOpen, onLogout }: SidebarNavigationProps) {
  return (
    <div className="sidebar-nav">
      {/* Top Icons */}
      <div className="sidebar-nav__group">
        <NavItem
          title="Chats"
          isActive={!isSettingsOpen}
          icon={<ChatNavIcon />}
        />
      </div>

      {/* Bottom Icons */}
      <div className="sidebar-nav__group">
        <NavItem
          title="Settings"
          isActive={isSettingsOpen}
          onClick={onSettingsClick}
          icon={<SettingsNavIcon />}
        />
        {onLogout && (
          <NavItem
            title="Logout / Clear Data"
            isActive={false}
            onClick={onLogout}
            icon={<LogoutNavIcon />}
          />
        )}
        <NavItem
          title="Profile"
          isActive={false}
          icon={
            <div className="sidebar-nav__avatar">
              U
            </div>
          }
        />
      </div>
    </div>
  );
}
