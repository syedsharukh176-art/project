import { Dumbbell } from 'lucide-react';

interface AuthLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}

export function AuthLayout({ children, title, subtitle }: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-surface-950 flex flex-col bg-[radial-gradient(circle_at_50%_-10%,rgba(16,185,129,0.18),transparent_28rem)]">
      {/* Gradient header */}
      <div className="relative h-48 flex flex-col items-center justify-center overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-brand-900/50 via-surface-950/40 to-surface-950" />
        <div className="relative z-10 flex flex-col items-center gap-2">
          <div className="w-14 h-14 rounded-2xl bg-brand-500 flex items-center justify-center shadow-[0_12px_30px_rgba(16,185,129,0.28)]">
            <Dumbbell size={28} className="text-white" />
          </div>
          <span className="text-white font-bold text-xl tracking-tight">
            FlexUp
          </span>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 px-6 pb-8 -mt-4">
        <h1 className="text-3xl font-bold tracking-tight text-white mb-1">{title}</h1>
        {subtitle && (
          <p className="text-surface-200 text-sm mb-6">{subtitle}</p>
        )}
        <div className={subtitle ? '' : 'mt-6'}>{children}</div>
      </div>
    </div>
  );
}
