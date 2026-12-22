import React from 'react';
import katex from 'katex';

export interface RichTextProps {
  text: string;
  className?: string;
  preserveNewlines?: boolean;
}

function renderMath(expr: string, displayMode: boolean, key: string): React.ReactNode {
  const html = katex.renderToString(expr, {
    throwOnError: false,
    displayMode,
    trust: false,
  });

  if (displayMode) {
    return (
      <span
        key={key}
        className="my-1.5 block overflow-x-auto py-0.5 text-center"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      key={key}
      className="inline-block align-middle"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function findInlineDollarClose(text: string, startIndex: number): number {
  let i = startIndex;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '\n') return -1;
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '$') {
      // Do not treat `$$` as inline closing delimiter; must not have trailing space before `$`
      if (text[i + 1] === '$') return -1;
      if (i > startIndex && !/\s/.test(text[i - 1])) {
        return i;
      }
      return -1;
    }
    i += 1;
  }
  return -1;
}

function tokenizeRichText(
  text: string,
  preserveNewlines: boolean,
  keyPrefix = 'rt',
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let buffer = '';
  let i = 0;
  let tokenIdx = 0;

  const flushBuffer = () => {
    if (!buffer) return;
    nodes.push(<React.Fragment key={`${keyPrefix}-t-${tokenIdx++}`}>{buffer}</React.Fragment>);
    buffer = '';
  };

  while (i < text.length) {
    // Escaped dollar `\$`
    if (text[i] === '\\' && text[i + 1] === '$') {
      buffer += '$';
      i += 2;
      continue;
    }

    // Newline handling
    if (text[i] === '\n') {
      if (preserveNewlines) {
        flushBuffer();
        nodes.push(<br key={`${keyPrefix}-br-${tokenIdx++}`} />);
      } else {
        buffer += ' ';
      }
      i += 1;
      continue;
    }

    // Display math `$$...$$`
    if (text[i] === '$' && text[i + 1] === '$') {
      const closeIdx = text.indexOf('$$', i + 2);
      if (closeIdx !== -1) {
        const expr = text.slice(i + 2, closeIdx).trim();
        if (expr) {
          flushBuffer();
          nodes.push(renderMath(expr, true, `${keyPrefix}-dm-${tokenIdx++}`));
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // Inline math `$...$`
    if (
      text[i] === '$' &&
      text[i + 1] !== '$' &&
      i + 1 < text.length &&
      !/\s/.test(text[i + 1])
    ) {
      const closeIdx = findInlineDollarClose(text, i + 1);
      if (closeIdx !== -1) {
        const expr = text.slice(i + 1, closeIdx);
        flushBuffer();
        nodes.push(renderMath(expr, false, `${keyPrefix}-im-${tokenIdx++}`));
        i = closeIdx + 1;
        continue;
      }
    }

    // Inline code `` `...` ``
    if (text[i] === '`') {
      const closeIdx = text.indexOf('`', i + 1);
      if (closeIdx !== -1 && !text.slice(i + 1, closeIdx).includes('\n')) {
        const codeText = text.slice(i + 1, closeIdx);
        flushBuffer();
        nodes.push(
          <code
            key={`${keyPrefix}-code-${tokenIdx++}`}
            className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[0.9em] text-indigo-700 dark:bg-slate-800 dark:text-indigo-300"
          >
            {codeText}
          </code>,
        );
        i = closeIdx + 1;
        continue;
      }
    }

    // Cloze blank pill `[...]`
    if (text.startsWith('[...]', i)) {
      flushBuffer();
      nodes.push(
        <span
          key={`${keyPrefix}-cloze-blank-${tokenIdx++}`}
          className="mx-0.5 inline-flex items-center rounded-md border border-amber-400/60 bg-amber-500/15 px-2 py-0.5 text-[0.9em] font-semibold text-amber-700 dark:border-amber-400/40 dark:bg-amber-500/20 dark:text-amber-300"
        >
          [...]
        </span>,
      );
      i += 5;
      continue;
    }

    // Highlight `==...==` (revealed cloze)
    if (text[i] === '=' && text[i + 1] === '=') {
      const closeIdx = text.indexOf('==', i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2 && !text.slice(i + 2, closeIdx).includes('\n')) {
        const inner = text.slice(i + 2, closeIdx);
        flushBuffer();
        nodes.push(
          <mark
            key={`${keyPrefix}-hl-${tokenIdx++}`}
            className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 font-semibold text-indigo-800 ring-1 ring-indigo-500/30 dark:bg-amber-500/20 dark:text-amber-200 dark:ring-amber-400/40"
          >
            {tokenizeRichText(inner, false, `${keyPrefix}-hl-${tokenIdx}`)}
          </mark>,
        );
        i = closeIdx + 2;
        continue;
      }
    }

    // Bold `**...**`
    if (text[i] === '*' && text[i + 1] === '*') {
      const closeIdx = text.indexOf('**', i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2 && !text.slice(i + 2, closeIdx).includes('\n')) {
        const inner = text.slice(i + 2, closeIdx);
        flushBuffer();
        nodes.push(
          <strong key={`${keyPrefix}-b-${tokenIdx++}`} className="font-semibold">
            {tokenizeRichText(inner, false, `${keyPrefix}-b-${tokenIdx}`)}
          </strong>,
        );
        i = closeIdx + 2;
        continue;
      }
    }

    // Italic `*...*`
    if (text[i] === '*' && text[i + 1] !== '*' && i + 1 < text.length && !/\s/.test(text[i + 1])) {
      const closeIdx = text.indexOf('*', i + 1);
      if (
        closeIdx !== -1 &&
        closeIdx > i + 1 &&
        !/\s/.test(text[closeIdx - 1]) &&
        !text.slice(i + 1, closeIdx).includes('\n')
      ) {
        const inner = text.slice(i + 1, closeIdx);
        flushBuffer();
        nodes.push(
          <em key={`${keyPrefix}-i-${tokenIdx++}`} className="italic">
            {tokenizeRichText(inner, false, `${keyPrefix}-i-${tokenIdx}`)}
          </em>,
        );
        i = closeIdx + 1;
        continue;
      }
    }

    buffer += text[i];
    i += 1;
  }

  flushBuffer();
  return nodes;
}

export function RichText({
  text,
  className = '',
  preserveNewlines = false,
}: RichTextProps) {
  const rendered = React.useMemo(
    () => tokenizeRichText(text, preserveNewlines),
    [text, preserveNewlines],
  );

  return (
    <span
      className={`${preserveNewlines ? 'whitespace-pre-wrap ' : ''}break-words ${className}`.trim()}
    >
      {rendered}
    </span>
  );
}
