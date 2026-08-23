import { Home, Dumbbell, Bot, Apple, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';

export type TabKey = 'home' | 'workouts' | 'coach' | 'nutrition' | 'progress';

interface BottomNavProps {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
}

const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
  { key: 'home', label: 'Home', icon: <Home size={22} /> },
  { key: 'workouts', label: 'Workouts', icon: <Dumbbell size={22} /> },
  { key: 'coach', label: 'AI Coach', icon: <Bot size={22} /> },
  { key: 'nutrition', label: 'Nutrition', icon: <Apple size={22} /> },
  { key: 'progress', label: 'Progress', icon: <TrendingUp size={22} /> },
];

export function BottomNav({ activeTab, onTabChange }: BottomNavProps) {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-surface-700/70 bg-surface-950/95 shadow-[0_-12px_30px_rgba(0,0,0,0.22)] backdrop-blur-xl pb-[env(safe-area-inset-bottom)]">
      <div className="flex items-center justify-around px-2 py-2 max-w-md mx-auto">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => onTabChange(tab.key)}
              className={cn(
                'flex min-w-[56px] flex-col items-center gap-1 rounded-xl px-2 py-2 transition-all',
                isActive
                  ? 'bg-brand-500/10 text-brand-300'
                  : 'text-surface-200 hover:text-surface-100'
              )}
            >
              <div
                className={cn(
                  'transition-transform',
                  isActive && 'scale-110'
                )}
              >
                {tab.icon}
              </div>
              <span
                className={cn(
                  'text-[10px] font-medium',
                  isActive ? 'text-brand-300' : 'text-surface-200'
                )}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
