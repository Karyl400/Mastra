import type { DashboardPage } from './pages';

const ALL_PAGES: readonly DashboardPage[] = ['global', 'recruitment', 'observability'];

export function enabledPages(raw: string | undefined): readonly DashboardPage[] {
  const asked = (raw ?? '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  if (!asked.length) {
    return ALL_PAGES;
  }
  return ALL_PAGES.filter((page) => asked.includes(page));
}

export function pageOfPath(pathname: string): DashboardPage | null {
  if (pathname.startsWith('/dashboard/recruitment')) {
    return 'recruitment';
  }
  if (pathname.startsWith('/observability')) {
    return 'observability';
  }
  return pathname === '/dashboard' || pathname === '/dashboard/metrics' ? 'global' : null;
}

export function createDisabledPagesMiddleware(raw: () => string | undefined) {
  return async (c: unknown, next: () => Promise<void>): Promise<Response | void> => {
    const url = (c as { req?: { raw?: Request } })?.req?.raw?.url;
    const page = url ? pageOfPath(new URL(url).pathname) : null;
    if (page && !enabledPages(raw()).includes(page)) {
      return new Response('Not found', { status: 404 });
    }
    await next();
  };
}

export const disabledPagesMiddleware = createDisabledPagesMiddleware(
  () => process.env.DASHBOARD_PAGES,
);
