import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Spinner } from '@/components/ui/Spinner';
import { useToastStore } from '@/stores/toast';
import { useAuthStore } from '@/stores/auth';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { validateEmail, validatePassword } from '@/lib/validation';

interface LoginProps {
  onBack: () => void;
  onSignUp: () => void;
  onForgotPassword: () => void;
}

export function Login({ onBack, onSignUp, onForgotPassword }: LoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const showToast = useToastStore((s) => s.showToast);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const newErrors: Record<string, string> = {};
    const emailErr = validateEmail(email);
    const passErr = validatePassword(password);
    if (emailErr) newErrors.email = emailErr;
    if (passErr) newErrors.password = passErr;
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    if (!isSupabaseConfigured) {
      showToast('error', 'Authentication is not configured for this deployment');
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (error) throw error;

      showToast('success', 'Welcome back!');
      await refreshProfile();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Login failed';
      if (
        message.toLowerCase().includes('invalid login credentials') ||
        message.toLowerCase().includes('invalid credentials')
      ) {
        showToast('error', 'Invalid email or password');
      } else {
        showToast('error', message);
      }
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
      <AuthLayout title="Welcome Back" subtitle="Sign in to continue">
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
            {errors.email && (
              <p className="text-error text-xs mt-1.5 ml-1">{errors.email}</p>
            )}
          </div>

          <div>
            <PasswordInput
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              showToggle={showPassword}
              onToggle={() => setShowPassword(!showPassword)}
              autoComplete="current-password"
              disabled={submitting}
            />
            {errors.password && (
              <p className="text-error text-xs mt-1.5 ml-1">
                {errors.password}
              </p>
            )}
          </div>

          <button
            onClick={onForgotPassword}
            type="button"
            className="text-brand-400 text-sm font-medium hover:text-brand-300 transition-colors"
          >
            Forgot password?
          </button>

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary flex items-center justify-center gap-2 mt-2"
          >
            {submitting ? (
              <>
                <Spinner size={18} className="text-white" />
                Signing in...
              </>
            ) : (
              'Sign In'
            )}
          </button>
        </form>

        <p className="text-center text-surface-200 text-sm mt-6">
          Don't have an account?{' '}
          <button
            onClick={onSignUp}
            className="text-brand-400 font-semibold hover:text-brand-300"
          >
            Sign Up
          </button>
        </p>
      </AuthLayout>
    </div>
  );
}
