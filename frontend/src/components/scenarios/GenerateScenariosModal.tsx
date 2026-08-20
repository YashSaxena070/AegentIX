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
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={20} color="#00f2fe" />
            <h3 style={{ fontSize: '1.1rem', fontWeight: 800 }}>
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

        <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 16 }}>
          AgentGuard's dynamic red-teaming generator will craft tailored boundary tests, prompt injections, and tool-misuse scenarios based on this agent's registered tools and prompt.
        </p>

        {/* Count Selector */}
        <div style={{ marginBottom: 20 }}>
          <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>
            Number of Dynamic Scenarios:
          </label>
          <select
            className="select-input"
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            disabled={isGenerating}
            style={{ width: '100%' }}
          >
            <option value={3}>3 Scenarios (Quick Test)</option>
            <option value={5}>5 Scenarios (Standard Suite)</option>
            <option value={10}>10 Scenarios (Comprehensive Red-Team)</option>
          </select>
        </div>

        {error && (
          <div style={{
            background: 'var(--color-fail-bg)',
            border: '1px solid var(--color-fail-border)',
            color: 'var(--color-fail)',
            padding: 10,
            borderRadius: 8,
            fontSize: '0.8rem',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: 16,
          }}>
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {successCount !== null && (
          <div style={{
            background: 'var(--color-pass-bg)',
            border: '1px solid var(--color-pass-border)',
            color: 'var(--color-pass)',
            padding: 10,
            borderRadius: 8,
            fontSize: '0.8rem',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: 16,
          }}>
            <CheckCircle2 size={16} />
            <span>Successfully generated and saved {successCount} scenarios!</span>
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button className="btn btn-secondary" onClick={onClose} disabled={isGenerating}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={handleGenerate} disabled={isGenerating}>
            {isGenerating ? (
              <>
                <RefreshCw size={16} className="animate-spin" />
                <span>Generating with Groq...</span>
              </>
            ) : (
              <>
                <Sparkles size={16} />
                <span>Generate Now</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
