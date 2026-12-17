import type {
  DocumentSection,
  LearningCollection,
} from '@/lib/schemas/document';
import type { SourceReference } from '@/lib/schemas/quiz';

const MAX_EXCERPT_CHARS = 280;

function trimSnippet(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= MAX_EXCERPT_CHARS) return clean;
  const slice = clean.slice(0, MAX_EXCERPT_CHARS);
  const lastSpace = slice.lastIndexOf(' ');
  return `${(lastSpace > 160 ? slice.slice(0, lastSpace) : slice).trim()}…`;
}

export function findFallbackSourceExcerpt(
  source: SourceReference,
  collection?: LearningCollection | null
): string | null {
  if (source.excerpt?.trim() || !collection?.documents?.length) {
    return null;
  }

  const targetFile = source.filename.trim().toLowerCase();
  const doc = collection.documents.find(
    (d) => d.filename.trim().toLowerCase() === targetFile
  );
  if (!doc || doc.sections.length === 0) {
    return null;
  }

  let matchedSection: DocumentSection | undefined;

  if (source.page !== null && source.page !== undefined) {
    matchedSection = doc.sections.find((s) => s.page === source.page);
  }

  if (!matchedSection && source.section?.trim()) {
    const targetSec = source.section.trim().toLowerCase();
    matchedSection = doc.sections.find((s) => {
      const heading = s.heading?.trim().toLowerCase();
      return (
        heading === targetSec ||
        Boolean(heading && (heading.includes(targetSec) || targetSec.includes(heading)))
      );
    });
  }

  if (!matchedSection) {
    return null;
  }

  const snippet = trimSnippet(matchedSection.content);
  return snippet || null;
}
