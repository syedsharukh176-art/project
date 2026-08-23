import { useState, useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { Pedometer } from 'capacitor-pedometer';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { FullScreenSpinner } from '@/components/ui/Spinner';
import { ToastContainer } from '@/components/ui/Toast';
import { Welcome } from '@/components/auth/Welcome';
import { SignUp } from '@/components/auth/SignUp';
import { Login } from '@/components/auth/Login';
import { ForgotPassword } from '@/components/auth/ForgotPassword';
import { ResetPassword } from '@/components/auth/ResetPassword';
import { Onboarding } from '@/components/Onboarding';
import { BottomNav } from '@/components/layout/BottomNav';
import type { TabKey } from '@/components/layout/BottomNav';
import { HomeScreen } from '@/screens/HomeScreen';
import { WorkoutsScreen } from '@/screens/WorkoutsScreen';
import { NutritionScreen } from '@/screens/NutritionScreen';
import { ProgressScreen } from '@/screens/ProgressScreen';
import { CoachScreen } from '@/screens/CoachScreen';
import { PremiumScreen } from '@/screens/PremiumScreen';
import { ProfileScreen } from '@/screens/ProfileScreen';
import { todayISO } from '@/lib/utils';

type AuthView = 'welcome' | 'signup' | 'login' | 'forgot' | 'reset';

function App() {
  const { session, user, profile, loading, profileLoading, init, signOut } = useAuthStore();
  const { toasts, dismissToast } = useToastStore();
  const [authView, setAuthView] = useState<AuthView>('welcome');
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [showProfile, setShowProfile] = useState(false);
  const [showPremium, setShowPremium] = useState(false);

  useEffect(() => {
    init();
  }, [init]);

  useEffect(() => {
    if (!user || !Capacitor.isNativePlatform()) return;

    let cancelled = false;
    let pollId: number | undefined;
    let started = false;

    const syncDeviceSteps = async () => {
      try {
        const { available } = await Pedometer.isAvailable();
        if (!available || cancelled) return;

        const permission = await Pedometer.checkPermissions();
        if (permission !== 'granted') await Pedometer.requestPermissions();

        if (!started) {
          await Pedometer.start();
          started = true;
        }
        const result = await Pedometer.getStepCount() as {
          steps: number;
          rawSteps?: number;
        };
        if (cancelled || !Number.isFinite(result.steps)) return;

        const today = todayISO();
        const rawSteps = result.rawSteps;
        const baselineKey = `flexup-step-baseline:${user.id}:${today}`;
        const storedBaseline = localStorage.getItem(baselineKey);
        const baseline =
          Capacitor.getPlatform() === 'android' && rawSteps !== undefined
            ? storedBaseline === null ? rawSteps : Number(storedBaseline)
            : 0;

        if (storedBaseline === null && rawSteps !== undefined) {
          localStorage.setItem(baselineKey, String(rawSteps));
        }

        const steps = Math.max(0, Math.round(
          Capacitor.getPlatform() === 'android' && rawSteps !== undefined
            ? rawSteps - baseline
            : result.steps
        ));
        const { error } = await supabase.from('step_records').upsert(
          { user_id: user.id, recorded_at: today, steps, source: 'auto' },
          { onConflict: 'user_id,recorded_at' }
        );
        if (error) throw error;
      } catch {
        // Manual logging remains available when sensor access fails.
      }
    };

    void syncDeviceSteps();
    pollId = window.setInterval(() => void syncDeviceSteps(), 10000);

    return () => {
      cancelled = true;
      if (pollId !== undefined) window.clearInterval(pollId);
      void Pedometer.stop();
    };
  }, [user]);

  // Show loading spinner while session is being restored
  if (loading) {
    return <FullScreenSpinner label="Loading FlexUp..." />;
  }

  // User is not authenticated — show auth flow
  if (!session || !user) {
    // Check if this is a password reset redirect
    const hashParams = new URLSearchParams(window.location.hash.substring(1));
    const isResetRedirect =
      hashParams.get('type') === 'recovery' ||
      (window.location.pathname.includes('reset') && !!session);

    if (isResetRedirect) {
      return (
        <>
          <ResetPassword onBack={() => signOut()} />
          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        </>
      );
    }

    let authContent: React.ReactNode;
    switch (authView) {
      case 'signup':
        authContent = (
          <SignUp
            onBack={() => setAuthView('welcome')}
            onSignIn={() => setAuthView('login')}
            onSignedUp={() => setAuthView('login')}
          />
        );
        break;
      case 'login':
        authContent = (
          <Login
            onBack={() => setAuthView('welcome')}
            onSignUp={() => setAuthView('signup')}
            onForgotPassword={() => setAuthView('forgot')}
          />
        );
        break;
      case 'forgot':
        authContent = (
          <ForgotPassword onBack={() => setAuthView('login')} />
        );
        break;
      case 'reset':
        authContent = (
          <ResetPassword onBack={() => setAuthView('login')} />
        );
        break;
      default:
        authContent = (
          <Welcome
            onGetStarted={() => setAuthView('signup')}
            onSignIn={() => setAuthView('login')}
          />
        );
    }

    return (
      <>
        {authContent}
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Profile is still loading after auth — show spinner
  if (!profile && profileLoading) {
    return (
      <>
        <FullScreenSpinner label="Loading your profile..." />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // User is authenticated but has no profile or hasn't completed onboarding
  if (!profile || !profile.onboarding_completed) {
    return (
      <>
        <Onboarding
          onComplete={() => {}}
          onBack={() => signOut()}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Premium screen (full-screen overlay)
  if (showPremium) {
    return (
      <>
        <PremiumScreen onClose={() => setShowPremium(false)} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Profile screen (full-screen overlay)
  if (showProfile) {
    return (
      <>
        <ProfileScreen
          onBack={() => setShowProfile(false)}
          onOpenPremium={() => {
            setShowProfile(false);
            setShowPremium(true);
          }}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Main app with bottom navigation
  let screenContent: React.ReactNode;
  switch (activeTab) {
    case 'workouts':
      screenContent = <WorkoutsScreen onUpgrade={() => setShowPremium(true)} />;
      break;
    case 'nutrition':
      screenContent = <NutritionScreen onUpgrade={() => setShowPremium(true)} />;
      break;
    case 'progress':
      screenContent = <ProgressScreen onUpgrade={() => setShowPremium(true)} />;
      break;
    case 'coach':
      screenContent = <CoachScreen onBack={() => setActiveTab('home')} onUpgrade={() => setShowPremium(true)} />;
      break;
    default:
      screenContent = (
        <HomeScreen
          onOpenSettings={() => setShowProfile(true)}
          onNavigate={setActiveTab}
        />
      );
  }

  return (
    <>
      <div className="min-h-screen bg-surface-950/70 pb-20">
        {screenContent}
      </div>
      <BottomNav activeTab={activeTab} onTabChange={setActiveTab} />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default App;
