import { enabledPages } from '../../../../shared/dashboard-login/enabled-pages';
import type { DashboardPage } from '../../../../shared/dashboard-login/pages';

export interface LoginMember {
  readonly isBot: boolean;
  readonly isDeleted: boolean;
  readonly isRestricted: boolean;
  readonly isUltraRestricted: boolean;
  readonly isManager: boolean;
  readonly isRecruiter?: boolean;
}

export interface LoginRules {
  readonly domains: readonly string[];
  readonly admins: readonly string[];
  readonly pages?: readonly DashboardPage[];
}

export function parseList(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export function rulesFromEnv(env: NodeJS.ProcessEnv = process.env): LoginRules {
  const domains = parseList(env.DASHBOARD_LOGIN_DOMAINS);
  return {
    domains: domains.length ? domains : ['kissohq.com'],
    admins: parseList(env.DASHBOARD_ADMIN_EMAILS),
    pages: enabledPages(env.DASHBOARD_PAGES),
  };
}

function isLive(member: LoginMember): boolean {
  return !member.isBot && !member.isDeleted && !member.isRestricted && !member.isUltraRestricted;
}

export function pagesFor(
  email: string,
  member: LoginMember | null,
  rules: LoginRules,
): DashboardPage[] | null {
  const domain = email.split('@')[1] ?? '';
  const admin = rules.admins.includes(email);
  const role = member?.isManager || member?.isRecruiter;
  if (!member || !role || !isLive(member) || !(admin || rules.domains.includes(domain))) {
    return null;
  }
  const wide = member.isManager || admin;
  const granted: DashboardPage[] = wide
    ? ['global', 'recruitment', 'observability']
    : ['recruitment'];
  const open = granted.filter((page) => !rules.pages || rules.pages.includes(page));
  return open.length ? open : null;
}
