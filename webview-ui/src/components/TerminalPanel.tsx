/**
 * Terminal panel — tab bar + terminal container for multiple agents.
 * Only rendered in desktop mode.
 */
import { useState } from 'react';

import { GhosttyTerminal } from './GhosttyTerminal.js';

interface TerminalPanelProps {
  agents: number[];
  selectedAgent: number | null;
  onSelectAgent: (id: number) => void;
  onCloseAgent: (id: number) => void;
}

const tabBarStyle: React.CSSProperties = {
  display: 'flex',
  borderBottom: '2px solid var(--pixel-border)',
  background: 'var(--pixel-bg)',
  overflowX: 'auto',
  flexShrink: 0,
};

const tabStyle: React.CSSProperties = {
  padding: '6px 16px',
  fontSize: '13px',
  fontFamily: 'inherit',
  color: 'var(--pixel-text-dim)',
  background: 'transparent',
  border: 'none',
  borderBottom: '2px solid transparent',
  borderRadius: 0,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  display: 'flex',
  alignItems: 'center',
  gap: 8,
};

const tabActiveStyle: React.CSSProperties = {
  ...tabStyle,
  color: 'var(--pixel-text)',
  borderBottomColor: 'var(--pixel-accent)',
  background: '#1e1e2e',
};

const closeBtnStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  borderRadius: 0,
  color: 'var(--pixel-text-dim)',
  cursor: 'pointer',
  fontSize: '12px',
  fontFamily: 'inherit',
  padding: '0 2px',
  lineHeight: 1,
};

export function TerminalPanel({
  agents,
  selectedAgent,
  onSelectAgent,
  onCloseAgent,
}: TerminalPanelProps) {
  const [hoveredTab, setHoveredTab] = useState<number | null>(null);

  if (agents.length === 0) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          color: 'var(--pixel-text-dim)',
          fontSize: '14px',
          background: '#1e1e2e',
        }}
      >
        No active agents. Click "+ Agent" to start.
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Tab bar */}
      <div style={tabBarStyle}>
        {agents.map((id) => (
          <div
            key={id}
            style={selectedAgent === id ? tabActiveStyle : tabStyle}
            onClick={() => onSelectAgent(id)}
            onMouseEnter={() => setHoveredTab(id)}
            onMouseLeave={() => setHoveredTab(null)}
          >
            <span>Agent #{id}</span>
            <button
              style={{
                ...closeBtnStyle,
                color: hoveredTab === id ? 'var(--pixel-danger-bg)' : 'var(--pixel-text-dim)',
              }}
              onClick={(e) => {
                e.stopPropagation();
                onCloseAgent(id);
              }}
              title="Close agent"
            >
              x
            </button>
          </div>
        ))}
      </div>

      {/* Terminal container */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden', background: '#1e1e2e' }}>
        {agents.map((id) => (
          <div
            key={id}
            style={{
              position: 'absolute',
              inset: 0,
              display: selectedAgent === id ? 'block' : 'none',
            }}
          >
            <GhosttyTerminal agentId={id} isActive={selectedAgent === id} />
          </div>
        ))}
      </div>
    </div>
  );
}
