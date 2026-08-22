import {
  LayoutDashboard,
  Bot,
  Wrench,
  FileText,
  CheckSquare,
  Terminal,
  Layers,
  GitCompare,
  Briefcase,
  Settings,
  Shield,
  ChevronsLeft,
} from 'lucide-react';

export type ActiveNavTab =
  | 'dashboard'
  | 'agents'
  | 'scenarios'
  | 'evaluations'
  | 'executions'
  | 'versions'
  | 'comparison'
  | 'workspace'
  | 'settings';

interface SideNavBarProps {
  activeTab: ActiveNavTab;
  onTabChange: (tab: ActiveNavTab) => void;
  scenarioCount?: number;
  failureCount?: number;
  versionCount?: number;
  isOpen?: boolean;
  onClose?: () => void;
}

export const SideNavBar: React.FC<SideNavBarProps> = ({
  activeTab,
  onTabChange,
  scenarioCount,
  failureCount,
  versionCount,
  isOpen = false,
  onClose,
}) => {
  const mainNavItems: { id: ActiveNavTab; label: string; icon: React.FC<any>; count?: number }[] = [
    { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
    { id: 'agents', label: 'Agents', icon: Bot },
    { id: 'scenarios', label: 'Scenarios', icon: FileText, count: scenarioCount },
    { id: 'evaluations', label: 'Evaluations', icon: CheckSquare },
    { id: 'executions', label: 'Executions', icon: Terminal },
    { id: 'versions', label: 'Versions', icon: Layers, count: versionCount },
    { id: 'comparison', label: 'Compare', icon: GitCompare },
  ];

  const configNavItems: { id: ActiveNavTab; label: string; icon: React.FC<any> }[] = [
    { id: 'workspace', label: 'Workspace', icon: Briefcase },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleNavClick = (tab: ActiveNavTab) => {
    onTabChange(tab);
    if (onClose) {
      onClose();
    }
  };

  return (
    <>
      {/* Mobile backdrop overlay */}
      {isOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`app-sidebar glass-panel ${isOpen ? 'open' : ''}`}
      >
        {/* Brand Header */}
        <div
          style={{
            padding: '20px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid var(--border-subtle)',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img
              src="/logo.png"
              alt="Aegentix Logo"
              style={{
                width: 34,
                height: 34,
                borderRadius: 8,
                objectFit: 'contain',
                boxShadow: '0 2px 10px rgba(125, 211, 252, 0.25)',
              }}
            />
            <div>
              <h1
                style={{
                  fontSize: '1.15rem',
                  fontWeight: 800,
                  color: 'var(--primary)',
                  lineHeight: 1.1,
                  letterSpacing: '-0.02em',
                }}
              >
                Aegentix
              </h1>
              <p
                style={{
                  fontSize: '0.62rem',
                  fontWeight: 700,
                  color: 'var(--text-muted)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  marginTop: 2,
                }}
              >
                Enterprise AI Safety
              </p>
            </div>
          </div>

          {/* Close Button for Mobile (<< Arrows) */}
          <button
            className="sidebar-close-btn"
            onClick={onClose}
            aria-label="Close navigation"
            title="Close sidebar"
          >
            <ChevronsLeft size={18} />
          </button>
        </div>

      {/* Main Navigation List */}
      <div className="sidebar-nav-list" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '8px 0', overscrollBehavior: 'contain' }}>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          {mainNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <li key={item.id}>
                <button
                  onClick={() => handleNavClick(item.id)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '9px 18px',
                    border: 'none',
                    background: isActive ? 'var(--primary-light)' : 'transparent',
                    color: isActive ? 'var(--primary)' : 'var(--text-secondary)',
                    fontWeight: isActive ? 700 : 500,
                    fontSize: '0.875rem',
                    cursor: 'pointer',
                    borderLeft: isActive ? '3px solid var(--primary)' : '3px solid transparent',
                    transition: 'all 0.15s ease',
                    textAlign: 'left',
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive) e.currentTarget.style.backgroundColor = 'var(--bg-card-hover)';
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive) e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Icon size={18} color={isActive ? 'var(--primary)' : 'var(--text-muted)'} />
                    <span>{item.label}</span>
                  </div>

                  {item.count !== undefined && item.count > 0 && (
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontFamily: 'var(--font-mono)',
                        padding: '1px 6px',
                        borderRadius: 10,
                        background: isActive ? 'var(--primary-border)' : 'var(--bg-secondary)',
                        color: isActive ? 'var(--primary)' : 'var(--text-muted)',
                        fontWeight: 700,
                      }}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              </li>
            );
          })}

          {/* Configuration Section Header */}
          <li style={{ padding: '24px 18px 6px 18px' }}>
            <span
              style={{
                fontSize: '0.65rem',
                fontWeight: 700,
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
              }}
            >
              Configuration
            </span>
          </li>

          {configNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <li key={item.id}>
                <button
                  onClick={() => handleNavClick(item.id)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '9px 18px',
                    border: 'none',
                    background: isActive ? 'var(--primary-light)' : 'transparent',
                    color: isActive ? 'var(--primary)' : 'var(--text-secondary)',
                    fontWeight: isActive ? 700 : 500,
                    fontSize: '0.875rem',
                    cursor: 'pointer',
                    borderLeft: isActive ? '3px solid var(--primary)' : '3px solid transparent',
                    transition: 'all 0.15s ease',
                    textAlign: 'left',
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive) e.currentTarget.style.backgroundColor = 'var(--bg-card-hover)';
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive) e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  <Icon size={18} color={isActive ? 'var(--primary)' : 'var(--text-muted)'} />
                  <span>{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Bottom User Profile */}
      <div
        style={{
          padding: '14px 16px',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          background: 'var(--bg-sidebar)',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            width: 34,
            height: 34,
            borderRadius: '50%',
            background: 'var(--primary-light)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '0.8rem',
            fontWeight: 700,
            color: 'var(--primary)',
            overflow: 'hidden',
          }}
        >
          AU
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: '0.82rem',
              fontWeight: 700,
              color: 'var(--text-primary)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            Admin User
          </div>
          <div
            style={{
              fontSize: '0.7rem',
              color: 'var(--text-muted)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            admin@aegentix.io
          </div>
        </div>
      </div>
    </aside>
    </>
  );
};
