export interface RequestScope {
  get(key: string): unknown;
  set(key: string, value: unknown): void;
}
