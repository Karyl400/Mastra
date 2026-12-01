import { describe, it, expect, beforeAll } from 'vitest';
import JSZip from 'jszip';

import { DocxService } from '../../../src/features/document/infrastructure/services/docx.service';
import { PdfmakeService } from '../../../src/features/document/infrastructure/services/pdfmake.service';
import { AttachmentTextExtractorService } from '../../../src/features/attachment/infrastructure/services/attachment-text-extractor.service';
import { extractPdfText } from '../../../src/features/attachment/infrastructure/services/pdf-text-extractor';
import { inspectZip } from '../../../src/features/attachment/domain/services/zip-inspection';
import { normalizeExtractedText } from '../../../src/features/attachment/domain/services/text-normalization';
import { detectAttachmentKind } from '../../../src/features/attachment/domain/services/content-signature';

const INPUT = {
  type: 'guide' as const,
  title: 'Règlement intérieur',
  content:
    '# Congés\n\nLe budget formation est de 500 euros par an. Accents : éàçù.\n\n- Premier point\n- Second point',
};

const extractor = new AttachmentTextExtractorService();
let pdf: Uint8Array;
let docx: Uint8Array;

beforeAll(async () => {
  pdf = (await new PdfmakeService().render(INPUT as never)).bytes;
  docx = (await new DocxService().render(INPUT as never)).bytes;
});

describe('extraction — vrais fichiers produits par les renderers du dépôt', () => {
  it('lit le texte d’un PDF, accents compris', async () => {
    const out = await extractor.extract(pdf, 'pdf');
    expect(out.ok && out.text).toContain('500 euros');
    expect(out.ok && out.text).toContain('éàçù');
  });

  it('lit le texte d’un DOCX', async () => {
    const out = await extractor.extract(docx, 'docx');
    expect(out.ok && out.text).toContain('Premier point');
  });

  it('lit du Markdown tel quel', async () => {
    const out = await extractor.extract(
      new TextEncoder().encode('# Titre\r\n\r\n\r\n\r\nTexte'),
      'markdown',
    );
    expect(out).toEqual({ ok: true, text: '# Titre\n\nTexte' });
  });

  it('la signature reconnaît les deux fichiers réels', () => {
    expect(detectAttachmentKind(pdf, 'x.pdf')).toBe('pdf');
    expect(detectAttachmentKind(docx, 'x.docx')).toBe('docx');
  });
});

describe('extraction — refus honnêtes', () => {
  it('un PDF sans aucun texte rend no_text, jamais un texte vide présenté comme lu', async () => {
    const blank = new TextEncoder().encode(
      '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
        '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R/Size 4>>\n%%EOF',
    );
    expect(await extractPdfText(blank)).toEqual({ ok: false, reason: 'no_text' });
  });

  it('un PDF au-delà du plafond de pages est refusé', async () => {
    expect(await extractPdfText(pdf, 0)).toEqual({ ok: false, reason: 'too_many_pages' });
  });

  it('un PDF corrompu rend unreadable sans lever', async () => {
    const out = await extractPdfText(new TextEncoder().encode('%PDF-1.7 garbage'));
    expect(out.ok).toBe(false);
  });

  it('un DOCX qui se décompresse en 30 Mio est refusé AVANT toute décompression', async () => {
    const zip = new JSZip();
    zip.file('word/document.xml', '0'.repeat(30 * 1024 * 1024));
    const bomb = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
    expect(bomb.length).toBeLessThan(200_000);
    expect(await extractor.extract(bomb, 'docx')).toEqual({ ok: false, reason: 'archive_unsafe' });
  });

  it('une archive sans word/document.xml n’est pas un DOCX', async () => {
    const zip = new JSZip();
    zip.file('autre.txt', 'x');
    const other = await zip.generateAsync({ type: 'uint8array' });
    expect(await extractor.extract(other, 'docx')).toEqual({ ok: false, reason: 'unreadable' });
  });

  it('une archive tronquée est refusée', async () => {
    expect(await extractor.extract(docx.subarray(0, 200), 'docx')).toEqual({
      ok: false,
      reason: 'archive_unsafe',
    });
  });
});

describe('inspectZip et normalisation', () => {
  it('compte les entrées et la taille déclarée', async () => {
    const zip = new JSZip();
    zip.file('a.txt', 'abc');
    zip.file('b.txt', 'de');
    const summary = inspectZip(await zip.generateAsync({ type: 'uint8array' }));
    expect(summary).toMatchObject({ entries: 2, uncompressedBytes: 5, names: ['a.txt', 'b.txt'] });
  });

  it('retire les caractères de contrôle et tasse les sauts de ligne', () => {
    expect(normalizeExtractedText('a\u0000b\r\n\r\n\r\n\r\nc  \n')).toBe('ab\n\nc');
  });
});
