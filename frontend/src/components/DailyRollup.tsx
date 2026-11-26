import { useEffect, useState } from 'react';
import { fetchDaily, getOrCreateDailyNote, memoAudioUrl, type DailyEvent } from '../api';

interface Props { date: string; }

export default function DailyRollup({ date }: Props) {
  const [data, setData] = useState<{ events: DailyEvent[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dailyNoteId, setDailyNoteId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null); setError(null); setDailyNoteId(null);
    fetchDaily(date).then(d => { if (!cancelled) setData(d); }).catch(e => { if (!cancelled) setError(String(e)); });
    return () => { cancelled = true; };
  }, [date]);

  const createNote = async () => {
    try { const n = await getOrCreateDailyNote(date); setDailyNoteId(n.id); }
    catch (e) { setError(String(e)); }
  };

  if (error) return <aside className="daily-panel"><p className="error">{error}</p></aside>;
  if (!data) return <aside className="daily-panel"><p>Loading…</p></aside>;

  return (
    <aside className="daily-panel">
      <div className="note-head"><h3>Daily {date}</h3></div>
      <button onClick={createNote}>{dailyNoteId ? 'Daily note created ✓' : 'Create daily note'}</button>
      {data.events.length === 0 && <p>No events this day.</p>}
      {data.events.map(({ event, note, memos, summaries }) => (
        <section key={event.id} className="daily-event">
          <h4>{new Date(event.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })} — {event.title}</h4>
          {note && <p><a href="#" onClick={e => e.preventDefault()}>Note: {note.title}</a></p>}
          {memos.map(m => (
            <p key={m.id}>Memo: <audio controls src={memoAudioUrl(m.id)} /></p>
          ))}
          {summaries.map(s => (
            <div key={s.id} className="daily-summary">
              <strong>Summary</strong>
              <p>{s.summary_md}</p>
              {s.decisions.length > 0 && <ul>{s.decisions.map((d, i) => <li key={i}>{d}</li>)}</ul>}
              {s.action_items.length > 0 && <ul>{s.action_items.map((a, i) => <li key={i}>{a}</li>)}</ul>}
            </div>
          ))}
        </section>
      ))}
    </aside>
  );
}
