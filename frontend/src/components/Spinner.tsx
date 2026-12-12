import { Loader2 } from 'lucide-react';

import { cn } from '../lib/format';

export function Spinner({ className, label = '불러오는 중' }: { className?: string; label?: string }) {
  return (
    <span role="status" className="inline-flex items-center">
      <Loader2 className={cn('h-4 w-4 animate-spin', className)} aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function PageLoading() {
  return (
    <div className="flex justify-center py-20 text-subtle">
      <Spinner className="h-6 w-6" />
    </div>
  );
}
