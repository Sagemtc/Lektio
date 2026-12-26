import { useMemo, useState } from 'react';
import katex from 'katex';
import { Check, Copy } from 'lucide-react';
import {
  parseInline,
  parseRichText,
  type BlockNode,
  type InlineNode,
} from '@/lib/render/rich-text';
import { cn } from '@/lib/utils';

interface RichTextProps {
  text: string;
  inline?: boolean;
  className?: string;
}

const MAX_MATH_CHARS = 4_000;

function MathSpan({ value, displayMode }: { value: string; displayMode: boolean }) {
  const html = useMemo(() => {
    if (value.length > MAX_MATH_CHARS) {
      return null;
    }
    try {
      return katex.renderToString(value, {
        displayMode,
        throwOnError: false,
        strict: false,
        trust: false,
        maxSize: 10,
        maxExpand: 200,
      });
    } catch {
      return null;
    }
  }, [value, displayMode]);

  if (html === null) {
    return (
      <code className="rounded bg-subtle px-1 py-0.5 font-mono text-[0.9em]">
        {value}
      </code>
    );
  }

  if (displayMode) {
    return (
      <div
        className="lektio-math-display overflow-x-auto py-2"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      className="lektio-math-inline"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function CodeBlock({ lang, value }: { lang: string; value: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  return (
    <div className="lektio-code-block group relative my-2 rounded-md border border-border-subtle bg-subtle">
      <div className="flex items-center justify-between border-b border-border-subtle px-3 py-1 text-[11px] font-medium text-ink-muted">
        <span className="font-mono">{lang || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-ink-secondary transition-colors hover:bg-surface hover:text-ink"
          aria-label="Copy code"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-correct" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-ink">
        <code>{value}</code>
      </pre>
    </div>
  );
}

function renderInline(nodes: InlineNode[], keyPrefix = 'in'): React.ReactNode {
  return nodes.map((node, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (node.type) {
      case 'text':
        return <span key={key}>{node.value}</span>;
      case 'strong':
        return <strong key={key}>{renderInline(node.children, key)}</strong>;
      case 'em':
        return <em key={key}>{renderInline(node.children, key)}</em>;
      case 'code':
        return (
          <code
            key={key}
            className="rounded border border-border-subtle bg-subtle px-1 py-0.5 font-mono text-[0.875em] text-ink"
          >
            {node.value}
          </code>
        );
      case 'math':
        return <MathSpan key={key} value={node.value} displayMode={false} />;
    }
  });
}

function renderBlock(block: BlockNode, key: string): React.ReactNode {
  switch (block.type) {
    case 'heading': {
      const content = renderInline(block.children, key);
      if (block.level === 1) {
        return (
          <h3 key={key} className="mt-3 mb-1 text-base font-semibold text-ink">
            {content}
          </h3>
        );
      }
      if (block.level === 2) {
        return (
          <h4 key={key} className="mt-2.5 mb-1 text-sm font-semibold text-ink">
            {content}
          </h4>
        );
      }
      return (
        <h5 key={key} className="mt-2 mb-0.5 text-sm font-medium text-ink">
          {content}
        </h5>
      );
    }
    case 'paragraph':
      return (
        <p key={key} className="whitespace-pre-line">
          {renderInline(block.children, key)}
        </p>
      );
    case 'math':
      return <MathSpan key={key} value={block.value} displayMode={true} />;
    case 'code':
      return <CodeBlock key={key} lang={block.lang} value={block.value} />;
    case 'blockquote':
      return (
        <blockquote
          key={key}
          className="lektio-blockquote border-l-2 border-accent-border bg-subtle/50 px-3 py-1.5 text-ink-secondary"
        >
          {block.blocks.map((b, idx) => renderBlock(b, `${key}-bq-${idx}`))}
        </blockquote>
      );
    case 'list': {
      const Tag = block.ordered ? 'ol' : 'ul';
      return (
        <Tag
          key={key}
          className={cn(
            'space-y-1 pl-5',
            block.ordered ? 'list-decimal' : 'list-disc'
          )}
        >
          {block.items.map((item, idx) => (
            <li key={`${key}-li-${idx}`}>
              {renderInline(item, `${key}-li-${idx}`)}
            </li>
          ))}
        </Tag>
      );
    }
    case 'table':
      return (
        <div key={key} className="overflow-x-auto">
          <table className="lektio-table w-full border-collapse text-left text-xs">
            <thead>
              <tr>
                {block.headers.map((h, idx) => (
                  <th
                    key={`${key}-th-${idx}`}
                    className="border border-border-subtle bg-subtle px-2.5 py-1.5 font-semibold text-ink"
                  >
                    {renderInline(h, `${key}-th-${idx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr key={`${key}-tr-${rIdx}`}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={`${key}-td-${rIdx}-${cIdx}`}
                      className="border border-border-subtle px-2.5 py-1.5 text-ink-secondary"
                    >
                      {renderInline(cell, `${key}-td-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export function RichText({ text, inline = false, className }: RichTextProps) {
  const inlineNodes = useMemo(
    () => (inline ? parseInline(text) : null),
    [text, inline]
  );
  const blocks = useMemo(
    () => (inline ? null : parseRichText(text)),
    [text, inline]
  );

  if (inline && inlineNodes) {
    return (
      <span className={cn('lektio-richtext-inline', className)}>
        {renderInline(inlineNodes, 'ri')}
      </span>
    );
  }

  return (
    <div className={cn('lektio-richtext space-y-2', className)}>
      {(blocks ?? []).map((block, idx) => renderBlock(block, `rb-${idx}`))}
    </div>
  );
}
