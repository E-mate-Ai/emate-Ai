'use client';
import { renderMarkdown } from './chatMarkdown';

import NextImage from 'next/image';

import { useState, useEffect, useRef, useMemo, memo } from 'react';
import StudyFileButton from '@/components/StudyFileButton';
import {
  Copy,
  Check,
  RotateCcw,
  BookMarked,
  Sparkles,
  Loader2,
  ChevronRight,
  Plus,
} from 'lucide-react';
import LatticeLoader from '@/components/ui/LatticeLoader';
import StepProgress from '@/components/ui/StepProgress';
import type { ChatMessage } from './AITopperChatScreen';
import { appendToNotebook } from '@/lib/notebook';
import { toast } from 'sonner';
import dynamic from 'next/dynamic';
import type { MCQSubmission } from '@/lib/agents/types';
import type { MCQQuiz } from '@/lib/agents/types';
import InlineMCQQuiz from './InlineMCQQuiz';
import InlineFlashcards from './InlineFlashcards';

const GeneratedImageCard = dynamic(() => import('@/components/GeneratedImageCard'), {
  ssr: false,
});

const StudyAnalyzerReport = dynamic(() => import('@/components/StudyAnalyzerReport'), {
  ssr: false,
});

const CodeManifestCard = dynamic(() => import('@/components/multimodal/CodeManifestCard'), {
  ssr: false,
});

const StructuredDataCard = dynamic(() => import('@/components/multimodal/StructuredDataCard'), {
  ssr: false,
});

const DocumentArtifactCard = dynamic(() => import('@/components/multimodal/DocumentArtifactCard'), {
  ssr: false,
});

const DocumentGenerationCard = dynamic(
  () => import('@/components/multimodal/DocumentGenerationCard'),
  {
    ssr: false,
  }
);

const StatusFallbackBanner = dynamic(() => import('@/components/multimodal/StatusFallbackBanner'), {
  ssr: false,
});

// ─── Process step definitions ────────────────────────────────────────────────
const PROCESS_STEPS = [
  'Loaded subject notebook settings',
  'Injected personal context summary',
  'Sent request to model',
  'Streaming response…',
  'Thought process finished',
] as const;

interface ChatMessageBubbleProps {
  message: ChatMessage;
  theme?: 'light' | 'dark';
  /** When provided, shows an active Regenerate button that calls this handler */
  onRegenerate?: () => void;
  /**
   * -1  = no process tracking (general chat or old message)
   *  1  = step 1 done
   *  …
   *  5  = all steps done (stream complete)
   */
  processStep?: number;
  /** Called when the user clicks a generated-image "Regenerate". (imageId, prompt) */
  onRegenerateImage?: (
    messageId: string,
    imageId: string,
    prompt: string,
    promptIsEnhanced?: boolean
  ) => void;
  /** Called when user clicks "Reinforce Weak Concepts" in an analyzer report. */
  onReinforce?: (weakTopics: string[], submissionData?: MCQSubmission, quiz?: MCQQuiz) => void;
  /** Called when a student submits an inline quiz in the conversation. */
  onVerify?: (text: string) => void;
  onQuizSubmit?: (submission: MCQSubmission) => void;
  /** Called when a user chooses a presentation's audience and depth. */
  onPresentationChoice?: (
    messageId: string,
    prompt: string,
    choice: 'college' | 'overview' | 'technical'
  ) => void;
  /** Opens a generated file in the Files sidebar. */
  onOpenArtifact?: (artifactId: string) => void;
  /** True when this message is actively streaming tokens from the LLM */
  isStreaming?: boolean;
}

// ─── Collapsible details/summary component ───────────────────────────────────

interface ProcessAccordionProps {
  processStep: number; // 1–5, or -1 for none
  theme: 'light' | 'dark';
}

function ProcessAccordion({ processStep, theme }: ProcessAccordionProps) {
  const isDone = processStep >= 5;
  const isActive = processStep >= 1 && processStep < 5;

  // Start expanded when active; auto-collapse once streaming starts (step 4)
  const [isExpanded, setIsExpanded] = useState(true);
  const [bodyHeight, setBodyHeight] = useState<number | undefined>(undefined);
  const bodyRef = useRef<HTMLDivElement>(null);

  // Measure real body height whenever steps change
  useEffect(() => {
    if (bodyRef.current) {
      setBodyHeight(bodyRef.current.scrollHeight);
    }
  }, [processStep]);

  // Auto-collapse 1.5 s after streaming kicks in (step 4)
  useEffect(() => {
    if (processStep === 4) {
      const t = setTimeout(() => setIsExpanded(false), 1500);
      return () => clearTimeout(t);
    }
  }, [processStep]);

  const isDark = theme === 'dark';

  return (
    <div className="my-1">
      {/* Accordion header */}
      <button
        onClick={() => setIsExpanded((v) => !v)}
        className="flex items-center gap-2 text-xs font-medium transition-colors py-1 focus:outline-none"
        style={{ color: isDark ? '#71717a' : '#71717a' }}
      >
        {/* Dot: pulses while active, solid once done */}
        <span className="relative flex items-center justify-center w-2 h-2">
          <span
            className={`absolute inset-0 rounded-full ${isActive ? 'animate-ping opacity-60' : ''}`}
            style={{
              background: isDone ? '#1f51ff' : isActive ? '#1f51ff' : '#71717a',
            }}
          />
          <span
            className="relative rounded-full w-1.5 h-1.5"
            style={{
              background: isDone ? '#1f51ff' : isActive ? '#1f51ff' : '#71717a',
            }}
          />
        </span>

        <span
          style={{
            color: isDone
              ? isDark
                ? '#8aa2ff'
                : '#1f51ff'
              : isActive
                ? isDark
                  ? '#a1a1aa'
                  : '#71717a'
                : isDark
                  ? '#52525b'
                  : '#a1a1aa',
          }}
        >
          {isDone ? 'Thought process finished' : isActive ? 'Thinking…' : 'Processing…'}
        </span>

        {/* Chevron */}
        <svg
          width="11"
          height="11"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="transform transition-transform duration-200"
          style={{ transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {/* Accordion body — smooth height transition */}
      <div
        className="overflow-hidden transition-all duration-300 ease-in-out"
        style={{
          maxHeight: isExpanded ? (bodyHeight ?? 500) + 'px' : '0px',
          opacity: isExpanded ? 1 : 0,
        }}
      >
        <div
          ref={bodyRef}
          className="mt-1.5 pl-3 space-y-1.5 pb-1"
          style={{
            borderLeft: `2px solid ${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'}`,
          }}
        >
          {PROCESS_STEPS.map((label, idx) => {
            const stepNum = idx + 1; // 1–5
            const isStepDone = processStep >= stepNum;
            const isStepActive = processStep === stepNum - 1 && stepNum <= 4;

            return (
              <div
                key={label}
                className="flex items-center gap-2 transition-all duration-300"
                style={{
                  opacity: processStep >= stepNum - 1 ? 1 : 0.3,
                  transform: processStep >= stepNum - 1 ? 'translateX(0)' : 'translateX(-4px)',
                }}
              >
                {/* Icon: spinner if in-progress, check if done */}
                <span className="w-3.5 h-3.5 flex items-center justify-center shrink-0">
                  {isStepDone ? (
                    <Check
                      size={11}
                      className="transition-transform duration-300 scale-100"
                      style={{ color: '#10b981' }}
                    />
                  ) : isStepActive ? (
                    <Loader2
                      size={11}
                      className="animate-spin"
                      style={{ color: isDark ? '#71717a' : '#a1a1aa' }}
                    />
                  ) : (
                    <span
                      className="w-1 h-1 rounded-full"
                      style={{ background: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.1)' }}
                    />
                  )}
                </span>
                <span
                  className="text-[11px] font-mono transition-colors duration-300"
                  style={{
                    color: isStepDone
                      ? isDark
                        ? '#52525b'
                        : '#a1a1aa'
                      : isStepActive
                        ? isDark
                          ? '#a1a1aa'
                          : '#71717a'
                        : isDark
                          ? '#3f3f46'
                          : '#d4d4d8',
                  }}
                >
                  {label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── File-type styling helpers ────────────────────────────────────────────────

function getFileTypeStyle(
  ext: string,
  mimeType?: string
): { bg: string; iconColor: string; label: string } {
  if (ext === 'pdf' || mimeType === 'application/pdf')
    return { bg: '#fee2e2', iconColor: '#dc2626', label: 'PDF' };
  if (['doc', 'docx'].includes(ext)) return { bg: '#dbeafe', iconColor: '#2563eb', label: 'DOC' };
  if (['xls', 'xlsx'].includes(ext)) return { bg: '#dcfce7', iconColor: '#16a34a', label: 'XLS' };
  if (['ppt', 'pptx'].includes(ext)) return { bg: '#ffedd5', iconColor: '#ea580c', label: 'PPT' };
  if (['txt', 'md'].includes(ext)) return { bg: '#f3f4f6', iconColor: '#6b7280', label: 'TXT' };
  if (['csv'].includes(ext)) return { bg: '#dcfce7', iconColor: '#15803d', label: 'CSV' };
  if (['json'].includes(ext)) return { bg: '#fef3c7', iconColor: '#d97706', label: 'JSON' };
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext))
    return { bg: '#ede9fe', iconColor: '#7c3aed', label: 'ZIP' };
  if (['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext))
    return { bg: '#fce7f3', iconColor: '#db2777', label: 'VID' };
  if (['mp3', 'wav', 'ogg', 'flac'].includes(ext))
    return { bg: '#ede9fe', iconColor: '#7c3aed', label: 'AUD' };
  if (['py'].includes(ext)) return { bg: '#fef9c3', iconColor: '#ca8a04', label: 'PY' };
  if (['js', 'ts', 'jsx', 'tsx'].includes(ext))
    return { bg: '#fef9c3', iconColor: '#ca8a04', label: 'JS' };
  if (['html', 'htm'].includes(ext)) return { bg: '#ffedd5', iconColor: '#ea580c', label: 'HTML' };
  if (['css', 'scss'].includes(ext)) return { bg: '#dbeafe', iconColor: '#3b82f6', label: 'CSS' };
  return { bg: '#f1f5f9', iconColor: '#64748b', label: ext.toUpperCase().slice(0, 4) || 'FILE' };
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ─── Main export ──────────────────────────────────────────────────────────────

// ─── Grounded Citations List ─────────────────────────────────────────────────

function GroundedCitationsList({
  citations,
  theme = 'dark',
}: {
  citations: import('@/lib/prompts').Citation[];
  theme?: 'light' | 'dark';
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const isDark = theme === 'dark';

  if (!citations || citations.length === 0) return null;

  return (
    <div
      className="mt-3 pt-2 rounded-xl transition-all"
      style={{
        borderTop: isDark ? '1px solid rgba(255,255,255,0.08)' : '1px solid rgba(0,0,0,0.08)',
      }}
    >
      <button
        type="button"
        onClick={() => setIsExpanded((v) => !v)}
        className="flex items-center gap-1.5 text-xs font-semibold hover:opacity-80 transition-opacity focus:outline-none cursor-pointer"
        style={{ color: isDark ? '#a1a1aa' : '#52525b' }}
      >
        <span className="text-[11px]">📎</span>
        <span>
          Grounded in {citations.length} source{citations.length > 1 ? 's' : ''}
        </span>
        <ChevronRight
          size={12}
          className="transition-transform duration-200"
          style={{ transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)' }}
        />
      </button>

      {isExpanded && (
        <div className="mt-2 space-y-1.5 animate-in fade-in duration-150">
          {citations.map((c, idx) => (
            <div
              key={idx}
              className="p-2.5 rounded-xl text-xs flex flex-col gap-1"
              style={{
                background: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
                border: isDark ? '1px solid rgba(255,255,255,0.06)' : '1px solid rgba(0,0,0,0.05)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="font-semibold truncate text-xs"
                  style={{ color: isDark ? '#e4e4e7' : '#18181b' }}
                >
                  {c.sourceFileName}
                </span>
                {c.page && (
                  <span
                    className="px-1.5 py-0.5 text-[10px] font-mono rounded shrink-0 font-medium"
                    style={{
                      background: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
                      color: isDark ? '#a1a1aa' : '#71717a',
                    }}
                  >
                    Page {c.page}
                  </span>
                )}
              </div>
              {c.previewText && (
                <p
                  className="text-[11px] leading-relaxed line-clamp-2 italic"
                  style={{ color: isDark ? '#a1a1aa' : '#71717a' }}
                >
                  &quot;{c.previewText}&quot;
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ChatMessageBubble({
  message,
  theme = 'dark',
  onRegenerate,
  processStep = -1,
  onRegenerateImage,
  onReinforce,
  onVerify,
  onQuizSubmit,
  onPresentationChoice,
  onOpenArtifact,
  isStreaming = false,
}: ChatMessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const isUser = message.role === 'user';
  const isDark = theme === 'dark';

  const contentText = typeof message.content === 'string' ? message.content : '';
  const renderedMarkdown = useMemo(
    () => (contentText ? renderMarkdown(contentText, theme) : null),
    [contentText, theme]
  );

  const handleCopy = () => {
    navigator.clipboard.writeText(contentText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleSaveToNotebook = () => {
    const activeSubj = typeof window !== 'undefined' ? localStorage.getItem('nk-subject') : null;
    const subj = message.subject || activeSubj || '';
    appendToNotebook(
      subj,
      `Key concept: ${contentText.slice(0, 300)}${contentText.length > 300 ? '...' : ''}`,
      'ai'
    );
    setSaved(true);
    toast.success(`Saved to ${subj} Notebook!`);
    setTimeout(() => setSaved(false), 2000);
  };

  if (isUser) {
    const userAttachments = message.attachments || [];
    const hasUserAttachments = userAttachments.length > 0;

    return (
      <div className="flex flex-col items-end w-full fade-in-up my-1">
        {hasUserAttachments && (
          <div className="mb-2 flex max-w-[85%] flex-wrap justify-end gap-2">
            {userAttachments.map((attachment, index) => {
              const isImage =
                attachment.kind === 'image' || attachment.mimeType?.startsWith('image/');
              const dataUrl = typeof attachment.data === 'string' ? attachment.data : '';
              // Accept both blob: URLs (in-session) and data: URLs (base64, persistent)
              const imageSrc = isImage && dataUrl.trim() ? dataUrl : undefined;

              if (isImage) {
                return imageSrc ? (
                  // Image with actual data — show thumbnail with lightbox on click
                  <button
                    key={`${attachment.fileName ?? 'attachment'}-${index}`}
                    type="button"
                    onClick={() => {
                      const win = window.open('', '_blank');
                      if (win) {
                        win.document.write(
                          `<html><body style="margin:0;background:#000;display:flex;align-items:center;justify-content:center;min-height:100vh"><img src="${imageSrc}" style="max-width:100%;max-height:100vh;object-fit:contain" /></body></html>`
                        );
                      }
                    }}
                    className="relative group overflow-hidden rounded-xl border border-zinc-200/80 shadow-sm cursor-zoom-in"
                    title={attachment.fileName || 'View image'}
                  >
                    <NextImage
                      unoptimized
                      width={64}
                      height={64}
                      src={imageSrc}
                      alt={attachment.fileName || 'Attached image'}
                      className="h-24 w-24 object-cover"
                    />
                    <span className="absolute inset-0 bg-black/0 group-hover:bg-black/15 transition-colors duration-200 flex items-end justify-start p-1">
                      {attachment.fileName && (
                        <span className="opacity-0 group-hover:opacity-100 transition-opacity text-[9px] text-white font-medium bg-black/50 rounded px-1 py-0.5 truncate max-w-full">
                          {attachment.fileName}
                        </span>
                      )}
                    </span>
                  </button>
                ) : (
                  // Image attachment but data stripped (after reload) — show placeholder pill
                  <div
                    key={`${attachment.fileName ?? 'attachment'}-${index}`}
                    className="flex items-center gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50 px-2.5 py-2 text-[11px] text-zinc-500 shadow-sm"
                    title={attachment.fileName || 'Image attachment'}
                  >
                    <span className="text-base leading-none">🖼</span>
                    <span className="truncate max-w-[120px]">{attachment.fileName || 'Image'}</span>
                  </div>
                );
              }

              // Non-image file — show a styled chip with type-coloured icon
              const ext = (
                attachment.fileName?.split('.').pop() ||
                attachment.mimeType?.split('/').pop() ||
                'file'
              ).toLowerCase();
              const { bg, iconColor, label } = getFileTypeStyle(ext, attachment.mimeType);
              const sizeLabel = attachment.size ? formatFileSize(attachment.size) : '';

              return (
                <button
                  key={`${attachment.fileName ?? 'attachment'}-${index}`}
                  type="button"
                  onClick={() => {
                    if (attachment.data && attachment.data.trim()) {
                      const downloadLink = document.createElement('a');
                      downloadLink.href = attachment.data;
                      downloadLink.download = attachment.fileName || 'download';
                      document.body.appendChild(downloadLink);
                      downloadLink.click();
                      document.body.removeChild(downloadLink);
                    } else if (attachment.text) {
                      const win = window.open('', '_blank');
                      if (win) {
                        win.document.write(
                          `<html><head><title>${attachment.fileName || 'File Preview'}</title></head><body style="margin:0;padding:24px;background:#0f172a;color:#f8fafc;font-family:monospace;font-size:13px;line-height:1.6;white-space:pre-wrap">${attachment.text.replace(/</g, '&lt;')}</body></html>`
                        );
                      }
                    } else {
                      toast.info(`Attached file: ${attachment.fileName || 'File'}`);
                    }
                  }}
                  className="flex max-w-[210px] items-center gap-2 rounded-xl border border-zinc-200/80 bg-white/90 dark:bg-zinc-800/90 dark:border-zinc-700/60 px-2.5 py-2 text-left text-[11px] text-zinc-700 dark:text-zinc-200 shadow-sm hover:scale-[1.02] active:scale-[0.98] transition-transform cursor-pointer"
                  title={
                    attachment.text
                      ? 'Click to preview text content'
                      : attachment.data
                        ? 'Click to download file'
                        : attachment.fileName || 'Attached file'
                  }
                >
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold tracking-tight uppercase"
                    style={{ background: bg, color: iconColor }}
                  >
                    {label}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">
                      {attachment.fileName || 'Attached file'}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-zinc-400 dark:text-zinc-500">
                      {sizeLabel && <span>{sizeLabel}</span>}
                      {attachment.text && <span>· View</span>}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
        {contentText && (
          <div className="bg-[#cbe2ff] dark:bg-[#1e3a8a]/70 text-[#1a1a1a] dark:text-[#f0f0f0] px-4 sm:px-5 py-2 sm:py-2.5 rounded-[20px] max-w-[85%] sm:max-w-[75%] inline-block text-xs sm:text-sm font-normal shadow-2xs whitespace-pre-wrap break-words leading-relaxed text-left">
            {contentText}
          </div>
        )}
      </div>
    );
  }

  const showProcessAccordion = !message.quiz && !message.isGeneralChat && processStep >= 1;
  const isGeneratingImage = Boolean(
    message.images?.some((img) => img.status === 'generating' || img.status === 'enhancing')
  );
  const showThinkingOnly =
    isStreaming &&
    !contentText &&
    !message.images?.length &&
    !message.generatedDoc &&
    !message.quiz &&
    !message.flashcardDeck;
  const hasBubbleBody = Boolean(
    contentText ||
    message.images?.length ||
    message.generatedDoc ||
    message.quiz ||
    message.flashcardDeck ||
    message.blocks?.length ||
    message.presentationRequest ||
    message.analyzerReport ||
    showProcessAccordion
  );

  return (
    <div className="w-full fade-in-up group transition-colors flex flex-col items-start gap-1.5 my-1">
      {isGeneratingImage && isStreaming && (
        <StepProgress
          steps={[
            ...(message.images?.some((img) => img.status === 'enhancing')
              ? ['Analysing visual prompt']
              : []),
            'Crafting composition',
            'Rendering image with Flux',
            'Applying finishing touches',
          ]}
          active
          duration={1600}
        />
      )}
      {/* Standalone Thinking indicator — never merged inside the response bubble */}
      {showThinkingOnly && (
        <div className="px-1 py-1.5">
          <LatticeLoader
            status="working"
            label="Thinking"
            pattern="orbit"
            grid={3}
            shape="round"
            color="#3b82f6"
            doneColor="#22c55e"
            errorColor="#ef4444"
            cellSize={5.5}
            gap={2}
            fontSize={13}
            step={90}
            idleOpacity={0.15}
            showTimer={false}
          />
        </div>
      )}
      {/* Assistant Message Container Card */}
      {hasBubbleBody && (
        <div
          className={
            message.quiz || message.flashcardDeck
              ? 'w-full max-w-none rounded-none bg-transparent p-0 text-[#f0f0f0] shadow-none'
              : message.images?.length
                ? 'w-[min(472px,100%)] max-w-full px-3 py-3 rounded-[22px] bg-[#e5e5e5] dark:bg-zinc-800/80 text-[#1a1a1a] dark:text-[#f0f0f0] shadow-2xs'
                : 'w-full max-w-[740px] px-5 py-4 sm:px-7 sm:py-5 rounded-[22px] bg-[#ececec] dark:bg-zinc-800/85 text-[#1a1a1a] dark:text-[#f0f0f0] shadow-2xs space-y-2.5'
          }
        >
          {/* Animated process accordion — only for study mode with active tracking */}
          {showProcessAccordion && <ProcessAccordion processStep={processStep} theme={theme} />}

          {/* Message content */}
          {!message.images?.length && contentText && (
            <div
              className={`max-w-none text-[13px] sm:text-sm leading-[1.7] font-normal space-y-1.5${isStreaming ? ' stream-block-enter' : ''}`}
              style={{ color: isDark ? '#e4e4e7' : '#18181b' }}
            >
              {renderedMarkdown}
              {isStreaming && <span className="stream-cursor" aria-label="streaming" />}
            </div>
          )}

          {message.presentationRequest && onPresentationChoice && (
            <div
              className="mt-4 w-full space-y-2.5"
              aria-label="Choose presentation audience and depth"
            >
              {(
                [
                  ['college', 'For a college class'],
                  ['overview', 'Just a general overview'],
                  ['technical', 'A technical deep dive'],
                ] as const
              ).map(([choice, label]) => {
                const selected = message.presentationRequest?.selected === choice;
                const hasSelection = Boolean(message.presentationRequest?.selected);
                return (
                  <button
                    key={choice}
                    type="button"
                    aria-pressed={selected}
                    disabled={hasSelection}
                    onClick={() =>
                      onPresentationChoice(message.id, message.presentationRequest!.prompt, choice)
                    }
                    className={`flex min-h-[58px] w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm sm:text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-default ${
                      selected
                        ? 'border-white bg-white/5 text-zinc-100'
                        : hasSelection
                          ? 'border-dashed border-white/5 text-zinc-600 dark:text-zinc-600'
                          : isDark
                            ? 'border-dashed border-white/10 text-zinc-400 hover:border-white/30 hover:text-zinc-200'
                            : 'border-dashed border-zinc-300 text-zinc-500 hover:border-zinc-400 hover:text-zinc-800'
                    }`}
                  >
                    <span>{label}</span>
                    {selected && <Check size={17} className="shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* Transparent Fallback Notice */}
          {message.fallbackNotice && <StatusFallbackBanner message={message.fallbackNotice} />}

          {/* Multimodal Output Blocks */}
          {message.blocks && message.blocks.length > 0 && (
            <div className="space-y-3 w-full">
              {message.blocks.map((block) => {
                if (block.type === 'status' && block.state === 'fallback') {
                  return (
                    <StatusFallbackBanner
                      key={block.id}
                      message={block.message}
                      selectedModel={block.selectedModel}
                      fallbackFromModel={block.fallbackFromModel}
                    />
                  );
                }
                if (block.type === 'code' && block.files && block.files.length > 0) {
                  return <CodeManifestCard key={block.id} files={block.files} theme={theme} />;
                }
                if (block.type === 'structured_data') {
                  return (
                    <StructuredDataCard
                      key={block.id}
                      format={block.format}
                      data={block.data}
                      schemaTitle={block.schemaTitle}
                      theme={theme}
                    />
                  );
                }
                if (block.type === 'file') {
                  return (
                    <DocumentArtifactCard
                      key={block.id}
                      title={block.filename}
                      content={block.summary || ''}
                      format={block.format === 'txt' ? 'txt' : 'markdown'}
                    />
                  );
                }
                return null;
              })}
            </div>
          )}

          {message.studyNotice && <p className="my-2 text-sm opacity-80">{message.studyNotice}</p>}
          {!!message.studyFiles?.length && (
            <div className="my-3 flex flex-wrap gap-2">
              {message.studyFiles.map((file) => (
                <StudyFileButton key={file.id} file={file} />
              ))}
            </div>
          )}
          {message.quiz && onQuizSubmit && (
            <InlineMCQQuiz
              quiz={message.quiz}
              theme={theme}
              initialSubmission={message.quizSubmission}
              onSubmit={onQuizSubmit}
            />
          )}

          {message.flashcardDeck && <InlineFlashcards deck={message.flashcardDeck} theme={theme} />}

          {/* Grounded Citations List if attached to message */}
          {message.citations && message.citations.length > 0 && (
            <GroundedCitationsList citations={message.citations} theme={theme} />
          )}

          {/* Connect your apps Action Card block */}
          {(contentText.toLowerCase().includes('gmail') ||
            contentText.toLowerCase().includes('inbox') ||
            contentText.toLowerCase().includes('calendar')) && (
            <div className="mt-3 p-4 rounded-[22px] bg-[#dedede] dark:bg-zinc-800/90 max-w-xs space-y-3 border border-transparent">
              <h5 className="text-xs font-bold text-zinc-900 dark:text-white">Connect your apps</h5>
              <div className="space-y-2">
                {/* Gmail Row */}
                <div
                  onClick={() => toast.success('Connecting Gmail...')}
                  className="flex items-center gap-3 p-1.5 rounded-xl hover:bg-white/50 dark:hover:bg-zinc-700/50 cursor-pointer transition-colors"
                >
                  <div className="w-8 h-8 rounded-xl bg-white dark:bg-zinc-700 flex items-center justify-center shrink-0 border border-zinc-200/50 dark:border-zinc-600 shadow-2xs">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                      <path
                        d="M20 4H4C2.9 4 2 4.9 2 6V18C2 19.1 2.9 20 4 20H20C21.1 20 22 19.1 22 18V6C22 4.9 21.1 4 20 4Z"
                        fill="#EA4335"
                      />
                      <path d="M20 6L12 11L4 6V18H20V6Z" fill="#34A853" />
                      <path d="M4 6L12 11L20 6" stroke="#4285F4" strokeWidth="2" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <h6 className="text-xs font-semibold text-zinc-900 dark:text-white leading-tight">
                      Gmail
                    </h6>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate leading-tight mt-0.5">
                      Manage your inbox and draft replies
                    </p>
                  </div>
                </div>

                {/* Google Calendar Row */}
                <div
                  onClick={() => toast.success('Connecting Google Calendar...')}
                  className="flex items-center gap-3 p-1.5 rounded-xl hover:bg-white/50 dark:hover:bg-zinc-700/50 cursor-pointer transition-colors"
                >
                  <div className="w-8 h-8 rounded-xl bg-[#4285F4] text-white flex items-center justify-center shrink-0 font-bold text-xs shadow-2xs">
                    31
                  </div>
                  <div className="min-w-0">
                    <h6 className="text-xs font-semibold text-zinc-900 dark:text-white leading-tight">
                      Google Calendar
                    </h6>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate leading-tight mt-0.5">
                      Add and manage calendar events
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Interactive OpenRouter CTA button for error messages */}
          {contentText.toLowerCase().includes('openrouter') && (
            <div className="mt-3 flex items-center gap-2">
              {contentText.toLowerCase().includes('credit') ||
              contentText.toLowerCase().includes('balance') ||
              contentText.toLowerCase().includes('free model') ? (
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('nk-select-free-model'))}
                  className="px-5 py-2.5 rounded-full bg-[#0060df] hover:bg-[#0052cc] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-all cursor-pointer shadow-xs active:scale-95"
                >
                  <Sparkles size={16} />
                  <span>Switch to Free Model</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new Event('nk-open-openrouter-modal'))}
                  className="px-5 py-2.5 rounded-full bg-[#0060df] hover:bg-[#0052cc] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-all cursor-pointer shadow-xs active:scale-95"
                >
                  <Plus size={16} />
                  <span>Connect OpenRouter Account</span>
                </button>
              )}
            </div>
          )}

          {/* Generated image cards */}
          {message.images && message.images.length > 0 && (
            <div className="mt-2">
              {message.images.map((img) => (
                <GeneratedImageCard
                  key={img.id}
                  image={img}
                  theme={theme}
                  onRegenerate={
                    onRegenerateImage
                      ? (imageId, prompt, promptIsEnhanced) =>
                          onRegenerateImage(message.id, imageId, prompt, promptIsEnhanced)
                      : undefined
                  }
                />
              ))}
            </div>
          )}

          {/* Generated document artifact */}
          {message.generatedDoc && message.generatedDoc.status === 'generating' && isStreaming && (
            <StepProgress
              steps={
                message.generatedDoc.format === 'pptx'
                  ? [
                      'Researching topic',
                      'Structuring slides',
                      'Writing content',
                      'Designing layout',
                      'Building presentation',
                    ]
                  : [
                      'Researching topic',
                      'Drafting document',
                      'Formatting sections',
                      'Finalising document',
                    ]
              }
              active={true}
              duration={1600}
            />
          )}
          {message.generatedDoc && (
            <DocumentGenerationCard
              doc={message.generatedDoc}
              theme={theme}
              onOpenArtifact={onOpenArtifact}
            />
          )}

          {/* Study Analyzer Report */}
          {message.analyzerReport && onReinforce && !message.quiz && (
            <StudyAnalyzerReport
              report={message.analyzerReport}
              onReinforce={(topics, submission) => onReinforce(topics, submission, message.quiz)}
            />
          )}
        </div>
      )}

      {/* Actions */}
      {!message.quiz && (
        <div className="flex items-center gap-2 mt-1 opacity-0 group-hover:opacity-100 transition-opacity duration-150 pl-2">
          <button
            onClick={handleCopy}
            title="Copy response"
            className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-zinc-600 dark:text-zinc-300 cursor-pointer"
          >
            {copied ? <Check size={12} /> : <Copy size={12} />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          {onVerify && contentText && !isStreaming && (
            <button
              type="button"
              className="rounded-full px-3 py-1 text-xs font-medium hover:bg-zinc-500/10"
              onClick={() => onVerify(contentText)}
            >
              Verify answer
            </button>
          )}
          {!message.isGeneralChat && (
            <button
              onClick={handleSaveToNotebook}
              title="Save to Subject Notebook"
              className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-zinc-600 dark:text-zinc-300 cursor-pointer"
            >
              {saved ? <Check size={12} className="text-emerald-500" /> : <BookMarked size={12} />}
              <span className={saved ? 'text-emerald-500 font-medium' : ''}>
                {saved ? 'Saved to Notebook' : 'Save to Notebook'}
              </span>
            </button>
          )}
          <button
            title="Regenerate"
            onClick={onRegenerate}
            disabled={!onRegenerate}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-zinc-600 dark:text-zinc-300 ${
              onRegenerate ? 'cursor-pointer' : 'opacity-40 cursor-not-allowed'
            }`}
          >
            <RotateCcw size={12} />
            <span>Regenerate</span>
          </button>
        </div>
      )}
    </div>
  );
}

export default memo(ChatMessageBubble, (prev, next) => {
  return (
    prev.message === next.message &&
    prev.theme === next.theme &&
    prev.isStreaming === next.isStreaming &&
    prev.processStep === next.processStep
  );
});

// ─── Static fallback accordion (for messages loaded from history) ─────────────
