import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const SENTINEL = 'lecture depuis le bundle';
const bundleDir = join(process.cwd(), '.vercel/output/functions/index.func');
const bundleRequire = createRequire(join(bundleDir, 'index.mjs'));

async function makePdf() {
  const pdfmake = bundleRequire('pdfmake');
  const roboto = bundleRequire('pdfmake/build/fonts/Roboto.js');
  pdfmake.setUrlAccessPolicy(() => false);
  pdfmake.setLocalAccessPolicy(() => false);
  for (const [name, entry] of Object.entries(roboto.vfs)) {
    const data = typeof entry === 'string' ? entry : entry.data;
    pdfmake.virtualfs.writeFileSync(name, Buffer.from(data, 'base64'));
  }
  pdfmake.addFonts(roboto.fonts);
  const doc = { content: [SENTINEL], defaultStyle: { font: 'Roboto' } };
  return pdfmake.createPdf(doc).getBuffer();
}

async function makeDocx() {
  const url = pathToFileURL(bundleRequire.resolve('docx')).href;
  const { Document, Packer, Paragraph } = await import(url);
  return Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph(SENTINEL)] }] }));
}

async function readBoth() {
  const { extractText, getDocumentProxy } = await import(
    pathToFileURL(bundleRequire.resolve('unpdf')).href
  );
  const pdf = await extractText(await getDocumentProxy(new Uint8Array(await makePdf())), {
    mergePages: true,
  });
  const docx = await bundleRequire('mammoth').extractRawText({ buffer: await makeDocx() });
  return { pdf: String(pdf.text), docx: String(docx.value) };
}

try {
  const read = await readBoth();
  if (!read.pdf.includes(SENTINEL) || !read.docx.includes(SENTINEL)) {
    throw new Error('le texte relu ne correspond pas au texte écrit');
  }
  console.log('✅ Lecture PDF et DOCX depuis le bundle : le texte écrit est retrouvé.');
} catch (error) {
  console.error(`❌ Lecture de documents depuis le bundle en échec : ${error?.message ?? error}`);
  console.error('   La lecture des pièces jointes planterait en production. Ne pas déployer.');
  process.exit(1);
}
