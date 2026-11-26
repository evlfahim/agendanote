import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import DailyRollup from '../src/components/DailyRollup';

const daily = {
  date: '2026-11-30',
  events: [{
    event: { id: 'e1', title: 'Standup', description: '', start_time: '2026-11-30T09:00:00', end_time: '2026-11-30T09:30:00', location: '', attendees: [], source: 'local' },
    note: { id: 'n1', title: 'Standup', body: '', kind: 'event', event_id: 'e1', date: '2026-11-30' },
    memos: [],
    summaries: [{ id: 's1', event_id: 'e1', note_id: 'n1', transcript: '', summary_md: 'Short summary', decisions: ['d1'], action_items: ['a1'], model: 'mock', created_at: '' }],
  }],
};

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (url: string, opts?: any) => {
    if (url.includes('/api/daily/2026-11-30/note')) return { ok: true, json: async () => ({ id: 'dn1' }) };
    if (url.includes('/api/daily/2026-11-30')) return { ok: true, json: async () => daily };
    return { ok: false, status: 404, text: async () => 'nf' };
  }));
});

describe('DailyRollup', () => {
  it('renders events, summaries and creates daily note', async () => {
    render(<DailyRollup date="2026-11-30" />);
    await waitFor(() => expect(screen.getAllByText(/Standup/).length).toBeGreaterThan(0));
    expect(screen.getByText('Short summary')).toBeTruthy();
    expect(screen.getByText('d1')).toBeTruthy();
    fireEvent.click(screen.getByText(/Create daily note/));
    await waitFor(() => expect(screen.getByText(/Daily note created/)).toBeTruthy());
  });
});
