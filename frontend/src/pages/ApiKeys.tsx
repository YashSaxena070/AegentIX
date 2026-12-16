import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { ErrorText, Loading, formatDate, useLoad } from '../components/ui';

export default function ApiKeys() {
  const {user} = useAuth();
  const keys = useLoad(api.listKeys, []);
  const [name, setName] = useState('');
  const [newKey, setNewKey] = useState('');
  const [error, setError] = useState('');

  async function create(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const created = await api.createKey(name);
      setNewKey(created.key!);
      setName('');
      keys.reload();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function revoke(id: string) {
    if (!confirm('Revoke this key? Anything using it will stop working.')) return;
    await api.deleteKey(id);
    keys.reload();
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1>API keys</h1>
          <p className="muted">
            Use a key to start runs from scripts or CI and block releases that fail.{' '}
            <Link to="/docs#ci">How to use it in CI</Link>
          </p>
        </div>
      </div>

      <section className="card stack"><h3>Your account ID</h3>
        <p className="muted">Give this ID to an agent owner for report access. Keep your API keys private.</p>
        <input aria-label="Your account ID" readOnly value={user?.id ?? ''} onFocus={e=>e.target.select()} />
      </section>
      <form className="card row key-form" onSubmit={create}>
        <input placeholder="Key name, e.g. GitHub Actions" value={name} onChange={(e) => setName(e.target.value)} required />
        <button className="primary">Create key</button>
      </form>
      <ErrorText message={error} />

      {newKey && (
        <div className="card notice">
          <strong>Copy your new key now. You won't see it again.</strong>
          <div className="row">
            <code className="key">{newKey}</code>
            <button className="secondary small" onClick={() => navigator.clipboard.writeText(newKey)}>Copy</button>
          </div>
        </div>
      )}

      {!keys.data ? <Loading /> : (
        <div className="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Key</th><th>Created</th><th>Last used</th><th /></tr></thead>
          <tbody>
            {keys.data.length === 0 && <tr><td colSpan={5} className="muted">No keys yet.</td></tr>}
            {keys.data.map((k) => (
              <tr key={k.id}>
                <td>{k.name}</td>
                <td className="mono">{k.prefix}…</td>
                <td>{formatDate(k.created_at)}</td>
                <td>{formatDate(k.last_used_at)}</td>
                <td className="right"><button className="ghost small danger" onClick={() => revoke(k.id)}>Revoke</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </>
  );
}
