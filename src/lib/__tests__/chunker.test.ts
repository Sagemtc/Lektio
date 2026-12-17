import { describe, expect, it } from 'vitest';
import {
  buildContextForGemini,
  deduplicateSections,
  extractTopicsFromSections,
  splitLongSection,
} from '@/lib/documents/chunker';
import type { DocumentSection, ProcessedDocument } from '@/lib/schemas/document';

describe('document chunker', () => {
  it('splits long sections into chunks <= 850 words while preserving metadata', () => {
    const longPara = Array.from({ length: 500 }, (_, i) => `word${i}`).join(' ');
    const section: DocumentSection = {
      id: 's1',
      documentId: 'd1',
      filename: 'biology.pdf',
      page: 4,
      heading: 'Cell Cycle',
      content: `${longPara}\n\n${longPara}`,
      wordCount: 1000,
    };

    const chunks = splitLongSection(section);
    expect(chunks.length).toBe(2);
    expect(chunks[0].page).toBe(4);
    expect(chunks[0].heading).toBe('Cell Cycle');
    expect(chunks[1].filename).toBe('biology.pdf');
  });

  it('deduplicates identical sections across documents', () => {
    const sections: DocumentSection[] = [
      {
        id: '1',
        documentId: 'd1',
        filename: 'a.txt',
        content: 'ATP synthase makes ATP.',
        wordCount: 4,
      },
      {
        id: '2',
        documentId: 'd2',
        filename: 'b.txt',
        content: '  ATP   synthase   makes   ATP. ',
        wordCount: 4,
      },
    ];
    expect(deduplicateSections(sections)).toHaveLength(1);
  });

  it('extracts topics from headings and falls back to filename', () => {
    const withHeadings: DocumentSection[] = [
      {
        id: '1',
        documentId: 'd1',
        filename: 'notes.md',
        heading: 'Glycolysis',
        content: 'Text',
        wordCount: 1,
      },
      {
        id: '2',
        documentId: 'd1',
        filename: 'notes.md',
        heading: 'Page 2',
        content: 'Text',
        wordCount: 1,
      },
    ];
    expect(extractTopicsFromSections(withHeadings, 'notes.md')).toEqual([
      'Glycolysis',
    ]);

    const noHeadings: DocumentSection[] = [
      {
        id: '1',
        documentId: 'd1',
        filename: 'cell_biology_notes.txt',
        content: 'Text',
        wordCount: 1,
      },
    ];
    expect(extractTopicsFromSections(noHeadings, 'cell_biology_notes.txt')).toEqual([
      'cell biology notes',
    ]);
  });

  it('builds citation-tagged context prioritizing focus topics', () => {
    const docs: ProcessedDocument[] = [
      {
        id: 'd1',
        filename: 'bio.pdf',
        fileType: 'pdf',
        sizeBytes: 100,
        wordCount: 20,
        extractedAt: '2026-01-01T00:00:00Z',
        detectedTopics: ['Mitosis'],
        sections: [
          {
            id: 's1',
            documentId: 'd1',
            filename: 'bio.pdf',
            page: 12,
            heading: 'Mitosis',
            content: 'Chromosomes align at the metaphase plate.',
            wordCount: 6,
          },
        ],
      },
    ];

    const ctx = buildContextForGemini(docs, ['d1'], ['Mitosis']);
    expect(ctx).toContain('[SOURCE filename="bio.pdf" page="12" section="Mitosis"]');
    expect(ctx).toContain('Chromosomes align at the metaphase plate.');
    expect(ctx).toContain('[/SOURCE]');
  });
});
