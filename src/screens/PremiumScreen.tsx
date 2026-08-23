import { useState } from 'react';
import { Check, Crown, Sparkles, ArrowLeft, RefreshCw, AlertCircle } from 'lucide-react';
import { useSubscriptionStore } from '@/stores/subscription';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { Spinner } from '@/components/ui/Spinner';
import { startRazorpayCheckout } from '@/lib/razorpay';

interface PremiumScreenProps {
  onClose: () => void;
}

const proBenefits = [
  { icon: '🤖', title: 'Unlimited AI Coach', desc: 'Chat with your AI coach without limits' },
  { icon: '💪', title: 'AI Workout Generator', desc: 'Personalized workout plans built for you' },
  { icon: '📸', title: 'AI Meal Photo Scanner', desc: 'Snap a photo to log meals instantly' },
  { icon: '🍽️', title: 'AI Meal Suggestions', desc: 'Personalized meal plans and recipes' },
  { icon: '📊', title: 'Advanced Nutrition Insights', desc: 'Deep analytics on your eating habits' },
  { icon: '📈', title: 'Advanced Progress Analytics', desc: 'Trends, forecasts, and detailed reports' },
  { icon: '🎯', title: 'Body Recomposition Guidance', desc: 'Smart suggestions tailored to your goals' },
];

const freeBenefits = [
  { title: 'Basic workout tracking', desc: 'Log workouts and exercises' },
  { title: 'Basic nutrition tracking', desc: 'Manual meal logging with macros' },
  { title: 'Basic progress tracking', desc: 'Weight and step history' },
  { title: 'Manual steps', desc: 'Log your daily steps by hand' },
  { title: 'Limited AI usage', desc: 'Try the AI Coach with a message cap' },
];

const MONTHLY_PRICE = 299;
const YEARLY_PRICE = 1999;
const YEARLY_MONTHLY_EQUIVALENT = Math.round(YEARLY_PRICE / 12);
const YEARLY_SAVINGS_PERCENT = Math.round(
  ((MONTHLY_PRICE * 12 - YEARLY_PRICE) / (MONTHLY_PRICE * 12)) * 100
);

export function PremiumScreen({ onClose }: PremiumScreenProps) {
  const { subscription, isPro, refresh } = useSubscriptionStore();
  const { profile } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'yearly'>('yearly');
  const [refreshing, setRefreshing] = useState(false);
  const [processing, setProcessing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
      showToast('success', 'Subscription status refreshed');
    } catch {
      showToast('error', 'Failed to refresh subscription');
    } finally {
      setRefreshing(false);
    }
  };

  const handleUpgrade = async () => {
    if (processing) return;
    setProcessing(true);
    try {
      const result = await startRazorpayCheckout(selectedPlan, {
        name: profile?.full_name ?? undefined,
        email: undefined,
        phone: profile?.phone ?? undefined,
      });

      if (result.success) {
        showToast('success', 'Payment successful! Pro is now active.');
        await refresh();
      } else {
        const msg = result.error ?? 'Payment failed';
        if (msg.includes('not configured') || msg.includes('Payment service')) {
          showToast('info', 'Payment gateway is not yet configured. See setup instructions.');
        } else if (msg === 'Payment cancelled') {
          showToast('info', 'Payment cancelled. You remain on the Free plan.');
        } else {
          showToast('error', msg);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Payment failed';
      if (msg.includes('not configured') || msg.includes('Payment service')) {
        showToast('info', 'Payment gateway is not yet configured. See setup instructions.');
      } else {
        showToast('error', msg);
      }
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-950 overflow-y-auto bg-[radial-gradient(circle_at_50%_0%,rgba(16,185,129,0.13),transparent_28rem)]">
      {/* Header */}
      <div className="flex items-center gap-3 px-5 pt-6 pb-2">
        <button
          onClick={onClose}
          className="w-9 h-9 rounded-full bg-surface-800 flex items-center justify-center text-surface-200 hover:text-white transition-colors"
        >
          <ArrowLeft size={18} />
        </button>
      </div>

      {/* Hero */}
      <div className="relative px-6 pt-4 pb-8 text-center overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-brand-900/30 to-surface-950" />
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-64 bg-brand-500/15 rounded-full blur-3xl" />
        <div className="relative z-10">
          <div className="w-16 h-16 rounded-3xl bg-brand-500 flex items-center justify-center mx-auto mb-4 shadow-2xl shadow-brand-500/30">
            <Crown size={32} className="text-white" />
          </div>
          <h1 className="text-3xl font-extrabold text-white mb-1">FlexUp Pro</h1>
          <p className="text-brand-400 text-sm font-medium">
            Unlock your full potential
          </p>
          {isPro && subscription && (
            <div className="inline-flex items-center gap-1.5 mt-3 bg-brand-500/15 border border-brand-500/30 rounded-full px-3 py-1">
              <Crown size={14} className="text-brand-400" />
              <span className="text-brand-400 text-xs font-semibold">
                You're a Pro member
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Current subscription status */}
      {isPro && subscription && (
        <div className="px-6 pb-4">
          <div className="card-elevated space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-surface-200 text-sm">Plan</span>
              <span className="text-white font-medium text-sm capitalize">
                {subscription.billing_cycle ?? 'Pro'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-surface-200 text-sm">Status</span>
              <span className="text-white font-medium text-sm capitalize">
                {subscription.status === 'canceled' ? 'Canceled (active until expiry)' : subscription.status}
              </span>
            </div>
            {subscription.current_period_end && (
              <div className="flex items-center justify-between">
                <span className="text-surface-200 text-sm">
                  {subscription.status === 'canceled' ? 'Expires' : 'Renews'}
                </span>
                <span className="text-white font-medium text-sm">
                  {new Date(subscription.current_period_end).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
              </div>
            )}
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="w-full flex items-center justify-center gap-2 mt-2 py-2.5 rounded-2xl bg-surface-800 border border-surface-700 text-surface-100 text-sm font-medium hover:bg-surface-700 transition-colors disabled:opacity-50"
            >
              {refreshing ? <Spinner size={16} /> : <RefreshCw size={16} />}
              Refresh Subscription Status
            </button>
          </div>
        </div>
      )}

      {/* Pro benefits */}
      <div className="px-6 pb-6">
        <h2 className="text-white font-bold text-lg mb-4">Pro Benefits</h2>
        <div className="space-y-3">
          {proBenefits.map((benefit) => (
            <div
              key={benefit.title}
              className="card-elevated flex items-start gap-3"
            >
              <div className="w-10 h-10 rounded-xl bg-surface-800 flex items-center justify-center text-xl shrink-0">
                {benefit.icon}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-white font-medium text-sm">
                    {benefit.title}
                  </p>
                  <Sparkles size={14} className="text-brand-400" />
                </div>
                <p className="text-surface-200 text-xs mt-0.5">
                  {benefit.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Pricing */}
      {!isPro && (
        <div className="px-6 pb-6">
          <h2 className="text-white font-bold text-lg mb-4">Choose Your Plan</h2>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setSelectedPlan('monthly')}
              disabled={processing}
              className={`card-elevated text-center transition-all ${
                selectedPlan === 'monthly'
                  ? 'border-2 border-brand-500'
                  : 'border-2 border-transparent'
              } disabled:opacity-50`}
            >
              <p className="text-surface-200 text-xs uppercase tracking-wide mb-1">
                Monthly
              </p>
              <p className="text-3xl font-extrabold text-white">₹{MONTHLY_PRICE}</p>
              <p className="text-surface-200 text-xs">per month</p>
            </button>
            <button
              onClick={() => setSelectedPlan('yearly')}
              disabled={processing}
              className={`card-elevated text-center relative transition-all ${
                selectedPlan === 'yearly'
                  ? 'border-2 border-brand-500'
                  : 'border-2 border-transparent'
              } disabled:opacity-50`}
            >
              <div className="absolute -top-2 left-1/2 -translate-x-1/2 bg-brand-500 text-white text-[10px] font-bold px-3 py-0.5 rounded-full whitespace-nowrap">
                SAVE {YEARLY_SAVINGS_PERCENT}%
              </div>
              <p className="text-surface-200 text-xs uppercase tracking-wide mb-1">
                Yearly
              </p>
              <p className="text-3xl font-extrabold text-white">₹{YEARLY_PRICE}</p>
              <p className="text-surface-200 text-xs">
                ₹{YEARLY_MONTHLY_EQUIVALENT}/mo
              </p>
            </button>
          </div>
          <p className="text-center text-surface-200 text-xs mt-3">
            Yearly saves you ₹{(MONTHLY_PRICE * 12 - YEARLY_PRICE).toLocaleString('en-IN')} compared to monthly billing.
          </p>

          {/* CTA */}
          <div className="mt-5">
            <button
              onClick={handleUpgrade}
              disabled={processing}
              className="btn-primary flex items-center justify-center gap-2 w-full disabled:opacity-50"
            >
              {processing ? (
                <>
                  <Spinner size={18} className="text-white" />
                  Processing...
                </>
              ) : (
                <>
                  <Crown size={18} />
                  Upgrade to Pro — {selectedPlan === 'monthly' ? `₹${MONTHLY_PRICE}/month` : `₹${YEARLY_PRICE}/year`}
                </>
              )}
            </button>
            <p className="text-center text-surface-200 text-xs mt-3">
              Secure payment via Razorpay. UPI, Google Pay, PhonePe, Paytm & cards supported.
            </p>
          </div>
        </div>
      )}

      {/* Free plan */}
      <div className="px-6 pb-10">
        <h2 className="text-white font-bold text-lg mb-4">Free Plan Includes</h2>
        <div className="space-y-2">
          {freeBenefits.map((benefit) => (
            <div key={benefit.title} className="flex items-start gap-2.5">
              <div className="w-5 h-5 rounded-full bg-brand-500/20 flex items-center justify-center shrink-0 mt-0.5">
                <Check size={12} className="text-brand-400" />
              </div>
              <div>
                <p className="text-surface-100 text-sm font-medium">
                  {benefit.title}
                </p>
                <p className="text-surface-200 text-xs">{benefit.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
