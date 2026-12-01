import { describe, it, expect } from 'vitest';

import { detectAttachmentKind } from '../../../src/features/attachment/domain/services/content-signature';
import {
  capForStorage,
  splitIntoParts,
} from '../../../src/features/attachment/domain/services/text-parts';
import { MAX_TEXT_CHARS } from '../../../src/features/attachment/domain/services/attachment-policy';

const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (text: string) => new TextEncoder().encode(text);

describe('detectAttachmentKind — la signature décide, pas l’extension', () => {
  it('reconnaît un PDF par son en-tête, quel que soit le nom', () => {
    expect(detectAttachmentKind(ascii('%PDF-1.7 ...'), 'cv.pdf')).toBe('pdf');
    expect(detectAttachmentKind(ascii('%PDF-1.7 ...'), 'cv.md')).toBe('pdf');
  });

  it('reconnaît un DOCX : archive ZIP ET extension .docx', () => {
    expect(detectAttachmentKind(bytes(0x50, 0x4b, 0x03, 0x04, 1), 'note.docx')).toBe('docx');
  });

  it('refuse une archive ZIP qui ne se dit pas DOCX (xlsx, zip quelconque)', () => {
    expect(detectAttachmentKind(bytes(0x50, 0x4b, 0x03, 0x04), 'tableau.xlsx')).toBeNull();
    expect(detectAttachmentKind(bytes(0x50, 0x4b, 0x03, 0x04), 'archive.zip')).toBeNull();
  });

  it('accepte du Markdown UTF-8, refuse un binaire nommé .md', () => {
    expect(detectAttachmentKind(ascii('# Titre\n\nTexte'), 'README.MD')).toBe('markdown');
    expect(detectAttachmentKind(bytes(0x23, 0x00, 0x01, 0x02), 'x.md')).toBeNull();
    expect(detectAttachmentKind(bytes(0xff, 0xfe, 0xfd), 'x.md')).toBeNull();
  });

  it('refuse tout le reste, y compris un exécutable renommé', () => {
    expect(detectAttachmentKind(bytes(0x4d, 0x5a, 0x90), 'cv.pdf')).toBeNull();
    expect(detectAttachmentKind(ascii('texte'), 'note.txt')).toBeNull();
  });
});

describe('splitIntoParts / capForStorage', () => {
  it('ne perd aucun caractère et respecte la taille', () => {
    const text = Array.from({ length: 400 }, (_, i) => `mot${i}`).join(' ');
    const parts = splitIntoParts(text, 500);
    expect(parts.join('')).toBe(text);
    expect(parts.every((p) => p.length <= 500)).toBe(true);
    expect(parts.length).toBeGreaterThan(1);
  });

  it('un texte court tient en une partie, un texte vide en zéro', () => {
    expect(splitIntoParts('court', 500)).toEqual(['court']);
    expect(splitIntoParts('', 500)).toEqual([]);
  });

  it('plafonne le texte conservé et le signale', () => {
    const big = 'a'.repeat(MAX_TEXT_CHARS + 10);
    const capped = capForStorage(big);
    expect(capped.text).toHaveLength(MAX_TEXT_CHARS);
    expect(capped.truncated).toBe(true);
    expect(capForStorage('petit')).toEqual({ text: 'petit', truncated: false });
  });
});
