// ─────────────────────────────────────────────────────────────────────────────
// e-Mate AI — Neural Brain System Types
// Independent of any specific model provider or transport layer.
// ─────────────────────────────────────────────────────────────────────────────

export type NeuralResponseMode =
  | 'general'
  | 'reasoning'
  | 'study'
  | 'coding'
  | 'creative'
  | 'research'
  | 'professional'
  | 'concise';

export type NeuralLanguage = 'english' | 'hindi' | 'hinglish';

export type NeuralComplexity = 'simple' | 'moderate' | 'complex';

export type NeuralSafetyDomain =
  | 'medical'
  | 'financial'
  | 'legal'
  | 'cybersecurity'
  | 'harmful';

export type NeuralToolCapability =
  | 'image_understanding'
  | 'document_analysis'
  | 'knowledge_retrieval'
  | 'notebook_context'
  | 'study_plan'
  | 'memory';

export interface NeuralIntentAnalysis {
  mode: NeuralResponseMode;
  explicitOverride: boolean;
  language: NeuralLanguage;
  complexity: NeuralComplexity;
  isFollowUp: boolean;
  hasReferences: boolean;
  safetyDomains: NeuralSafetyDomain[];
  requestedToolUnavailable: 'web_search' | 'code_execution' | null;
  confidence: number;
}

export interface NeuralBrainInput {
  userMessage: string;
  history: Array<{ role: string; content: string }>;
  isGeneralChat?: boolean;
  studyModeHint?: 'sprint' | 'deep-dive';
  hasImageAttachment?: boolean;
  hasDocumentAttachment?: boolean;
  hasRetrievedChunks?: boolean;
  hasNotebookContext?: boolean;
  hasStudyPlanContext?: boolean;
  hasUserMemory?: boolean;
  activeSkillName?: string | null;
}

export interface NeuralBrainOutput {
  analysis: NeuralIntentAnalysis;
  activeCapabilities: NeuralToolCapability[];
  /** Compact, composable directive injected into the system prompt. */
  directive: string;
}
