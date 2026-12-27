'use client';

import React from 'react';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { formatLatexToUnicode, normalizeInlineLatex } from '@/lib/markdownDocument';

import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
function FlashcardDetails({
  summaryText,
  children,
  theme = 'dark',
}: {
  summaryText: string;
  children: React.ReactNode;
  theme?: 'light' | 'dark';
}) {
  const [isOpen, setIsOpen] = useState(false);
  const isDark = theme === 'dark';

  return (
    <div
      className="my-3 rounded-xl overflow-hidden transition-all"
      style={{
        border: isDark ? '1px solid rgba(255,255,255,0.08)' : '1px solid rgba(0,0,0,0.08)',
        background: isDark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)',
      }}
    >
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2.5 p-3.5 cursor-pointer select-none transition-colors"
        style={{
          background: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
        }}
      >
        <ChevronRight
          size={14}
          className="shrink-0 transition-transform duration-200"
          style={{
            color: isDark ? '#71717a' : '#a1a1aa',
            transform: isOpen ? 'rotate(90deg)' : 'rotate(0deg)',
          }}
        />
        <span className="text-xs font-semibold" style={{ color: isDark ? '#d4d4d8' : '#3f3f46' }}>
          {summaryText || (isOpen ? 'Hide Answer' : 'Click to reveal answer')}
        </span>
      </div>

      {isOpen && (
        <div
          className="px-4 py-3.5 text-sm leading-relaxed animate-in fade-in duration-200"
          style={{
            borderTop: isDark ? '1px solid rgba(255,255,255,0.06)' : '1px solid rgba(0,0,0,0.06)',
            color: isDark ? '#d4d4d8' : '#27272a',
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

// ─── Text normalization & Markdown renderer ──────────────────────────────────

/**
 * Normalizes model output before markdown rendering:
 * - Converts CRLF to LF
 * - Removes stray triple-quote wrappers/artifacts (""") outside fenced code blocks
 * - Trims leading/trailing empty wrapper lines left behind after stripping
 */
export function normalizeAssistantMarkdown(raw: string): string {
  const text = raw.replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  let inCodeBlock = false;
  const cleaned: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      cleaned.push(line);
      continue;
    }

    if (inCodeBlock) {
      cleaned.push(line);
      continue;
    }

    // Drop standalone triple-quote delimiter lines emitted by models (e.g. """ or """)
    if (/^"{3,}\s*$/.test(trimmed)) {
      continue;
    }

    // Strip wrapping triple quotes around inline text (e.g. """Some text""" -> Some text)
    let normalized = line.replace(/"""+/g, '');

    // Remove stray markdown heading markers with no text
    if (/^#{1,6}\s*$/.test(normalized.trim())) {
      continue;
    }

    // Separate glued markdown headings (e.g. "text.## Next Heading" -> "text.\n\n## Next Heading")
    normalized = normalized.replace(/([^\n#\s])\s*(#{2,6}\s+)/g, '$1\n\n$2');

    for (const part of normalized.split('\n')) {
      const partTrimmed = part.trim();
      if (!partTrimmed) {
        cleaned.push('');
        continue;
      }

      // Split blockquotes, bullets, or numbered lists glued directly onto a heading line:
      // "## Exam-Ready Answer> A network..." -> "## Exam-Ready Answer\n\n> A network..."
      // "## Key Takeaways- A network..."    -> "## Key Takeaways\n\n- A network..."
      // "## How to fix it1. Switch..."      -> "## How to fix it\n\n1. Switch..."
      const gluedHeadingMatch = partTrimmed.match(
        /^(#{1,6}\s+.+?)\s*(>\s+|[-*•]\s+|\d+[.)]\s+)(.+)$/
      );
      if (gluedHeadingMatch) {
        cleaned.push(gluedHeadingMatch[1].trim());
        cleaned.push('');
        cleaned.push(`${gluedHeadingMatch[2].trim()} ${gluedHeadingMatch[3].trim()}`);
        continue;
      }

      // Split known section headings glued directly onto body text (even if body starts with "e-Mate", "A ", "It ",
      // or uses a Unicode hyphen like "Real‑world" or omits the leading "##")
      const knownHeadingNames =
        "(?:What it is|Real[-‑–— ]world examples?|How it works|Main applications?|Advantages(?: and limitations)?|Limitations|Exam[-‑–— ]ready answer|Key takeaways?|What['’]s happening|How to fix it|Overview|Summary|Definition|Examples?|Key points?|Conclusion|Introduction|Applications?)";
      const knownHeadingWithHashes = partTrimmed.match(
        new RegExp(`^(#{1,6}\\s+${knownHeadingNames})\\s*[:\\-–—]?\\s*(.+)$`, 'i')
      );
      if (knownHeadingWithHashes && knownHeadingWithHashes[2].trim()) {
        cleaned.push(knownHeadingWithHashes[1].trim());
        cleaned.push('');
        cleaned.push(
          knownHeadingWithHashes[2].trim().replace(/([a-z0-9])\.([A-Z][a-z])/g, '$1. $2')
        );
        continue;
      }
      const knownHeadingBare = partTrimmed.match(
        new RegExp(`^(${knownHeadingNames})\\s*[:\\-–—]?\\s*([A-Z].+|e-Mate\\b.+)$`)
      );
      if (knownHeadingBare && knownHeadingBare[2].trim().length > 12) {
        cleaned.push(`## ${knownHeadingBare[1].trim()}`);
        cleaned.push('');
        cleaned.push(knownHeadingBare[2].trim().replace(/([a-z0-9])\.([A-Z][a-z])/g, '$1. $2'));
        continue;
      }

      // Split prose glued directly onto a heading with no space (e.g. "## What's happeningThe upstream...", "## How it worksIt processes...")
      const gluedProseHeadingMatch = partTrimmed.match(
        /^(#{1,6}\s+[A-Za-z0-9'’\-‑–—,\s]{3,55}?[a-z?!:])([A-Z][A-Za-z0-9-]*\s.*)$/
      );
      if (gluedProseHeadingMatch) {
        cleaned.push(gluedProseHeadingMatch[1].trim());
        cleaned.push('');
        cleaned.push(
          gluedProseHeadingMatch[2].trim().replace(/([a-z0-9])\.([A-Z][a-z])/g, '$1. $2')
        );
        continue;
      }

      // Split bullets/blockquotes glued directly onto a bold section label:
      // "**Key Takeaways:**- Item..." -> "**Key Takeaways:**\n\n- Item..."
      const gluedBoldLabelMatch = partTrimmed.match(
        /^(\*\*[^*\n]{2,60}?\*\*[:.]?)\s*(>\s+|[-*•]\s+|\d+[.)]\s+)(.+)$/
      );
      if (gluedBoldLabelMatch) {
        cleaned.push(gluedBoldLabelMatch[1].trim());
        cleaned.push('');
        cleaned.push(`${gluedBoldLabelMatch[2].trim()} ${gluedBoldLabelMatch[3].trim()}`);
        continue;
      }

      // Remove stray leading dash inside a bullet line ("- – text" -> "- text")
      if (/^\s*[-*•]\s+[–—-]\s+/.test(part)) {
        cleaned.push(part.replace(/^(\s*[-*•]\s+)[–—-]\s+/, '$1'));
        continue;
      }

      // Add a clean space when a sentence period is glued straight to the next sentence ("triangle.Another" -> "triangle. Another")
      cleaned.push(part.replace(/([a-z0-9])\.([A-Z][a-z])/g, '$1. $2'));
    }
  }

  return cleaned
    .join('\n')
    .replace(/^\n+/, '')
    .replace(/\n{3,}/g, '\n\n');
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderMarkdown(text: string, theme: 'light' | 'dark' = 'dark'): React.ReactNode[] {
  const normalized = normalizeAssistantMarkdown(text);
  const lines = normalized.split('\n');
  const result: React.ReactNode[] = [];
  let i = 0;
  const isDark = theme === 'dark';

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // ── <details> / <summary> collapsible block ─────────────────────────────
    if (trimmed.startsWith('<details')) {
      const detailLines: string[] = [];
      let depth = 1;
      detailLines.push(line);
      i++;
      while (i < lines.length && depth > 0) {
        if (lines[i].includes('<details')) depth++;
        if (lines[i].includes('</details>')) depth--;
        detailLines.push(lines[i]);
        i++;
      }
      const block = detailLines.join('\n');
      const summaryMatch = block.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i);
      const summaryText = summaryMatch
        ? summaryMatch[1]
            .replace(/<[^>]+>/g, '')
            .replace(/\*\*/g, '')
            .trim()
        : '';
      const contentMatch = block.match(/<\/summary>([\s\S]*?)<\/details>/i);
      const innerContent = contentMatch ? contentMatch[1].trim() : '';
      result.push(
        <FlashcardDetails key={`details-${i}`} summaryText={summaryText} theme={theme}>
          {innerContent
            .split('\n')
            .filter((l) => l.trim())
            .map((l, li) => (
              <p
                key={`details-p-${i}-${li}`}
                dangerouslySetInnerHTML={{ __html: formatInline(l.trim(), theme) }}
              />
            ))}
        </FlashcardDetails>
      );
      continue;
    }

    // ── Fenced code block ───────────────────────────────────────────────────
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      const displayLang = lang
        ? lang.charAt(0).toUpperCase() + lang.slice(1).toLowerCase()
        : 'Code';
      const codeContent = codeLines.join('\n');
      result.push(
        <div
          key={`code-${i}`}
          className="relative my-3.5 rounded-2xl overflow-hidden font-mono text-sm"
          style={{
            background: isDark ? '#141416' : '#f4f4f6',
            border: isDark ? '1px solid rgba(255,255,255,0.09)' : '1px solid rgba(0,0,0,0.08)',
          }}
        >
          <div
            className="flex items-center justify-between px-4 py-2 text-xs font-sans font-medium"
            style={{
              background: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
              borderBottom: isDark
                ? '1px solid rgba(255,255,255,0.07)'
                : '1px solid rgba(0,0,0,0.06)',
              color: isDark ? '#d4d4d8' : '#27272a',
            }}
          >
            <span className="flex items-center gap-1.5">
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="opacity-80"
              >
                <polyline points="16 18 22 12 16 6" />
                <polyline points="8 6 2 12 8 18" />
              </svg>
              <span>{displayLang}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(codeContent);
                toast.success('Code copied to clipboard!');
              }}
              className="flex items-center gap-1 px-2 py-0.5 rounded-md transition-colors cursor-pointer"
              style={{
                color: isDark ? '#a1a1aa' : '#52525b',
              }}
              title="Copy code"
              aria-label="Copy code"
            >
              <Copy size={13} />
              <span>Copy</span>
            </button>
          </div>
          <pre
            className="px-4 py-3 overflow-x-auto bg-transparent whitespace-pre scrollbar-thin"
            style={{ color: isDark ? '#e4e4e7' : '#18181b' }}
          >
            <code className="text-[12.5px] font-mono leading-[1.6] bg-transparent whitespace-pre">
              {codeContent}
            </code>
          </pre>
        </div>
      );
      i++;
      continue;
    }

    // ── Horizontal rule ─────────────────────────────────────────────────────
    if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
      result.push(
        <hr
          key={`hr-${i}`}
          className="my-3 border-0"
          style={{
            borderTop: isDark ? '1px solid rgba(255,255,255,0.1)' : '1px solid rgba(0,0,0,0.08)',
          }}
        />
      );
      i++;
      continue;
    }

    // ── Blockquote ──────────────────────────────────────────────────────────
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      result.push(
        <blockquote
          key={`quote-${i}`}
          className="my-3 pl-4 pr-3 py-2 text-[13px] sm:text-sm leading-[1.7] space-y-1.5 rounded-r-lg"
          style={{
            borderLeft: `3px solid ${isDark ? 'rgba(138,162,255,0.55)' : 'rgba(31,81,255,0.5)'}`,
            background: isDark ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.03)',
            color: isDark ? '#e4e4e7' : '#27272a',
          }}
        >
          {quoteLines
            .filter((q) => q.length > 0)
            .map((q, qi) => (
              <p
                key={`qp-${i}-${qi}`}
                dangerouslySetInnerHTML={{ __html: formatInline(q, theme) }}
              />
            ))}
        </blockquote>
      );
      continue;
    }

    // ── Markdown table ──────────────────────────────────────────────────────
    if (trimmed.startsWith('|')) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i].trim());
        i++;
      }
      const rows = tableLines
        .filter((l) => !/^\|[\s:|-]+\|?$/.test(l))
        .map((l) =>
          l
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((cell) => cell.trim())
        )
        .filter((r) => r.length > 0);
      if (rows.length > 0) {
        result.push(
          <div
            key={`table-${i}`}
            className="my-3 overflow-x-auto rounded-xl"
            style={{
              border: isDark ? '1px solid rgba(255,255,255,0.1)' : '1px solid rgba(0,0,0,0.08)',
            }}
          >
            <table className="w-full text-xs">
              <thead>
                <tr style={{ background: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)' }}>
                  {rows[0].map((cell, ci) => (
                    <th
                      key={`th-${ci}`}
                      className="px-3 py-2 text-left font-semibold"
                      style={{
                        color: isDark ? '#ececec' : '#000000',
                        borderBottom: isDark
                          ? '1px solid rgba(255,255,255,0.08)'
                          : '1px solid rgba(0,0,0,0.06)',
                      }}
                      dangerouslySetInnerHTML={{ __html: formatInline(cell, theme) }}
                    />
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(1).map((row, ri) => (
                  <tr
                    key={`tr-${ri}`}
                    style={{
                      borderBottom: isDark
                        ? '1px solid rgba(255,255,255,0.06)'
                        : '1px solid rgba(0,0,0,0.04)',
                    }}
                    className="last:border-0"
                  >
                    {row.map((cell, ci) => (
                      <td
                        key={`td-${ri}-${ci}`}
                        className="px-3 py-2"
                        style={{ color: isDark ? '#b4b4b4' : '#27272a' }}
                        dangerouslySetInnerHTML={{ __html: formatInline(cell, theme) }}
                      />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }

    // ── Headings (# through ######) ─────────────────────────────────────────
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2]
        .replace(/\s+#+$/, '')
        .replace(/\*+$/, '')
        .trim();
      // Guardrail: if the model forgot a newline and emitted a full paragraph as a heading (> 100 chars),
      // render it as body text instead of bolding the entire paragraph.
      if (headingText.length > 100) {
        result.push(
          <p
            key={`p-h-${i}`}
            className="text-[13px] sm:text-sm leading-[1.7]"
            style={{ color: isDark ? '#d4d4d8' : '#27272a' }}
            dangerouslySetInnerHTML={{ __html: formatInline(headingText, theme) }}
          />
        );
        i++;
        continue;
      }
      if (level <= 2) {
        result.push(
          <h2
            key={`h2-${i}`}
            className={`${level === 1 ? 'text-base sm:text-[17px]' : 'text-[15px] sm:text-base'} font-semibold mt-5 mb-2 tracking-[-0.01em]`}
            style={{ color: isDark ? '#f4f4f5' : '#09090b' }}
            dangerouslySetInnerHTML={{ __html: formatInline(headingText, theme) }}
          />
        );
      } else {
        result.push(
          <h3
            key={`h3-${i}`}
            className="text-[14px] sm:text-[15px] font-semibold mt-4 mb-1.5"
            style={{ color: isDark ? '#f4f4f5' : '#18181b' }}
            dangerouslySetInnerHTML={{ __html: formatInline(headingText, theme) }}
          />
        );
      }
      i++;
      continue;
    }

    // ── Bullet lists (- , * , • , including indented sub-items) ────────────
    if (/^\s*(?:[-*•])\s+/.test(line)) {
      const bullets: Array<{ text: string; indent: number }> = [];
      while (i < lines.length && /^\s*(?:[-*•])\s+/.test(lines[i])) {
        const match = lines[i].match(/^(\s*)(?:[-*•])\s+(.*)$/);
        if (match) {
          bullets.push({
            indent: Math.min(Math.floor(match[1].length / 2), 3),
            text: match[2],
          });
        }
        i++;
      }
      result.push(
        <ul key={`ul-${i}`} className="my-2.5 space-y-2 pl-1">
          {bullets.map((b, bi) => (
            <li
              key={`li-${i}-${bi}`}
              className="text-[13px] sm:text-sm leading-[1.68] flex items-start gap-2.5"
              style={{
                color: isDark ? '#e4e4e7' : '#27272a',
                paddingLeft: `${b.indent * 16}px`,
              }}
            >
              <span className="shrink-0 text-zinc-500 dark:text-zinc-400 font-bold text-sm leading-[1.68]">
                {b.indent > 0 ? '◦' : '•'}
              </span>
              <span dangerouslySetInnerHTML={{ __html: formatInline(b.text, theme) }} />
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // ── Numbered lists (including indented sub-items) ───────────────────────
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: Array<{ text: string; indent: number }> = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        const match = lines[i].match(/^(\s*)\d+[.)]\s+(.*)$/);
        if (match) {
          items.push({
            indent: Math.min(Math.floor(match[1].length / 2), 3),
            text: match[2],
          });
        }
        i++;
      }
      result.push(
        <ol key={`ol-${i}`} className="my-2.5 space-y-2 pl-4 list-decimal list-inside">
          {items.map((item, ii) => (
            <li
              key={`oli-${i}-${ii}`}
              className="text-[13px] sm:text-sm leading-[1.68]"
              style={{
                color: isDark ? '#e4e4e7' : '#27272a',
                paddingLeft: `${item.indent * 16}px`,
              }}
              dangerouslySetInnerHTML={{ __html: formatInline(item.text, theme) }}
            />
          ))}
        </ol>
      );
      continue;
    }

    if (trimmed === '') {
      result.push(<div key={`br-${i}`} className="h-2" />);
      i++;
      continue;
    }

    result.push(
      <p
        key={`p-${i}`}
        className="text-[13px] sm:text-sm leading-[1.7]"
        style={{ color: isDark ? '#d4d4d8' : '#27272a' }}
        dangerouslySetInnerHTML={{ __html: formatInline(line, theme) }}
      />
    );
    i++;
  }

  return result;
}

export function formatInline(text: string, theme: 'light' | 'dark' = 'dark'): string {
  const isDark = theme === 'dark';
  const strongColor = isDark ? '#ffffff' : '#111111';
  const emColor = isDark ? '#b4b4b4' : '#52525b';
  const codeBg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)';
  const codeColor = isDark ? '#a8b8ff' : '#1f51ff';
  const chipBg = isDark ? 'rgba(138,162,255,0.10)' : 'rgba(31,81,255,0.06)';
  const chipBorder = isDark ? 'rgba(138,162,255,0.18)' : 'rgba(31,81,255,0.12)';

  // 1. Extract inline code spans first so asterisks/underscores/dollars inside code are untouched.
  const protectedSpans: string[] = [];
  const protect = (html: string): string => {
    const token = `\u0000SPAN${protectedSpans.length}\u0000`;
    protectedSpans.push(html);
    return token;
  };

  let formatted = text.replace(/`([^`]+)`/g, (_match, code: string) =>
    protect(
      `<code style="padding:2px 6px;border-radius:4px;font-size:0.75rem;font-family:monospace;background:${codeBg};color:${codeColor}">${escapeHtml(code)}</code>`
    )
  );

  // 1b. Convert inline/block LaTeX math ($...$, $$...$$, \(...\), \[...\]) to clean HTML math
  //     with real <sup>/<sub> tags so "a^2" -> "a²" and "6CO_2" -> "6CO₂", then protect it from markdown regexes.
  const mathStyle = `font-family:'Cambria Math','Georgia','Times New Roman',serif;padding:0 2px;`;
  const renderMathHtml = (rawExpr: string): string => {
    const unicode = formatLatexToUnicode(rawExpr)
      // Normalize spacing around binary operators like "+6H_2O" -> "+ 6H_2O"
      .replace(/([A-Za-z0-9₀-₉⁰-⁹)\]}])\s*([+=→←↔≈≤≥≠])\s*([A-Za-z0-9(])/g, '$1 $2 $3');
    const escaped = escapeHtml(unicode)
      .replace(
        /\^([0-9]+|[A-Za-zθ]+(?![A-Za-z0-9]))/g,
        '<sup style="font-size:0.72em;line-height:0;">$1</sup>'
      )
      .replace(
        /_([0-9]+|[A-Za-zθ]+(?![A-Za-z0-9]))/g,
        '<sub style="font-size:0.72em;line-height:0;">$1</sub>'
      );
    return `<span style="${mathStyle}">${escaped}</span>`;
  };
  formatted = formatted
    .replace(/\$\$([^$\n]+?)\$\$/g, (_m, expr: string) => protect(renderMathHtml(expr)))
    .replace(/\\\(([\s\S]+?)\\\)/g, (_m, expr: string) => protect(renderMathHtml(expr)))
    .replace(/\\\[([\s\S]+?)\\\]/g, (_m, expr: string) => protect(renderMathHtml(expr)))
    .replace(/\$([^\s$][^$\n]*?[^\s$])\$/g, (match, expr: string) => {
      // Avoid converting plain currency pairs like "$50 and $100"
      if (/\s(?:and|or|to)\s/i.test(expr) && !/[\\^_=+\-*/]/.test(expr)) return match;
      return protect(renderMathHtml(expr));
    })
    .replace(/\$([A-Za-z0-9])\$/g, (_m, expr: string) => protect(renderMathHtml(expr)));

  // Normalize any stray lone LaTeX delimiters that weren't paired
  formatted = normalizeInlineLatex(formatted);

  // 2. Escape remaining raw HTML so model text like <T> or <tag> never breaks layout.
  formatted = escapeHtml(formatted);

  // 3. Apply inline markdown formatting cleanly (bold+italic -> bold -> italic -> strikethrough).
  formatted = formatted
    .replace(
      /\*\*\*([\s\S]+?)\*\*\*/g,
      `<strong style="font-weight:600;color:${strongColor};"><em style="font-style:italic">$1</em></strong>`
    )
    .replace(
      /\*\*([\s\S]+?)\*\*/g,
      `<strong style="font-weight:600;color:${strongColor};">$1</strong>`
    )
    .replace(/__([\s\S]+?)__/g, `<strong style="font-weight:600;color:${strongColor};">$1</strong>`)
    .replace(/~~([\s\S]+?)~~/g, `<del style="opacity:0.75;text-decoration:line-through">$1</del>`)
    .replace(
      /(^|[\s([])\*([^*\n]+?)\*(?=[\s).,!?:;\]]|$)/g,
      `$1<em style="font-style:italic;color:${emColor}">$2</em>`
    )
    .replace(
      /(^|[\s([])_([^_\n]+?)_(?=[\s).,!?:;\]]|$)/g,
      `$1<em style="font-style:italic;color:${emColor}">$2</em>`
    )
    .replace(
      /\[(?:Source|Doc):\s*([^\]]+)\]/gi,
      `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;margin:2px 4px;border-radius:6px;font-size:0.7rem;font-weight:600;background:${chipBg};color:${codeColor};border:1px solid ${chipBorder};" title="Verified Study Source Citation">📎 $1</span>`
    );

  // 4. Strip any leftover unmatched formatting markers (e.g. dangling ** or """ during streaming).
  formatted = formatted.replace(/\*{2,}/g, '').replace(/(?:&quot;){3,}/g, '');

  // 5. Restore protected inline code and math spans.
  // eslint-disable-next-line no-control-regex -- matches the private span sentinel created above
  formatted = formatted.replace(/\u0000SPAN(\d+)\u0000/g, (_match, index: string) => {
    return protectedSpans[Number(index)] ?? '';
  });

  return formatted;
}

// ─── Process Accordion ────────────────────────────────────────────────────────
