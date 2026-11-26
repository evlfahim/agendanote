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
export interface Memo {
  id: string; event_id: string; note_id: string | null; filename: string;
  duration_ms: number; mime_type: string; created_at: string;
}
export async function listMemos(eventId: string): Promise<{ memos: Memo[] }> {
  return j(await fetch(`/api/events/${eventId}/memos`));
}
export async function uploadMemo(eventId: string, blob: Blob, durationMs: number): Promise<Memo> {
  const fd = new FormData();
  fd.append('audio', blob, 'memo.webm');
  fd.append('duration_ms', String(durationMs));
  return j(await fetch(`/api/events/${eventId}/memos`, { method: 'POST', body: fd }));
}
export async function deleteMemo(id: string): Promise<void> {
  await fetch(`/api/memos/${id}`, { method: 'DELETE' });
}
export function memoAudioUrl(id: string): string { return `/api/memos/${id}/audio`; }
export interface Summary {
  id: string; event_id: string; note_id: string | null; transcript: string;
  summary_md: string; decisions: string[]; action_items: string[]; model: string; created_at: string;
}
export async function createSummary(eventId: string, body: { transcript?: string; notes?: string }): Promise<Summary> {
  return j(await fetch(`/api/events/${eventId}/summaries`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
}
export async function listSummaries(eventId: string): Promise<{ summaries: Summary[] }> {
  return j(await fetch(`/api/events/${eventId}/summaries`));
}
export interface DailyEvent {
  event: CalEvent;
  note: Note | null;
  memos: Memo[];
  summaries: Summary[];
}
export async function fetchDaily(date: string): Promise<{ date: string; events: DailyEvent[] }> {
  return j(await fetch(`/api/daily/${date}`));
}
export async function getOrCreateDailyNote(date: string): Promise<Note> {
  return j(await fetch(`/api/daily/${date}/note`, { method: 'POST' }));
}
export interface SearchResult {
  q: string;
  notes: { id: string; title: string; kind: string; date: string | null; event_id: string | null; snippet: string }[];
  summaries: { id: string; event_id: string; model: string; snippet: string }[];
  memos: { id: string; event_id: string; duration_ms: number; mime_type: string; snippet: string }[];
}
export async function search(q: string): Promise<SearchResult> {
  return j(await fetch(`/api/search?q=${encodeURIComponent(q)}`));
}
export async function fetchEvent(id: string): Promise<CalEvent> {
  return j(await fetch(`/api/events/${id}`));
}
export interface NewEvent {
  title: string;
  start_time: string;
  end_time: string;
  description?: string;
  location?: string;
  attendees?: string[];
}
export async function createEvent(input: NewEvent): Promise<CalEvent> {
  return j(await fetch('/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }));
}
