import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { parseDocument } from './document-parser.js';

async function pdfWith(lines: string[]): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage();
  lines.forEach((line, i) => page.drawText(line, { x: 50, y: 700 - i * 20, size: 12, font }));
  return Buffer.from(await doc.save());
}

// pdf-parse 2 exports an object of classes; the code called it as a function, so every PDF ingest threw.
describe('parseDocument: PDF', () => {
  it('extracts the text, with the first line as the title', async () => {
    const buffer = await pdfWith(['Malaria fact sheet', 'Transmitted by Anopheles mosquitoes.']);
    const { title, text } = await parseDocument(buffer, 'application/pdf', 'who.pdf');
    expect(title).toBe('Malaria fact sheet');
    expect(text).toContain('Transmitted by Anopheles mosquitoes.');
  });

  it('falls back to the file name for a PDF without text', async () => {
    const { title } = await parseDocument(await pdfWith([]), 'application/octet-stream', 'scan.pdf');
    expect(title).toBe('scan.pdf');
  });

  it('rejects a file that is not a PDF', async () => {
    await expect(parseDocument(Buffer.from('not a pdf'), 'application/pdf', 'x.pdf')).rejects.toThrow();
  });
});

describe('parseDocument: plain text', () => {
  it('reads UTF-8 text', async () => {
    const { title, text } = await parseDocument(Buffer.from('Title line\nbody'), 'text/plain', 'a.txt');
    expect(title).toBe('Title line');
    expect(text).toBe('Title line\nbody');
  });
});
