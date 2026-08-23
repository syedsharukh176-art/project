import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SpinnerProps {
  size?: number;
  className?: string;
}

export function Spinner({ size = 24, className }: SpinnerProps) {
  return (
    <Loader2
      size={size}
      className={cn('animate-spin text-brand-500', className)}
    />
  );
}

export function FullScreenSpinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-3 bg-surface-950 bg-[radial-gradient(circle_at_50%_30%,rgba(16,185,129,0.12),transparent_18rem)]">
      <Spinner size={32} />
      {label && <p className="text-surface-200 text-sm">{label}</p>}
    </div>
  );
}

export function InlineSpinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3">
      <Spinner size={28} />
      {label && <p className="text-surface-200 text-sm">{label}</p>}
    </div>
  );
}
