import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { DocumentParseError, parseUploadedFile } from '@/lib/documents/parsers';

function makeFile(name: string, content: string | Uint8Array, type = 'text/plain') {
  const bytes =
    typeof content === 'string' ? Buffer.from(content, 'utf8') : Buffer.from(content);
  return {
    name,
    type,
    size: bytes.byteLength,
    arrayBuffer: async () =>
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  };
}

describe('document parsers', () => {
  it('parses markdown headings into structured sections', async () => {
    const doc = await parseUploadedFile(
      makeFile('lecture.md', '# Topic One\nFirst paragraph.\n\n## Topic Two\nSecond paragraph.')
    );
    expect(doc.fileType).toBe('md');
    expect(doc.sections).toHaveLength(2);
    expect(doc.sections[0].heading).toBe('Topic One');
    expect(doc.sections[1].heading).toBe('Topic Two');
  });

  it('parses PPTX slides from zip XML', async () => {
    const zip = new JSZip();
    zip.file(
      'ppt/slides/slide1.xml',
      `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <p:cSld><p:spTree>
          <p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Slide Title</a:t></a:r></a:p></p:txBody></p:sp>
          <p:sp><p:txBody><a:p><a:r><a:t>Key concept body text.</a:t></a:r></a:p></p:txBody></p:sp>
        </p:spTree></p:cSld>
      </p:sld>`
    );
    const buf = await zip.generateAsync({ type: 'uint8array' });
    const doc = await parseUploadedFile(makeFile('deck.pptx', buf));
    expect(doc.fileType).toBe('pptx');
    expect(doc.pageCount).toBe(1);
    expect(doc.sections[0].heading).toBe('Slide Title');
    expect(doc.sections[0].content).toContain('Key concept body text.');
  });

  it('rejects empty, unsupported, and magic-byte-spoofed files with clear errors', async () => {
    await expect(parseUploadedFile(makeFile('empty.txt', ''))).rejects.toThrow(
      DocumentParseError
    );
    await expect(
      parseUploadedFile(makeFile('archive.zip', 'abc'))
    ).rejects.toThrow(/Unsupported file format/);
    await expect(
      parseUploadedFile(makeFile('fake.pdf', 'not-really-a-pdf'))
    ).rejects.toThrow(/valid PDF file header/);
    await expect(
      parseUploadedFile(makeFile('fake.png', 'not-a-png'))
    ).rejects.toThrow(/valid PNG image/);
  });
});
