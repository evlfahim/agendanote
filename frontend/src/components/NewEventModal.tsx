import { useState } from 'react';
import { createEvent } from '../api';

interface Props { onClose: () => void; onCreated: () => void; }

export default function NewEventModal({ onClose, onCreated }: Props) {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const toLocal = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const [title, setTitle] = useState('');
  const [start, setStart] = useState(toLocal(now));
  const [end, setEnd] = useState(toLocal(new Date(now.getTime() + 60 * 60 * 1000)));
  const [location, setLocation] = useState('');
  const [attendees, setAttendees] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await createEvent({
        title: title.trim(),
        start_time: start,
        end_time: end,
        location: location.trim() || undefined,
        attendees: attendees.split(',').map(s => s.trim()).filter(Boolean),
      });
      onCreated(); onClose();
    } catch (err) { setError(String(err)); } finally { setBusy(false); }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={e => e.stopPropagation()} onSubmit={submit}>
        <h3>New event</h3>
        <label>Title<input value={title} onChange={e => setTitle(e.target.value)} required /></label>
        <label>Start<input type="datetime-local" value={start} onChange={e => setStart(e.target.value)} required /></label>
        <label>End<input type="datetime-local" value={end} onChange={e => setEnd(e.target.value)} required /></label>
        <label>Location<input value={location} onChange={e => setLocation(e.target.value)} /></label>
        <label>Attendees (comma-separated)<input value={attendees} onChange={e => setAttendees(e.target.value)} /></label>
        {error && <p className="error">{error}</p>}
        <div className="modal-actions">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" disabled={busy || !title.trim()}>{busy ? 'Saving…' : 'Create'}</button>
        </div>
      </form>
    </div>
  );
}
