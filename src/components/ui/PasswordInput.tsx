import { forwardRef } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  showToggle: boolean;
  onToggle: () => void;
}

export const PasswordInput = forwardRef<
  HTMLInputElement,
  PasswordInputProps
>(({ showToggle, onToggle, className, ...props }, ref) => {
  return (
    <div className="relative">
      <input
        ref={ref}
        type={showToggle ? 'text' : 'password'}
        className={cn('input-field pr-12', className)}
        {...props}
      />
      <button
        type="button"
        onClick={onToggle}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-surface-200 hover:text-white transition-colors"
        tabIndex={-1}
      >
        {showToggle ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </div>
  );
});

PasswordInput.displayName = 'PasswordInput';
