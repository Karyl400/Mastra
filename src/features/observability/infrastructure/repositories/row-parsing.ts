export function parseSqliteTime(raw: string): number | null {
  const iso = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const at = Date.parse(iso);
  return Number.isFinite(at) ? at : null;
}

export function parseDetails(raw: unknown): Record<string, unknown> | null | 'unreadable' {
  if (raw === null || raw === undefined) {
    return null;
  }
  if (typeof raw === 'object') {
    return raw as Record<string, unknown>;
  }
  try {
    const parsed: unknown = JSON.parse(String(raw));
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : 'unreadable';
  } catch {
    return 'unreadable';
  }
}
