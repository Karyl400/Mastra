export type Loose = Record<string, unknown>;

export function record(value: unknown): Loose | undefined {
  return typeof value === 'object' && value !== null ? (value as Loose) : undefined;
}
