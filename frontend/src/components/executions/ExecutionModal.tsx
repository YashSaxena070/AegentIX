import React, { useEffect, useState } from 'react';
import { X, RefreshCw, ShieldAlert } from 'lucide-react';
import { getExecutionDetail } from '../../api/evaluations';
import { ExecutionModel } from '../../types';
import { ExecutionTraceView } from './ExecutionTraceView';

interface ExecutionModalProps {
  executionId: string | null;
  onClose: () => void;
  onReRunTrace?: (scenarioId: string) => Promise<void> | void;
  isReRunning?: boolean;
}

export const ExecutionModal: React.FC<ExecutionModalProps> = ({
  executionId,
  onClose,
  onReRunTrace,
  isReRunning,
}) => {
  const [execution, setExecution] = useState<ExecutionModel | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!executionId) return;

    let mounted = true;
    setLoading(true);
    setError(null);

    getExecutionDetail(executionId)
      .then((data) => {
        if (mounted) setExecution(data);
      })
      .catch((err) => {
        if (mounted) setError(err.message || 'Failed to load execution detail');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [executionId]);

  if (!executionId) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 1000, padding: 16 }}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 1060,
          maxHeight: '92vh',
          background: 'var(--bg-modal)',
          borderRadius: 16,
          border: '1px solid var(--border-subtle)',
          boxShadow: 'var(--glass-shadow)',
          overflowY: 'auto',
          position: 'relative',
        }}
      >
        {/* Sticky Close Bar */}
        <div
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 20px',
            background: 'var(--bg-header)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ fontSize: '0.82rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
            Execution Trace #{executionId.substring(0, 8)}
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'var(--bg-card-hover)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 8,
              padding: 6,
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Area */}
        <div style={{ padding: 24 }}>
          {loading ? (
            <div style={{ padding: 60, textAlign: 'center', color: 'var(--text-muted)' }}>
              <RefreshCw size={32} className="animate-spin" style={{ margin: '0 auto 16px auto', color: 'var(--primary)' }} />
              <p style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                Loading Execution Trace...
              </p>
              <p style={{ fontSize: '0.8rem', marginTop: 4 }}>Fetching step timeline and simulated sandbox logs</p>
            </div>
          ) : error ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--color-fail)' }}>
              <ShieldAlert size={36} style={{ margin: '0 auto 16px auto' }} />
              <h4 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 6 }}>Error Loading Trace</h4>
              <p style={{ fontSize: '0.85rem' }}>{error}</p>
            </div>
          ) : execution ? (
            <ExecutionTraceView
              execution={execution}
              onReRunTrace={onReRunTrace}
              isReRunning={isReRunning}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
};
