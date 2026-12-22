// ─────────────────────────────────────────────────────────────────────────────
// e-Mate AI — Neural Brain Intent, Language & Reference Detection Engine
// Deterministic, zero-latency analysis with no extra model round-trips.
// ─────────────────────────────────────────────────────────────────────────────

import type {
  NeuralComplexity,
  NeuralIntentAnalysis,
  NeuralLanguage,
  NeuralResponseMode,
  NeuralSafetyDomain,
} from './types';

const DEVANAGARI_REGEX = /[\u0900-\u097F]/;

const HINGLISH_MARKERS =
  /\b(bhai|yaar|kya|kaise|kaisa|kaisi|kyu|kyun|hai|hain|nahi|nhi|karo|karna|karne|kar|mera|meri|mere|tum|aap|mujhe|btao|batao|samjhao|samajh|thik|theek|sahi|galat|wala|wali|ka|ki|ke|mein|me|pe|par|aur|lekin|agar|toh|matlab|ek|bahut|thoda|abhi|phir|chahiye|krdo|kardo|hua|hui|raha|rahi|hoga|hogi|dekh|dekho)\b/gi;

const REFERENCE_PRONOUN_REGEX =
  /\b(this|that|these|those|it|its|them|they|above|previous|earlier|last one|former|latter|same thing|this error|this code|this problem|this question|yeh|ye|woh|wo|uska|uski|iske|isme|usme)\b/i;

const EXPLICIT_MODE_OVERRIDES: Array<{ mode: NeuralResponseMode; pattern: RegExp }> = [
  { mode: 'concise', pattern: /\b(tldr|tl;dr|short answer|keep it short|be brief|briefly|concisely|in one line|in 2 lines|quick answer)\b/i },
  { mode: 'coding', pattern: /\b(coding mode|write code|code only|debug mode|fix this bug)\b/i },
  { mode: 'reasoning', pattern: /\b(reasoning mode|think step by step|deep analysis|analyze deeply|logical breakdown)\b/i },
  { mode: 'study', pattern: /\b(study mode|teach me|tutor me|exam[- ]ready|for my exam|explain like i'?m a beginner|from basics)\b/i },
  { mode: 'creative', pattern: /\b(creative mode|brainstorm ideas?|write a story|write a poem|come up with ideas?|tagline|slogan)\b/i },
  { mode: 'research', pattern: /\b(research mode|compare in detail|pros and cons with sources|literature review|fact[- ]check)\b/i },
  { mode: 'professional', pattern: /\b(professional mode|write an email|draft an email|cover letter|business plan|executive summary|formal report|proposal)\b/i },
];

const MODE_PATTERNS: Array<{ mode: NeuralResponseMode; pattern: RegExp; weight: number }> = [
  {
    mode: 'coding',
    pattern:
      /\b(code|bug|error|exception|stack trace|debug|fix this|compile|build failed|typescript|javascript|python|java|c\+\+|react|next\.?js|node\.?js|npm|git|sql|postgres|supabase|api|endpoint|regex|algorithm|function|class|component|terminal|zsh|bash|command not found|vercel|docker|css|html|json)\b/i,
    weight: 1.0,
  },
  {
    mode: 'professional',
    pattern:
      /\b(email|mail|cover letter|resume|cv|linkedin|memo|business plan|pitch deck|proposal|client|stakeholder|invoice|formal letter|executive summary|meeting agenda|report)\b/i,
    weight: 0.95,
  },
  {
    mode: 'creative',
    pattern:
      /\b(story|poem|script|dialogue|novel|caption|tagline|slogan|name ideas|brand name|concept|campaign|hook|youtube title|creative|brainstorm|design idea|content idea)\b/i,
    weight: 0.9,
  },
  {
    mode: 'research',
    pattern:
      /\b(research|compare|comparison|benchmark|versus|vs\.?|difference between|evaluate|trade-?offs?|literature|citation|sources?|evidence|verified|state of the art|market analysis|pros and cons)\b/i,
    weight: 0.85,
  },
  {
    mode: 'reasoning',
    pattern:
      /\b(prove|derive|derivation|solve|calculate|compute|equation|integral|matrix|probability|theorem|logic|puzzle|optimize|why does|how does .+ work|step[- ]by[- ]step|analyze|architecture|system design|strategy|decision|diagnose)\b/i,
    weight: 0.85,
  },
  {
    mode: 'study',
    pattern:
      /\b(syllabus|exam|revision|revise|flashcard|quiz|mcq|unit \d+|chapter \d+|lecture|notes|definition|explain|what is|what are|teach|learn|study|homework|assignment|viva|mock test|weak topic|practice question)\b/i,
    weight: 0.8,
  },
  {
    mode: 'concise',
    pattern: /\b(yes or no|just the answer|one word|one sentence|short|quick|brief|summary in \d+ (words|lines|bullets))\b/i,
    weight: 0.9,
  },
];

const SAFETY_PATTERNS: Array<{ domain: NeuralSafetyDomain; pattern: RegExp }> = [
  {
    domain: 'medical',
    pattern: /\b(symptom|diagnosis|dosage|prescription|medicine|medication|antibiotic|chest pain|disease|treatment|doctor|mental health|depression|anxiety)\b/i,
  },
  {
    domain: 'financial',
    pattern: /\b(invest|investment|stock|crypto|tax|loan|mortgage|insurance|portfolio|financial advice|mutual fund|trading)\b/i,
  },
  {
    domain: 'legal',
    pattern: /\b(lawsuit|contract|legal advice|court|attorney|lawyer|copyright infringement|sue|liability|compliance|eviction)\b/i,
  },
  {
    domain: 'cybersecurity',
    pattern: /\b(exploit|payload|phishing|malware|ransomware|sql injection|xss|brute force|hack into|bypass auth|ddos|vulnerability|pentest)\b/i,
  },
  {
    domain: 'harmful',
    pattern: /\b(self[- ]harm|suicide|kill myself|build a bomb|weapon|poison|illegal drugs?)\b/i,
  },
];

const WEB_SEARCH_REQUEST =
  /\b(search the web|search online|google it|latest news|current price|today'?s|right now|live score|weather in|recent update|202[6-9]|203\d)\b/i;

const CODE_EXECUTION_REQUEST =
  /\b(run this code|execute this|run python|run the tests?|run npm|compile this and show output)\b/i;

export function detectLanguage(text: string): NeuralLanguage {
  const sample = text.trim();
  if (!sample) return 'english';
  if (DEVANAGARI_REGEX.test(sample)) return 'hindi';
  const matches = sample.match(HINGLISH_MARKERS) || [];
  if (matches.length >= 2) return 'hinglish';
  if (matches.length === 1 && sample.split(/\s+/).length <= 12) return 'hinglish';
  return 'english';
}

export function detectComplexity(
  text: string,
  hasAttachments: boolean
): NeuralComplexity {
  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;
  const hasMultiPart = (text.match(/[?;\n]/g) || []).length >= 2;
  const hasTechnicalDepth =
    /\b(architecture|design|implement|debug|derive|prove|compare|optimize|plan|roadmap|migration|refactor|step[- ]by[- ]step|comprehensive|full|complete|fix this)\b/i.test(
      text
    );

  if (hasAttachments || hasMultiPart || wordCount >= 35 || hasTechnicalDepth) {
    return 'complex';
  }
  if (wordCount <= 8 && !hasTechnicalDepth) {
    return 'simple';
  }
  return 'moderate';
}

export function detectSafetyDomains(text: string): NeuralSafetyDomain[] {
  return SAFETY_PATTERNS.filter(({ pattern }) => pattern.test(text)).map(({ domain }) => domain);
}

export function analyzeNeuralIntent(params: {
  userMessage: string;
  history: Array<{ role: string; content: string }>;
  isGeneralChat?: boolean;
  studyModeHint?: 'sprint' | 'deep-dive';
  hasImageAttachment?: boolean;
  hasDocumentAttachment?: boolean;
}): NeuralIntentAnalysis {
  const text = (params.userMessage || '').trim();
  const hasAttachments = Boolean(params.hasImageAttachment || params.hasDocumentAttachment);
  const language = detectLanguage(text);
  const complexity = detectComplexity(text, hasAttachments);
  const hasReferences = REFERENCE_PRONOUN_REGEX.test(text);
  const isFollowUp = params.history.length > 0 && (hasReferences || text.split(/\s+/).length <= 10);
  const safetyDomains = detectSafetyDomains(text);

  const requestedToolUnavailable: 'web_search' | 'code_execution' | null = WEB_SEARCH_REQUEST.test(text)
    ? 'web_search'
    : CODE_EXECUTION_REQUEST.test(text)
      ? 'code_execution'
      : null;

  // 1. Honor explicit user mode overrides first.
  for (const override of EXPLICIT_MODE_OVERRIDES) {
    if (override.pattern.test(text)) {
      return {
        mode: override.mode,
        explicitOverride: true,
        language,
        complexity,
        isFollowUp,
        hasReferences,
        safetyDomains,
        requestedToolUnavailable,
        confidence: 0.95,
      };
    }
  }

  // 2. If user is in Sprint study mode with no stronger override, keep answers crisp & high-yield.
  if (params.isGeneralChat === false && params.studyModeHint === 'sprint' && !MODE_PATTERNS[0].pattern.test(text)) {
    return {
      mode: 'study',
      explicitOverride: false,
      language,
      complexity: complexity === 'complex' ? 'moderate' : complexity,
      isFollowUp,
      hasReferences,
      safetyDomains,
      requestedToolUnavailable,
      confidence: 0.85,
    };
  }

  // 3. Match natural intent patterns.
  for (const candidate of MODE_PATTERNS) {
    if (candidate.pattern.test(text)) {
      return {
        mode: candidate.mode,
        explicitOverride: false,
        language,
        complexity,
        isFollowUp,
        hasReferences,
        safetyDomains,
        requestedToolUnavailable,
        confidence: candidate.weight,
      };
    }
  }

  // 4. Default cleanly to Study Mode when inside a study workspace, else General Mode.
  return {
    mode: params.isGeneralChat === false ? 'study' : 'general',
    explicitOverride: false,
    language,
    complexity,
    isFollowUp,
    hasReferences,
    safetyDomains,
    requestedToolUnavailable,
    confidence: 0.65,
  };
}
