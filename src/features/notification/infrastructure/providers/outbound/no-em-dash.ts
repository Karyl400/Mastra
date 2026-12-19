const EM_DASH = / ?\u2014 ?/g;

export function noEmDash(text: string): string {
  return text.replace(EM_DASH, ', ');
}

export function noEmDashDeep<T>(value: T): T {
  if (typeof value === 'string') {
    return noEmDash(value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => noEmDashDeep(item)) as T;
  }
  if (
    value !== null &&
    typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, noEmDashDeep(item)]),
    ) as T;
  }
  return value;
}
