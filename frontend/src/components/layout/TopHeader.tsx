import React, { useState, useRef, useEffect } from 'react';
import {
  Bell,
  HelpCircle,
  RotateCw,
  ChevronDown,
  Plus,
  ArrowRight,
  Check,
  Sun,
  Moon,
  Menu,
} from 'lucide-react';
import { AgentModel, AgentVersionModel } from '../../types';
import { useTheme } from '../../context/ThemeContext';

interface TopHeaderProps {
  agents: AgentModel[];
  selectedAgent: AgentModel | null;
  selectedVersion: AgentVersionModel | null;
  onSelectAgent: (agentId: string) => void;
  onSelectVersion: (versionId: string) => void;
  onRunEvaluation: () => void;
  onOpenGenerateModal: () => void;
  onOpenCreateAgentModal: () => void;
  onOpenCreateVersionModal: () => void;
  onOpenAgentsPage?: () => void;
  onToggleMobileSidebar?: () => void;
  isEvaluating: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}

const AGENTS_GRID_LIMIT = 16;

export const TopHeader: React.FC<TopHeaderProps> = ({
  agents,
  selectedAgent,
  selectedVersion,
  onSelectAgent,
  onSelectVersion,
  onRunEvaluation,
  onOpenGenerateModal,
  onOpenCreateAgentModal,
  onOpenCreateVersionModal,
  onOpenAgentsPage,
  onToggleMobileSidebar,
  isEvaluating,
  refreshing,
  onRefresh,
}) => {
  const [showAgentMenu, setShowAgentMenu] = useState(false);
  const [showVersionMenu, setShowVersionMenu] = useState(false);
  const { isDarkMode, toggleTheme } = useTheme();

  const agentMenuRef = useRef<HTMLDivElement>(null);
  const versionMenuRef = useRef<HTMLDivElement>(null);

  // Close menus on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (agentMenuRef.current && !agentMenuRef.current.contains(e.target as Node)) {
        setShowAgentMenu(false);
      }
      if (versionMenuRef.current && !versionMenuRef.current.contains(e.target as Node)) {
        setShowVersionMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const displayedAgents = agents.slice(0, AGENTS_GRID_LIMIT);
  const remainingCount = agents.length > AGENTS_GRID_LIMIT ? agents.length - AGENTS_GRID_LIMIT : 0;

  return (
    <header
      className="glass-panel top-header-bar"
      style={{
        height: 64,
        background: 'var(--bg-header)',
        borderBottom: '1px solid var(--border-subtle)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        position: 'sticky',
        top: 0,
        zIndex: 40,
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}
    >
      {/* Left: Mobile Hamburger + Agent Info & Version Picker */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {/* Mobile Hamburger Menu Button */}
        <button
          className="mobile-menu-btn"
          onClick={onToggleMobileSidebar}
          aria-label="Open Navigation Sidebar"
          title="Open Menu"
        >
          <Menu size={19} />
        </button>

        {/* Agent Dropdown trigger */}
        <div style={{ position: 'relative', minWidth: 0 }} ref={agentMenuRef}>
          <div
            onClick={() => {
              setShowAgentMenu(!showAgentMenu);
              setShowVersionMenu(false);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              cursor: 'pointer',
              padding: '4px 8px',
              borderRadius: 8,
              transition: 'background 0.15s ease',
              background: showAgentMenu ? 'var(--bg-card-hover)' : 'transparent',
              minWidth: 0,
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-card-hover)')}
            onMouseLeave={(e) => {
              if (!showAgentMenu) e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <h2
                  className="header-agent-title"
                  style={{
                    fontSize: '0.95rem',
                    fontWeight: 700,
                    color: 'var(--text-primary)',
                    letterSpacing: '-0.01em',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    maxWidth: 220,
                  }}
                >
                  {selectedAgent?.name || 'Select Agent'}
                </h2>
                <ChevronDown
                  size={14}
                  color="var(--text-muted)"
                  style={{
                    transform: showAgentMenu ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.2s ease',
                    flexShrink: 0,
                  }}
                />
              </div>
              <p
                className="header-agent-subtitle"
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--text-muted)',
                  lineHeight: 1.2,
                  maxWidth: 220,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {selectedAgent?.description || 'AI agent reliability overview'}
              </p>
            </div>
          </div>

          {/* Simple Clean Plain Greyish Agent Menu */}
          {showAgentMenu && (
            <div
              className="agent-menu-dropdown"
              onWheel={(e) => e.stopPropagation()}
              style={{
                position: 'absolute',
                left: 0,
                top: 'calc(100% + 8px)',
                width: 620,
                maxWidth: 'calc(100vw - 32px)',
                background: 'var(--bg-modal)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 10,
                boxShadow: 'var(--glass-shadow)',
                padding: '14px 16px',
                zIndex: 100,
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                overscrollBehavior: 'contain',
              }}
            >
              {/* Top Header Label */}
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', padding: '2px 4px' }}>
                Select Registered Agent
              </div>

              {/* 15 to 16 Agents Plain Grid */}
              <div
                className="agent-menu-grid"
                onWheel={(e) => e.stopPropagation()}
                style={{
                  maxHeight: 340,
                  overflowY: 'auto',
                  overscrollBehavior: 'contain',
                }}
              >
                {displayedAgents.map((a) => {
                  const isSelected = selectedAgent?.id === a.id;
                  return (
                    <div
                      key={a.id}
                      onClick={() => {
                        onSelectAgent(a.id);
                        setShowAgentMenu(false);
                      }}
                      style={{
                        padding: '7px 10px',
                        borderRadius: 6,
                        cursor: 'pointer',
                        background: isSelected ? 'var(--primary-light)' : 'transparent',
                        color: isSelected ? 'var(--primary)' : 'var(--text-primary)',
                        fontWeight: isSelected ? 700 : 500,
                        fontSize: '0.84rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        transition: 'background 0.12s ease',
                      }}
                      onMouseEnter={(e) => {
                        if (!isSelected) e.currentTarget.style.backgroundColor = 'var(--bg-card-hover)';
                      }}
                      onMouseLeave={(e) => {
                        if (!isSelected) e.currentTarget.style.backgroundColor = 'transparent';
                      }}
                    >
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                        title={a.name}
                      >
                        {a.name}
                      </span>
                      {isSelected && <Check size={14} color="var(--primary)" style={{ flexShrink: 0, marginLeft: 6 }} />}
                    </div>
                  );
                })}
              </div>

              {/* Simple +XX agents button */}
              {remainingCount > 0 && (
                <div
                  onClick={() => {
                    setShowAgentMenu(false);
                    onOpenAgentsPage?.();
                  }}
                  style={{
                    borderTop: '1px solid var(--border-subtle)',
                    marginTop: 4,
                    paddingTop: 8,
                    paddingLeft: 4,
                    paddingRight: 4,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    color: 'var(--primary)',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    borderRadius: 4,
                    transition: 'opacity 0.15s ease',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.opacity = '0.8')}
                  onMouseLeave={(e) => (e.currentTarget.style.opacity = '1')}
                >
                  <span>+{remainingCount} agents</span>
                  <ArrowRight size={14} />
                </div>
              )}

              {/* Bottom Register Agent row */}
              <div
                style={{
                  borderTop: '1px solid var(--border-subtle)',
                  marginTop: remainingCount > 0 ? 0 : 4,
                  paddingTop: 8,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <button
                  onClick={() => {
                    setShowAgentMenu(false);
                    onOpenCreateAgentModal();
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 6px',
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--primary)',
                    fontWeight: 600,
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                    borderRadius: 4,
                  }}
                >
                  <Plus size={13} />
                  <span>Register New Agent</span>
                </button>

                {onOpenAgentsPage && remainingCount === 0 && (
                  <button
                    onClick={() => {
                      setShowAgentMenu(false);
                      onOpenAgentsPage();
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-muted)',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    View All Agents
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Version Badge Picker */}
        {selectedVersion && (
          <div style={{ position: 'relative' }} ref={versionMenuRef}>
            <button
              onClick={() => {
                setShowVersionMenu(!showVersionMenu);
                setShowAgentMenu(false);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                padding: '3px 10px',
                borderRadius: 14,
                background: 'var(--primary-light)',
                border: '1px solid var(--primary-border)',
                color: 'var(--primary)',
                fontSize: '0.78rem',
                fontWeight: 700,
                fontFamily: 'var(--font-mono)',
                cursor: 'pointer',
              }}
            >
              <span>v{selectedVersion.version_number}</span>
              <ChevronDown
                size={12}
                style={{
                  transform: showVersionMenu ? 'rotate(180deg)' : 'rotate(0deg)',
                  transition: 'transform 0.2s ease',
                }}
              />
            </button>

            {/* Version Menu */}
            {showVersionMenu && (
              <div
                onWheel={(e) => e.stopPropagation()}
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 'calc(100% + 8px)',
                  background: 'var(--bg-modal)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 10,
                  boxShadow: 'var(--glass-shadow)',
                  padding: '6px',
                  minWidth: 200,
                  maxHeight: 280,
                  overflowY: 'auto',
                  overscrollBehavior: 'contain',
                  zIndex: 100,
                  backdropFilter: 'blur(16px)',
                  WebkitBackdropFilter: 'blur(16px)',
                }}
              >
                <div style={{ padding: '6px 10px', fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Agent Versions
                </div>
                {selectedAgent?.versions?.map((v) => {
                  const isVerSelected = selectedVersion?.id === v.id;
                  return (
                    <div
                      key={v.id}
                      onClick={() => {
                        onSelectVersion(v.id);
                        setShowVersionMenu(false);
                      }}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 6,
                        cursor: 'pointer',
                        background: isVerSelected ? 'var(--primary-light)' : 'transparent',
                        color: isVerSelected ? 'var(--primary)' : 'var(--text-primary)',
                        fontWeight: isVerSelected ? 700 : 500,
                        fontSize: '0.85rem',
                        fontFamily: 'var(--font-mono)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                      onMouseEnter={(e) => {
                        if (!isVerSelected) e.currentTarget.style.backgroundColor = 'var(--bg-card-hover)';
                      }}
                      onMouseLeave={(e) => {
                        if (!isVerSelected) e.currentTarget.style.backgroundColor = 'transparent';
                      }}
                    >
                      <span>Version {v.version_number}</span>
                      {isVerSelected && <Check size={13} color="var(--primary)" />}
                    </div>
                  );
                })}
                <div style={{ borderTop: '1px solid var(--border-subtle)', marginTop: 6, paddingTop: 6 }}>
                  <button
                    onClick={() => {
                      setShowVersionMenu(false);
                      onOpenCreateVersionModal();
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 10px',
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--primary)',
                      fontWeight: 600,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                      borderRadius: 6,
                    }}
                  >
                    <Plus size={14} />
                    <span>Create New Version</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: Actions, Refresh, Dark Mode Toggle & Tools */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {/* Refresh Data Button */}
        <button
          className="btn btn-outline"
          onClick={onRefresh}
          disabled={refreshing}
          style={{
            padding: '6px 10px',
            fontSize: '0.8rem',
            border: 'none',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          title="Refresh Data"
          id="refresh-button"
        >
          <RotateCw size={16} className={refreshing ? 'animate-spin' : ''} />
        </button>

        {/* Dark / Light Mode Toggle Button */}
        <button
          className="theme-toggle-btn"
          onClick={toggleTheme}
          title={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle Dark Mode"
          id="theme-toggle-button"
        >
          {isDarkMode ? (
            <Sun
              size={17}
              style={{
                color: '#7dd3fc',
                filter: 'drop-shadow(0 0 5px rgba(125, 211, 252, 0.7))',
                transition: 'all 0.2s ease',
              }}
            />
          ) : (
            <Moon
              size={17}
              style={{
                color: 'var(--text-secondary)',
                transition: 'all 0.2s ease',
              }}
            />
          )}
        </button>

        {/* Notifications */}
        <button
          className="btn btn-outline desktop-only-header-icon"
          style={{ padding: '6px 10px', fontSize: '0.8rem', border: 'none', color: 'var(--text-muted)' }}
          title="Notifications"
        >
          <Bell size={16} />
        </button>

        {/* Help & Documentation */}
        <button
          className="btn btn-outline desktop-only-header-icon"
          style={{ padding: '6px 10px', fontSize: '0.8rem', border: 'none', color: 'var(--text-muted)' }}
          title="Help & Documentation"
        >
          <HelpCircle size={16} />
        </button>

        {/* User Profile Circle */}
        <div
          style={{
            width: 32,
            height: 32,
            borderRadius: '50%',
            background: 'var(--primary)',
            color: 'var(--primary-text)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 800,
            fontSize: '0.75rem',
            marginLeft: 4,
            boxShadow: isDarkMode ? '0 0 10px rgba(125, 211, 252, 0.3)' : 'none',
          }}
        >
          A
        </div>
      </div>
    </header>
  );
};
