import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Calendar from '../src/components/Calendar';
import type { CalEvent } from '../src/api';

const ev: CalEvent = { id: 'e1', title: 'Standup', description: '', start_time: '2026-11-30T09:00:00', end_time: '2026-11-30T09:30:00', location: '', attendees: [], source: 'local' };

function renderCal(view: 'month'|'week'|'day' = 'month') {
  const onSelect = vi.fn();
  render(<Calendar view={view} cursor={new Date('2026-11-30T12:00:00')} events={[ev]} selectedId={null} onSelect={onSelect} onNavigate={() => {}} onViewChange={() => {}} onToday={() => {}} />);
  return { onSelect };
}

describe('Calendar', () => {
  it('renders month grid with event chip and calls onSelect', () => {
    const { onSelect } = renderCal('month');
    const chip = screen.getByText('Standup');
    fireEvent.click(chip);
    expect(onSelect).toHaveBeenCalledWith(ev);
  });
  it('renders week view', () => {
    renderCal('week');
    expect(screen.getByText('Standup')).toBeInTheDocument();
  });
  it('renders day view', () => {
    renderCal('day');
    expect(screen.getByText('Standup')).toBeInTheDocument();
  });
});
