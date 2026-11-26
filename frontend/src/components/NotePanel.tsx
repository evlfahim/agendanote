import { useEffect, useState } from 'react';
import type { CalEvent, Note } from '../api';
import { getOrCreateNote, updateNote } from '../api';
import MemoRecorder from './MemoRecorder';
import SummaryPanel from './SummaryPanel';

interface Props { event: CalEvent | null; }

export default function NotePanel({ event }: Props) {
  const [note, setNote] = useState<Note | null>(null);
  const [body, setBody] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'saving' | 'saved' | 'error'>('idle');

  useEffect(() => {
    if (!event) { setNote(null); setBody(''); return; }
    let cancelled = false;
    setStatus('loading');
    getOrCreateNote(event.id)
      .then(n => { if (!cancelled) { setNote(n); setBody(n.body); setStatus('idle'); } })
      .catch(() => { if (!cancelled) setStatus('error'); });
    return () => { cancelled = true; };
  }, [event?.id]);

  if (!event) return <aside className="note-panel empty"><p>Select an event to open its note.</p></aside>;

  const save = async () => {
    if (!note) return;
    setStatus('saving');
    try {
      const n = await updateNote(note.id, { body });
      setNote(n); setStatus('saved');
      setTimeout(() => setStatus('idle'), 1200);
    } catch { setStatus('error'); }
  };

  return (
    <aside className="note-panel">
      <div className="note-head">
        <h3>{event.title}</h3>
        <span className="note-meta">{new Date(event.start_time).toLocaleString()}</span>
      </div>
      {event.attendees.length > 0 && <div className="attendees">{event.attendees.join(', ')}</div>}
      {status === 'loading' && <p>Loading note…</p>}
      {status === 'error' && <p className="error">Could not load note.</p>}
      {note && (
        <>
          <textarea className="note-body" value={body} onChange={e => setBody(e.target.value)} rows={18} />
          <MemoRecorder eventId={event.id} />
          <SummaryPanel eventId={event.id} />
          <div className="note-actions">
            <button onClick={save} disabled={status === 'saving'}>{status === 'saving' ? 'Saving…' : 'Save'}</button>
            {status === 'saved' && <span className="saved">Saved</span>}
          </div>
        </>
      )}
    </aside>
  );
}
