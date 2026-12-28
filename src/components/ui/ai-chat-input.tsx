'use client';
import { toast } from 'sonner';
import {
  Attachment,
  MorphingText,
  ModelIcon,
  ArrowUpIcon,
  StopIcon,
  DynamicBarsIcon,
  AttachmentThumb,
  AttachmentGalleryModal,
} from './PromptVisuals';

import * as React from 'react';
import { useRef, useState, useEffect, useCallback } from 'react';
import { cn } from '@/lib/utils';
import {
  Mic,
  Paperclip,
  Folder,
  TerminalSquare,
  LayoutGrid,
  ChevronRight,
  ChevronDown,
  HelpCircle,
  Layers,
  BookOpen,
  Zap,
  UploadCloud,
  Check,
  Sparkles,
} from 'lucide-react';

// ----------------------------------------------------------------------
// Slash Commands
// ----------------------------------------------------------------------

interface VoiceRecognition {
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: (event: { results: SpeechRecognitionResultList; resultIndex: number }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
}
type VoiceWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
  SpeechRecognition?: new () => VoiceRecognition;
  webkitSpeechRecognition?: new () => VoiceRecognition;
};
interface SlashCommand {
  label: string;
  command: string;
  description: string;
  icon: React.ElementType;
}

const SLASH_COMMANDS: SlashCommand[] = [
  {
    label: 'Study agent',
    command: '/agent',
    description: 'Build quizzes, flashcards, plans and files together',
    icon: Sparkles,
  },
  {
    label: 'Verify answer',
    command: '/verify',
    description: 'Review a claim or the previous answer',
    icon: Check,
  },
  {
    label: 'Practice Quiz',
    command: '/mcq',
    description: 'Generate interactive multiple-choice questions',
    icon: HelpCircle,
  },
  {
    label: 'Concept Flashcards',
    command: '/flashcard',
    description: 'Create active recall revision flip cards',
    icon: Layers,
  },
  {
    label: 'High-Yield Summary',
    command: '/summary',
    description: 'Summarize syllabus concepts and lecture notes',
    icon: BookOpen,
  },
  {
    label: 'Sprint Mode',
    command: '/sprint',
    description: 'Rapid-fire exam cram and formula sprint',
    icon: Zap,
  },
];

// ----------------------------------------------------------------------
// Types
// ----------------------------------------------------------------------
export interface PromptInputProps {
  onSubmit?: (
    value: string,
    meta: { model: string; effort: string; attachments: File[]; enhanceImagePrompts: boolean }
  ) => void;
  placeholder?: string;
  className?: string;
  models?: string[];
  modelDetails?: Record<string, { id: string; name: string; logoUrl?: string }>;
  efforts?: string[];
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  /** Route drops outside the input through the active composer's attachment pipeline. */
  workspaceDropRef?: React.Ref<React.DragEventHandler<HTMLDivElement>>;
  maxAttachments?: number;
  /** Applied to the picker, clipboard, and both drop targets. */
  allowAttachments?: boolean | 'guest';
  /** When false, hides the model selector from the input UI. */
  modelSelectorEnabled?: boolean;
  /** Controlled model label so fallback and manual choices stay in sync. */
  selectedModel?: string;
  onModelChange?: (model: string) => void;
  /** When true, renders as a sleek, slim floating pill input bar */
  isSlim?: boolean;
  enhanceImagePrompts?: boolean;
}

export const PromptInput = React.forwardRef<HTMLDivElement, PromptInputProps>(
  (
    {
      onSubmit,
      placeholder = 'Ask e-Mate a question, paste notes, or type / for commands...',
      className,
      modelDetails,
      models = ['Gemini 2.0 Flash', 'Gemini 2.5 Flash', 'GPT-4o Mini', 'Claude 3.5 Sonnet'],
      efforts = ['Quick', 'Balanced', 'Deep'],
      defaultValue = '',
      value: controlledValue,
      onChange,
      workspaceDropRef,
      maxAttachments = 6,
      allowAttachments = true,
      modelSelectorEnabled = true,
      selectedModel: controlledModel,
      onModelChange,
      isSlim = false,
      enhanceImagePrompts = true,
    },
    ref
  ) => {
    const [localValue, setLocalValue] = useState(defaultValue);
    const [localSelectedModel, setLocalSelectedModel] = useState(controlledModel || models[0]);
    const selectedModel = controlledModel || localSelectedModel;
    const chooseModel = (model: string) => {
      setLocalSelectedModel(model);
      onModelChange?.(model);
    };

    useEffect(() => {
      if (!controlledModel && !models.includes(localSelectedModel)) {
        setLocalSelectedModel(models[0]);
      }
    }, [controlledModel, localSelectedModel, models]);
    const [effortIndex, setEffortIndex] = useState(0);
    const [isModelSelectOpen, setIsModelSelectOpen] = useState(false);

    const [attachments, setAttachments] = useState<Attachment[]>([]);
    const [activeAttachment, setActiveAttachment] = useState<{
      attachment: Attachment;
      rect: DOMRect;
    } | null>(null);

    // Attachment drop-up menu state
    const [isAttachMenuOpen, setIsAttachMenuOpen] = useState(false);
    const attachMenuRef = useRef<HTMLDivElement>(null);

    // Slash command menu state
    const [showSlashMenu, setShowSlashMenu] = useState(false);
    const [selectedCommandIndex, setSelectedCommandIndex] = useState(0);
    const [showPluginsFlyout, setShowPluginsFlyout] = useState(false);
    // What the file input should accept (swapped before opening the chooser).
    // Audio/Voice recording states
    const [isRecording, setIsRecording] = useState(false);
    const [audioData, setAudioData] = useState<number[]>(new Array(5).fill(0));
    const [isDraggingOver, setIsDraggingOver] = useState(false);
    const dragCounterRef = useRef(0);

    const isControlled = controlledValue !== undefined;
    const value = isControlled ? controlledValue : localValue;
    const hasValue = value.trim() !== '' || attachments.length > 0;
    const hasAttachments = attachments.length > 0;

    const valueRef = useRef(value);
    const attachmentsRef = useRef<Attachment[]>(attachments);
    attachmentsRef.current = attachments;
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const modelSelectRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const thumbRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());

    // Refs for Web Audio & Speech Recognition cleanup
    const streamRef = useRef<MediaStream | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const rafRef = useRef<number | null>(null);
    const recognitionRef = useRef<VoiceRecognition>(null);
    const demoIntervalRef = useRef<number | null>(null);
    const demoTextIntervalRef = useRef<number | null>(null);

    // Sync value ref for audio callback closure
    useEffect(() => {
      valueRef.current = value;
    }, [value]);

    const handleValueChange = useCallback(
      (val: string) => {
        if (!isControlled) setLocalValue(val);
        onChange?.(val);
        // Detect slash command trigger
        setShowSlashMenu(val.startsWith('/'));
        setSelectedCommandIndex(0);
      },
      [isControlled, onChange]
    );

    const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      e.target.style.height = 'auto';
      e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
    };

    // Auto-adjust textarea height dynamically based on value changes
    useEffect(() => {
      if (!textareaRef.current) return;
      const el = textareaRef.current;
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
    }, [value]);

    // Close model select on outside click
    useEffect(() => {
      if (!isModelSelectOpen) return;
      const handleOutsideClick = (e: MouseEvent) => {
        if (modelSelectRef.current && !modelSelectRef.current.contains(e.target as Node)) {
          setIsModelSelectOpen(false);
        }
      };
      document.addEventListener('mousedown', handleOutsideClick);
      return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, [isModelSelectOpen]);

    // Close attach menu on outside click or Escape
    useEffect(() => {
      if (!isAttachMenuOpen) return;
      const handleOutsideClick = (e: MouseEvent) => {
        if (attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
          setIsAttachMenuOpen(false);
        }
      };
      const handleEscape = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setIsAttachMenuOpen(false);
      };
      document.addEventListener('mousedown', handleOutsideClick);
      document.addEventListener('keydown', handleEscape);
      return () => {
        document.removeEventListener('mousedown', handleOutsideClick);
        document.removeEventListener('keydown', handleEscape);
      };
    }, [isAttachMenuOpen]);

    // --- Voice Recording Logic ---
    const stopRecording = useCallback(() => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
        audioContextRef.current = null;
      }
      if (demoIntervalRef.current) {
        window.clearInterval(demoIntervalRef.current);
        demoIntervalRef.current = null;
      }
      if (demoTextIntervalRef.current) {
        window.clearInterval(demoTextIntervalRef.current);
        demoTextIntervalRef.current = null;
      }
      setIsRecording(false);
      setAudioData(new Array(5).fill(0));
    }, []);

    const startRecording = useCallback(async () => {
      let stream: MediaStream | null = null;
      try {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }
      } catch {
        console.warn(
          'Microphone access denied or unavailable. Falling back to simulated voice mode for demo.'
        );
      }

      setIsRecording(true);

      function simulateText() {
        const fakeText = 'Explain this topic clearly with examples';
        const words = fakeText.split(' ');
        let i = 0;
        let currentBase = valueRef.current;
        demoTextIntervalRef.current = window.setInterval(() => {
          if (i < words.length) {
            currentBase = (currentBase ? currentBase + ' ' : '') + words[i];
            handleValueChange(currentBase);
            i++;
          } else {
            stopRecording();
          }
        }, 300);
      }

      if (stream) {
        streamRef.current = stream;

        const AudioCtx = window.AudioContext || (window as VoiceWindow).webkitAudioContext;
        const audioCtx = new AudioCtx();
        audioContextRef.current = audioCtx;

        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        const source = audioCtx.createMediaStreamSource(stream);
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        const updateVisualizer = () => {
          analyser.getByteFrequencyData(dataArray);
          const bands = new Array(5).fill(0);
          const step = Math.floor(dataArray.length / 5);
          for (let i = 0; i < 5; i++) {
            let sum = 0;
            for (let j = 0; j < step; j++) {
              sum += dataArray[i * step + j];
            }
            bands[i] = sum / step / 255;
          }
          setAudioData(bands);
          rafRef.current = requestAnimationFrame(updateVisualizer);
        };
        updateVisualizer();

        const SpeechRecognition =
          (window as VoiceWindow).SpeechRecognition ||
          (window as VoiceWindow).webkitSpeechRecognition;
        if (SpeechRecognition) {
          const recognition = new SpeechRecognition();
          recognition.continuous = true;
          recognition.interimResults = true;

          let baseline = valueRef.current;

          recognition.onresult = (event) => {
            let interimTranscript = '';
            let finalTranscript = '';

            for (let i = event.resultIndex; i < event.results.length; ++i) {
              if (event.results[i].isFinal) {
                finalTranscript += event.results[i][0].transcript;
              } else {
                interimTranscript += event.results[i][0].transcript;
              }
            }

            if (finalTranscript) {
              baseline += (baseline ? ' ' : '') + finalTranscript;
            }

            handleValueChange(
              (baseline + (interimTranscript ? ' ' + interimTranscript : '')).trim()
            );
          };

          recognition.onerror = (e) => {
            console.error('Speech recognition error', e);
            stopRecording();
          };

          recognition.onend = () => {
            stopRecording();
          };

          recognitionRef.current = recognition;
          recognition.start();
        } else {
          simulateText();
        }
      } else {
        demoIntervalRef.current = window.setInterval(() => {
          setAudioData(Array.from({ length: 5 }, () => Math.random() * 0.8 + 0.1));
        }, 100);
        simulateText();
      }
    }, [handleValueChange, stopRecording]);

    // Keep textarea auto-scrolled to bottom while recording
    useEffect(() => {
      if (isRecording && textareaRef.current) {
        textareaRef.current.scrollTop = textareaRef.current.scrollHeight;
      }
    }, [value, isRecording]);

    // Ensure cleanup of mic/streams and blob URLs on unmount ONLY.
    // Never include `attachments` in deps — otherwise React revokes active
    // thumbnail blob URLs every time a new file is dropped or pasted.
    useEffect(() => {
      return () => {
        stopRecording();
        attachmentsRef.current.forEach((a) => URL.revokeObjectURL(a.url));
      };
    }, [stopRecording]);

    const handleSubmit = () => {
      if (value.trim() === '' && !hasAttachments) return;
      const submittedAttachments = attachments;
      onSubmit?.(value, {
        model: selectedModel,
        effort: efforts[effortIndex],
        attachments: submittedAttachments.map((a) => a.file),
        enhanceImagePrompts,
      });
      handleValueChange('');
      setAttachments([]);
      setIsModelSelectOpen(false);
      setIsAttachMenuOpen(false);
      setShowSlashMenu(false);
      // Revoke composer preview URLs on the next tick so the browser finishes
      // painting / handing off the files cleanly.
      if (submittedAttachments.length > 0) {
        window.setTimeout(() => {
          submittedAttachments.forEach((a) => URL.revokeObjectURL(a.url));
        }, 100);
      }
    };

    const handleSelectCommand = (cmd: string) => {
      handleValueChange(`${cmd} `);
      setShowSlashMenu(false);
      textareaRef.current?.focus();
    };

    // Filtered slash commands based on current input
    const filteredCommands = SLASH_COMMANDS.filter((cmd) =>
      cmd.command.toLowerCase().includes(value.toLowerCase())
    );

    const cycleEffort = (e: React.MouseEvent) => {
      e.stopPropagation();
      setEffortIndex((prev) => (prev + 1) % efforts.length);
    };

    const addAttachment = useCallback(
      (file: File, url: string, width: number, height: number, kind: 'image' | 'doc') => {
        const id = `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`;
        setAttachments((prev) => [
          ...prev,
          { id, file, url, name: file.name, width, height, kind },
        ]);
      },
      []
    );

    const guestPicker = allowAttachments === 'guest';
    const acceptedTypes = guestPicker
      ? 'image/*,.pdf,.docx,.txt,.md,.csv,.json,.xml,.yaml,.yml'
      : 'image/*,.pdf,.doc,.docx,.txt,.md,.csv,.json,.xlsx,.ppt,.pptx';
    const processFiles = useCallback(
      (incomingFiles: File[]) => {
        if (!allowAttachments || incomingFiles.length === 0) return;

        const room = Math.max(0, maxAttachments - attachments.length);
        const isImage = (file: File) =>
          file.type.startsWith('image/') ||
          ((!file.type || file.type === 'application/octet-stream') &&
            /\.(png|jpe?g|webp|gif|svg|bmp|ico)$/i.test(file.name));
        const eligible = guestPicker
          ? incomingFiles.filter(
              (file) =>
                isImage(file) ||
                file.type.startsWith('text/') ||
                /\.(pdf|docx|txt|md|csv|json|xml|ya?ml)$/i.test(file.name)
            )
          : incomingFiles;
        if (eligible.length !== incomingFiles.length)
          toast.info('Choose an image, PDF, DOCX or plain text file.');
        const accepted = eligible.slice(0, room);

        for (const file of accepted) {
          const isImg = isImage(file);
          const url = URL.createObjectURL(file);
          if (isImg) {
            // Show thumbnail immediately so dropped/pasted images never stall or disappear
            const id = `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`;
            setAttachments((prev) => [
              ...prev,
              {
                id,
                file,
                url,
                name: file.name || 'image.png',
                width: 800,
                height: 600,
                kind: 'image',
              },
            ]);
            const img = new Image();
            img.onload = () => {
              setAttachments((prev) =>
                prev.map((a) =>
                  a.id === id
                    ? { ...a, width: img.naturalWidth || 800, height: img.naturalHeight || 600 }
                    : a
                )
              );
            };
            img.src = url;
          } else {
            // PDF, DOCX, PPT, PPTX, TXT, CSV, etc. — added immediately as document
            addAttachment(file, url, 0, 0, 'doc');
          }
        }
      },
      [allowAttachments, guestPicker, attachments.length, maxAttachments, addAttachment]
    );

    const handleFilesChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []);
      e.target.value = '';
      if (files.length > 0) {
        processFiles(files);
      }
    };

    const handlePaste = useCallback(
      (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
        if (!allowAttachments) return;
        const clipboardItems = Array.from(e.clipboardData?.items || []);
        const fileItems = clipboardItems.filter(
          (item) => item.kind === 'file' || item.type.startsWith('image/')
        );

        if (fileItems.length === 0) return;

        const files: File[] = [];
        for (const item of fileItems) {
          const file = item.getAsFile();
          if (file) files.push(file);
        }

        if (files.length > 0) {
          e.preventDefault();
          processFiles(files);
        }
      },
      [allowAttachments, processFiles]
    );

    const handleDragEnter = useCallback(
      (e: React.DragEvent) => {
        if (!allowAttachments) return;
        e.preventDefault();
        e.stopPropagation();
        dragCounterRef.current += 1;
        if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
          setIsDraggingOver(true);
        }
      },
      [allowAttachments]
    );

    const handleDragLeave = useCallback((e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounterRef.current -= 1;
      if (dragCounterRef.current <= 0) {
        dragCounterRef.current = 0;
        setIsDraggingOver(false);
      }
    }, []);

    const handleDragOver = useCallback((e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
    }, []);

    const handleDrop = useCallback(
      (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        dragCounterRef.current = 0;
        setIsDraggingOver(false);
        if (!allowAttachments) return;

        const directFiles = Array.from(e.dataTransfer.files || []);
        const itemFiles =
          directFiles.length > 0
            ? directFiles
            : Array.from(e.dataTransfer.items || [])
                .filter((item) => item.kind === 'file')
                .map((item) => item.getAsFile())
                .filter((file): file is File => Boolean(file));
        if (itemFiles.length > 0) {
          processFiles(itemFiles);
        }
      },
      [allowAttachments, processFiles]
    );

    React.useImperativeHandle(workspaceDropRef, () => handleDrop, [handleDrop]);

    const removeAttachment = (id: string) => {
      setAttachments((prev) => {
        const target = prev.find((a) => a.id === id);
        if (target) URL.revokeObjectURL(target.url);
        return prev.filter((a) => a.id !== id);
      });
      thumbRefs.current.delete(id);
    };

    // Calculate action button states
    const showArrow = hasValue && !isRecording;
    const showStop = isRecording;

    const onActionButtonClick = (e: React.MouseEvent) => {
      e.preventDefault();
      if (isRecording) {
        stopRecording();
      } else if (hasValue) {
        handleSubmit();
      } else {
        startRecording();
      }
    };

    if (isSlim) {
      return (
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept={acceptedTypes}
            multiple
            onChange={handleFilesChosen}
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
          />
          <div
            ref={ref}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            className={cn(
              'relative w-full max-w-2xl mx-auto rounded-full border border-zinc-200/90 dark:border-zinc-800/90 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl px-4 py-2 shadow-xl flex items-center gap-3 min-h-[50px] transition-all duration-300 focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500/40',
              isDraggingOver &&
                'border-dashed border-blue-500 dark:border-blue-400 ring-2 ring-blue-500/30',
              className
            )}
          >
            {isDraggingOver && allowAttachments && (
              <div className="absolute inset-0 z-30 rounded-full bg-blue-50/90 dark:bg-zinc-900/90 backdrop-blur-xs flex flex-col items-center justify-center pointer-events-none transition-all duration-150 animate-in fade-in">
                <UploadCloud className="w-5 h-5 text-blue-600 dark:text-blue-400 animate-bounce mb-1" />
                <p className="text-[10px] font-semibold text-blue-900 dark:text-blue-100">
                  Drop files
                </p>
              </div>
            )}

            {/* Model Selector pill on left */}
            {modelSelectorEnabled && (
              <div className="relative shrink-0 flex items-center" ref={modelSelectRef}>
                <button
                  type="button"
                  onClick={() => setIsModelSelectOpen((v) => !v)}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  <ModelIcon
                    model={modelDetails?.[selectedModel] ?? selectedModel}
                    className="w-3.5 h-3.5"
                  />
                  <span className="hidden sm:inline text-[11px]">{selectedModel}</span>
                  <ChevronDown className="w-3 h-3 text-zinc-400" />
                </button>

                {isModelSelectOpen && (
                  <div className="absolute bottom-full left-0 mb-2 w-56 p-1.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xl z-50 animate-in fade-in zoom-in-95 max-h-72 overflow-y-auto">
                    {models.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          chooseModel(m);
                          setIsModelSelectOpen(false);
                        }}
                        className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-left transition-colors ${
                          selectedModel === m
                            ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-semibold'
                            : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <ModelIcon
                          model={modelDetails?.[m] ?? m}
                          className="w-3.5 h-3.5 shrink-0"
                        />
                        <span className="truncate">{m}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className={cn('flex-1 min-w-0', hasAttachments && 'flex flex-col gap-2')}>
              {hasAttachments && (
                <div className="flex items-center gap-2 overflow-x-auto prompt-scrollbar pb-0.5">
                  {attachments.map((attachment, index) => (
                    <AttachmentThumb
                      key={attachment.id}
                      attachment={attachment}
                      index={index}
                      onRemove={removeAttachment}
                      onOpen={(a, rect) => setActiveAttachment({ attachment: a, rect })}
                      registerRef={(id, el) => thumbRefs.current.set(id, el)}
                    />
                  ))}
                </div>
              )}

              <div className="flex items-center min-w-0">
                <textarea
                  ref={textareaRef}
                  value={value}
                  onChange={(e) => {
                    handleInput(e);
                    handleValueChange(e.target.value);
                  }}
                  onPaste={handlePaste}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmit();
                    }
                  }}
                  placeholder={placeholder || 'Ask follow-up or search...'}
                  disabled={isRecording}
                  className="w-full bg-transparent border-0 outline-none focus:ring-0 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 placeholder:text-left text-left px-1 py-0 resize-none leading-relaxed overflow-y-auto min-h-[24px] max-h-[72px] prompt-scrollbar my-auto"
                  rows={1}
                />
              </div>
            </div>

            {/* Right: Mic & Action buttons */}
            <div className="flex items-center gap-1.5 shrink-0">
              {allowAttachments && (
                <button
                  type="button"
                  onClick={() => {
                    fileInputRef.current?.click();
                  }}
                  className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex items-center justify-center cursor-pointer"
                  title="Attach files or photos"
                >
                  <Paperclip className="w-3.5 h-3.5 -rotate-45" />
                </button>
              )}

              <button
                type="button"
                onClick={onActionButtonClick}
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                  hasValue || isRecording
                    ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
                    : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {showStop ? (
                  <StopIcon />
                ) : showArrow ? (
                  <ArrowUpIcon />
                ) : (
                  <Mic className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </>
      );
    }

    return (
      <>
        <style
          dangerouslySetInnerHTML={{
            __html: `
              .prompt-scrollbar::-webkit-scrollbar { width: 4px; height: 4px; background: transparent; }
              .prompt-scrollbar::-webkit-scrollbar-track { background: transparent; }
              .prompt-scrollbar::-webkit-scrollbar-thumb { background: rgba(150, 150, 150, 0.2); border-radius: 4px; }
              .prompt-scrollbar:hover::-webkit-scrollbar-thumb { background: rgba(150, 150, 150, 0.4); }
            `,
          }}
        />

        <input
          id="chat-file-attachment-input"
          name="chatFileAttachment"
          ref={fileInputRef}
          type="file"
          accept={acceptedTypes}
          multiple
          onChange={handleFilesChosen}
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
        />

        {/* Primary Search Card Container — Clean Single-Card Layout without internal line collisions */}
        <div
          ref={ref}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          className={cn(
            'relative w-full max-w-2xl mx-auto rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-md flex flex-col justify-between transition-all duration-200 focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500/40',
            isDraggingOver &&
              'border-dashed border-blue-500 dark:border-blue-400 ring-2 ring-blue-500/30',
            className
          )}
        >
          {/* Drag & Drop Visual Overlay on input */}
          {isDraggingOver && allowAttachments && (
            <div className="absolute inset-0 z-30 rounded-3xl bg-blue-50/90 dark:bg-zinc-900/90 backdrop-blur-xs flex flex-col items-center justify-center pointer-events-none transition-all duration-150 animate-in fade-in">
              <UploadCloud className="w-8 h-8 text-blue-600 dark:text-blue-400 animate-bounce mb-1" />
              <p className="text-xs font-semibold text-blue-900 dark:text-blue-100">
                Drop files here to attach
              </p>
              <p className="text-[10px] text-blue-600/80 dark:text-blue-400/80">
                Images & documents supported
              </p>
            </div>
          )}

          {/* Top Row: Auto-resizing Text Input */}
          <div className="w-full flex-1 mb-3">
            {/* Attachment preview row if files are attached */}
            {hasAttachments && (
              <div className="flex items-center gap-2 pb-2 px-1 overflow-x-auto prompt-scrollbar">
                {attachments.map((attachment, index) => (
                  <AttachmentThumb
                    key={attachment.id}
                    attachment={attachment}
                    index={index}
                    onRemove={removeAttachment}
                    onOpen={(a, rect) => setActiveAttachment({ attachment: a, rect })}
                    registerRef={(id, el) => thumbRefs.current.set(id, el)}
                  />
                ))}
              </div>
            )}

            {/* ── Slash Command Popover ──────────────────────────────── */}
            {showSlashMenu && filteredCommands.length > 0 && (
              <div
                className="absolute bottom-full mb-2 left-4 right-4 max-w-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-100"
                role="listbox"
                aria-label="Slash commands"
              >
                <div className="px-3 py-2 text-[10px] font-mono uppercase tracking-wider text-zinc-400 border-b border-zinc-100 dark:border-zinc-800">
                  Commands
                </div>
                <div className="p-1.5 space-y-0.5">
                  {filteredCommands.map((cmd, idx) => {
                    const Icon = cmd.icon;
                    return (
                      <button
                        key={cmd.command}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleSelectCommand(cmd.command)}
                        role="option"
                        aria-selected={idx === selectedCommandIndex}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                          idx === selectedCommandIndex
                            ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400'
                            : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0 text-blue-500" />
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs font-semibold">{cmd.command}</span>
                          <span className="text-[10px] text-zinc-400 truncate">
                            {cmd.description}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <textarea
              id="chat-prompt-input"
              name="chatPrompt"
              aria-label="Ask e-Mate a question..."
              ref={textareaRef}
              value={value}
              onChange={(e) => {
                handleInput(e);
                handleValueChange(e.target.value);
              }}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                // Slash menu keyboard navigation
                if (showSlashMenu && filteredCommands.length > 0) {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSelectedCommandIndex((prev) => (prev + 1) % filteredCommands.length);
                    return;
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSelectedCommandIndex(
                      (prev) => (prev - 1 + filteredCommands.length) % filteredCommands.length
                    );
                    return;
                  } else if (e.key === 'Enter' || e.key === 'Tab') {
                    e.preventDefault();
                    handleSelectCommand(filteredCommands[selectedCommandIndex].command);
                    return;
                  } else if (e.key === 'Escape') {
                    setShowSlashMenu(false);
                    return;
                  }
                }
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={placeholder}
              disabled={isRecording}
              className="w-full bg-transparent border-0 outline-none focus:ring-0 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 placeholder:text-left text-left px-1 py-1 resize-none overflow-y-auto min-h-[56px] max-h-[160px] prompt-scrollbar"
            />
          </div>

          {/* Bottom Row: Toolbar Controls */}
          <div className="flex items-center justify-between pt-2.5 mt-2 border-t border-zinc-100 dark:border-zinc-800/60 w-full">
            {/* Left Side: Attach menu + Model & effort (always visible) */}
            <div className="flex items-center gap-2.5">
              {/* Attach drop-up trigger */}
              {allowAttachments && (
                <div className="relative" ref={attachMenuRef}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (guestPicker) fileInputRef.current?.click();
                      else setIsAttachMenuOpen((v) => !v);
                    }}
                    aria-label={
                      guestPicker ? 'Attach files or photos' : 'Attach files or access tools'
                    }
                    aria-expanded={isAttachMenuOpen}
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors outline-none cursor-pointer"
                  >
                    <Paperclip className="w-4 h-4 -rotate-45" />
                  </button>

                  {isAttachMenuOpen && (
                    <div
                      className="absolute bottom-full left-0 mb-2 z-50 w-64 p-1.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xl space-y-0.5 animate-in fade-in zoom-in-95 duration-150"
                      role="menu"
                      aria-label="Attachment options"
                    >
                      {/* Add files or photos */}
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setIsAttachMenuOpen(false);
                          fileInputRef.current?.click();
                        }}
                        role="menuitem"
                        className="flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <Paperclip className="w-4 h-4 shrink-0 text-zinc-700 dark:text-zinc-300" />
                        <span className="flex-1 text-left">Add files or photos</span>
                        <kbd className="ml-auto text-[10px] font-mono text-zinc-400 dark:text-zinc-500 border border-zinc-200 dark:border-zinc-700 rounded px-1.5 py-0.5">
                          ⌘U
                        </kbd>
                      </button>

                      {/* Add folder */}
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setIsAttachMenuOpen(false)}
                        role="menuitem"
                        aria-disabled="true"
                        className="flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <Folder className="w-4 h-4 shrink-0 text-zinc-700 dark:text-zinc-300" />
                        <span className="flex-1 text-left">Add folder</span>
                      </button>

                      {/* Slash commands */}
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setIsAttachMenuOpen(false);
                          handleValueChange('/');
                          textareaRef.current?.focus();
                        }}
                        role="menuitem"
                        className="flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <TerminalSquare className="w-4 h-4 shrink-0 text-zinc-700 dark:text-zinc-300" />
                        <span className="flex-1 text-left">Slash commands</span>
                      </button>

                      {/* Connectors */}
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setIsAttachMenuOpen(false)}
                        role="menuitem"
                        aria-disabled="true"
                        className="flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <LayoutGrid className="w-4 h-4 shrink-0 text-zinc-700 dark:text-zinc-300" />
                        <span className="flex-1 text-left">Connectors</span>
                        <ChevronRight className="w-3.5 h-3.5 text-zinc-400 ml-auto" />
                      </button>

                      {/* Plugins — flyout submenu */}
                      <div
                        className="relative"
                        onMouseEnter={() => setShowPluginsFlyout(true)}
                        onMouseLeave={() => setShowPluginsFlyout(false)}
                      >
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          role="menuitem"
                          aria-haspopup="true"
                          aria-expanded={showPluginsFlyout}
                          className="flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                        >
                          <LayoutGrid className="w-4 h-4 shrink-0 text-zinc-700 dark:text-zinc-300" />
                          <span className="flex-1 text-left">Plugins</span>
                          <ChevronRight className="w-3.5 h-3.5 text-zinc-400 ml-auto" />
                        </button>

                        {showPluginsFlyout && (
                          <div
                            className="absolute left-full top-0 ml-1 w-60 p-1.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xl space-y-0.5 animate-in fade-in zoom-in-95 duration-100 z-50"
                            role="menu"
                            aria-label="Plugin commands"
                          >
                            {SLASH_COMMANDS.map((cmd) => {
                              const Icon = cmd.icon;
                              return (
                                <button
                                  key={cmd.command}
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => {
                                    setIsAttachMenuOpen(false);
                                    setShowPluginsFlyout(false);
                                    handleSelectCommand(cmd.command);
                                  }}
                                  role="menuitem"
                                  className="flex items-center gap-2.5 w-full px-3 py-2 rounded-xl text-left transition-colors cursor-pointer text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                >
                                  <Icon className="w-4 h-4 shrink-0 text-blue-500" />
                                  <div className="flex flex-col min-w-0">
                                    <span className="text-xs font-semibold leading-tight">
                                      {cmd.label}
                                    </span>
                                    <span className="text-[10px] text-zinc-400 truncate">
                                      {cmd.description}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {modelSelectorEnabled && (
                <div className="relative" ref={modelSelectRef}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsModelSelectOpen((prev) => !prev);
                    }}
                    className={cn(
                      'group flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors outline-none cursor-pointer text-xs font-semibold',
                      isModelSelectOpen ? 'ring-1 ring-zinc-300 dark:ring-zinc-700' : ''
                    )}
                    aria-label={`Select model. Current: ${selectedModel}`}
                  >
                    <ModelIcon
                      model={modelDetails?.[selectedModel] ?? selectedModel}
                      className="size-3.5 opacity-80 group-hover:opacity-100 transition-opacity"
                    />
                    <span className="text-xs font-semibold select-none">
                      <MorphingText text={selectedModel} />
                    </span>
                  </button>

                  {isModelSelectOpen && (
                    <div className="absolute bottom-full left-0 mb-2 z-50 w-64 max-w-[80vw] max-h-72 overflow-y-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 p-1.5 shadow-xl backdrop-blur-md flex flex-col gap-0.5 animate-in fade-in zoom-in-95 duration-150">
                      {models.map((model) => (
                        <button
                          key={model}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.stopPropagation();
                            chooseModel(model);
                            setIsModelSelectOpen(false);
                          }}
                          className={cn(
                            'group flex h-8 w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer',
                            model === selectedModel
                              ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-semibold'
                              : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-zinc-100'
                          )}
                        >
                          <span className="flex items-center gap-2">
                            <ModelIcon
                              model={modelDetails?.[model] ?? model}
                              className="size-3.5 opacity-85 group-hover:opacity-100 transition-opacity"
                            />
                            {model}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={cycleEffort}
                className="text-xs font-medium text-zinc-500 flex items-center gap-1 hover:text-zinc-800 dark:hover:text-zinc-200 px-2 py-1 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors outline-none cursor-pointer"
                aria-label={`Mode effort: ${efforts[effortIndex]}`}
              >
                <DynamicBarsIcon level={efforts[effortIndex]} />
                <span className="text-xs font-medium select-none">
                  <MorphingText text={efforts[effortIndex]} />
                </span>
              </button>
            </div>

            {/* Right Side: Action Icons (Send, Mic, Stop) */}
            <div className="flex items-center gap-1.5">
              {/* Audio Wave Visualizer during voice recording */}
              {isRecording && (
                <div className="flex h-8 items-center gap-[3px] px-1">
                  {audioData.map((val, i) => (
                    <div
                      key={i}
                      className="w-1 rounded-full bg-blue-500 transition-[height] duration-75 ease-out"
                      style={{ height: `${Math.max(4, val * 20)}px` }}
                    />
                  ))}
                </div>
              )}

              {/* Voice Input button (when not recording) */}
              {!isRecording && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onClick={startRecording}
                  aria-label="Use voice input"
                  title="Voice input"
                  className="h-8 w-8 rounded-full bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-300 flex items-center justify-center shadow-xs transition-colors outline-none cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                </button>
              )}

              {/* Send Prompt button (always visible when not recording) */}
              {!isRecording && (
                <button
                  type="button"
                  disabled={!hasValue}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onClick={handleSubmit}
                  aria-label="Send prompt"
                  title="Send"
                  className={cn(
                    'h-8 w-8 rounded-full flex items-center justify-center shadow-xs transition-all outline-none cursor-pointer',
                    hasValue
                      ? 'bg-brand hover:bg-brand-hover text-brand-foreground active:scale-95 shadow-glow-subtle'
                      : 'bg-surface text-text-muted cursor-not-allowed opacity-50'
                  )}
                >
                  <ArrowUpIcon />
                </button>
              )}

              {/* Stop Recording button */}
              {isRecording && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onClick={stopRecording}
                  aria-label="Stop recording"
                  title="Stop recording"
                  className="h-8 w-8 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center shadow-sm transition-transform active:scale-95 outline-none cursor-pointer"
                >
                  <StopIcon />
                </button>
              )}
            </div>
          </div>
        </div>

        {activeAttachment && (
          <AttachmentGalleryModal
            attachment={activeAttachment.attachment}
            originRect={activeAttachment.rect}
            onClose={() => setActiveAttachment(null)}
          />
        )}
      </>
    );
  }
);

PromptInput.displayName = 'PromptInput';
