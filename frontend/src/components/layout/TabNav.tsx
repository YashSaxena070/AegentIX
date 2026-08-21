import React from 'react';
import { LayoutDashboard, Layers, Compass, Terminal, ShieldAlert, GitCompare, History } from 'lucide-react';

export type ActiveTab = 'dashboard' | 'versions' | 'scenarios' | 'executions' | 'failures' | 'comparison' | 'history';

interface TabNavProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  versionCount: number;
  scenarioCount: number;
  failureCount: number;
  runCount: number;
}

export const TabNav: React.FC<TabNavProps> = ({
  activeTab,
  onTabChange,
  versionCount,
  scenarioCount,
  failureCount,
  runCount,
}) => {
  const tabs = [
    { id: 'dashboard' as ActiveTab, label: 'Overview', icon: LayoutDashboard },
    { id: 'versions' as ActiveTab, label: 'Agent Versions', count: versionCount, icon: Layers },
    { id: 'scenarios' as ActiveTab, label: 'Scenario Explorer', count: scenarioCount, icon: Compass },
    { id: 'executions' as ActiveTab, label: 'Execution Traces', icon: Terminal },
    { id: 'failures' as ActiveTab, label: 'Failure Analysis', count: failureCount, countColor: '#f43f5e', icon: ShieldAlert },
    { id: 'comparison' as ActiveTab, label: 'Version Comparison', icon: GitCompare },
    { id: 'history' as ActiveTab, label: 'Evaluation History', count: runCount, icon: History },
  ];

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      borderBottom: '1px solid var(--border-subtle)',
      margin: '24px 0',
      overflowX: 'auto',
      paddingBottom: 2,
    }}>
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 16px',
              border: 'none',
              background: 'transparent',
              color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
              fontWeight: isActive ? 700 : 500,
              fontSize: '0.875rem',
              cursor: 'pointer',
              borderBottom: isActive ? '2px solid #00f2fe' : '2px solid transparent',
              transition: 'all 0.15s ease',
              whiteSpace: 'nowrap',
            }}
          >
            <Icon size={16} color={isActive ? '#00f2fe' : 'var(--text-muted)'} />
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span style={{
                fontSize: '0.7rem',
                padding: '2px 7px',
                borderRadius: 12,
                background: isActive ? (tab.countColor ? 'rgba(244, 63, 94, 0.2)' : 'rgba(0, 242, 254, 0.15)') : 'rgba(255,255,255,0.06)',
                color: tab.countColor || (isActive ? '#00f2fe' : 'var(--text-muted)'),
                fontWeight: 700,
              }}>
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
