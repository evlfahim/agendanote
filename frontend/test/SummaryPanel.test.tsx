import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SummaryPanel from '../src/components/SummaryPanel';

const mockList = vi.fn();
const mockCreate = vi.fn();
vi.mock('../src/api', async (orig) => {
  const actual = await orig<typeof import('../src/api')>();
  return { ...actual, listSummaries: (...a: unknown[]) => mockList(...a), createSummary: (...a: unknown[]) => mockCreate(...a) };
});

describe('SummaryPanel', () => {
  beforeEach(() => { mockList.mockReset(); mockCreate.mockReset(); mockList.mockResolvedValue({ summaries: [] }); });

  it('generates a summary and refreshes', async () => {
    mockCreate.mockResolvedValue({ id: 's1' });
    mockList.mockResolvedValue({ summaries: [{ id: 's1', event_id: 'e1', note_id: null, transcript: '', summary_md: '## T\n\nDid stuff.', decisions: ['ship v2'], action_items: ['Alice drafts spec'], model: 'mock-llm', created_at: '2026-11-26T00:00:00' }] });
    render(<SummaryPanel eventId="e1" />);
    fireEvent.change(screen.getByPlaceholderText(/transcript/i), { target: { value: 'We decided to ship v2.' } });
    fireEvent.click(screen.getByText(/Generate summary/i));
    await waitFor(() => expect(screen.getByText(/ship v2/)).toBeTruthy());
    expect(mockCreate).toHaveBeenCalledWith('e1', { transcript: 'We decided to ship v2.' });
  });

  it('shows error when generation fails', async () => {
    mockCreate.mockRejectedValue(new Error('fail'));
    render(<SummaryPanel eventId="e1" />);
    fireEvent.click(screen.getByText(/Generate summary/i));
    await waitFor(() => expect(screen.getByText(/Ollama/i)).toBeTruthy());
  });
});
