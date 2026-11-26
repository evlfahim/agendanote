import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import MemoRecorder from '../src/components/MemoRecorder';

const listMemos = vi.fn();
const uploadMemo = vi.fn();
const deleteMemo = vi.fn();
vi.mock('../src/api', async () => {
  const actual = await vi.importActual<any>('../src/api');
  return { ...actual, listMemos: (...a: any[]) => listMemos(...a), uploadMemo: (...a: any[]) => uploadMemo(...a), deleteMemo: (...a: any[]) => deleteMemo(...a) };
});

class FakeRecorder {
  static instances: FakeRecorder[] = [];
  mimeType = 'audio/webm';
  ondataavailable: any; onstop: any;
  constructor(public stream: any) { FakeRecorder.instances.push(this); }
  start() {}
  stop() { this.ondataavailable?.({ data: new Blob(['x'], { type: 'audio/webm' }) }); this.onstop?.(); }
}

beforeEach(() => {
  vi.clearAllMocks();
  FakeRecorder.instances = [];
  listMemos.mockResolvedValue({ memos: [] });
  uploadMemo.mockResolvedValue({ id: 'm1' });
  deleteMemo.mockResolvedValue(undefined);
  (globalThis as any).MediaRecorder = FakeRecorder;
  (navigator as any).mediaDevices = { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] }) };
});

describe('MemoRecorder', () => {
  it('records and uploads a memo', async () => {
    render(<MemoRecorder eventId="ev1" />);
    fireEvent.click(screen.getByText(/Record memo/));
    await waitFor(() => expect(screen.getByText(/Stop/)).toBeInTheDocument());
    fireEvent.click(screen.getByText(/Stop/));
    await waitFor(() => expect(uploadMemo).toHaveBeenCalledWith('ev1', expect.any(Blob), expect.any(Number)));
  });

  it('renders existing memos with audio player', async () => {
    listMemos.mockResolvedValue({ memos: [{ id: 'm1', event_id: 'ev1', note_id: null, filename: 'm1.webm', duration_ms: 5000, mime_type: 'audio/webm', created_at: '' }] });
    render(<MemoRecorder eventId="ev1" />);
    await waitFor(() => expect(screen.getByText('0:05')).toBeInTheDocument());
    expect(document.querySelector('audio')).toBeTruthy();
  });
});
