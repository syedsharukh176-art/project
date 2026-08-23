import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Spinner } from '@/components/ui/Spinner';
import { useToastStore } from '@/stores/toast';
import { useAuthStore } from '@/stores/auth';
import { supabase } from '@/lib/supabase';
import {
  validatePassword,
  validateConfirmPassword,
} from '@/lib/validation';

interface ResetPasswordProps {
  onBack: () => void;
}

export function ResetPassword({ onBack }: ResetPasswordProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const showToast = useToastStore((s) => s.showToast);
  const signOut = useAuthStore((s) => s.signOut);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const newErrors: Record<string, string> = {};
    const passErr = validatePassword(password);
    const confirmErr = validateConfirmPassword(password, confirmPassword);
    if (passErr) newErrors.password = passErr;
    if (confirmErr) newErrors.confirm = confirmErr;
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      showToast('success', 'Password updated successfully');
      await signOut();
      onBack();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to reset password';
      showToast('error', message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-950">
      <button
        onClick={onBack}
        className="absolute top-4 left-4 z-10 w-10 h-10 rounded-full bg-surface-800/80 flex items-center justify-center text-surface-100 hover:bg-surface-700 transition-colors"
      >
        <ChevronLeft size={22} />
      </button>
      <AuthLayout
        title="Set New Password"
        subtitle="Enter your new password below"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <PasswordInput
              placeholder="New password (min 8 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              showToggle={showPassword}
              onToggle={() => setShowPassword(!showPassword)}
              autoComplete="new-password"
              disabled={submitting}
            />
            {errors.password && (
              <p className="text-error text-xs mt-1.5 ml-1">
                {errors.password}
              </p>
            )}
          </div>

          <div>
            <PasswordInput
              placeholder="Confirm new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              showToggle={showConfirm}
              onToggle={() => setShowConfirm(!showConfirm)}
              autoComplete="new-password"
              disabled={submitting}
            />
            {errors.confirm && (
              <p className="text-error text-xs mt-1.5 ml-1">
                {errors.confirm}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary flex items-center justify-center gap-2 mt-2"
          >
            {submitting ? (
              <>
                <Spinner size={18} className="text-white" />
                Updating...
              </>
            ) : (
              'Update Password'
            )}
          </button>
        </form>
      </AuthLayout>
    </div>
  );
}
