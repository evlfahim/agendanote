import { useEffect, useRef, useState } from 'react';
import type { Memo } from '../api';
import { listMemos, uploadMemo, deleteMemo, memoAudioUrl } from '../api';

interface Props { eventId: string; }

function fmtDur(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function MemoRecorder({ eventId }: Props) {
  const [memos, setMemos] = useState<Memo[]>([]);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const refresh = () => listMemos(eventId).then(r => setMemos(r.memos)).catch(() => {});
  useEffect(() => { refresh(); }, [eventId]);

  useEffect(() => () => { if (timerRef.current) window.clearInterval(timerRef.current); }, []);

  const start = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = e => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const dur = Date.now() - startRef.current;
        try { await uploadMemo(eventId, blob, dur); await refresh(); }
        catch { setError('Upload failed'); }
      };
      rec.start();
      recorderRef.current = rec;
      startRef.current = Date.now();
      setRecording(true);
      timerRef.current = window.setInterval(() => setElapsed(Date.now() - startRef.current), 250);
    } catch { setError('Microphone unavailable'); }
  };

  const stop = () => {
    recorderRef.current?.stop();
    if (timerRef.current) window.clearInterval(timerRef.current);
    setRecording(false);
    setElapsed(0);
  };

  const remove = async (id: string) => { await deleteMemo(id); refresh(); };

  return (
    <div className="memo-recorder">
      <div className="memo-controls">
        {!recording ? (
          <button className="rec-btn" onClick={start}>● Record memo</button>
        ) : (
          <button className="rec-btn stop" onClick={stop}>■ Stop ({fmtDur(elapsed)})</button>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      <ul className="memo-list">
        {memos.map(m => (
          <li key={m.id} className="memo-item">
            <audio controls src={memoAudioUrl(m.id)} />
            <span className="memo-meta">{fmtDur(m.duration_ms)}</span>
            <button className="memo-del" onClick={() => remove(m.id)}>Delete</button>
          </li>
        ))}
        {memos.length === 0 && <li className="memo-empty">No memos yet.</li>}
      </ul>
    </div>
  );
}
