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

export interface ContextBuildResult {
  context: string;
  totalWords: number;
  usedWords: number;
  totalSections: number;
  usedSections: number;
  truncated: boolean;
}

function spreadIndices(len: number): number[] {
  if (len === 0) return [];
  if (len === 1) return [0];

  const order: number[] = [0, len - 1];
  const seen = new Set<number>(order);
  const queue: Array<[number, number]> = len > 2 ? [[0, len - 1]] : [];

  while (queue.length > 0) {
    const next = queue.shift();
    if (!next) break;
    const [lo, hi] = next;
    if (hi <= lo + 1) continue;
    const mid = lo + Math.floor((hi - lo) / 2);
    if (!seen.has(mid)) {
      seen.add(mid);
      order.push(mid);
    }
    if (mid > lo + 1) queue.push([lo, mid]);
    if (hi > mid + 1) queue.push([mid, hi]);
  }

  return order;
}

/**
 * Build a balanced, citation-tagged context string for Gemini within a word budget.
 * Prioritizes focus-topic matches, then samples evenly across the start, middle,
 * and end of every selected document, returning truncation statistics.
 */
export function buildContextWithStats(
  documents: ProcessedDocument[],
  selectedDocIds: string[],
  focusTopics: string[],
  customFocus?: string,
  maxWords = 36000
): ContextBuildResult {
  const selectedDocs = documents.filter((d) => selectedDocIds.includes(d.id));
  if (selectedDocs.length === 0) {
    return {
      context: '',
      totalWords: 0,
      usedWords: 0,
      totalSections: 0,
      usedSections: 0,
      truncated: false,
    };
  }

  const focusTerms = [
    ...focusTopics.map((t) => t.toLowerCase().trim()),
    ...(customFocus
      ? customFocus
          .toLowerCase()
          .split(/[,;]+/)
          .map((t) => t.trim())
      : []),
  ].filter((t) => t.length > 1);

  type CandidateSection = {
    docIndex: number;
    secIndex: number;
    focusScore: number;
    spreadRank: number;
    section: DocumentSection;
  };

  const focusItems: CandidateSection[] = [];
  const generalItems: CandidateSection[] = [];
  let totalWords = 0;
  let totalSections = 0;

  selectedDocs.forEach((doc, docIndex) => {
    const expanded = deduplicateSections(doc.sections.flatMap(splitLongSection));
    const spread = spreadIndices(expanded.length);
    const rankOf = new Map<number, number>();
    spread.forEach((idx, rank) => rankOf.set(idx, rank));

    totalSections += expanded.length;
    expanded.forEach((section, secIndex) => {
      totalWords += section.wordCount;
      let focusScore = 0;
      if (focusTerms.length > 0) {
        const hay = `${section.heading ?? ''} ${section.content}`.toLowerCase();
        for (const term of focusTerms) {
          if (hay.includes(term)) focusScore += 10;
        }
      }
      const item: CandidateSection = {
        docIndex,
        secIndex,
        focusScore,
        spreadRank: rankOf.get(secIndex) ?? secIndex,
        section,
      };
      if (focusScore > 0) {
        focusItems.push(item);
      } else {
        generalItems.push(item);
      }
    });
  });

  focusItems.sort((a, b) => {
    if (b.focusScore !== a.focusScore) return b.focusScore - a.focusScore;
    if (a.spreadRank !== b.spreadRank) return a.spreadRank - b.spreadRank;
    return a.docIndex - b.docIndex;
  });

  generalItems.sort((a, b) => {
    if (a.spreadRank !== b.spreadRank) return a.spreadRank - b.spreadRank;
    if (a.docIndex !== b.docIndex) return a.docIndex - b.docIndex;
    return Number(Boolean(b.section.heading)) - Number(Boolean(a.section.heading));
  });

  const chosen: CandidateSection[] = [];
  let usedWords = 0;

  for (const item of [...focusItems, ...generalItems]) {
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

  const context = chosen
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

  return {
    context,
    totalWords,
    usedWords,
    totalSections,
    usedSections: chosen.length,
    truncated: chosen.length < totalSections,
  };
}

export function buildContextForGemini(
  documents: ProcessedDocument[],
  selectedDocIds: string[],
  focusTopics: string[],
  customFocus?: string,
  maxWords = 36000
): string {
  return buildContextWithStats(
    documents,
    selectedDocIds,
    focusTopics,
    customFocus,
    maxWords
  ).context;
}
