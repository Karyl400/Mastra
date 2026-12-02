import { MAX_FILE_BYTES } from './attachment-policy';

export interface SlackFileInfo {
  readonly id?: string;
  readonly name?: string;
  readonly size?: number;
  readonly url_private?: string;
}

export type FileIntake =
  | { readonly verdict: 'none' }
  | { readonly verdict: 'accepted'; readonly file: SlackFileInfo }
  | { readonly verdict: 'unsupported' | 'too_large' | 'multiple' };

const ACCEPTED_EXTENSIONS = ['.pdf', '.docx', '.md'];

function hasAcceptedExtension(name: string | undefined): boolean {
  const lower = (name ?? '').trim().toLowerCase();
  return ACCEPTED_EXTENSIONS.some((extension) => lower.endsWith(extension));
}

export function classifyFiles(files: readonly SlackFileInfo[] | undefined): FileIntake {
  if (!files || files.length === 0) {
    return { verdict: 'none' };
  }
  if (files.length > 1) {
    return { verdict: 'multiple' };
  }
  const [file] = files;
  if (!hasAcceptedExtension(file.name) || !file.url_private) {
    return { verdict: 'unsupported' };
  }
  const size = file.size;
  if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0 || size > MAX_FILE_BYTES) {
    return { verdict: 'too_large' };
  }
  return { verdict: 'accepted', file };
}
