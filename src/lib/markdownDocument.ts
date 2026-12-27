export type DocumentTemplateType = 'resume' | 'academic' | 'invoice' | 'assignment' | 'executive';

export interface MarkdownTableData {
  headers: string[];
  rows: string[][];
}

export type MarkdownBlock =
  | { type: 'h1'; text: string }
  | { type: 'h2'; text: string }
  | { type: 'h3'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'bullet-list'; items: string[] }
  | { type: 'ordered-list'; items: string[] }
  | { type: 'table'; data: MarkdownTableData }
  | { type: 'blockquote'; text: string }
  | { type: 'callout'; text: string; icon?: string; calloutTitle?: string }
  | { type: 'equation'; formula: string; number?: string }
  | { type: 'contact-bar'; items: string[] }
  | { type: 'two-column-row'; left: string; right: string; isBold?: boolean; isItalic?: boolean }
  | { type: 'code-block'; code: string; language?: string }
  | { type: 'divider' };

export interface ParsedDocument {
  title: string;
  subtitle?: string;
  template: DocumentTemplateType;
  authorInfo?: {
    name?: string;
    email?: string;
    institution?: string;
    date?: string;
    contact?: string[];
  };
  metadata: {
    wordCount: number;
    readingTimeMinutes: number;
    date: string;
    docType: string;
  };
  blocks: MarkdownBlock[];
}

/** Automatically classifies a document into one of the 4 reference template archetypes. */
export function detectDocumentTemplate(title: string, markdown: string): DocumentTemplateType {
  const lower = `${title}\n${markdown}`.toLowerCase();

  if (
    lower.includes('curriculum vitae') ||
    lower.includes('resume') ||
    (lower.includes('work experience') && lower.includes('education')) ||
    (lower.includes('education') && lower.includes('leadership') && lower.includes('skills')) ||
    (lower.includes('gpa') && lower.includes('coursework'))
  ) {
    return 'resume';
  }

  if (
    lower.includes('purchase order') ||
    lower.includes('invoice') ||
    lower.includes('p.o. number') ||
    lower.includes('shipping terms') ||
    (lower.includes('vendor') && lower.includes('customer') && lower.includes('unit price')) ||
    (lower.includes('subtotal') && lower.includes('total amount'))
  ) {
    return 'invoice';
  }

  if (
    lower.includes('assignment #') ||
    lower.includes('problem set') ||
    lower.includes('homework #') ||
    (lower.includes('assignment') && (lower.includes('problem') || lower.includes('equation'))) ||
    (lower.includes('problem title') && lower.includes('theoretical'))
  ) {
    return 'assignment';
  }

  if (
    lower.includes('chapter 1') ||
    lower.includes('chapter one') ||
    lower.includes('the main ideas') ||
    lower.includes('textbook') ||
    lower.includes('tufte')
  ) {
    return 'academic';
  }

  return 'executive';
}

const LATEX_SYMBOL_MAP: Record<string, string> = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  epsilon: 'ε',
  varepsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  vartheta: 'θ',
  iota: 'ι',
  kappa: 'κ',
  lambda: 'λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  pi: 'π',
  rho: 'ρ',
  sigma: 'σ',
  tau: 'τ',
  upsilon: 'υ',
  phi: 'φ',
  varphi: 'φ',
  chi: 'χ',
  psi: 'ψ',
  omega: 'ω',
  Gamma: 'Γ',
  Delta: 'Δ',
  Theta: 'Θ',
  Lambda: 'Λ',
  Xi: 'Ξ',
  Pi: 'Π',
  Sigma: 'Σ',
  Phi: 'Φ',
  Psi: 'Ψ',
  Omega: 'Ω',
  ell: 'ℓ',
  infty: '∞',
  partial: '∂',
  nabla: '∇',
  sum: '∑',
  prod: '∏',
  int: '∫',
  sqrt: '√',
  cdot: '·',
  times: '×',
  div: '÷',
  pm: '±',
  mp: '∓',
  le: '≤',
  leq: '≤',
  ge: '≥',
  geq: '≥',
  ne: '≠',
  neq: '≠',
  approx: '≈',
  equiv: '≡',
  propto: '∝',
  sim: '∼',
  in: '∈',
  notin: '∉',
  subset: '⊂',
  subseteq: '⊆',
  cup: '∪',
  cap: '∩',
  forall: '∀',
  exists: '∃',
  rightarrow: '→',
  to: '→',
  leftarrow: '←',
  Rightarrow: '⇒',
  Leftarrow: '⇐',
  leftrightarrow: '↔',
  Leftrightarrow: '⇔',
  arg: 'arg',
  min: 'min',
  max: 'max',
  log: 'log',
  ln: 'ln',
  exp: 'exp',
  sin: 'sin',
  cos: 'cos',
  tan: 'tan',
  lim: 'lim',
};

const CALLIGRAPHIC_MAP: Record<string, string> = {
  L: 'ℒ',
  D: '𝒟',
  N: '𝒩',
  R: 'ℝ',
  Z: 'ℤ',
  Q: 'ℚ',
  C: 'ℂ',
  E: '𝔼',
  P: 'ℙ',
};

/** Converts common LaTeX math syntax into clean, readable Unicode math. */
export function formatLatexToUnicode(input: string): string {
  let out = input
    .replace(/\\\[|\\\]|\\\(|\\\)/g, '')
    .replace(/\$\$/g, '')
    .trim();

  // \frac{a}{b} -> a/b (or (a)/(b) when complex)
  for (let pass = 0; pass < 3; pass++) {
    out = out.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, (_m, num: string, den: string) => {
      const n = num.trim();
      const d = den.trim();
      const fmtN = /[+\-\s]/.test(n) ? `(${n})` : n;
      const fmtD = /[+\-\s]/.test(d) ? `(${d})` : d;
      return `${fmtN}/${fmtD}`;
    });
  }

  // \mathcal{L}, \mathbb{R}, \mathbf{x}, \text{foo}, \mathrm{foo}
  out = out
    .replace(/\\(?:mathcal|mathbb)\{([A-Z])\}/g, (_m, ch: string) => CALLIGRAPHIC_MAP[ch] || ch)
    .replace(/\\(?:text|mathrm|mathbf|mathit|operatorname)\{([^{}]+)\}/g, '$1');

  // \sqrt{x} -> √(x)
  out = out.replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');

  // \arg\min -> arg min, \arg\max -> arg max
  out = out.replace(/\\arg\s*\\(min|max)/g, 'arg $1');

  // Replace known LaTeX commands with Unicode symbols
  out = out.replace(/\\([A-Za-z]+)/g, (_m, cmd: string) => LATEX_SYMBOL_MAP[cmd] ?? cmd);

  // Clean ^{...} and _{...}
  out = out
    .replace(/\^\{([^{}]+)\}/g, '^$1')
    .replace(/_\{([^{}]+)\}/g, '_$1')
    .replace(/\\[,;!]/g, ' ')
    .replace(/\\ /g, ' ')
    .replace(/\{|\}/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return out;
}

/** Converts inline \( ... \) and \[ ... \] math expressions inside prose to readable Unicode. */
export function normalizeInlineLatex(text: string): string {
  return text
    .replace(/\\\(([\s\S]+?)\\\)/g, (_m, inner: string) => formatLatexToUnicode(inner))
    .replace(/\\\[([\s\S]+?)\\\]/g, (_m, inner: string) => formatLatexToUnicode(inner))
    .replace(/\\\]/g, '')
    .replace(/\\\[/g, '')
    .replace(/\\\)/g, '')
    .replace(/\\\(/g, '');
}

/** Parses markdown into structured document blocks. */
export function parseMarkdownDocument(
  markdown: string,
  fallbackTitle = 'Executive Document'
): ParsedDocument {
  const rawLines = markdown.split(/\r?\n/);
  const blocks: MarkdownBlock[] = [];
  let title = fallbackTitle;
  let subtitle: string | undefined = undefined;

  let i = 0;
  const wordCount = markdown.trim().split(/\s+/).filter(Boolean).length;
  const readingTimeMinutes = Math.max(1, Math.ceil(wordCount / 220));
  const dateFormatted = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const template = detectDocumentTemplate(fallbackTitle, markdown);
  const authorInfo: ParsedDocument['authorInfo'] = {};

  while (i < rawLines.length) {
    const line = rawLines[i].trim();

    if (!line) {
      i++;
      continue;
    }

    // Horizontal Rule
    if (/^(\*\*\*|---|___)$/.test(line)) {
      blocks.push({ type: 'divider' });
      i++;
      continue;
    }

    // Fenced Code Block (``` ... ```)
    if (line.startsWith('```')) {
      const language = line.replace(/^```/, '').trim();
      const codeLines: string[] = [];
      i++;
      while (i < rawLines.length && !rawLines[i].trim().startsWith('```')) {
        codeLines.push(rawLines[i]);
        i++;
      }
      if (i < rawLines.length && rawLines[i].trim().startsWith('```')) {
        i++;
      }
      blocks.push({ type: 'code-block', code: codeLines.join('\n'), language });
      continue;
    }

    // Document Title (# )
    if (line.startsWith('# ')) {
      const parsedTitle = line.replace(/^#\s+/, '').trim();
      if (!title || title === fallbackTitle) title = parsedTitle;
      blocks.push({ type: 'h1', text: parsedTitle });
      i++;
      continue;
    }

    // Heading 2
    if (line.startsWith('## ')) {
      blocks.push({ type: 'h2', text: line.replace(/^##\s+/, '').trim() });
      i++;
      continue;
    }

    // Heading 3 — detect two-column format like "### Goldman Sachs | New York, NY"
    if (line.startsWith('### ')) {
      const h3Text = line.replace(/^###\s+/, '').trim();
      if (h3Text.includes('|')) {
        const parts = h3Text.split('|').map((s) => s.trim());
        if (parts.length === 2) {
          blocks.push({ type: 'two-column-row', left: parts[0], right: parts[1], isBold: true });
          i++;
          continue;
        }
      }
      blocks.push({ type: 'h3', text: h3Text });
      i++;
      continue;
    }

    // Math Equation ($$...$$, \[...\], multi-line, or trailing \] / numbering)
    if (
      line.startsWith('$$') ||
      line.startsWith('\\[') ||
      /\\\]$/.test(line) ||
      (line.includes('=') && /\(\d+\)$/.test(line))
    ) {
      const formulaLines: string[] = [line];
      const isMultiLineDollar = line.startsWith('$$') && !line.slice(2).includes('$$');
      const isMultiLineBracket = line.startsWith('\\[') && !line.includes('\\]');

      if (isMultiLineDollar || isMultiLineBracket) {
        i++;
        while (i < rawLines.length) {
          const nextLine = rawLines[i].trim();
          formulaLines.push(nextLine);
          i++;
          if (isMultiLineDollar && nextLine.includes('$$')) break;
          if (isMultiLineBracket && nextLine.includes('\\]')) break;
        }
      } else {
        i++;
      }

      let formula = formulaLines.join(' ').trim();
      let eqNum: string | undefined = undefined;
      const numMatch = formula.match(/\((\d+)\)$/);
      if (numMatch) {
        eqNum = numMatch[1];
        formula = formula.replace(/\s*\(\d+\)$/, '').trim();
      }
      formula = formatLatexToUnicode(formula);
      if (formula) {
        blocks.push({ type: 'equation', formula, number: eqNum });
      }
      continue;
    }

    // Blockquote / Callout
    if (line.startsWith('>')) {
      const quoteLines: string[] = [];
      let isInfoCallout = false;
      while (i < rawLines.length && rawLines[i].trim().startsWith('>')) {
        const qLine = rawLines[i].trim().replace(/^>\s?/, '');
        if (qLine.includes('\u24d8') || /info:/i.test(qLine) || /\[!note\]/i.test(qLine))
          isInfoCallout = true;
        quoteLines.push(qLine);
        i++;
      }
      const combined = quoteLines.join(' ');
      if (isInfoCallout) {
        const cleanCallout = combined
          .replace(/\[!note\]/i, '')
          .replace(/^\u24d8\s*/, '')
          .trim();
        blocks.push({ type: 'callout', text: cleanCallout, icon: '\u24d8', calloutTitle: 'Info' });
      } else {
        blocks.push({ type: 'blockquote', text: combined });
      }
      continue;
    }

    // Markdown Table
    if (line.startsWith('|') && line.endsWith('|')) {
      const tableLines: string[] = [];
      while (
        i < rawLines.length &&
        rawLines[i].trim().startsWith('|') &&
        rawLines[i].trim().endsWith('|')
      ) {
        tableLines.push(rawLines[i].trim());
        i++;
      }
      if (tableLines.length >= 2) {
        const parseRow = (rowStr: string) =>
          rowStr
            .slice(1, -1)
            .split('|')
            .map((cell) => cell.trim());
        const headers = parseRow(tableLines[0]);
        const dataRows = tableLines
          .slice(1)
          .filter((row) => !/^[|\s-:]+$/.test(row))
          .map(parseRow);
        blocks.push({ type: 'table', data: { headers, rows: dataRows } });
        continue;
      }
    }

    // Two-column inline row  "Role | Date" or "phone | email | city" contact bar
    if (line.includes('|') && !line.startsWith('|') && !line.endsWith('|')) {
      const parts = line.split('|').map((s) => s.trim());
      if (
        parts.length === 2 &&
        (parts[1].match(/\d{4}/) || parts[1].includes('\u2013') || parts[1].includes('-'))
      ) {
        blocks.push({
          type: 'two-column-row',
          left: parts[0],
          right: parts[1],
          isItalic: parts[0].startsWith('*') && parts[0].endsWith('*'),
        });
        i++;
        continue;
      } else if (
        parts.length >= 2 &&
        (parts.some((p) => p.includes('@')) || parts.some((p) => /\d{3}[-.\s]\d{3}/.test(p)))
      ) {
        blocks.push({ type: 'contact-bar', items: parts });
        authorInfo.contact = parts;
        i++;
        continue;
      }
    }

    // Bullet List
    if (/^[-*\u2022]\s+/.test(line)) {
      const items: string[] = [];
      while (i < rawLines.length && /^[-*\u2022]\s+/.test(rawLines[i].trim())) {
        items.push(rawLines[i].trim().replace(/^[-*\u2022]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'bullet-list', items });
      continue;
    }

    // Ordered List
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < rawLines.length && /^\d+\.\s+/.test(rawLines[i].trim())) {
        items.push(rawLines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ordered-list', items });
      continue;
    }

    // Normal Paragraph
    const pLines: string[] = [line];
    i++;
    while (
      i < rawLines.length &&
      rawLines[i].trim() &&
      !rawLines[i].trim().startsWith('#') &&
      !rawLines[i].trim().startsWith('|') &&
      !rawLines[i].trim().startsWith('>') &&
      !rawLines[i].trim().startsWith('$$') &&
      !rawLines[i].trim().startsWith('```') &&
      !/^[-*\u2022]\s+/.test(rawLines[i].trim()) &&
      !/^\d+\.\s+/.test(rawLines[i].trim())
    ) {
      pLines.push(rawLines[i].trim());
      i++;
    }

    const fullP = pLines.join(' ');
    let isHeaderMetadata = false;

    // Detect subtitle right under title:
    if (!subtitle && blocks.length <= 1) {
      if (
        (fullP.startsWith('*') && fullP.endsWith('*')) ||
        (fullP.startsWith('_') && fullP.endsWith('_')) ||
        (fullP.length < 200 && !fullP.includes('.'))
      ) {
        subtitle = fullP.replace(/^[*_]+|[*_]+$/g, '').trim();
        isHeaderMetadata = true;
      }
    }

    if (
      template === 'assignment' &&
      blocks.length <= 2 &&
      fullP.includes('@') &&
      !authorInfo.email
    ) {
      authorInfo.email = fullP;
      isHeaderMetadata = true;
    } else if (
      template === 'assignment' &&
      blocks.length <= 3 &&
      (fullP.includes('University') ||
        fullP.includes('College') ||
        fullP.includes('\u2014') ||
        fullP.includes('—'))
    ) {
      authorInfo.institution = fullP;
      isHeaderMetadata = true;
    }

    if (!isHeaderMetadata) {
      blocks.push({ type: 'paragraph', text: fullP });
    }
  }

  const docTypeMap: Record<DocumentTemplateType, string> = {
    resume: 'Professional Resume / CV',
    academic: 'Textbook / Academic Chapter',
    invoice: 'Purchase Order / Business Form',
    assignment: 'Scientific Assignment / Problem Set',
    executive: 'Executive Document',
  };

  return {
    title,
    subtitle,
    template,
    authorInfo,
    metadata: {
      wordCount,
      readingTimeMinutes,
      date: dateFormatted,
      docType: docTypeMap[template],
    },
    blocks,
  };
}
