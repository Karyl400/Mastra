import { createHash } from 'node:crypto';

const INLINE_SCRIPT = /<script>([\s\S]*?)<\/script>/;
const INLINE_STYLE = /<style>([\s\S]*?)<\/style>/;

export interface InlinePagePolicyOptions {
  readonly allowStyleAttributes?: boolean;
}

function sourceHash(html: string, block: RegExp): string {
  const content = block.exec(html)?.[1] ?? '';
  return `'sha256-${createHash('sha256').update(content, 'utf8').digest('base64')}'`;
}

export function inlinePagePolicy(html: string, options: InlinePagePolicyOptions = {}): string {
  return [
    "default-src 'none'",
    `script-src ${sourceHash(html, INLINE_SCRIPT)}`,
    `style-src ${sourceHash(html, INLINE_STYLE)}`,
    ...(options.allowStyleAttributes ? ["style-src-attr 'unsafe-inline'"] : []),
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}
