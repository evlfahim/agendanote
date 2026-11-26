import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import NotePanel from '../src/components/NotePanel';
import type { CalEvent } from '../src/api';
vi.mock('../src/components/MemoRecorder', () => ({ default: () => <div data-testid="memo-recorder" /> }));
vi.mock('../src/components/SummaryPanel', () => ({ default: () => <div data-testid="summary-panel" /> }));

const ev: CalEvent = { id: 'e1', title: 'Standup', description: '', start_time: '2026-11-30T09:00:00', end_time: '2026-11-30T09:30:00', location: '', attendees: ['a@x.com'], source: 'local' };

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('NotePanel', () => {
  it('auto-creates note on event selection and saves edits', async () => {
    const note = { id: 'n1', title: 'Standup', body: '# Standup', kind: 'event', event_id: 'e1', date: '2026-11-30' };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => note })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ...note, body: '# Standup edited' }) });
    vi.stubGlobal('fetch', fetchMock);

    render(<NotePanel event={ev} />);
    await waitFor(() => expect(screen.getByDisplayValue('# Standup')).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith('/api/events/e1/note', { method: 'POST' });

    fireEvent.change(screen.getByDisplayValue('# Standup'), { target: { value: '# Standup edited' } });
    fireEvent.click(screen.getByText('Save'));
    await waitFor(() => expect(screen.getByText('Saved')).toBeInTheDocument());
    expect(fetchMock).toHaveBeenLastCalledWith('/api/notes/n1', expect.objectContaining({ method: 'PUT' }));
  });

  it('shows empty state without event', () => {
    render(<NotePanel event={null} />);
    expect(screen.getByText(/select an event/i)).toBeInTheDocument();
  });
});
