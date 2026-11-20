const taken = new Set<string>();

export function runKey(sessionId: string, turnId: string): string {
  return `${sessionId}:${turnId}`;
}

export function claimRun(key: string): boolean {
  if (taken.has(key)) return false;
  taken.add(key);
  return true;
}

export function resetRunGuard(): void {
  taken.clear();
}
