export const BOOKING_PATH_PREFIX = '/reserver';

const DEFAULT_PUBLIC_BASE_URL = 'https://marcel.zero.labs.kisso.app';

export function bookingLink(token: string, baseUrl = process.env.PUBLIC_BASE_URL): string {
  const base = (baseUrl?.trim() || DEFAULT_PUBLIC_BASE_URL).replace(/\/$/, '');
  return `${base}${BOOKING_PATH_PREFIX}/${token}`;
}
