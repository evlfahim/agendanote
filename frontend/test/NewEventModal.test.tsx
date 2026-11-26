import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import NewEventModal from '../src/components/NewEventModal';

describe('NewEventModal', () => {
  beforeEach(() => vi.restoreAllMocks());
  it('posts title/start_time/end_time and calls onCreated', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: 'e1' }) });
    vi.stubGlobal('fetch', fetchMock);
    const onCreated = vi.fn(); const onClose = vi.fn();
    render(<NewEventModal onClose={onClose} onCreated={onCreated} />);
    fireEvent.change(screen.getByLabelText(/Title/i), { target: { value: 'Standup' } });
    fireEvent.click(screen.getByRole('button', { name: /Create/i }));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/events');
    expect(opts.method).toBe('POST');
    const body = JSON.parse(opts.body);
    expect(body.title).toBe('Standup');
    expect(body.start_time).toBeTruthy();
    expect(body.end_time).toBeTruthy();
  });
});
