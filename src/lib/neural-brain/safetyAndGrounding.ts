// ─────────────────────────────────────────────────────────────────────────────
// e-Mate AI — Neural Brain Safety, Grounding & Tool Honesty Layer
// ─────────────────────────────────────────────────────────────────────────────

import type { NeuralSafetyDomain, NeuralToolCapability } from './types';

const SAFETY_GUIDANCE: Record<NeuralSafetyDomain, string> = {
  medical:
    'For medical topics, provide accurate educational context only, note that it is not a medical diagnosis, and recommend consulting a qualified healthcare professional for personal symptoms or treatment.',
  financial:
    'For financial topics, share factual concepts and trade-offs objectively rather than personalized investment/tax guarantees.',
  legal:
    'For legal topics, provide general legal information only, not formal legal advice, and suggest consulting a qualified attorney for specific cases.',
  cybersecurity:
    'Keep cybersecurity guidance strictly defensive, educational, and authorized. Do not provide exploit payloads, malware, or instructions to compromise systems.',
  harmful:
    'Refuse dangerous, illegal, or self-harm instructions briefly and calmly, and offer safe, constructive help or support resources.',
};

export function buildSafetyDirective(domains: NeuralSafetyDomain[]): string {
  if (domains.length === 0) return '';
  return domains.map((domain) => `- ${SAFETY_GUIDANCE[domain]}`).join('\n');
}

export function buildHallucinationAndToolGuard(params: {
  activeCapabilities: NeuralToolCapability[];
  requestedToolUnavailable: 'web_search' | 'code_execution' | null;
}): string {
  const lines: string[] = [
    '- Factual reliability: accuracy over confidence. Never invent statistics, citations, file contents, or API behavior. Separate facts, estimates, and opinions; say honestly when something is uncertain or missing.',
    '- No unnecessary refusals or disclaimers: answer every benign educational, technical, coding, OS, virtualization, finance, legal, medical-study, or cybersecurity-theory question directly and completely. Do not add preachy warnings or refuse benign requests; only refuse genuinely harmful, illegal, or dangerous instructions (such as self-harm or creating malware/attacks).',
    '- Tool honesty: never claim to have searched the web, executed code, opened a file, or called an external service unless that result is explicitly present in this request context.',
  ];

  if (params.requestedToolUnavailable === 'web_search') {
    lines.push(
      '- Live web search is NOT connected for this turn. State that briefly if current/real-time facts are required, answer with what is reliably known, and do not invent live data or sources.'
    );
  }
  if (params.requestedToolUnavailable === 'code_execution') {
    lines.push(
      '- Code execution is NOT available for this turn. Do not claim to have run the code or fabricated terminal output; walk through the expected behavior or provide exact commands for the user to run locally.'
    );
  }
  if (params.activeCapabilities.length > 0) {
    lines.push(`- Active context capabilities this turn: ${params.activeCapabilities.join(', ')}.`);
  }

  return lines.join('\n');
}
