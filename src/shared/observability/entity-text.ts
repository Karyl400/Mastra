export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
export function trimTrailingDots(text: string): string {
  let end = text.length;
  while (end > 0 && text[end - 1] === '.') {
    end -= 1;
  }
  return text.slice(0, end);
}
