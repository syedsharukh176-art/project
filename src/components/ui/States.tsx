import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorStateProps {
  message?: string;
  onRetry?: () => void;
}

export function ErrorState({
  message = 'Something went wrong',
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center justify-center py-16 px-6 gap-4 text-center">
      <div className="w-14 h-14 rounded-2xl bg-error/10 flex items-center justify-center">
        <AlertCircle size={28} className="text-error" />
      </div>
      <p className="text-surface-200 text-sm max-w-xs">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-surface-800 border border-surface-700 text-surface-100 text-sm font-medium hover:bg-surface-700 transition-colors"
        >
          <RefreshCw size={16} />
          Try Again
        </button>
      )}
    </div>
  );
}

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 gap-3 text-center">
      <div className="w-16 h-16 rounded-2xl bg-surface-800 flex items-center justify-center text-surface-700">
        {icon}
      </div>
      <p className="text-surface-100 font-medium">{title}</p>
      {description && (
        <p className="text-surface-200 text-sm max-w-xs">{description}</p>
      )}
      {action}
    </div>
  );
}
