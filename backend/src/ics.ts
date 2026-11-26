export interface ParsedEvent {
  uid?: string;
  title: string;
  description: string;
  location: string;
  start_time: string; // ISO local
  end_time: string;
  attendees: string[];
}

function unfold(text: string): string[] {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const out: string[] = [];
  for (const line of lines) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && out.length) out[out.length - 1] += line.slice(1);
    else out.push(line);
  }
  return out;
}

function unescape(s: string): string {
  return s.replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');
}

function parseDateTime(value: string, params: Record<string, string>): string {
  const v = value.trim();
  if (/^\d{8}$/.test(v)) {
    // all-day date
    const y = v.slice(0, 4), m = v.slice(4, 6), d = v.slice(6, 8);
    return `${y}-${m}-${d}T00:00:00`;
  }
  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!m) return v;
  const [, y, mo, d, h, mi, s, z] = m;
  const local = `${y}-${mo}-${d}T${h}:${mi}:${s}`;
  return z ? `${local}Z` : local;
}

function splitNameParams(raw: string): Record<string, string> {
  const params: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim().toUpperCase();
    let v = part.slice(idx + 1).trim();
    if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
    params[k] = v;
  }
  return params;
}

export function parseICS(text: string): ParsedEvent[] {
  const lines = unfold(text);
  const events: ParsedEvent[] = [];
  let cur: Record<string, { value: string | string[]; params: Record<string, string> }> | null = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line === 'BEGIN:VEVENT') { cur = {}; continue; }
    if (line === 'END:VEVENT') {
      if (cur && cur.DTSTART) {
        const start = parseDateTime(String(cur.DTSTART.value), cur.DTSTART.params);
        const endRaw = cur.DTEND?.value;
        let end = endRaw ? parseDateTime(String(endRaw), cur.DTEND!.params) : '';
        if (!end) {
          const d = new Date(start.endsWith('Z') ? start : start + 'Z');
          if (!isNaN(d.getTime())) end = new Date(d.getTime() + 3600_000).toISOString().replace('Z', '');
          else end = start;
        }
        const attendees: string[] = [];
        const att = cur.ATTENDEE;
        if (att) {
          const vals: string[] = Array.isArray(att.value) ? att.value : [att.value as string];
          for (const v of vals) {
            const m = String(v).match(/mailto:([^;]+)/i);
            attendees.push(m ? m[1] : String(v));
          }
        }
        events.push({
          uid: cur.UID?.value ? String(cur.UID.value) : undefined,
          title: cur.SUMMARY ? unescape(String(cur.SUMMARY.value)) : '(untitled)',
          description: cur.DESCRIPTION ? unescape(String(cur.DESCRIPTION.value)) : '',
          location: cur.LOCATION ? unescape(String(cur.LOCATION.value)) : '',
          start_time: start,
          end_time: end,
          attendees,
        });
      }
      cur = null;
      continue;
    }
    if (!cur) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const left = line.slice(0, idx);
    const value = line.slice(idx + 1);
    const name = left.split(';')[0].toUpperCase();
    const params = splitNameParams(left.slice(name.length).replace(/^;/, ''));
    if (name === 'ATTENDEE') {
      const existing = cur.ATTENDEE;
      if (existing) {
        const arr = Array.isArray(existing.value) ? existing.value : [existing.value];
        cur.ATTENDEE = { value: [...arr, value], params };
      } else {
        cur.ATTENDEE = { value, params };
      }
    } else {
      cur[name] = { value, params };
    }
  }
  return events;
}
