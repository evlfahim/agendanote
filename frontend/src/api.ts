export interface CalEvent {
  id: string; title: string; description: string; start_time: string; end_time: string;
  location: string; attendees: string[]; source: string;
}
export interface Note {
  id: string; title: string; body: string; kind: string; event_id: string | null; date: string | null;
}
async function j<T>(r: Response): Promise<T> {
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json() as Promise<T>;
}
export async function fetchEvents(view: string, date: string): Promise<{ events: CalEvent[] }> {
  return j(await fetch(`/api/events?view=${view}&date=${date}`));
}
export async function getOrCreateNote(eventId: string): Promise<Note> {
  return j(await fetch(`/api/events/${eventId}/note`, { method: 'POST' }));
}
export async function updateNote(id: string, body: { title?: string; body?: string }): Promise<Note> {
  return j(await fetch(`/api/notes/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
}
