import type { AuditEntry } from '../types';
import { formatDate } from './ui';

export default function Activity({ entries, names }: {entries: AuditEntry[]; names?: Map<string, string>}) {
  const identity = (id: string) => names?.get(id) || id.slice(0, 8);
  return entries.length === 0 ? <p className="muted">No events yet.</p> : (
    <div className="table-wrap"><table>
      <thead><tr><th>When</th>{names && <th>By</th>}<th>Event</th><th>Target</th><th>Role</th></tr></thead>
      <tbody>{entries.map(entry => <tr key={entry.id}>
        <td>{formatDate(entry.created_at)}</td>
        {names && <td title={entry.actor_id}>{identity(entry.actor_id)}</td>}
        <td className="activity-name">{entry.action.replace(/[._]/g, ' ')}</td>
        <td title={entry.target_id ?? ''}>{entry.target_id ? identity(entry.target_id) : '—'}</td>
        <td>{entry.role ?? '—'}</td>
      </tr>)}</tbody>
    </table></div>
  );
}
