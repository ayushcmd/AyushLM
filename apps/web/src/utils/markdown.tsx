import React, { useState } from 'react';

function isSafeHref(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed, 'https://ayushlm.local');
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

export function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex =
    /(<br\s*\/?>|`[^`\n]+`|\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*\n]+)\*\*|__([^_\n]+)__|~~([^~\n]+)~~|\*([^*\n]+)\*|_([^_\n]+)_)/gi;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const full = match[0];
    const k = `${keyPrefix}-${idx++}`;

    if (/^<br\s*\/?>$/i.test(full)) {
      nodes.push(<br key={k} />);
    } else if (full.startsWith('`') && full.endsWith('`')) {
      nodes.push(
        <code key={k} className="md-inline-code">
          {full.slice(1, -1)}
        </code>
      );
    } else if (match[2] !== undefined && match[3] !== undefined) {
      const label = match[2];
      const href = match[3];
      if (isSafeHref(href)) {
        nodes.push(
          <a
            key={k}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="md-link"
          >
            {renderInlineMarkdown(label, `${k}-lbl`)}
          </a>
        );
      } else {
        nodes.push(label);
      }
    } else if (match[4] !== undefined || match[5] !== undefined) {
      nodes.push(
        <strong key={k} className="font-semibold text-[var(--text-primary)]">
          {renderInlineMarkdown(match[4] ?? match[5], `${k}-b`)}
        </strong>
      );
    } else if (match[6] !== undefined) {
      nodes.push(
        <del key={k} className="opacity-75">
          {renderInlineMarkdown(match[6], `${k}-s`)}
        </del>
      );
    } else if (match[7] !== undefined || match[8] !== undefined) {
      nodes.push(
        <em key={k} className="italic">
          {renderInlineMarkdown(match[7] ?? match[8], `${k}-i`)}
        </em>
      );
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function CodeBlockCard({ lang, code, isStreaming }: { lang: string; code: string; isStreaming?: boolean }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <div className="md-code-block my-2.5 overflow-hidden rounded-xl border border-[var(--border-glass)] bg-[var(--code-bg)]">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-glass)] bg-[var(--bg-surface)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-muted)]">
        <span className="font-mono uppercase tracking-wider">{lang || (isStreaming ? 'streaming' : 'code')}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto px-3.5 py-3 text-[12.5px] leading-[1.6] font-mono text-[var(--code-text)]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

interface ListItemNode {
  ordered: boolean;
  indent: number;
  text: string;
  children: ListItemNode[];
}

function parseTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = parseTableRow(trimmed);
  return cells.length >= 1 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

function parseTableAlignments(line: string): Array<'left' | 'center' | 'right'> {
  return parseTableRow(line).map((cell) => {
    if (cell.startsWith(':') && cell.endsWith(':')) return 'center';
    if (cell.endsWith(':')) return 'right';
    return 'left';
  });
}

function buildListTree(items: Array<{ indent: number; ordered: boolean; text: string }>): ListItemNode[] {
  const roots: ListItemNode[] = [];
  const stack: ListItemNode[] = [];

  for (const item of items) {
    const node: ListItemNode = { ...item, children: [] };
    while (stack.length > 0 && stack[stack.length - 1].indent >= node.indent) {
      stack.pop();
    }
    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }
    stack.push(node);
  }
  return roots;
}

function renderListNodes(nodes: ListItemNode[], ordered: boolean, keyPrefix: string): React.ReactNode {
  const Tag = ordered ? 'ol' : 'ul';
  const cls = ordered ? 'md-list md-list-ordered' : 'md-list md-list-unordered';
  return (
    <Tag key={keyPrefix} className={cls}>
      {nodes.map((node, i) => (
        <li key={`${keyPrefix}-${i}`} className="md-list-item">
          <span>{renderInlineMarkdown(node.text, `${keyPrefix}-${i}-txt`)}</span>
          {node.children.length > 0 &&
            renderListNodes(node.children, node.children[0].ordered, `${keyPrefix}-${i}-sub`)}
        </li>
      ))}
    </Tag>
  );
}

interface Segment {
  type: 'text' | 'code';
  content: string;
  lang?: string;
  closed?: boolean;
}

export function splitMarkdownSegments(raw: string): Segment[] {
  const normalized = raw.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const segments: Segment[] = [];
  let textBuffer: string[] = [];
  let inCode = false;
  let codeLang = '';
  let codeLines: string[] = [];

  const flushText = () => {
    if (textBuffer.length > 0) {
      segments.push({ type: 'text', content: textBuffer.join('\n') });
      textBuffer = [];
    }
  };

  for (const line of lines) {
    const fenceMatch = line.match(/^```([A-Za-z0-9_+.-]*)\s*$/);
    if (!inCode && fenceMatch) {
      flushText();
      inCode = true;
      codeLang = fenceMatch[1] || '';
      codeLines = [];
      continue;
    }
    if (inCode && /^```\s*$/.test(line)) {
      segments.push({ type: 'code', lang: codeLang, content: codeLines.join('\n'), closed: true });
      inCode = false;
      codeLang = '';
      codeLines = [];
      continue;
    }
    if (inCode) {
      codeLines.push(line);
    } else {
      textBuffer.push(line);
    }
  }

  if (inCode) {
    // Gracefully render unclosed code fences during incremental SSE streaming
    segments.push({ type: 'code', lang: codeLang, content: codeLines.join('\n'), closed: false });
  } else {
    flushText();
  }

  return segments;
}

function renderTextSegment(content: string, segIdx: number, isStreaming?: boolean): React.ReactNode[] {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${segIdx}-${i}`} className="md-hr" />);
      i++;
      continue;
    }

    // Heading (# through ######)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const HeadingTag = `h${Math.min(level, 6)}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
      blocks.push(
        <HeadingTag key={`h-${segIdx}-${i}`} className={`md-heading md-h${level}`}>
          {renderInlineMarkdown(headingMatch[2], `h-${segIdx}-${i}`)}
        </HeadingTag>
      );
      i++;
      continue;
    }

    // Markdown table (header line + separator line)
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = parseTableRow(line);
      const alignments = parseTableAlignments(lines[i + 1]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      blocks.push(
        <div key={`tbl-${segIdx}-${i}`} className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>
                {headers.map((h, ci) => (
                  <th key={ci} style={{ textAlign: alignments[ci] || 'left' }}>
                    {renderInlineMarkdown(h, `th-${segIdx}-${i}-${ci}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr key={ri}>
                  {headers.map((_, ci) => (
                    <td key={ci} style={{ textAlign: alignments[ci] || 'left' }}>
                      {renderInlineMarkdown(row[ci] ?? '', `td-${segIdx}-${i}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push(
        <blockquote key={`bq-${segIdx}-${i}`} className="md-blockquote">
          {quoteLines.map((ql, qi) => (
            <p key={qi}>{renderInlineMarkdown(ql, `bq-${segIdx}-${i}-${qi}`)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Ordered or Unordered List (with nested indentation support)
    const listLineRegex = /^(\s*)([-*•+]|\d+[.)])\s+(.+)$/;
    if (listLineRegex.test(line)) {
      const rawItems: Array<{ indent: number; ordered: boolean; text: string }> = [];
      while (i < lines.length) {
        const lm = lines[i].match(listLineRegex);
        if (!lm) break;
        const indent = lm[1].length;
        const ordered = /^\d+[.)]$/.test(lm[2]);
        rawItems.push({ indent, ordered, text: lm[3] });
        i++;
      }
      const tree = buildListTree(rawItems);
      blocks.push(renderListNodes(tree, tree[0]?.ordered ?? false, `list-${segIdx}-${i}`));
      continue;
    }

    // Paragraph (stop before blank line, heading, blockquote, list, hr, or table start)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (!curTrim) break;
      if (
        /^#{1,6}\s+/.test(curTrim) ||
        /^>\s?/.test(curTrim) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(curTrim) ||
        listLineRegex.test(cur) ||
        (cur.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(curTrim);
      i++;
    }

    if (paraLines.length > 0) {
      blocks.push(
        <p key={`p-${segIdx}-${i}`} className="md-paragraph">
          {renderInlineMarkdown(paraLines.join(' '), `p-${segIdx}-${i}`)}
        </p>
      );
    } else if (isStreaming) {
      i++;
    }
  }

  return blocks;
}

export function MarkdownMessage({ content, isStreaming }: { content: string; isStreaming?: boolean }) {
  if (!content) return null;
  const segments = splitMarkdownSegments(content);

  return (
    <div className="md-root">
      {segments.map((seg, idx) =>
        seg.type === 'code' ? (
          <CodeBlockCard
            key={`code-${idx}`}
            lang={seg.lang || ''}
            code={seg.content}
            isStreaming={!seg.closed && isStreaming}
          />
        ) : (
          <React.Fragment key={`txt-${idx}`}>
            {renderTextSegment(seg.content, idx, isStreaming)}
          </React.Fragment>
        )
      )}
    </div>
  );
}
