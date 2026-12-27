'use client';
import NextImage from 'next/image';

import { useRef, useState, useEffect, useCallback } from 'react';
import { cn } from '@/lib/utils';
import { Edit3, FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { detectIfSpreadsheetContent } from '@/lib/documentScanner';
import { exportToXls, exportToDocx, downloadFile } from '@/lib/documentExport';

// ----------------------------------------------------------------------
// Slash Commands
// ----------------------------------------------------------------------

export interface Attachment {
  id: string;
  file: File;
  url: string;
  name: string;
  kind: 'image' | 'doc';
  width?: number;
  height?: number;
}

// ----------------------------------------------------------------------
// Sub-components
// ----------------------------------------------------------------------
export function MorphingText({ text }: { text: string }) {
  const [width, setWidth] = useState<number | 'auto'>('auto');
  const spanRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (spanRef.current) {
      setWidth(spanRef.current.offsetWidth);
    }
  }, [text]);

  return (
    <span
      className="relative inline-flex items-center justify-center overflow-hidden transition-all duration-300 ease-spring-bounce"
      style={{ width }}
    >
      <span ref={spanRef} className="invisible whitespace-nowrap px-1">
        {text}
      </span>
      <span
        key={text}
        className="absolute inset-0 flex items-center justify-center whitespace-nowrap animate-in fade-in zoom-in-95 duration-300"
      >
        {text}
      </span>
    </span>
  );
}

export function ModelSparkleIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z"
        fill="currentColor"
      />
      <path
        d="M18 14l.8 1.9 1.9.8-1.9.8L18 19.4l-.8-1.9-1.9-.8 1.9-.8L18 14z"
        fill="currentColor"
      />
    </svg>
  );
}

export function ModelIcon({ model, className }: { model: string; className?: string }) {
  const norm = model.toLowerCase();

  // Flagship e-Mate model logo — use actual brand logo
  if (norm.includes('emate') || norm.includes('e-mate')) {
    return (
      <NextImage
        unoptimized
        width={64}
        height={64}
        src="/asset/images/e.svg"
        alt="e-Mate"
        className={cn('w-4 h-4 object-contain shrink-0 rounded-[3px] select-none', className)}
        title="e-Mate AI"
      />
    );
  }

  const brandIcons: Record<string, string> = {
    'e-Mate': '/asset/images/e.svg',
    emate: '/asset/images/e.svg',
    'Gemini 2.0 Flash':
      'https://res.cloudinary.com/drhx7imeb/image/upload/v1781695268/google-gemini-icon_l6kk5q.svg',
    'Gemini 2.0 Flash (Free)':
      'https://res.cloudinary.com/drhx7imeb/image/upload/v1781695268/google-gemini-icon_l6kk5q.svg',
    'Gemini 2.0 Flash Exp':
      'https://res.cloudinary.com/drhx7imeb/image/upload/v1781695268/google-gemini-icon_l6kk5q.svg',
    'Gemini 2.0 Pro Exp':
      'https://res.cloudinary.com/drhx7imeb/image/upload/v1781695268/google-gemini-icon_l6kk5q.svg',
    'Gemini 2.5 Flash':
      'https://res.cloudinary.com/drhx7imeb/image/upload/v1781695268/google-gemini-icon_l6kk5q.svg',
    'Gemini 2.5 Pro':
      'https://res.cloudinary.com/drhx7imeb/image/upload/v1781695268/google-gemini-icon_l6kk5q.svg',
    'GPT-4o Mini':
      'https://res.cloudinary.com/drhx7imeb/image/upload/v1781695269/openai-icon_zozuib.svg',
    'Claude 3.5 Sonnet':
      'https://res.cloudinary.com/drhx7imeb/image/upload/v1781695268/Claude_AI_symbol_yqfzlc.svg',
  };

  if (brandIcons[model]) {
    return (
      <NextImage
        unoptimized
        width={64}
        height={64}
        src={brandIcons[model]}
        alt={model}
        className={cn('object-contain', className)}
      />
    );
  }

  if (norm.includes('gemini') || norm.includes('google')) {
    return (
      <NextImage
        unoptimized
        width={64}
        height={64}
        src="https://res.cloudinary.com/drhx7imeb/image/upload/v1781695268/google-gemini-icon_l6kk5q.svg"
        alt={model}
        className={cn('object-contain', className)}
      />
    );
  }

  if (norm.includes('llama') || norm.includes('meta')) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-[5px] font-bold text-white text-[9px] bg-blue-600 shrink-0 select-none',
          className
        )}
        style={{ width: 16, height: 16 }}
      >
        M
      </div>
    );
  }

  if (norm.includes('deepseek')) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-[5px] font-bold text-white text-[9px] bg-sky-600 shrink-0 select-none',
          className
        )}
        style={{ width: 16, height: 16 }}
      >
        D
      </div>
    );
  }

  if (norm.includes('qwen')) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-[5px] font-bold text-white text-[9px] bg-purple-600 shrink-0 select-none',
          className
        )}
        style={{ width: 16, height: 16 }}
      >
        Q
      </div>
    );
  }

  if (norm.includes('mistral')) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-[5px] font-bold text-white text-[9px] bg-orange-600 shrink-0 select-none',
          className
        )}
        style={{ width: 16, height: 16 }}
      >
        M
      </div>
    );
  }

  return <ModelSparkleIcon />;
}

export function ArrowUpIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path
        d="M7 12V2M7 2L2.5 6.5M7 2L11.5 6.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function StopIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" fill="currentColor" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg width="9" height="9" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path
        d="M2.5 2.5L11.5 11.5M11.5 2.5L2.5 11.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function DynamicBarsIcon({ level }: { level: string }) {
  const bars =
    level === 'Deep' || level === 'Max Effort'
      ? 3
      : level === 'Balanced' || level === 'Medium'
        ? 2
        : 1;

  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <rect
        x="1.5"
        y="8"
        width="2.5"
        height="4.5"
        rx="1"
        fill="currentColor"
        className="transition-opacity duration-300"
        opacity={bars >= 1 ? 1 : 0.3}
      />
      <rect
        x="5.75"
        y="5"
        width="2.5"
        height="7.5"
        rx="1"
        fill="currentColor"
        className="transition-opacity duration-300"
        opacity={bars >= 2 ? 1 : 0.3}
      />
      <rect
        x="10"
        y="2"
        width="2.5"
        height="10.5"
        rx="1"
        fill="currentColor"
        className="transition-opacity duration-300"
        opacity={bars >= 3 ? 1 : 0.3}
      />
    </svg>
  );
}

// ----------------------------------------------------------------------
// Attachment Thumbnail & Preview
// ----------------------------------------------------------------------

export function getAttachmentFileStyle(
  fileName: string,
  mimeType?: string
): { bg: string; color: string; label: string } {
  const ext = (fileName.split('.').pop() || mimeType?.split('/').pop() || 'file').toLowerCase();
  if (ext === 'pdf' || mimeType === 'application/pdf')
    return { bg: '#fee2e2', color: '#dc2626', label: 'PDF' };
  if (['doc', 'docx'].includes(ext)) return { bg: '#dbeafe', color: '#2563eb', label: 'DOC' };
  if (['xls', 'xlsx'].includes(ext)) return { bg: '#dcfce7', color: '#16a34a', label: 'XLS' };
  if (['ppt', 'pptx'].includes(ext)) return { bg: '#ffedd5', color: '#ea580c', label: 'PPT' };
  if (['txt', 'md'].includes(ext)) return { bg: '#f3f4f6', color: '#4b5563', label: 'TXT' };
  if (['csv'].includes(ext)) return { bg: '#dcfce7', color: '#15803d', label: 'CSV' };
  if (['json'].includes(ext)) return { bg: '#fef3c7', color: '#d97706', label: 'JSON' };
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext))
    return { bg: '#ede9fe', color: '#7c3aed', label: 'ZIP' };
  if (['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext))
    return { bg: '#fce7f3', color: '#db2777', label: 'VID' };
  if (['mp3', 'wav', 'ogg', 'flac'].includes(ext))
    return { bg: '#ede9fe', color: '#7c3aed', label: 'AUD' };
  if (['py'].includes(ext)) return { bg: '#fef9c3', color: '#ca8a04', label: 'PY' };
  if (['js', 'ts', 'jsx', 'tsx'].includes(ext))
    return { bg: '#fef9c3', color: '#ca8a04', label: 'JS' };
  if (['html', 'htm'].includes(ext)) return { bg: '#ffedd5', color: '#ea580c', label: 'HTML' };
  if (['css', 'scss'].includes(ext)) return { bg: '#dbeafe', color: '#3b82f6', label: 'CSS' };
  return { bg: '#f1f5f9', color: '#64748b', label: ext.toUpperCase().slice(0, 4) || 'FILE' };
}

export function formatAttachmentSize(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AttachmentThumb({
  attachment,
  index,
  onRemove,
  onOpen,
  registerRef,
}: {
  attachment: Attachment;
  index: number;
  onRemove: (id: string) => void;
  onOpen: (attachment: Attachment, rect: DOMRect) => void;
  registerRef: (id: string, el: HTMLButtonElement | null) => void;
}) {
  const [isHovered, setIsHovered] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const isDoc = attachment.kind === 'doc';
  const fileStyle = isDoc ? getAttachmentFileStyle(attachment.name, attachment.file?.type) : null;

  return (
    <button
      ref={(el) => {
        btnRef.current = el;
        registerRef(attachment.id, el);
      }}
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={(e) => {
        e.stopPropagation();
        if (btnRef.current) {
          onOpen(attachment, btnRef.current.getBoundingClientRect());
        }
      }}
      style={{ animationDelay: `${index * 35}ms`, animationFillMode: 'backwards' }}
      className={cn(
        'group relative shrink-0 overflow-hidden rounded-xl border border-zinc-200/90 dark:border-zinc-800/90 bg-zinc-100 dark:bg-zinc-800 outline-none cursor-pointer',
        'transition-transform duration-200 hover:scale-[1.03] active:scale-[0.97]',
        'animate-in fade-in zoom-in-90 duration-300',
        isDoc
          ? 'h-12 min-w-[96px] max-w-[170px] px-2 flex items-center gap-2 bg-white/95 dark:bg-zinc-900 shadow-xs'
          : 'size-12'
      )}
      aria-label={`Open preview of ${attachment.name}`}
      title={`Preview ${attachment.name}`}
    >
      {isDoc && fileStyle ? (
        <span className="flex items-center gap-2 w-full min-w-0 pr-3">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[9px] font-black uppercase tracking-tight shadow-2xs"
            style={{ background: fileStyle.bg, color: fileStyle.color }}
          >
            {fileStyle.label}
          </span>
          <span className="flex flex-col min-w-0 text-left">
            <span className="truncate text-[10.5px] font-semibold text-zinc-800 dark:text-zinc-200 leading-tight">
              {attachment.name}
            </span>
            {formatAttachmentSize(attachment.file?.size) && (
              <span className="text-[9px] text-zinc-400 dark:text-zinc-500 font-mono mt-0.5">
                {formatAttachmentSize(attachment.file?.size)}
              </span>
            )}
          </span>
        </span>
      ) : (
        <NextImage
          unoptimized
          width={64}
          height={64}
          src={attachment.url}
          alt={attachment.name}
          className="size-full object-cover"
          draggable={false}
        />
      )}
      <span
        className={cn(
          'absolute inset-0 flex items-start justify-end bg-black/0 transition-colors duration-200',
          isHovered && 'bg-black/20'
        )}
      >
        <span
          role="button"
          tabIndex={-1}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            onRemove(attachment.id);
          }}
          className={cn(
            'm-1 flex size-4 items-center justify-center rounded-full bg-white/95 dark:bg-zinc-900/95 text-zinc-700 dark:text-zinc-300 shadow-sm transition-all duration-200 hover:scale-110',
            isHovered ? 'opacity-100 scale-100' : 'opacity-0 scale-50 pointer-events-none'
          )}
          aria-label={`Remove ${attachment.name}`}
        >
          <CloseIcon />
        </span>
      </span>
    </button>
  );
}

// ----------------------------------------------------------------------
// Shared-Element Gallery Modal (Images + Documents)
// ----------------------------------------------------------------------
export function AttachmentGalleryModal({
  attachment,
  originRect,
  onClose,
}: {
  attachment: Attachment;
  originRect: DOMRect;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<'opening' | 'open' | 'closing'>('opening');
  const [textContent, setTextContent] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editedText, setEditedText] = useState<string>('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [targetRect, setTargetRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
    radius: number;
  } | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const ext = (attachment.name.split('.').pop() || '').toLowerCase();
  const isImage =
    attachment.kind === 'image' || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext);
  const isPdf = attachment.file?.type === 'application/pdf' || ext === 'pdf';
  const isTextLike = [
    'txt',
    'md',
    'json',
    'csv',
    'tsv',
    'js',
    'ts',
    'jsx',
    'tsx',
    'py',
    'html',
    'css',
    'xml',
    'yaml',
    'yml',
  ].includes(ext);

  // Load text file content if applicable
  useEffect(() => {
    if (isTextLike && attachment.file) {
      attachment.file
        .text()
        .then((txt) => {
          setTextContent(txt.slice(0, 40000));
          setEditedText(txt.slice(0, 40000));
        })
        .catch(() => setTextContent(null));
    }
  }, [attachment.file, isTextLike]);

  const handleExtractFromPdf = async () => {
    if (!attachment.file) return;
    setIsExtracting(true);
    try {
      const fd = new FormData();
      fd.append('file', attachment.file);
      const res = await fetch('/api/parse-pdf', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.text) {
        setTextContent(data.text);
        setEditedText(data.text);
        setIsEditing(true);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsExtracting(false);
    }
  };

  const isSpreadsheet = editedText
    ? detectIfSpreadsheetContent(editedText, attachment.name)
    : false;

  const handleExportXls = () => {
    try {
      const baseName = attachment.name.replace(/\.[^/.]+$/, '');
      const blob = exportToXls(baseName, editedText);
      downloadFile(blob, `${baseName}-edited.xls`);
    } catch (e) {
      console.error('Failed to export xls:', e);
    }
  };

  const handleExportDocx = async () => {
    try {
      setIsExporting(true);
      const baseName = attachment.name.replace(/\.[^/.]+$/, '');
      const blob = await exportToDocx(baseName, editedText);
      downloadFile(blob, `${baseName}-edited.docx`);
    } catch (e) {
      console.error('Failed to export docx:', e);
    } finally {
      setIsExporting(false);
    }
  };

  useEffect(() => {
    const isDoc = !isImage;
    const maxW = isDoc
      ? Math.min(window.innerWidth * 0.92, isPdf ? 920 : 680)
      : Math.min(window.innerWidth * 0.88, 760);
    const maxH = isDoc
      ? Math.min(window.innerHeight * 0.88, isPdf ? 840 : 560)
      : Math.min(window.innerHeight * 0.82, 740);

    const naturalW = attachment.width || (isDoc ? 800 : 800);
    const naturalH = attachment.height || (isDoc ? 600 : 600);
    const scale = isDoc ? 1 : Math.min(maxW / naturalW, maxH / naturalH, 1.6);

    const width = isDoc ? maxW : Math.max(320, naturalW * scale);
    const height = isDoc ? maxH : Math.max(240, naturalH * scale);

    setTargetRect({
      top: (window.innerHeight - height) / 2,
      left: (window.innerWidth - width) / 2,
      width,
      height,
      radius: 18,
    });

    const raf = requestAnimationFrame(() => setPhase('open'));
    return () => cancelAnimationFrame(raf);
  }, [attachment, isImage, isPdf]);

  const handleClose = useCallback(() => setPhase('closing'), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [handleClose]);

  const isOpen = phase === 'open';
  const isClosing = phase === 'closing';

  const geometry =
    isOpen && targetRect
      ? targetRect
      : {
          top: originRect.top,
          left: originRect.left,
          width: originRect.width,
          height: originRect.height,
          radius: 12,
        };

  const animEasing = isClosing ? 'ease-out' : 'cubic-bezier(0.175, 0.885, 0.32, 1.275)';
  const animDur = isClosing ? '0.3s' : '0.45s';
  const flipTransition = `top ${animDur} ${animEasing}, left ${animDur} ${animEasing}, width ${animDur} ${animEasing}, height ${animDur} ${animEasing}, border-radius ${animDur} ${animEasing}`;
  const fileStyle = getAttachmentFileStyle(attachment.name, attachment.file?.type);
  const sizeLabel = formatAttachmentSize(attachment.file?.size);

  return (
    <div className="fixed inset-0 z-[100]" onClick={handleClose} role="dialog" aria-modal="true">
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-md transition-opacity duration-400"
        style={{ opacity: isOpen ? 1 : 0 }}
      />
      <div
        style={{
          position: 'fixed',
          top: geometry.top,
          left: geometry.left,
          width: geometry.width,
          height: geometry.height,
          borderRadius: geometry.radius,
          transition: flipTransition,
          overflow: 'hidden',
          boxShadow: isOpen ? '0 24px 60px -12px rgb(0 0 0 / 0.5)' : '0 0px 0px 0px rgb(0 0 0 / 0)',
        }}
        className="bg-zinc-900 border border-zinc-800 flex flex-col"
        onTransitionEnd={() => {
          if (phase === 'closing') onClose();
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header bar */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-zinc-950/90 border-b border-zinc-800/80 text-xs text-zinc-300 shrink-0">
          <div className="flex items-center gap-2 min-w-0 pr-4">
            <span
              className="text-[10px] font-extrabold px-1.5 py-0.5 rounded uppercase leading-none tracking-tight shrink-0"
              style={{ background: fileStyle.bg, color: fileStyle.color }}
            >
              {fileStyle.label}
            </span>
            <span className="truncate font-medium text-zinc-200">{attachment.name}</span>
            {sizeLabel && <span className="text-[10px] text-zinc-400 shrink-0">({sizeLabel})</span>}
          </div>
          <div className="flex items-center gap-2 mr-8">
            {/* Scan & Edit for PDFs */}
            {isPdf && !isEditing && (
              <button
                type="button"
                onClick={handleExtractFromPdf}
                disabled={isExtracting}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-600/20 text-blue-300 hover:bg-blue-600/30 border border-blue-500/40 text-[11px] font-medium transition-colors cursor-pointer"
              >
                {isExtracting ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <Edit3 size={12} />
                )}
                <span>{isExtracting ? 'Scanning…' : 'Scan & Edit'}</span>
              </button>
            )}

            {/* Toggle Edit for Text files */}
            {isTextLike && textContent !== null && (
              <button
                type="button"
                onClick={() => setIsEditing((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer border ${
                  isEditing
                    ? 'bg-blue-600 text-white border-blue-500'
                    : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border-zinc-700'
                }`}
              >
                <Edit3 size={12} />
                <span>{isEditing ? 'Editing' : 'Edit'}</span>
              </button>
            )}

            {/* In Editing mode: Export buttons */}
            {isEditing && (
              <>
                <button
                  type="button"
                  onClick={handleExportXls}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    isSpreadsheet
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                      : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300'
                  }`}
                  title="Export content as Microsoft Excel spreadsheet (.xls)"
                >
                  <FileSpreadsheet size={12} />
                  <span>Export .xls {isSpreadsheet && '★'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportDocx}
                  disabled={isExporting}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                  title="Export content as Microsoft Word document (.docx)"
                >
                  {isExporting ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <FileText size={12} />
                  )}
                  <span>Export .docx</span>
                </button>
              </>
            )}

            <a
              href={attachment.url}
              download={attachment.name}
              target="_blank"
              rel="noreferrer"
              className="px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-medium transition-colors"
            >
              Download
            </a>
          </div>
        </div>

        {/* Content viewer */}
        <div className="relative flex-1 min-h-0 bg-zinc-950/60 overflow-hidden flex items-center justify-center">
          {isEditing ? (
            <div className="size-full flex flex-col p-4">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-zinc-800 text-[11px] text-zinc-400">
                <span className="flex items-center gap-2">
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  {isSpreadsheet ? 'Spreadsheet structure detected' : 'Standard document'}
                  <span className="text-zinc-500">
                    · {editedText.length.toLocaleString()} characters
                  </span>
                </span>
                <span className="text-zinc-500">Edit directly below then choose export format</span>
              </div>
              <textarea
                value={editedText}
                onChange={(e) => setEditedText(e.target.value)}
                className="flex-1 w-full bg-zinc-900 text-zinc-100 font-mono text-xs p-4 rounded-xl border border-zinc-800 focus:border-blue-500 focus:outline-hidden resize-none leading-relaxed"
                placeholder="Document content..."
              />
            </div>
          ) : isImage ? (
            <NextImage
              unoptimized
              width={64}
              height={64}
              ref={imgRef}
              src={attachment.url}
              alt={attachment.name}
              className="size-full object-contain p-2"
              draggable={false}
            />
          ) : isPdf ? (
            <iframe
              src={attachment.url}
              title={attachment.name}
              className="size-full border-0 bg-white"
            />
          ) : isTextLike && textContent !== null ? (
            <div className="size-full overflow-auto p-4 font-mono text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap select-text">
              {textContent || '<Empty file>'}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-8 text-center">
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center text-xl font-bold uppercase mb-3 shadow-md"
                style={{ background: fileStyle.bg, color: fileStyle.color }}
              >
                {fileStyle.label}
              </div>
              <h3 className="text-base font-semibold text-zinc-200 truncate max-w-sm">
                {attachment.name}
              </h3>
              {sizeLabel && <p className="text-xs text-zinc-400 mt-1">{sizeLabel}</p>}
              <p className="text-xs text-zinc-400 mt-3 max-w-xs">
                This document is ready to be analyzed with your prompt in the chat.
              </p>
              <div className="flex items-center gap-2 mt-4">
                <a
                  href={attachment.url}
                  download={attachment.name}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-sm transition-colors"
                >
                  Download / Open file
                </a>
              </div>
            </div>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={handleClose}
        style={{ opacity: isOpen ? 1 : 0, transform: isOpen ? 'scale(1)' : 'scale(0.7)' }}
        className={cn(
          'fixed right-4 top-4 flex size-9 items-center justify-center rounded-full bg-zinc-800/90 text-zinc-100 shadow-md backdrop-blur-sm z-[110]',
          'transition-all duration-300 hover:bg-zinc-700 cursor-pointer',
          !isOpen && 'pointer-events-none'
        )}
      >
        <span className="scale-150">
          <CloseIcon />
        </span>
      </button>
    </div>
  );
}

// ----------------------------------------------------------------------
// Main Component
// ----------------------------------------------------------------------
