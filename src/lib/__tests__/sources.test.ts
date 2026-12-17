import { describe, expect, it } from 'vitest';
import { createDemoCollection } from '@/lib/demo/sample-data';
import { findFallbackSourceExcerpt } from '@/lib/quiz/sources';

describe('findFallbackSourceExcerpt', () => {
  const collection = createDemoCollection();

  it('returns null when source.excerpt is already present', () => {
    expect(
      findFallbackSourceExcerpt(
        {
          filename: 'cellular-respiration-lecture.md',
          page: null,
          section: '1. Glycolysis (Cytosol)',
          excerpt: 'Existing excerpt',
        },
        collection
      )
    ).toBeNull();
  });

  it('matches by filename and section heading when excerpt is null', () => {
    const snippet = findFallbackSourceExcerpt(
      {
        filename: 'cellular-respiration-lecture.md',
        page: null,
        section: '1. Glycolysis (Cytosol)',
        excerpt: null,
      },
      collection
    );
    expect(snippet).toBeTruthy();
    expect(snippet).toContain('Glycolysis');
  });

  it('matches by page number and truncates long sections cleanly', () => {
    const longContent = Array.from({ length: 80 }, (_, i) => `word${i}`).join(
      ' '
    );
    const customCol = {
      ...collection,
      documents: [
        {
          id: 'doc-p',
          filename: 'notes.pdf',
          fileType: 'pdf' as const,
          sizeBytes: 1000,
          pageCount: 5,
          wordCount: 80,
          detectedTopics: ['Page 3'],
          extractedAt: '2026-12-17T00:00:00Z',
          sections: [
            {
              id: 'sec-3',
              documentId: 'doc-p',
              filename: 'notes.pdf',
              page: 3,
              content: longContent,
              wordCount: 80,
            },
          ],
        },
      ],
    };

    const snippet = findFallbackSourceExcerpt(
      { filename: 'notes.pdf', page: 3, section: null, excerpt: null },
      customCol
    );
    expect(snippet).toBeTruthy();
    expect(snippet!.length).toBeLessThanOrEqual(285);
    expect(snippet!.endsWith('…')).toBe(true);
  });

  it('returns null when no matching document or section exists', () => {
    expect(
      findFallbackSourceExcerpt(
        { filename: 'unknown.pdf', page: 1, section: 'None', excerpt: null },
        collection
      )
    ).toBeNull();
  });
});
