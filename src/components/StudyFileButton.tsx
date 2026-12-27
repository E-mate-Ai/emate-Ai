'use client';
import { useState } from 'react';
import { downloadStored, type SavedFile } from '@/lib/study-agent/fileStore';
import { Download } from 'lucide-react';
export default function StudyFileButton({ file }: { file: SavedFile }) {
  const [error, setError] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        setError(false);
        void downloadStored(file).catch(() => setError(true));
      }}
      className="inline-flex max-w-full items-center gap-2 rounded-lg border border-current/20 px-3 py-2 text-left text-sm hover:bg-zinc-500/10"
      title={file.name}
    >
      <Download size={15} className="shrink-0" />
      <span className="truncate">{error ? 'File unavailable on this device' : file.name}</span>
    </button>
  );
}
