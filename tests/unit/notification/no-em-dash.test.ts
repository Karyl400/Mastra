import { describe, expect, it } from 'vitest';
import {
  noEmDash,
  noEmDashDeep,
} from '../../../src/features/notification/infrastructure/providers/outbound/no-em-dash';
import { CleanEmailProvider } from '../../../src/features/notification/infrastructure/providers/outbound/clean-email-provider';
import { CleanWebClient } from '../../../src/features/notification/infrastructure/providers/outbound/clean-web-client';

describe('tiret cadratin', () => {
  it('remplace le tiret cadratin par une virgule', () => {
    expect(noEmDash('Annulé — rien ne part')).toBe('Annulé, rien ne part');
    expect(noEmDash('a\u2014b')).toBe('a, b');
  });

  it('nettoie les blocs imbriqués sans toucher aux autres valeurs', () => {
    const out = noEmDashDeep({ channel: 'C1', blocks: [{ text: { text: 'x — y' } }], n: 3 });
    expect(out).toEqual({ channel: 'C1', blocks: [{ text: { text: 'x, y' } }], n: 3 });
  });

  it('nettoie sujet et corps de chaque email', async () => {
    const seen: string[] = [];
    const provider = new CleanEmailProvider({
      sendEmail: async (_to, subject, body) => {
        seen.push(subject, body.html, body.text);
      },
    });
    await provider.sendEmail('a@b.c', 'A — B', { html: '<p>C — D</p>', text: 'C — D' });
    expect(seen.join('|')).not.toContain('\u2014');
  });

  it('nettoie chaque appel Slack', async () => {
    const client = new CleanWebClient('xoxb-test');
    let sent: unknown;
    const proto = Object.getPrototypeOf(CleanWebClient.prototype) as { apiCall: unknown };
    const original = proto.apiCall;
    proto.apiCall = async (_m: string, options: unknown) => {
      sent = options;
      return { ok: true };
    };
    try {
      await client.apiCall('chat.postMessage', { channel: 'C1', text: 'oui — non' });
    } finally {
      proto.apiCall = original;
    }
    expect(sent).toEqual({ channel: 'C1', text: 'oui, non' });
  });
});
