import { Dumbbell, ChevronRight } from 'lucide-react';

interface WelcomeProps {
  onGetStarted: () => void;
  onSignIn: () => void;
}

export function Welcome({ onGetStarted, onSignIn }: WelcomeProps) {
  return (
    <div className="min-h-screen bg-surface-950 flex flex-col">
      {/* Hero */}
      <div className="relative flex-1 flex flex-col items-center justify-center px-6 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-brand-900/30 via-surface-950 to-surface-950" />
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-72 h-72 bg-brand-500/20 rounded-full blur-3xl" />

        <div className="relative z-10 flex flex-col items-center text-center gap-6">
          <div className="w-20 h-20 rounded-3xl bg-brand-500 flex items-center justify-center shadow-2xl shadow-brand-500/30 animate-scale-in">
            <Dumbbell size={40} className="text-white" />
          </div>
          <div className="space-y-2">
            <h1 className="text-4xl font-extrabold text-white tracking-tight">
              FlexUp
            </h1>
            <p className="text-brand-400 font-medium text-sm tracking-wide">
              Train Smart. Eat Better. Get Stronger.
            </p>
          </div>
          <p className="text-surface-200 text-sm max-w-xs leading-relaxed">
            Your all-in-one fitness companion. Track workouts, log meals,
            monitor steps, and reach your goals.
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="px-6 pb-10 space-y-3">
        <button
          onClick={onGetStarted}
          className="btn-primary flex items-center justify-center gap-2"
        >
          Get Started
          <ChevronRight size={20} />
        </button>
        <button
          onClick={onSignIn}
          className="btn-ghost w-full text-center py-3 text-sm"
        >
          Already have an account?{' '}
          <span className="text-brand-400 font-semibold">Sign In</span>
        </button>
      </div>
    </div>
  );
}
