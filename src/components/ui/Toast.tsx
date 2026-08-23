import { useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastData {
  id: string;
  type: ToastType;
  message: string;
  duration?: number;
}

interface ToastProps {
  toast: ToastData;
  onDismiss: (id: string) => void;
}

const icons: Record<ToastType, React.ReactNode> = {
  success: <CheckCircle2 size={20} className="text-success" />,
  error: <XCircle size={20} className="text-error" />,
  info: <Info size={20} className="text-blue-400" />,
  warning: <AlertCircle size={20} className="text-warning" />,
};

const borders: Record<ToastType, string> = {
  success: 'border-success/30',
  error: 'border-error/30',
  info: 'border-blue-400/30',
  warning: 'border-warning/30',
};

export function Toast({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(
      () => onDismiss(toast.id),
      toast.duration ?? 3500
    );
    return () => clearTimeout(timer);
  }, [toast.id, toast.duration, onDismiss]);

  return (
    <div
      className={cn(
        'flex items-start gap-3 bg-surface-850/95 border rounded-xl px-4 py-3 shadow-[0_12px_32px_rgba(0,0,0,0.35)] animate-slide-up backdrop-blur-xl',
        borders[toast.type]
      )}
    >
      <div className="mt-0.5">{icons[toast.type]}</div>
      <p className="text-surface-100 text-sm flex-1">{toast.message}</p>
    </div>
  );
}

interface ToastContainerProps {
  toasts: ToastData[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-24 left-0 right-0 z-50 flex flex-col items-center gap-2 px-4 pointer-events-none">
      {toasts.map((toast) => (
        <div key={toast.id} className="w-full max-w-sm pointer-events-auto">
          <Toast toast={toast} onDismiss={onDismiss} />
        </div>
      ))}
    </div>
  );
}
