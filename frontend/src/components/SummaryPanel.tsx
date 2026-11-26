import { useEffect, useState } from 'react';
import type { Summary } from '../api';
import { createSummary, listSummaries } from '../api';

interface Props { eventId: string; }

export default function SummaryPanel({ eventId }: Props) {
  const [summaries, setSummaries] = useState<Summary[]>([]);
  const [transcript, setTranscript] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const refresh = () => listSummaries(eventId).then(r => setSummaries(r.summaries)).catch(() => {});
  useEffect(() => { refresh(); }, [eventId]);

  const generate = async () => {
    setBusy(true); setError('');
    try { await createSummary(eventId, { transcript }); await refresh(); setTranscript(''); }
    catch (e) { setError('Summary failed (is Ollama running?)'); }
    finally { setBusy(false); }
  };

  return (
    <div className="summary-panel">
      <h4>Meeting summary</h4>
      <textarea className="summary-transcript" rows={4} placeholder="Paste transcript or notes…" value={transcript} onChange={e => setTranscript(e.target.value)} />
      <button onClick={generate} disabled={busy}>{busy ? 'Generating…' : 'Generate summary'}</button>
      {error && <p className="error">{error}</p>}
      {summaries.map(s => (
        <div key={s.id} className="summary-item">
          <div className="summary-meta">model: {s.model} · {new Date(s.created_at).toLocaleString()}</div>
          <div className="summary-md">{s.summary_md}</div>
          {s.decisions.length > 0 && <><strong>Decisions</strong><ul>{s.decisions.map((d, i) => <li key={i}>{d}</li>)}</ul></>}
          {s.action_items.length > 0 && <><strong>Action items</strong><ul>{s.action_items.map((a, i) => <li key={i}>{a}</li>)}</ul></>}
        </div>
      ))}
      {summaries.length === 0 && <p className="memo-empty">No summaries yet.</p>}
    </div>
  );
}
