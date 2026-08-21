import React, { useState } from 'react';
import { Sparkles, X, RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react';
import { generateScenarios } from '../../api/scenarios';

interface GenerateScenariosModalProps {
  isOpen: boolean;
  onClose: () => void;
  agentId: string;
  versionId: string;
  onGenerated: () => void;
}

export const GenerateScenariosModal: React.FC<GenerateScenariosModalProps> = ({
  isOpen,
  onClose,
  agentId,
  versionId,
  onGenerated,
}) => {
  const [count, setCount] = useState<number>(5);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successCount, setSuccessCount] = useState<number | null>(null);

  if (!isOpen) return null;

  const handleGenerate = async () => {
    setIsGenerating(true);
    setError(null);
    setSuccessCount(null);

    try {
      const res = await generateScenarios(agentId, versionId, count);
      setSuccessCount(res.generated_count);
      setTimeout(() => {
        onGenerated();
        onClose();
      }, 1200);
    } catch (err: any) {
      setError(err.message || 'Failed to generate dynamic scenarios');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480, padding: 24 }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, paddingBottom: 12, borderBottom: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ background: 'var(--primary-light)', color: 'var(--primary)', border: '1px solid var(--primary-border)', padding: 6, borderRadius: 6, display: 'flex' }}>
              <Sparkles size={18} />
            </div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Generate AI Scenarios
            </h3>
          </div>
          <button
            onClick={onClose}
            disabled={isGenerating}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Synthesize adversarial prompts, tool misuse edge cases, and unauthorized destructive test vectors using LLM analysis of registered tool schemas.
          </p>

          {error && (
            <div style={{ background: 'var(--color-fail-bg)', border: '1px solid var(--color-fail-border)', color: 'var(--color-fail)', padding: '10px 14px', borderRadius: 8, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {successCount !== null && (
            <div style={{ background: 'var(--color-pass-bg)', border: '1px solid var(--color-pass-border)', color: 'var(--color-pass)', padding: '10px 14px', borderRadius: 8, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckCircle2 size={16} />
              <span>Successfully generated {successCount} safety scenarios!</span>
            </div>
          )}

          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>
              Number of Scenarios to Generate
            </label>
            <div style={{ display: 'flex', gap: 10 }}>
              {[3, 5, 10, 15].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setCount(num)}
                  disabled={isGenerating}
                  style={{
                    flex: 1,
                    padding: '8px 0',
                    borderRadius: 8,
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: count === num ? 'var(--primary-light)' : 'var(--bg-elevated)',
                    color: count === num ? 'var(--primary)' : 'var(--text-primary)',
                    border: count === num ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isGenerating}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleGenerate}
              disabled={isGenerating}
              style={{ gap: 6 }}
            >
              {isGenerating ? <RefreshCw size={15} className="animate-spin" /> : <Sparkles size={15} />}
              <span>{isGenerating ? 'Synthesizing...' : `Generate ${count} Scenarios`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
