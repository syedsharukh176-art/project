import { Crown, Lock } from 'lucide-react';

interface ProGateProps {
  featureName: string;
  description?: string;
  onUpgrade: () => void;
}

export function ProGate({ featureName, description, onUpgrade }: ProGateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
      <div className="w-16 h-16 rounded-3xl bg-brand-500/15 flex items-center justify-center mb-4">
        <Lock size={28} className="text-brand-400" />
      </div>
      <h2 className="text-white font-bold text-lg mb-1">{featureName}</h2>
      {description && (
        <p className="text-surface-200 text-sm mb-5 max-w-xs">{description}</p>
      )}
      <button
        onClick={onUpgrade}
        className="flex items-center gap-2 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-2xl px-6 py-3 transition-colors"
      >
        <Crown size={18} />
        Upgrade to Pro
      </button>
    </div>
  );
}
