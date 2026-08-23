import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Spinner } from '@/components/ui/Spinner';
import { useToastStore } from '@/stores/toast';
import { supabase } from '@/lib/supabase';
import {
  validateName,
  validateEmail,
  validatePhone,
  validatePassword,
  validateConfirmPassword,
} from '@/lib/validation';

interface SignUpProps {
  onBack: () => void;
  onSignIn: () => void;
  onSignedUp: () => void;
}

export function SignUp({ onBack, onSignIn, onSignedUp }: SignUpProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const showToast = useToastStore((s) => s.showToast);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const newErrors: Record<string, string> = {};
    const nameErr = validateName(fullName);
    const emailErr = validateEmail(email);
    const phoneErr = validatePhone(phone);
    const passErr = validatePassword(password);
    const confirmErr = validateConfirmPassword(password, confirmPassword);

    if (nameErr) newErrors.name = nameErr;
    if (emailErr) newErrors.email = emailErr;
    if (phoneErr) newErrors.phone = phoneErr;
    if (passErr) newErrors.password = passErr;
    if (confirmErr) newErrors.confirm = confirmErr;

    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setSubmitting(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            phone: phone.trim(),
          },
        },
      });

      if (error) throw error;

      if (data.user) {
        // Create profile row
        const { error: profileError } = await supabase
          .from('profiles')
          .insert({
            id: data.user.id,
            full_name: fullName.trim(),
            phone: phone.trim(),
          });

        if (profileError) {
          // Profile insert failed, but auth succeeded
          console.error('Profile creation failed:', profileError.message);
        }

        showToast('success', 'Account created successfully!');
        onSignedUp();
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Sign up failed';
      if (message.toLowerCase().includes('already registered')) {
        showToast('error', 'This email is already registered. Try signing in.');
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
      <AuthLayout
        title="Create Account"
        subtitle="Start your fitness journey today"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <input
              type="text"
              placeholder="Full name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="input-field"
              autoComplete="name"
              disabled={submitting}
            />
            {errors.name && (
              <p className="text-error text-xs mt-1.5 ml-1">{errors.name}</p>
            )}
          </div>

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
            <input
              type="tel"
              placeholder="Phone number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="input-field"
              autoComplete="tel"
              disabled={submitting}
            />
            {errors.phone && (
              <p className="text-error text-xs mt-1.5 ml-1">{errors.phone}</p>
            )}
          </div>

          <div>
            <PasswordInput
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              showToggle={showPassword}
              onToggle={() => setShowPassword(!showPassword)}
              autoComplete="new-password"
              disabled={submitting}
            />
            <p className="text-surface-400 text-xs mt-1.5 ml-1">
              Password must be at least 6 characters.
            </p>
            {errors.password && (
              <p className="text-error text-xs mt-1.5 ml-1">
                {errors.password}
              </p>
            )}
          </div>

          <div>
            <PasswordInput
              placeholder="Confirm password"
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
            className="btn-primary flex items-center justify-center gap-2 mt-6"
          >
            {submitting ? (
              <>
                <Spinner size={18} className="text-white" />
                Creating account...
              </>
            ) : (
              'Sign Up'
            )}
          </button>
        </form>

        <p className="text-center text-surface-200 text-sm mt-6">
          Already have an account?{' '}
          <button
            onClick={onSignIn}
            className="text-brand-400 font-semibold hover:text-brand-300"
          >
            Sign In
          </button>
        </p>
      </AuthLayout>
    </div>
  );
}
