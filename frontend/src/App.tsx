import { useCallback, useEffect, useState } from 'react';
import Calendar, { iso } from './components/Calendar';
import NotePanel from './components/NotePanel';
import DailyRollup from './components/DailyRollup';
import { fetchEvents, fetchEvent, type CalEvent } from './api';
import SearchPanel from './components/SearchPanel';
import NewEventModal from './components/NewEventModal';

type View = 'month' | 'week' | 'day' | 'daily';

export default function App() {
  const [view, setView] = useState<View>('month');
  const [cursor, setCursor] = useState(() => new Date());
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [selected, setSelected] = useState<CalEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);

  const openEvent = async (id: string) => {
    try {
      const ev = await fetchEvent(id);
      setSelected(ev);
      setCursor(new Date(ev.start_time));
    } catch (e) { setError(String(e)); }
  };

  const load = useCallback(async () => {
    try {
      const r = await fetchEvents(view === 'daily' ? 'day' : view, iso(cursor));
      setEvents(r.events);
      setError(null);
    } catch (e) { setError(String(e)); }
  }, [view, cursor]);

  useEffect(() => { load(); }, [load]);

  const navigate = (dir: -1 | 1) => {
    const d = new Date(cursor);
    if (view === 'month') d.setMonth(d.getMonth() + dir);
    else if (view === 'week') d.setDate(d.getDate() + 7 * dir);
    else d.setDate(d.getDate() + dir);
    setCursor(d);
  };

  return (
    <main className="app">
      <header className="app-header"><h1>AgendaNote</h1><button className="new-event-btn" onClick={() => setShowNew(true)}>+ New event</button></header>
      <SearchPanel onSelectEvent={openEvent} />
      {error && <p className="error">{error}</p>}
      <div className="layout">
        <Calendar
          view={view} cursor={cursor} events={events} selectedId={selected?.id ?? null}
          onSelect={setSelected}
          onNavigate={navigate}
          onViewChange={setView}
          onToday={() => setCursor(new Date())}
        />
        <button className="daily-toggle" onClick={() => setView(v => v === 'daily' ? 'month' : 'daily')}>Daily rollup</button>
        {showNew && <NewEventModal onClose={() => setShowNew(false)} onCreated={load} />}
      {view === 'daily'
          ? <DailyRollup date={iso(cursor)} />
          : <NotePanel event={selected} />}
      </div>
    </main>
  );
}
