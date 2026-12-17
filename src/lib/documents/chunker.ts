import type { DocumentSection, ProcessedDocument } from '@/lib/schemas/document';
import { countWords } from '@/lib/utils';

const MAX_CHUNK_WORDS = 850;

/**
 * Split a long section into manageable chunks on paragraph boundaries while
 * preserving filename, page/slide metadata, and heading.
 */
export function splitLongSection(section: DocumentSection): DocumentSection[] {
  if (section.wordCount <= MAX_CHUNK_WORDS) {
    return [section];
  }

  const paragraphs = section.content.split(/\n{2,}/);
  const chunks: DocumentSection[] = [];
  let buffer: string[] = [];
  let bufferWords = 0;

  const flush = () => {
    const text = buffer.join('\n\n').trim();
    if (!text) return;
    chunks.push({
      ...section,
      id: `${section.id}-c${chunks.length + 1}`,
      content: text,
      wordCount: countWords(text),
    });
    buffer = [];
    bufferWords = 0;
  };

  for (const para of paragraphs) {
    const pWords = countWords(para);
    if (pWords > MAX_CHUNK_WORDS) {
      flush();
      // Hard-split oversized single paragraph by sentences/words
      const words = para.split(/\s+/);
      for (let i = 0; i < words.length; i += MAX_CHUNK_WORDS) {
        const slice = words.slice(i, i + MAX_CHUNK_WORDS).join(' ');
        chunks.push({
          ...section,
          id: `${section.id}-c${chunks.length + 1}`,
          content: slice,
          wordCount: countWords(slice),
        });
      }
      continue;
    }

    if (bufferWords + pWords > MAX_CHUNK_WORDS && buffer.length > 0) {
      flush();
    }
    buffer.push(para);
    bufferWords += pWords;
  }

  flush();
  return chunks.length > 0 ? chunks : [section];
}

/**
 * Deduplicate identical or near-identical sections across uploaded files.
 */
export function deduplicateSections(sections: DocumentSection[]): DocumentSection[] {
  const seen = new Set<string>();
  const result: DocumentSection[] = [];

  for (const section of sections) {
    const normalized = section.content
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
    if (!normalized) continue;
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(section);
  }

  return result;
}

/**
 * Extract clean, deduplicated topic names from document section headings.
 */
export function extractTopicsFromSections(
  sections: DocumentSection[],
  fallbackFilename: string
): string[] {
  const seen = new Set<string>();
  const topics: string[] = [];

  for (const s of sections) {
    const heading = s.heading?.trim();
    if (!heading) continue;
    if (heading.length < 3 || heading.length > 90) continue;
    if (/^(page|slide)\s+\d+$/i.test(heading)) continue;
    const key = heading.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      topics.push(heading);
    }
  }

  if (topics.length === 0) {
    const base = fallbackFilename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    if (base) topics.push(base);
  }

  return topics.slice(0, 24);
}

/**
 * Build a balanced, citation-tagged context string for Gemini within a word budget.
 * Prioritizes sections matching focusTopics while ensuring every selected document
 * is represented.
 */
export function buildContextForGemini(
  documents: ProcessedDocument[],
  selectedDocIds: string[],
  focusTopics: string[],
  customFocus?: string,
  maxWords = 28000
): string {
  const selectedDocs = documents.filter((d) => selectedDocIds.includes(d.id));
  if (selectedDocs.length === 0) return '';

  const focusTerms = [
    ...focusTopics.map((t) => t.toLowerCase().trim()),
    ...(customFocus
      ? customFocus
          .toLowerCase()
          .split(/[,;]+/)
          .map((t) => t.trim())
      : []),
  ].filter((t) => t.length > 1);

  type ScoredSection = {
    docIndex: number;
    secIndex: number;
    score: number;
    section: DocumentSection;
  };

  const allExpanded: ScoredSection[] = [];
  selectedDocs.forEach((doc, docIndex) => {
    const expanded = deduplicateSections(doc.sections.flatMap(splitLongSection));
    expanded.forEach((section, secIndex) => {
      let score = 0;
      if (focusTerms.length > 0) {
        const hay = `${section.heading ?? ''} ${section.content}`.toLowerCase();
        for (const term of focusTerms) {
          if (hay.includes(term)) score += 10;
        }
      }
      // Slight preference for sections with explicit headings
      if (section.heading) score += 1;
      allExpanded.push({ docIndex, secIndex, score, section });
    });
  });

  // Sort by relevance score descending, then round-robin across documents
  allExpanded.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.secIndex !== b.secIndex) return a.secIndex - b.secIndex;
    return a.docIndex - b.docIndex;
  });

  const chosen: ScoredSection[] = [];
  let usedWords = 0;

  for (const item of allExpanded) {
    if (usedWords + item.section.wordCount > maxWords && chosen.length > 0) {
      continue;
    }
    chosen.push(item);
    usedWords += item.section.wordCount;
    if (usedWords >= maxWords) break;
  }

  // Restore document/section reading order
  chosen.sort((a, b) =>
    a.docIndex !== b.docIndex ? a.docIndex - b.docIndex : a.secIndex - b.secIndex
  );

  return chosen
    .map(({ section }) => {
      const attrs = [
        `filename="${section.filename.replace(/"/g, "'")}"`,
        section.page !== undefined ? `page="${section.page}"` : null,
        section.heading
          ? `section="${section.heading.replace(/"/g, "'")}"`
          : null,
      ]
        .filter(Boolean)
        .join(' ');
      return `[SOURCE ${attrs}]\n${section.content}\n[/SOURCE]`;
    })
    .join('\n\n');
}
