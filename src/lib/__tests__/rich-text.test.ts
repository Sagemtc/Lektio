import { describe, expect, it } from 'vitest';
import { parseInline, parseRichText } from '@/lib/render/rich-text';

describe('RichText parser', () => {
  it('keeps currency values like $50 and $100 as plain text', () => {
    const nodes = parseInline('The book costs $50 and the lab kit costs $100.');
    expect(nodes.some((n) => n.type === 'math')).toBe(false);
    expect(nodes.map((n) => ('value' in n ? n.value : '')).join('')).toContain(
      '$50'
    );
    expect(nodes.map((n) => ('value' in n ? n.value : '')).join('')).toContain(
      '$100'
    );
  });

  it('parses inline math ($...$ and \\(...\\)) and display math ($$...$$)', () => {
    const inline = parseInline('Energy: $E = mc^2$ and \\(a^2 + b^2 = c^2\\).');
    const mathNodes = inline.filter((n) => n.type === 'math');
    expect(mathNodes).toHaveLength(2);
    expect(mathNodes[0]).toEqual({ type: 'math', value: 'E = mc^2', display: false });
    expect(mathNodes[1]).toEqual({
      type: 'math',
      value: 'a^2 + b^2 = c^2',
      display: false,
    });

    const blocks = parseRichText('$$\n\\frac{1}{2}mv^2\n$$');
    expect(blocks).toEqual([{ type: 'math', value: '\\frac{1}{2}mv^2' }]);
  });

  it('parses GFM pipe tables and fenced code blocks', () => {
    const md = [
      '| Stage | Location |',
      '| --- | --- |',
      '| Glycolysis | Cytosol |',
      '',
      '```ts',
      'const x = 42;',
      '```',
    ].join('\n');

    const blocks = parseRichText(md);
    expect(blocks[0].type).toBe('table');
    if (blocks[0].type === 'table') {
      expect(blocks[0].headers).toHaveLength(2);
      expect(blocks[0].rows).toHaveLength(1);
    }
    expect(blocks[1]).toEqual({
      type: 'code',
      lang: 'ts',
      value: 'const x = 42;',
    });
  });

  it('treats raw HTML/XSS payloads strictly as plain text nodes', () => {
    const payload = '<script>alert("xss")</script> **safe**';
    const blocks = parseRichText(payload);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].type).toBe('paragraph');
    if (blocks[0].type === 'paragraph') {
      expect(blocks[0].children[0]).toEqual({
        type: 'text',
        value: '<script>alert("xss")</script> ',
      });
      expect(blocks[0].children[1].type).toBe('strong');
    }
  });

  it('bounds deeply nested blockquotes and unmatched asterisks without crashing', () => {
    const deepQuote = '> '.repeat(500) + 'leaf text';
    expect(() => parseRichText(deepQuote)).not.toThrow();
    const blocks = parseRichText(deepQuote);
    expect(blocks.length).toBeGreaterThan(0);

    const starBomb = '*'.repeat(2000) + ' a ' + '**'.repeat(1000);
    expect(() => parseInline(starBomb)).not.toThrow();
  });
});
