import { useState } from 'react';
import { ChevronLeft, MailCheck } from 'lucide-react';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { Spinner } from '@/components/ui/Spinner';
import { useToastStore } from '@/stores/toast';
import { supabase } from '@/lib/supabase';
import { validateEmail } from '@/lib/validation';

interface ForgotPasswordProps {
  onBack: () => void;
}

export function ForgotPassword({ onBack }: ForgotPasswordProps) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const showToast = useToastStore((s) => s.showToast);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailErr = validateEmail(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    setError(null);
    setSubmitting(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase()
      );
      if (error) throw error;
      setSent(true);
      showToast('success', 'Reset link sent to your email');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to send reset link';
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
        title="Reset Password"
        subtitle="We'll send a reset link to your email"
      >
        {sent ? (
          <div className="flex flex-col items-center text-center gap-4 py-8">
            <div className="w-16 h-16 rounded-full bg-brand-500/10 flex items-center justify-center">
              <MailCheck size={32} className="text-brand-400" />
            </div>
            <div className="space-y-1">
              <p className="text-white font-semibold">Check your email</p>
              <p className="text-surface-200 text-sm max-w-xs">
                We sent a password reset link to{' '}
                <span className="text-brand-400 font-medium">{email}</span>.
                Click the link in the email to reset your password.
              </p>
            </div>
            <button
              onClick={onBack}
              className="btn-secondary mt-4 max-w-xs"
            >
              Back to Sign In
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <input
                type="email"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field"
                autoComplete="email"
                disabled={submitting}
              />
              {error && (
                <p className="text-error text-xs mt-1.5 ml-1">{error}</p>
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
                  Sending link...
                </>
              ) : (
                'Send Reset Link'
              )}
            </button>
          </form>
        )}
      </AuthLayout>
    </div>
  );
}
