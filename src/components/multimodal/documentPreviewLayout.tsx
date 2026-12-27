'use client';

import React from 'react';
import {
  Landmark,
  Leaf,
  Wind,
  Sun,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  Brain,
  Cpu,
  Code2,
  Database,
  BarChart3,
  Layers,
} from 'lucide-react';
import {
  extractPresentationCoverData,
  extractPresentationPillars,
  parsePresentationMarkdown,
  detectPresentationTheme,
  type PresentationTheme,
  type PresentationThemeStyle,
} from '@/lib/presentationCover';
import { normalizeInlineLatex, type MarkdownBlock } from '@/lib/markdownDocument';

export interface ParsedSlideItem {
  title: string;
  desc: string;
  iconType: string;
}

export interface ParsedSlide {
  title: string;
  kicker: string;
  subtitle?: string;
  presenter?: string;
  items: ParsedSlideItem[];
  takeaway?: string;
  bullets: string[];
  notes?: string;
  isCover?: boolean;
  pills?: string[];
  coverIconType?: string;
  theme?: PresentationTheme;
}

// ── Google Drive Logo SVG ──────────────────────────────────────────────────
export function GoogleDriveLogo({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 87.3 78" xmlns="http://www.w3.org/2000/svg">
      <path
        d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z"
        fill="#0066da"
      />
      <path
        d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44c-.8 1.4-1.2 2.95-1.2 4.5h27.5z"
        fill="#00ac47"
      />
      <path
        d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z"
        fill="#ea4335"
      />
      <path
        d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z"
        fill="#00832d"
      />
      <path
        d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"
        fill="#2684fc"
      />
      <path
        d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"
        fill="#ffba00"
      />
    </svg>
  );
}

// ── Real-time Topic & Kicker Detection ─────────────────────────────────────

export function detectSlideKicker(title: string, index: number): string {
  const lower = title.toLowerCase();

  if (
    lower.includes('agenda') ||
    lower.includes('roadmap') ||
    lower.includes('outline') ||
    lower.includes('table of contents')
  ) {
    return 'AGENDA & ROADMAP';
  }
  if (
    lower.includes('intro') ||
    lower.includes('fundamental') ||
    lower.includes('overview') ||
    lower.includes('concept') ||
    lower.includes('what is')
  ) {
    return 'FOUNDATIONS & CONCEPTS';
  }
  if (
    lower.includes('architect') ||
    lower.includes('pillar') ||
    lower.includes('framework') ||
    lower.includes('core')
  ) {
    return 'CORE ARCHITECTURE & PILLARS';
  }
  if (
    lower.includes('algorithm') ||
    lower.includes('mechanism') ||
    lower.includes('method') ||
    lower.includes('process') ||
    lower.includes('deep dive')
  ) {
    return 'DEEP DIVE & MECHANISMS';
  }
  if (
    lower.includes('applicat') ||
    lower.includes('practice') ||
    lower.includes('case study') ||
    lower.includes('implement')
  ) {
    return 'PRACTICAL APPLICATIONS';
  }
  if (
    lower.includes('challenge') ||
    lower.includes('risk') ||
    lower.includes('limit') ||
    lower.includes('security')
  ) {
    return 'SYSTEMIC CHALLENGES & RISKS';
  }
  if (
    lower.includes('future') ||
    lower.includes('conclusion') ||
    lower.includes('takeaway') ||
    lower.includes('next step') ||
    lower.includes('horizon')
  ) {
    return 'KEY TAKEAWAYS & NEXT STEPS';
  }

  const fallbacks = [
    'FOUNDATIONS & SCOPE',
    'CORE PILLARS & MECHANISMS',
    'STRATEGIC ANALYSIS',
    'IMPLEMENTATION ROADMAP',
    'EVALUATION & METRICS',
  ];
  return fallbacks[(index - 1) % fallbacks.length];
}

// ── Smart icon picker for slide items ──────────────────────────────────────
export function pickSlideIcon(text: string, index: number): string {
  const lower = text.toLowerCase();
  if (
    lower.includes('cpu') ||
    lower.includes('model') ||
    lower.includes('compute') ||
    lower.includes('neural')
  )
    return 'cpu';
  if (
    lower.includes('brain') ||
    lower.includes('ai') ||
    lower.includes('learn') ||
    lower.includes('intelligence')
  )
    return 'brain';
  if (
    lower.includes('code') ||
    lower.includes('program') ||
    lower.includes('software') ||
    lower.includes('develop')
  )
    return 'code';
  if (
    lower.includes('data') ||
    lower.includes('database') ||
    lower.includes('dataset') ||
    lower.includes('storage')
  )
    return 'database';
  if (
    lower.includes('bank') ||
    lower.includes('central') ||
    lower.includes('govern') ||
    lower.includes('institution') ||
    lower.includes('policy')
  )
    return 'landmark';
  if (
    lower.includes('leaf') ||
    lower.includes('green') ||
    lower.includes('sustain') ||
    lower.includes('climate')
  )
    return 'leaf';
  if (lower.includes('wind') || lower.includes('clean') || lower.includes('energy')) return 'wind';
  if (lower.includes('sun') || lower.includes('solar') || lower.includes('power')) return 'sun';
  if (
    lower.includes('growth') ||
    lower.includes('market') ||
    lower.includes('financ') ||
    lower.includes('invest') ||
    lower.includes('metric') ||
    lower.includes('trend')
  )
    return 'chart';
  if (
    lower.includes('risk') ||
    lower.includes('protect') ||
    lower.includes('secur') ||
    lower.includes('stabilit')
  )
    return 'shield';

  const defaultCycle = ['cpu', 'brain', 'chart', 'shield', 'code', 'database'];
  return defaultCycle[index % defaultCycle.length];
}

export function renderSlideItemIcon(type: string, className = 'w-4 h-4') {
  switch (type) {
    case 'brain':
      return <Brain className={className} />;
    case 'cpu':
      return <Cpu className={className} />;
    case 'code':
      return <Code2 className={className} />;
    case 'database':
      return <Database className={className} />;
    case 'chart':
      return <BarChart3 className={className} />;
    case 'leaf':
      return <Leaf className={className} />;
    case 'landmark':
      return <Landmark className={className} />;
    case 'wind':
      return <Wind className={className} />;
    case 'sun':
      return <Sun className={className} />;
    case 'shield':
      return <ShieldCheck className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'layers':
      return <Layers className={className} />;
    default:
      return <CheckCircle2 className={className} />;
  }
}

// ── Parse presentation slides dynamically without static fallbacks ────────
export function parseSlides(
  markdown: string,
  presentationTitle: string,
  selectedThemeId?: PresentationThemeStyle
): ParsedSlide[] {
  const allRawSlides = parsePresentationMarkdown(markdown);

  const contentRaw = allRawSlides.filter((s) => !s.isTitle);

  const coverData = extractPresentationCoverData(markdown, presentationTitle);
  const theme = detectPresentationTheme(
    presentationTitle + ' ' + (coverData.subtitle || '') + ' ' + markdown.slice(0, 1000),
    selectedThemeId
  );

  const contentSlides: ParsedSlide[] = contentRaw.map((sec, idx) => {
    const lines = sec.content.trim().split('\n');
    const titleLine = lines.find((l) => l.trim().startsWith('## ') || l.trim().startsWith('# '));
    const title = titleLine
      ? titleLine.replace(/^#{1,2}\s+/, '').trim()
      : sec.marker || `Slide ${idx + 2}`;

    const notesLine = lines.find(
      (l) => l.includes('[Speaker notes:') || l.includes('Speaker notes:')
    );
    const notes = notesLine
      ? notesLine
          .replace(/\[?Speaker notes:?\s*/i, '')
          .replace(/\]$/, '')
          .trim()
      : undefined;

    const bulletLines = lines
      .filter((l) => {
        const t = l.trim();
        if (t.startsWith('#')) return false;
        if (t.includes('Speaker notes:')) return false;
        return (
          t.startsWith('- ') ||
          t.startsWith('* ') ||
          t.startsWith('• ') ||
          /^\d+\.\s+/.test(t) ||
          /^\*\*.+\*\*/.test(t)
        );
      })
      .map((l) =>
        l
          .replace(/^[-*•]\s+/, '')
          .replace(/^\d+\.\s+/, '')
          .trim()
      );

    const rawBullets =
      bulletLines.length > 0
        ? bulletLines
        : [
            sec.content
              .replace(/^#{1,6}\s+.*$/gm, '')
              .trim()
              .slice(0, 240),
          ];

    let takeawayText = '';
    const items: ParsedSlideItem[] = [];

    for (let i = 0; i < rawBullets.length; i++) {
      const bullet = rawBullets[i];
      const isTakeawayCandidate =
        /takeaway/i.test(bullet) ||
        /key insight/i.test(bullet) ||
        /conclusion/i.test(bullet) ||
        /summary/i.test(bullet);

      const boldMatch = /^\*\*(.*?)\*\*[\s:-]*(.*)$/.exec(bullet);
      const itemTitle = boldMatch ? boldMatch[1].trim() : bullet.slice(0, 36).trim();
      const itemDesc =
        boldMatch && boldMatch[2]
          ? boldMatch[2].trim()
          : bullet.replace(/^\*\*(.*?)\*\*/, '').trim() || itemTitle;

      if (isTakeawayCandidate && !takeawayText) {
        takeawayText = itemDesc || itemTitle;
      } else {
        items.push({
          title: itemTitle || `Core Insight ${items.length + 1}`,
          desc: itemDesc || bullet,
          iconType: pickSlideIcon(itemTitle + ' ' + itemDesc, items.length),
        });
      }
    }

    if (!takeawayText && items.length >= 2) {
      const last = items.pop()!;
      takeawayText = last.desc || last.title;
    } else if (!takeawayText && items.length === 1) {
      takeawayText = items[0].desc;
    }

    return {
      title,
      kicker: detectSlideKicker(title, idx + 1),
      items: items.slice(0, 3),
      takeaway: takeawayText,
      bullets: rawBullets,
      notes,
      theme,
    };
  });

  // Extract 4 real-time topic pills
  const directPillars = extractPresentationPillars(markdown);
  const defaultPills =
    theme.id === 'ai-tech'
      ? ['Core Concepts', 'Architectures', 'Model Training', 'Evaluation']
      : theme.id === 'finance-business'
        ? ['Financial Stability', 'Central Banking', 'Monetary Policy', 'Systemic Risk']
        : theme.id === 'medical-health'
          ? ['Clinical Evidence', 'Pathophysiology', 'Diagnostics', 'Therapeutics']
          : theme.id === 'creative-marketing'
            ? ['Brand Identity', 'Audience Growth', 'Visual Design', 'Campaign Strategy']
            : ['Strategic Focus', 'Core Pillars', 'Architecture', 'Roadmap'];
  const finalPills = (directPillars.length >= 3 ? directPillars : defaultPills).slice(0, 4);

  // Presenter detection (from markdown or clean default)
  let presenterName = '';
  const presenterMatch = markdown.match(
    /(?:Presented by|Author:|Prepared by|Speaker:)\s*([A-Za-z\s.]+)/i
  );
  if (
    presenterMatch &&
    presenterMatch[1] &&
    presenterMatch[1].trim().length > 2 &&
    presenterMatch[1].trim().length < 40
  ) {
    presenterName = `Presented by ${presenterMatch[1].trim()}`;
  }

  return [
    {
      title: coverData.title,
      subtitle: coverData.subtitle || 'Comprehensive Overview, Strategic Insights & Roadmap',
      kicker: theme.domainKicker,
      presenter: presenterName,
      pills: finalPills,
      coverIconType: theme.icon,
      items: [],
      bullets: coverData.subtitle ? [coverData.subtitle] : [],
      notes: coverData.speakerNotes,
      isCover: true,
      theme,
    },
    ...contentSlides,
  ];
}

// ── Pagination for Word/DOCX ──────────────────────────────────────────────
export function estimateBlockHeight(block: MarkdownBlock): number {
  switch (block.type) {
    case 'h1':
      return 62;
    case 'h2':
      return 48;
    case 'h3':
      return 36;
    case 'equation':
      return 58;
    case 'bullet-list':
    case 'ordered-list':
      return Math.max(26, block.items.length * 24);
    case 'table':
      return 42 + block.data.rows.length * 28;
    case 'callout':
      return Math.max(56, Math.ceil(block.text.length / 85) * 22 + 28);
    case 'blockquote':
      return Math.max(36, Math.ceil(block.text.length / 85) * 22 + 18);
    case 'code-block':
      return 46 + (block.code.split('\n').length || 1) * 18;
    case 'two-column-row':
    case 'contact-bar':
      return 28;
    case 'divider':
      return 24;
    case 'paragraph':
    default:
      return 'text' in block && typeof block.text === 'string'
        ? Math.max(24, Math.ceil(block.text.length / 85) * 20)
        : 26;
  }
}

export function isHeadingBlock(block: MarkdownBlock): boolean {
  return block.type === 'h1' || block.type === 'h2' || block.type === 'h3';
}

export function paginateDocumentBlocks(blocks: MarkdownBlock[]): MarkdownBlock[][] {
  const pages: MarkdownBlock[][] = [];
  let currentPage: MarkdownBlock[] = [];
  let currentHeight = 0;

  const PAGE1_BUDGET = 700;
  const RUNNING_BUDGET = 860;

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const budget = pages.length === 0 ? PAGE1_BUDGET : RUNNING_BUDGET;
    const h = estimateBlockHeight(block);
    const nextBlock = blocks[i + 1];
    // Keep headings with their following content so headings aren't orphaned at page bottom.
    const requiredHeight =
      isHeadingBlock(block) && nextBlock ? h + Math.min(estimateBlockHeight(nextBlock), 180) : h;

    if (currentHeight + requiredHeight > budget && currentPage.length > 0) {
      pages.push(currentPage);
      currentPage = [block];
      currentHeight = h;
    } else {
      currentPage.push(block);
      currentHeight += h;
    }
  }

  if (currentPage.length > 0) {
    pages.push(currentPage);
  }

  return pages.length > 0 ? pages : [[]];
}

export function renderInlineContent(text: string, isDark: boolean): React.ReactNode {
  const normalized = normalizeInlineLatex(text);
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  const parts = normalized.split(regex);

  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className={`font-semibold ${isDark ? 'text-white' : 'text-zinc-950'}`}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return (
        <em key={idx} className={`italic ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className={`px-1.5 py-0.5 rounded text-xs font-mono ${
            isDark ? 'bg-zinc-800 text-blue-400' : 'bg-zinc-100 text-blue-600'
          }`}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

// ── Main Component ────────────────────────────────────────────────────────
