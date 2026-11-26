import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SearchPanel from '../src/components/SearchPanel';

vi.mock('../src/api', () => ({
  search: vi.fn(),
}));
import { search } from '../src/api';

const mockSearch = vi.mocked(search);

describe('SearchPanel', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders results and navigates with arrow keys', async () => {
    mockSearch.mockResolvedValue({
      q: 'roadmap',
      notes: [{ id: 'n1', title: 'Roadmap note', kind: 'event', date: '2026-11-30', event_id: 'ev1', snippet: '[roadmap]' }],
      summaries: [], memos: [],
    });
    const onSelect = vi.fn();
    render(<SearchPanel onSelectEvent={onSelect} />);
    const input = screen.getByLabelText('Search');
    fireEvent.change(input, { target: { value: 'roadmap' } });
    await waitFor(() => expect(screen.getByText('Roadmap note')).toBeInTheDocument());
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith('ev1');
  });

  it('shows empty state', async () => {
    mockSearch.mockResolvedValue({ q: 'zzz', notes: [], summaries: [], memos: [] });
    render(<SearchPanel onSelectEvent={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'zzz' } });
    await waitFor(() => expect(screen.getByText('No matches.')).toBeInTheDocument());
  });
});
