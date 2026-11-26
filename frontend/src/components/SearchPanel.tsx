import { useEffect, useMemo, useRef, useState } from 'react';
import { search, type SearchResult } from '../api';

interface Props { onSelectEvent: (eventId: string) => void; }

interface FlatItem { kind: 'note' | 'summary' | 'memo'; id: string; eventId: string | null; title: string; snippet: string; }

export default function SearchPanel({ onSelectEvent }: Props) {
  const [q, setQ] = useState('');
  const [result, setResult] = useState<SearchResult | null>(null);
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!q.trim()) { setResult(null); setActive(0); return; }
    const t = setTimeout(() => {
      search(q.trim()).then(r => { setResult(r); setActive(0); setError(null); })
        .catch(e => setError(String(e)));
    }, 150);
    return () => clearTimeout(t);
  }, [q]);

  const items = useMemo<FlatItem[]>(() => {
    if (!result) return [];
    return [
      ...result.notes.map(n => ({ kind: 'note' as const, id: n.id, eventId: n.event_id, title: n.title, snippet: n.snippet })),
      ...result.summaries.map(s => ({ kind: 'summary' as const, id: s.id, eventId: s.event_id, title: `Summary (${s.model || 'llm'})`, snippet: s.snippet })),
      ...result.memos.map(m => ({ kind: 'memo' as const, id: m.id, eventId: m.event_id, title: `Memo ${Math.round(m.duration_ms / 1000)}s`, snippet: m.snippet })),
    ];
  }, [result]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') {
      const it = items[active];
      if (it?.eventId) onSelectEvent(it.eventId);
    }
  };

  return (
    <div className="search-panel">
      <input
        ref={inputRef}
        className="search-input"
        placeholder="Search notes, summaries, memos… (↑↓ navigate, Enter open)"
        value={q}
        onChange={e => setQ(e.target.value)}
        onKeyDown={onKeyDown}
        aria-label="Search"
      />
      {error && <p className="error">{error}</p>}
      {items.length > 0 && (
        <ul className="search-results" role="listbox">
          {items.map((it, i) => (
            <li key={`${it.kind}-${it.id}`}>
              <button
                className={`search-item ${i === active ? 'active' : ''}`}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => it.eventId && onSelectEvent(it.eventId)}
              >
                <span className="search-kind">{it.kind}</span>
                <span className="search-title">{it.title}</span>
                <span className="search-snippet">{it.snippet}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {q.trim() && result && items.length === 0 && <p className="empty">No matches.</p>}
    </div>
  );
}
