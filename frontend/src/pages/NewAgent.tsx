import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import VersionForm from '../components/VersionForm';
import type { VersionInput } from '../types';

export default function NewAgent() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  async function create(version: VersionInput) {
    if (!name.trim() || !description.trim()) throw new Error('Give the agent a name and describe what it does.');
    const agent = await api.createAgent(name, description, version);
    navigate(`/agents/${agent.id}?tab=tests`);
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Connect an agent</h1>
          <p className="muted">Tell Aegentix what your agent does and how to reach it.</p>
        </div>
      </div>
      <div className="card stack form-card">
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Customer support agent" autoFocus />
        </label>
        <label>
          What does this agent do?
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Answers customer questions about orders, and can issue refunds and cancel orders."
          />
          <span className="hint">Aegentix uses this to write tests that fit your agent.</span>
        </label>
        <VersionForm submitLabel="Create agent" onSubmit={create} />
      </div>
    </>
  );
}
