import { useState } from 'react';
import { Sparkles, Plus, Coffee, Sun, Moon, Cookie } from 'lucide-react';
import { getMealSuggestions } from '@/lib/gemini';
import type { MealSuggestion } from '@/lib/gemini';
import { useAuthStore } from '@/stores/auth';
import { useSubscriptionStore } from '@/stores/subscription';
import { useToastStore } from '@/stores/toast';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/Spinner';
import { canUseFreeFeature, recordSuccessfulFeatureUsage } from '@/lib/usage';
import type { MealType, MealInsert } from '@/lib/types';

interface MealSuggestionsModalProps {
  open: boolean;
  onClose: () => void;
  onAddMeal: (meal: MealInsert) => Promise<void>;
  remainingCalories?: number;
  remainingProtein?: number;
  remainingCarbs?: number;
  remainingFat?: number;
}

const mealTypeOptions: { value: MealType; label: string; icon: React.ReactNode }[] = [
  { value: "breakfast", label: "Breakfast", icon: <Coffee size={16} /> },
  { value: "lunch", label: "Lunch", icon: <Sun size={16} /> },
  { value: "dinner", label: "Dinner", icon: <Moon size={16} /> },
  { value: "snack", label: "Snack", icon: <Cookie size={16} /> },
];

const quickPrompts = [
  "Suggest a high-protein breakfast",
  "Give me a 500 calorie lunch",
  "Suggest meals for muscle gain",
  "Give me a fat-loss dinner",
];

export function MealSuggestionsModal({ open, onClose, onAddMeal, remainingCalories, remainingProtein, remainingCarbs, remainingFat }: MealSuggestionsModalProps) {
  const { profile, user } = useAuthStore();
  const { isPro } = useSubscriptionStore();
  const showToast = useToastStore((s) => s.showToast);
  const [prompt, setPrompt] = useState('');
  const [mealType, setMealType] = useState<MealType>("breakfast");
  const [suggestions, setSuggestions] = useState<MealSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<number | null>(null);

  const handleGetSuggestions = async () => {
    if (!prompt.trim() || loading) return;
    if (!isPro && user && !canUseFreeFeature('mealSuggestions', user.id, isPro)) {
      setError('You have reached your 2 free meal suggestions. Upgrade to Pro to keep going.');
      return;
    }

    setLoading(true);
    setError(null);
    setSuggestions([]);
    try {
      const macroContext: string[] = [];
      if (remainingCalories != null && remainingCalories > 0) {
        macroContext.push(`Remaining calories: ${remainingCalories} kcal`);
      }
      if (remainingProtein != null && remainingProtein > 0) {
        macroContext.push(`Remaining protein: ${remainingProtein}g`);
      }
      if (remainingCarbs != null && remainingCarbs > 0) {
        macroContext.push(`Remaining carbs: ${remainingCarbs}g`);
      }
      if (remainingFat != null && remainingFat > 0) {
        macroContext.push(`Remaining fat: ${remainingFat}g`);
      }
      const fullPrompt = macroContext.length > 0
        ? `${prompt.trim()}\n\nNutrition context for suggestions:\n${macroContext.join('\n')}`
        : prompt.trim();
      const result = await getMealSuggestions(fullPrompt, profile);

      if (!isPro && user) {
        const recorded = recordSuccessfulFeatureUsage('mealSuggestions', user.id, isPro);
        if (!recorded) {
          setError('You have reached your 2 free meal suggestions. Upgrade to Pro to keep going.');
          return;
        }
      }

      setSuggestions(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get suggestions');
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = async (suggestion: MealSuggestion, index: number) => {
    setAdding(index);
    try {
      await onAddMeal({
        meal_type: mealType,
        name: suggestion.name,
        calories: Math.round(suggestion.calories),
        protein_g: Math.round(suggestion.protein_g),
        carbs_g: Math.round(suggestion.carbs_g),
        fat_g: Math.round(suggestion.fat_g),
      });
      showToast("success", "Meal added to nutrition!");
      onClose();
      setPrompt("");
      setSuggestions([]);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to add meal");
    } finally {
      setAdding(null);
    }
  };

  const handleClose = () => {
    onClose();
    setPrompt("");
    setSuggestions([]);
    setError(null);
  };

  return (
    <Modal open={open} onClose={handleClose} title="AI Meal Suggestions">
      <div className="space-y-4">
        {/* Meal type selector */}
        <div>
          <label className="text-surface-100 text-sm font-medium mb-2 block">
            Meal Type
          </label>
          <div className="grid grid-cols-4 gap-2">
            {mealTypeOptions.map((opt) => (
              <button
                key={opt.value}
                onClick={() => setMealType(opt.value)}
                className={`flex flex-col items-center gap-1 py-2.5 rounded-2xl border transition-all ${
                  mealType === opt.value
                    ? "bg-brand-500/10 border-brand-500 text-brand-400"
                    : "bg-surface-850 border-surface-700 text-surface-200"
                }`}
              >
                {opt.icon}
                <span className="text-[10px] font-medium">{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Prompt input */}
        <div>
          <label className="text-surface-100 text-sm font-medium mb-2 block">
            What kind of meal are you looking for?
          </label>
          <input
            type="text"
            placeholder="e.g. Suggest a high-protein breakfast"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleGetSuggestions();
              }
            }}
            className="input-field"
            autoFocus
          />
        </div>

        {/* Quick prompts */}
        <div className="flex flex-wrap gap-2">
          {quickPrompts.map((q) => (
            <button
              key={q}
              onClick={() => setPrompt(q)}
              className="text-xs font-medium px-3 py-1.5 rounded-xl bg-surface-850 border border-surface-700 text-surface-200 hover:border-brand-500/50 transition-colors"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Get suggestions button */}
        <button
          onClick={handleGetSuggestions}
          disabled={!prompt.trim() || loading}
          className="btn-primary flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <Spinner size={18} className="text-white" />
              Getting suggestions...
            </>
          ) : (
            <>
              <Sparkles size={18} />
              Get Suggestions
            </>
          )}
        </button>

        {/* Error */}
        {error && (
          <p className="text-error text-sm text-center bg-error/10 rounded-2xl px-4 py-3">
            {error}
          </p>
        )}

        {/* Results */}
        {suggestions.length > 0 && (
          <div className="space-y-3 pt-2">
            <p className="text-surface-100 text-sm font-medium">
              {suggestions.length} suggestions found
            </p>
            {suggestions.map((s, i) => (
              <div key={i} className="card-elevated space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-white font-medium text-sm">{s.name}</p>
                  <button
                    onClick={() => handleAdd(s, i)}
                    disabled={adding === i}
                    className="flex items-center gap-1 bg-brand-500/10 border border-brand-500/30 text-brand-400 text-xs font-semibold rounded-xl px-3 py-1.5 hover:bg-brand-500/20 transition-colors disabled:opacity-50 shrink-0"
                  >
                    {adding === i ? <Spinner size={14} /> : <Plus size={14} />}
                    Add
                  </button>
                </div>
                <p className="text-surface-200 text-xs">
                  {Math.round(s.calories)} kcal · {Math.round(s.protein_g)}p ·{" "}
                  {Math.round(s.carbs_g)}c · {Math.round(s.fat_g)}f
                </p>
                {s.description && (
                  <p className="text-surface-200 text-xs">{s.description}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
