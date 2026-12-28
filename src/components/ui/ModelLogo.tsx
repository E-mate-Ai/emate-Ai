'use client';

import Image from 'next/image';
import { useState } from 'react';
import { getModelLogoUrl } from '@/lib/modelConfig';
import { cn } from '@/lib/utils';

export function ModelLogo({
  id,
  name,
  logoUrl,
  className,
}: {
  id: string;
  name: string;
  logoUrl?: string;
  className?: string;
}) {
  const src = logoUrl ?? getModelLogoUrl(id);
  const [failed, setFailed] = useState<string>();
  const style = cn('inline-flex shrink-0 rounded-[3px] object-contain select-none', className);
  if (!src || failed === src) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          style,
          'items-center justify-center bg-slate-100 text-slate-700 text-[10px] font-bold'
        )}
      >
        {name.charAt(0).toUpperCase()}
      </span>
    );
  }
  return (
    <Image
      key={src}
      unoptimized
      src={src}
      alt=""
      width={24}
      height={24}
      referrerPolicy="no-referrer"
      onError={() => setFailed(src)}
      className={cn(style, id !== 'emate' && 'dark:bg-white dark:p-px')}
    />
  );
}
