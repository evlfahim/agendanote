import { describe, it, expect } from 'vitest';
import { buildEventNote } from '../src/routes/notes.js';

const base = {
  id: 'evt-1', title: 'Sync: Q3 Planning', description: 'Discuss roadmap',
  start_time: '2026-11-30T10:00:00', end_time: '2026-11-30T11:30:00',
  location: 'Room A', attendees: JSON.stringify(['a@x.com', 'b@x.com']),
};

describe('buildEventNote', () => {
  it('generates frontmatter with time block and attendees', () => {
    const { title, body } = buildEventNote(base);
    expect(title).toBe('Sync: Q3 Planning');
    expect(body).toContain('event_id: evt-1');
    expect(body).toContain('start: 2026-11-30T10:00:00');
    expect(body).toContain('end: 2026-11-30T11:30:00');
    expect(body).toContain('attendees: [a@x.com, b@x.com]');
    expect(body).toContain("location: 'Room A'");
    expect(body).toContain('## Agenda');
    expect(body).toContain('## Notes');
  });

  it('quotes YAML scalars containing special characters', () => {
    const { body } = buildEventNote({ ...base, title: "Meet: 'Q3' (final)", location: 'Room: A' });
    expect(body).toContain("title: 'Meet: ''Q3'' (final)'");
    expect(body).toContain("location: 'Room: A'");
  });

  it('handles empty attendees and description', () => {
    const { body } = buildEventNote({ ...base, description: '', attendees: '[]', location: '' });
    expect(body).toContain('attendees: []');
    expect(body).not.toContain('## Description');
    expect(body).not.toContain('**Where:**');
  });
});
