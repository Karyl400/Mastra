import { createHash } from 'node:crypto';
import { describe, it, expect } from 'vitest';

import { DASHBOARD_PAGE, DASHBOARD_PAGE_POLICY } from '../../../src/api/dashboard-page';
import { OBSERVABILITY_PAGE, OBSERVABILITY_PAGE_POLICY } from '../../../src/api/observability-page';
import { inlinePagePolicy } from '../../../src/shared/security/content-security-policy';

const digest = (text: string): string =>
  `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;

describe('inlinePagePolicy', () => {
  const html = '<html><style>\nbody{}</style><body><script>\nvar a = 1;</script></body></html>';

  it('n’autorise que le script et le style réellement servis, par empreinte', () => {
    const policy = inlinePagePolicy(html);
    expect(policy).toContain(`script-src ${digest('\nvar a = 1;')}`);
    expect(policy).toContain(`style-src ${digest('\nbody{}')}`);
    expect(policy).not.toContain("'unsafe-inline'");
    expect(policy).not.toContain("'unsafe-eval'");
  });

  it('ferme tout le reste', () => {
    const policy = inlinePagePolicy(html);
    for (const directive of [
      "default-src 'none'",
      "connect-src 'self'",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'",
    ]) {
      expect(policy).toContain(directive);
    }
  });

  it('les attributs de style ne passent que sur demande, jamais les scripts', () => {
    const policy = inlinePagePolicy(html, { allowStyleAttributes: true });
    expect(policy).toContain("style-src-attr 'unsafe-inline'");
    expect(policy).not.toMatch(/script-src[^;]*unsafe-inline/);
  });

  it('une empreinte change dès que le script change', () => {
    expect(inlinePagePolicy(html)).not.toBe(inlinePagePolicy(html.replace('a = 1', 'a = 2')));
  });
});

describe('politique des pages servies', () => {
  it.each([
    ['observabilité', OBSERVABILITY_PAGE, OBSERVABILITY_PAGE_POLICY],
    ['tableau de bord', DASHBOARD_PAGE, DASHBOARD_PAGE_POLICY],
  ])('%s : la politique est dérivée de la page servie', (_name, page, policy) => {
    const script = /<script>([\s\S]*?)<\/script>/.exec(page)![1]!;
    expect(policy).toContain(digest(script));
    expect(page.match(/<script/g)).toHaveLength(1);
    expect(page).not.toMatch(/\son[a-z]+=/);
  });
});
