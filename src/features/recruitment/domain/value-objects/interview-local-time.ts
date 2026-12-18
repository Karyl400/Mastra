export interface LocalParts {
  readonly year: number | null;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
}

export type ResolvedParts = Omit<LocalParts, 'year'> & { readonly year: number };

const LOCAL_FORM = /^(?:(\d{4})-)?(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/;

export function readLocalParts(text: string): LocalParts | null {
  const match = LOCAL_FORM.exec(text.trim());
  if (!match) {
    return null;
  }
  return {
    year: match[1] ? Number(match[1]) : null,
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
  };
}

function isCalendarDate(p: ResolvedParts): boolean {
  const probe = new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute));
  return (
    probe.getUTCFullYear() === p.year &&
    probe.getUTCMonth() === p.month - 1 &&
    probe.getUTCDate() === p.day &&
    p.hour < 24 &&
    p.minute < 60
  );
}

function offsetMs(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const n = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

export function zonedToUtc(p: ResolvedParts, timeZone: string): Date | null {
  if (!isCalendarDate(p)) {
    return null;
  }
  try {
    const naive = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    const first = naive - offsetMs(new Date(naive), timeZone);
    return new Date(naive - offsetMs(new Date(first), timeZone));
  } catch {
    return null;
  }
}
