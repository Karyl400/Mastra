const SLACK_FILE_HOST = 'files.slack.com';

export function isSlackFileUrl(candidate: string): boolean {
  try {
    const url = new URL(candidate);
    return url.protocol === 'https:' && url.hostname === SLACK_FILE_HOST && !url.username;
  } catch {
    return false;
  }
}
