import { useState, useMemo } from 'react';
import {
  Plus,
  Flame,
  Egg,
  Wheat,
  Droplet,
  Trash2,
  Coffee,
  Sun,
  Moon,
  Cookie,
  Sparkles,
  Camera,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/auth';
import { useSubscriptionStore } from '@/stores/subscription';
import { useToastStore } from '@/stores/toast';
import { useTodayData, calculateNutritionTotals } from '@/lib/hooks';
import { InlineSpinner, Spinner } from '@/components/ui/Spinner';
import { ErrorState, EmptyState } from '@/components/ui/States';
import { Modal } from '@/components/ui/Modal';
import { ProGate } from '@/components/ui/ProGate';
import { ProgressRing, ProgressBar } from '@/components/ui/Progress';
import { MealSuggestionsModal } from '@/components/nutrition/MealSuggestionsModal';
import { MealScannerModal } from '@/components/nutrition/MealScannerModal';
import { canUseFreeFeature, hasReachedFreeFeatureLimit } from '@/lib/usage';
import { formatTime } from '@/lib/utils';
import type { Meal, MealType, MealInsert } from '@/lib/types';

const mealTypes: {
  value: MealType;
  label: string;
  icon: React.ReactNode;
}[] = [
  { value: 'breakfast', label: 'Breakfast', icon: <Coffee size={20} /> },
  { value: 'lunch', label: 'Lunch', icon: <Sun size={20} /> },
  { value: 'dinner', label: 'Dinner', icon: <Moon size={20} /> },
  { value: 'snack', label: 'Snacks', icon: <Cookie size={20} /> },
];

interface NutritionScreenProps {
  onUpgrade: () => void;
}

export function NutritionScreen({ onUpgrade }: NutritionScreenProps) {
  const { profile, user } = useAuthStore();
  const { isPro } = useSubscriptionStore();
  const { meals, loading, error, refetch } = useTodayData();
  const showToast = useToastStore((s) => s.showToast);
  const scannerLocked = !isPro && hasReachedFreeFeatureLimit('mealScanner', user?.id, false);
  const suggestionsLocked = !isPro && hasReachedFreeFeatureLimit('mealSuggestions', user?.id, false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showSuggestionsModal, setShowSuggestionsModal] = useState(false);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [showProUpgrade, setShowProUpgrade] = useState(false);
  const [proFeatureName, setProFeatureName] = useState('');
  const [selectedMealType, setSelectedMealType] = useState<MealType>('breakfast');
  const [mealName, setMealName] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [saving, setSaving] = useState(false);

  const totals = useMemo(() => calculateNutritionTotals(meals), [meals]);
  const calorieTarget = profile?.calorie_target ?? 0;
  const caloriesRemaining = Math.max(0, calorieTarget - totals.calories);
  const proteinRemaining = Math.max(0, (profile?.protein_target_g ?? 0) - totals.protein);
  const carbsRemaining = Math.max(0, (profile?.carbs_target_g ?? 0) - totals.carbs);
  const fatRemaining = Math.max(0, (profile?.fat_target_g ?? 0) - totals.fat);

  const mealsByType = useMemo(() => {
    const grouped: Record<MealType, Meal[]> = {
      breakfast: [],
      lunch: [],
      dinner: [],
      snack: [],
    };
    meals.forEach((m) => grouped[m.meal_type].push(m));
    return grouped;
  }, [meals]);

  const addMealToDb = async (insert: MealInsert): Promise<void> => {
    const { error } = await supabase.from('meals').insert(insert);
    if (error) throw error;
    refetch();
  };

  const handleAddMeal = async () => {
    if (!mealName.trim() || !calories) return;
    setSaving(true);
    try {
      await addMealToDb({
        meal_type: selectedMealType,
        name: mealName.trim(),
        calories: parseInt(calories),
        protein_g: protein ? parseFloat(protein) : 0,
        carbs_g: carbs ? parseFloat(carbs) : 0,
        fat_g: fat ? parseFloat(fat) : 0,
      });
      showToast('success', 'Meal added!');
      setShowAddModal(false);
      setMealName('');
      setCalories('');
      setProtein('');
      setCarbs('');
      setFat('');
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to add meal'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMeal = async (mealId: string) => {
    try {
      const { error } = await supabase.from('meals').delete().eq('id', mealId);
      if (error) throw error;
      refetch();
      showToast('success', 'Meal removed');
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to delete meal'
      );
    }
  };

  const openAddModal = (type: MealType) => {
    setSelectedMealType(type);
    setShowAddModal(true);
  };

  if (loading) return <InlineSpinner label="Loading nutrition..." />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  return (
    <div className="mx-auto max-w-2xl px-5 pt-7 pb-5 space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Nutrition</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (isPro || canUseFreeFeature('mealScanner', user?.id, false)) {
                setShowScannerModal(true);
              } else {
                setProFeatureName('AI Meal Photo Scanner');
                setShowProUpgrade(true);
              }
            }}
            aria-label="Scan Meal"
            title="Scan Meal"
            className="w-10 h-10 rounded-xl bg-surface-800 border border-surface-700/70 flex items-center justify-center text-surface-100 hover:bg-surface-700 transition-colors"
          >
            <Camera size={18} />
          </button>
          <button
            onClick={() => {
              if (isPro || canUseFreeFeature('mealSuggestions', user?.id, false)) {
                setShowSuggestionsModal(true);
              } else {
                setProFeatureName('AI Meal Suggestions');
                setShowProUpgrade(true);
              }
            }}
            className="flex items-center gap-1.5 bg-brand-500 hover:bg-brand-400 text-surface-950 text-sm font-bold rounded-xl px-4 py-2.5 transition-colors"
          >
            <Sparkles size={16} />
            Suggest a Meal
          </button>
        </div>
      </div>

      {/* Calorie summary */}
      <div className="card relative overflow-hidden">
        <div className="absolute -top-8 -right-8 w-32 h-32 bg-brand-500/10 rounded-full blur-2xl" />
        <div className="relative flex items-center gap-5">
          <ProgressRing
            value={totals.calories}
            max={calorieTarget || 1}
            size={110}
            strokeWidth={10}
          >
            <div className="text-center">
              <p className="text-2xl font-bold text-white">{totals.calories}</p>
              <p className="text-surface-200 text-[10px] uppercase tracking-wide">
                eaten
              </p>
            </div>
          </ProgressRing>
          <div className="flex-1 space-y-2">
            <div>
              <p className="text-surface-200 text-xs">Remaining</p>
              <p className="text-white font-bold text-lg">
                {caloriesRemaining} kcal
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-brand-400 text-sm">
              <Flame size={16} />
              <span>
                Target: {calorieTarget || '—'} kcal
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Macros */}
      <div className="grid grid-cols-3 gap-3">
        <MacroSummary
          icon={<Egg size={16} />}
          label="Protein"
          value={Math.round(totals.protein)}
          target={profile?.protein_target_g}
          color="#10b981"
        />
        <MacroSummary
          icon={<Wheat size={16} />}
          label="Carbs"
          value={Math.round(totals.carbs)}
          target={profile?.carbs_target_g}
          color="#f59e0b"
        />
        <MacroSummary
          icon={<Droplet size={16} />}
          label="Fat"
          value={Math.round(totals.fat)}
          target={profile?.fat_target_g}
          color="#3b82f6"
        />
      </div>

      {/* Meal sections */}
      <div className="space-y-4">
        {mealTypes.map((mt) => {
          const mealList = mealsByType[mt.value];
          const sectionCalories = mealList.reduce(
            (sum, m) => sum + m.calories,
            0
          );
          return (
            <div key={mt.value}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-brand-400">{mt.icon}</span>
                  <h3 className="text-white font-medium text-sm">
                    {mt.label}
                  </h3>
                  {mealList.length > 0 && (
                    <span className="text-surface-200 text-xs">
                      {sectionCalories} kcal
                    </span>
                  )}
                </div>
                <button
                  onClick={() => openAddModal(mt.value)}
                  className="w-8 h-8 rounded-full bg-surface-800 flex items-center justify-center text-surface-100 hover:bg-surface-700 transition-colors"
                >
                  <Plus size={18} />
                </button>
              </div>
              {mealList.length === 0 ? (
                <div className="card py-4">
                  <p className="text-surface-200 text-sm text-center">
                    No {mt.label.toLowerCase()} logged
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {mealList.map((meal) => (
                    <div
                      key={meal.id}
                      className="card-elevated flex items-center justify-between py-3.5"
                    >
                      <div className="flex-1">
                        <p className="text-white text-sm font-medium">
                          {meal.name}
                        </p>
                        <p className="text-surface-200 text-xs mt-0.5">
                          {meal.calories} kcal ·{' '}
                          {Math.round(meal.protein_g)}p ·{' '}
                          {Math.round(meal.carbs_g)}c ·{' '}
                          {Math.round(meal.fat_g)}f
                        </p>
                        <p className="text-surface-200 text-[10px] mt-0.5">
                          {formatTime(meal.logged_at)}
                        </p>
                      </div>
                      <button
                        onClick={() => handleDeleteMeal(meal.id)}
                        className="text-surface-200 hover:text-error transition-colors p-1"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add meal modal */}
      <Modal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        title={`Add ${mealTypes.find((m) => m.value === selectedMealType)?.label}`}
      >
        <div className="space-y-4">
          <div>
            <label className="text-surface-100 text-sm font-medium mb-2 block">
              Meal Type
            </label>
            <div className="grid grid-cols-4 gap-2">
              {mealTypes.map((mt) => (
                <button
                  key={mt.value}
                  onClick={() => setSelectedMealType(mt.value)}
                  className={`flex flex-col items-center gap-1 py-2.5 rounded-2xl border transition-all ${
                    selectedMealType === mt.value
                      ? 'bg-brand-500/10 border-brand-500 text-brand-400'
                      : 'bg-surface-850 border-surface-700 text-surface-200'
                  }`}
                >
                  {mt.icon}
                  <span className="text-[10px] font-medium">{mt.label}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="text-surface-100 text-sm font-medium mb-2 block">
              Food Name
            </label>
            <input
              type="text"
              placeholder="e.g. Oatmeal with berries"
              value={mealName}
              onChange={(e) => setMealName(e.target.value)}
              className="input-field"
              autoFocus
            />
          </div>
          <div>
            <label className="text-surface-100 text-sm font-medium mb-2 block">
              Calories (kcal)
            </label>
            <input
              type="number"
              inputMode="numeric"
              placeholder="e.g. 350"
              value={calories}
              onChange={(e) => setCalories(e.target.value)}
              className="input-field"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-surface-100 text-xs font-medium mb-1.5 block">
                Protein (g)
              </label>
              <input
                type="number"
                inputMode="decimal"
                placeholder="0"
                value={protein}
                onChange={(e) => setProtein(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label className="text-surface-100 text-xs font-medium mb-1.5 block">
                Carbs (g)
              </label>
              <input
                type="number"
                inputMode="decimal"
                placeholder="0"
                value={carbs}
                onChange={(e) => setCarbs(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label className="text-surface-100 text-xs font-medium mb-1.5 block">
                Fat (g)
              </label>
              <input
                type="number"
                inputMode="decimal"
                placeholder="0"
                value={fat}
                onChange={(e) => setFat(e.target.value)}
                className="input-field"
              />
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <button
              onClick={() => setShowAddModal(false)}
              className="btn-secondary flex-1"
            >
              Cancel
            </button>
            <button
              onClick={handleAddMeal}
              disabled={!mealName.trim() || !calories || saving}
              className="btn-primary flex-1 flex items-center justify-center gap-2"
            >
              {saving ? (
                <>
                  <Spinner size={18} className="text-white" />
                  Adding...
                </>
              ) : (
                'Add Meal'
              )}
            </button>
          </div>
        </div>
      </Modal>

      <MealSuggestionsModal
        open={showSuggestionsModal}
        onClose={() => setShowSuggestionsModal(false)}
        onAddMeal={addMealToDb}
      />

      <MealScannerModal
        open={showScannerModal}
        onClose={() => setShowScannerModal(false)}
        onAddMeal={addMealToDb}
      />

      <Modal
        open={showProUpgrade}
        onClose={() => setShowProUpgrade(false)}
        title={proFeatureName}
      >
        <ProGate
          featureName={proFeatureName}
          description={proFeatureName === 'AI Meal Photo Scanner' ? 'Snap a photo of your meal and let AI estimate the calories and macros instantly.' : 'Get personalized meal suggestions and recipes tailored to your fitness goals.'}
          onUpgrade={() => {
            setShowProUpgrade(false);
            onUpgrade();
          }}
        />
      </Modal>
    </div>
  );
}

interface MacroSummaryProps {
  icon: React.ReactNode;
  label: string;
  value: number;
  target: number | null | undefined;
  color: string;
}

function MacroSummary({ icon, label, value, target, color }: MacroSummaryProps) {
  return (
    <div className="card-elevated p-3.5">
      <div
        className="w-7 h-7 rounded-lg flex items-center justify-center mb-1.5"
        style={{ backgroundColor: `${color}20` }}
      >
        <span style={{ color }}>{icon}</span>
      </div>
      <p className="text-surface-200 text-xs">{label}</p>
      <p className="text-white font-bold">
        {value}
        <span className="text-surface-200 text-xs font-normal">
          {' '}
          / {target ?? '—'}g
        </span>
      </p>
      <ProgressBar value={value} max={target ?? 1} color={color} className="mt-1.5" />
    </div>
  );
}
