export type InlineNode =
  | { type: 'text'; value: string }
  | { type: 'strong'; children: InlineNode[] }
  | { type: 'em'; children: InlineNode[] }
  | { type: 'code'; value: string }
  | { type: 'math'; value: string; display: false };

export type BlockNode =
  | { type: 'heading'; level: 1 | 2 | 3; children: InlineNode[] }
  | { type: 'paragraph'; children: InlineNode[] }
  | { type: 'math'; value: string }
  | { type: 'code'; lang: string; value: string }
  | { type: 'blockquote'; blocks: BlockNode[] }
  | { type: 'list'; ordered: boolean; items: InlineNode[][] }
  | { type: 'table'; headers: InlineNode[][]; rows: InlineNode[][][] };

function isCurrencyStart(text: string, dollarIndex: number): boolean {
  const after = text[dollarIndex + 1];
  if (!after || /\s/.test(after)) return true;
  // Find closing '$'
  const closeIdx = findClosingDollar(text, dollarIndex + 1);
  if (closeIdx === -1) return true;
  const inner = text.slice(dollarIndex + 1, closeIdx);
  if (!inner || inner.endsWith(' ') || inner.endsWith('\t')) return true;
  // Guard common currency like "$50 and $100" or "$50.00"
  if (/^\d[\d.,]*(\s|$)/.test(inner) && !/[\\^_+\-=*/{}()]/.test(inner)) {
    return true;
  }
  return false;
}

function findClosingDollar(text: string, start: number): number {
  for (let i = start; i < text.length; i++) {
    if (text[i] === '\\') {
      i++;
      continue;
    }
    if (text[i] === '$') {
      return i;
    }
  }
  return -1;
}

const MAX_RECURSION_DEPTH = 8;

export function parseInline(text: string, depth = 0): InlineNode[] {
  if (depth >= MAX_RECURSION_DEPTH) {
    return text ? [{ type: 'text', value: text }] : [];
  }
  const nodes: InlineNode[] = [];
  let buffer = '';
  let i = 0;
  let noClosingDoubleStar = false;
  let noClosingSingleStar = false;

  const flushBuffer = () => {
    if (buffer) {
      nodes.push({ type: 'text', value: buffer });
      buffer = '';
    }
  };

  while (i < text.length) {
    const ch = text[i];

    // Escaped dollar or backslash math \(...\)
    if (ch === '\\' && text[i + 1] === '(') {
      const closeIdx = text.indexOf('\\)', i + 2);
      if (closeIdx !== -1) {
        const expr = text.slice(i + 2, closeIdx).trim();
        if (expr) {
          flushBuffer();
          nodes.push({ type: 'math', value: expr, display: false });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    if (ch === '\\' && text[i + 1] === '$') {
      buffer += '$';
      i += 2;
      continue;
    }

    // Inline code `...`
    if (ch === '`') {
      const closeIdx = text.indexOf('`', i + 1);
      if (closeIdx !== -1) {
        flushBuffer();
        nodes.push({ type: 'code', value: text.slice(i + 1, closeIdx) });
        i = closeIdx + 1;
        continue;
      }
    }

    // Inline math $...$ (avoid $$ which is handled as block or skipped)
    if (ch === '$' && text[i + 1] !== '$') {
      const prevChar = i > 0 ? text[i - 1] : '';
      if (prevChar !== '\\' && !isCurrencyStart(text, i)) {
        const closeIdx = findClosingDollar(text, i + 1);
        if (closeIdx !== -1) {
          const expr = text.slice(i + 1, closeIdx).trim();
          const charAfterClose = text[closeIdx + 1];
          // Avoid matching e.g. "$50 ... $100" when followed immediately by a digit
          if (expr && !(charAfterClose && /\d/.test(charAfterClose))) {
            flushBuffer();
            nodes.push({ type: 'math', value: expr, display: false });
            i = closeIdx + 1;
            continue;
          }
        }
      }
    }

    // Bold **...**
    if (ch === '*' && text[i + 1] === '*' && !noClosingDoubleStar) {
      const closeIdx = text.indexOf('**', i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        flushBuffer();
        nodes.push({
          type: 'strong',
          children: parseInline(text.slice(i + 2, closeIdx), depth + 1),
        });
        i = closeIdx + 2;
        continue;
      }
      noClosingDoubleStar = true;
    }

    // Italic *...*
    if (ch === '*' && text[i + 1] !== '*' && text[i + 1] !== ' ' && !noClosingSingleStar) {
      const closeIdx = text.indexOf('*', i + 1);
      if (closeIdx !== -1 && closeIdx > i + 1 && text[closeIdx - 1] !== ' ') {
        flushBuffer();
        nodes.push({
          type: 'em',
          children: parseInline(text.slice(i + 1, closeIdx), depth + 1),
        });
        i = closeIdx + 1;
        continue;
      }
      noClosingSingleStar = true;
    }

    buffer += ch;
    i += 1;
  }

  flushBuffer();
  return nodes;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim();
  const withoutEdges = trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '');
  return withoutEdges.split('|').map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export function parseRichText(input: string, depth = 0): BlockNode[] {
  if (depth >= MAX_RECURSION_DEPTH) {
    return input.trim()
      ? [{ type: 'paragraph', children: [{ type: 'text', value: input }] }]
      : [];
  }
  const normalized = input.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block ```lang
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // consume closing ```
      blocks.push({ type: 'code', lang, value: codeLines.join('\n') });
      continue;
    }

    // Display math $$...$$
    if (trimmed.startsWith('$$')) {
      if (trimmed.length > 4 && trimmed.endsWith('$$')) {
        blocks.push({ type: 'math', value: trimmed.slice(2, -2).trim() });
        i += 1;
        continue;
      }
      const mathLines: string[] = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) mathLines.push(firstRest);
      i += 1;
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (cur.endsWith('$$')) {
          const before = cur.slice(0, -2).trim();
          if (before) mathLines.push(before);
          i += 1;
          break;
        }
        mathLines.push(lines[i]);
        i += 1;
      }
      blocks.push({ type: 'math', value: mathLines.join('\n').trim() });
      continue;
    }

    // Display math \[...\]
    if (trimmed.startsWith('\\[')) {
      if (trimmed.endsWith('\\]') && trimmed.length > 4) {
        blocks.push({ type: 'math', value: trimmed.slice(2, -2).trim() });
        i += 1;
        continue;
      }
      const mathLines: string[] = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) mathLines.push(firstRest);
      i += 1;
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (cur.endsWith('\\]')) {
          const before = cur.slice(0, -2).trim();
          if (before) mathLines.push(before);
          i += 1;
          break;
        }
        mathLines.push(lines[i]);
        i += 1;
      }
      blocks.push({ type: 'math', value: mathLines.join('\n').trim() });
      continue;
    }

    // Heading #..###
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length as 1 | 2 | 3,
        children: parseInline(headingMatch[2].trim()),
      });
      i += 1;
      continue;
    }

    // GFM pipe table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed).map((h) => parseInline(h));
      i += 2;
      const rows: InlineNode[][][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim()) {
        rows.push(splitTableRow(lines[i]).map((c) => parseInline(c)));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({
        type: 'blockquote',
        blocks: parseRichText(quoteLines.join('\n'), depth + 1),
      });
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: InlineNode[][] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(parseInline(lines[i].trim().replace(/^[-*]\s+/, '')));
        i += 1;
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: InlineNode[][] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(parseInline(lines[i].trim().replace(/^\d+\.\s+/, '')));
        i += 1;
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    // Paragraph (gather consecutive plain lines until a block starter)
    const paraLines: string[] = [line];
    i += 1;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith('```') ||
        next.startsWith('$$') ||
        next.startsWith('\\[') ||
        next.startsWith('>') ||
        /^#{1,3}\s+/.test(next) ||
        /^[-*]\s+/.test(next) ||
        /^\d+\.\s+/.test(next) ||
        (next.includes('|') &&
          i + 1 < lines.length &&
          isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(lines[i]);
      i += 1;
    }
    blocks.push({
      type: 'paragraph',
      children: parseInline(paraLines.join('\n')),
    });
  }

  return blocks;
}
