const taken = new Set<string>();

export function runKey(sessionId: string, callId: string): string {
  return `${sessionId}:${callId}`;
}

export function claimRun(key: string): boolean {
  if (taken.has(key)) return false;
  taken.add(key);
  return true;
}

export function releaseRun(key: string): void {
  taken.delete(key);
}

export function resetRunGuard(): void {
  taken.clear();
}
