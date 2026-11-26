import type { CalEvent } from '../api';

interface Props {
  view: 'month' | 'week' | 'day' | 'daily';
  cursor: Date;
  events: CalEvent[];
  selectedId: string | null;
  onSelect: (ev: CalEvent) => void;
  onNavigate: (dir: -1 | 1) => void;
  onViewChange: (v: 'month' | 'week' | 'day' | 'daily') => void;
  onToday: () => void;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function sameDay(a: Date, b: Date) { return iso(a) === iso(b); }

export default function Calendar({ view, cursor, events, selectedId, onSelect, onNavigate, onViewChange, onToday }: Props) {
  const header = view === 'month'
    ? cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : view === 'week'
      ? `Week of ${weekStart(cursor).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
      : cursor.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  return (
    <div className="calendar">
      <div className="cal-header">
        <button onClick={() => onNavigate(-1)} aria-label="Previous">‹</button>
        <h2>{header}</h2>
        <button onClick={() => onNavigate(1)} aria-label="Next">›</button>
        <button onClick={onToday}>Today</button>
        <div className="view-switch">
          {(['month', 'week', 'day'] as const).map(v => (
            <button key={v} className={view === v ? 'active' : ''} onClick={() => onViewChange(v)}>{v}</button>
          ))}
        </div>
      </div>
      {view === 'month' && <MonthGrid cursor={cursor} events={events} selectedId={selectedId} onSelect={onSelect} />}
      {view === 'week' && <WeekGrid cursor={cursor} events={events} selectedId={selectedId} onSelect={onSelect} />}
      {view === 'day' && <DayGrid cursor={cursor} events={events} selectedId={selectedId} onSelect={onSelect} />}
    </div>
  );
}

function weekStart(d: Date) { const s = new Date(d); s.setDate(d.getDate() - d.getDay()); return s; }

function MonthGrid({ cursor, events, selectedId, onSelect }: { cursor: Date; events: CalEvent[]; selectedId: string | null; onSelect: (e: CalEvent) => void }) {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const start = new Date(first); start.setDate(first.getDate() - first.getDay());
  const days: Date[] = [];
  for (let i = 0; i < 42; i++) { const d = new Date(start); d.setDate(start.getDate() + i); days.push(d); }
  const today = new Date();
  return (
    <div className="month-grid">
      {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => <div key={d} className="dow">{d}</div>)}
      {days.map(d => {
        const dayEvents = events.filter(e => sameDay(new Date(e.start_time), d));
        const inMonth = d.getMonth() === cursor.getMonth();
        return (
          <div key={iso(d)} className={`cell ${inMonth ? '' : 'muted'} ${sameDay(d, today) ? 'today' : ''}`}>
            <div className="cell-date">{d.getDate()}</div>
            {dayEvents.slice(0, 3).map(e => (
              <button key={e.id} className={`event-chip ${e.id === selectedId ? 'selected' : ''}`} onClick={() => onSelect(e)}>
                {e.title}
              </button>
            ))}
            {dayEvents.length > 3 && <div className="more">+{dayEvents.length - 3} more</div>}
          </div>
        );
      })}
    </div>
  );
}

function WeekGrid({ cursor, events, selectedId, onSelect }: { cursor: Date; events: CalEvent[]; selectedId: string | null; onSelect: (e: CalEvent) => void }) {
  const start = weekStart(cursor);
  const days: Date[] = [];
  for (let i = 0; i < 7; i++) { const d = new Date(start); d.setDate(start.getDate() + i); days.push(d); }
  const today = new Date();
  return (
    <div className="week-grid">
      {days.map(d => {
        const dayEvents = events.filter(e => sameDay(new Date(e.start_time), d));
        return (
          <div key={iso(d)} className={`week-col ${sameDay(d, today) ? 'today' : ''}`}>
            <div className="week-col-head">{d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</div>
            {dayEvents.map(e => (
              <button key={e.id} className={`event-chip ${e.id === selectedId ? 'selected' : ''}`} onClick={() => onSelect(e)}>
                <span className="chip-time">{new Date(e.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>
                {e.title}
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function DayGrid({ cursor, events, selectedId, onSelect }: { cursor: Date; events: CalEvent[]; selectedId: string | null; onSelect: (e: CalEvent) => void }) {
  const dayEvents = events.filter(e => sameDay(new Date(e.start_time), cursor));
  return (
    <div className="day-grid">
      {dayEvents.length === 0 && <p className="empty">No events.</p>}
      {dayEvents.map(e => (
        <button key={e.id} className={`day-event ${e.id === selectedId ? 'selected' : ''}`} onClick={() => onSelect(e)}>
          <span className="chip-time">{new Date(e.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })} – {new Date(e.end_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>
          <strong>{e.title}</strong>
          {e.location && <span className="loc">{e.location}</span>}
        </button>
      ))}
    </div>
  );
}
