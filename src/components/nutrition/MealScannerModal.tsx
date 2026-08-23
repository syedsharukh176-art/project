import { useState } from 'react';
import { Camera, Upload, Check } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { analyzeMealPhoto } from '@/lib/gemini';
import type { PhotoAnalysis } from '@/lib/gemini';
import { useAuthStore } from '@/stores/auth';
import { useSubscriptionStore } from '@/stores/subscription';
import { useToastStore } from '@/stores/toast';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/Spinner';
import { canUseFreeFeature, recordSuccessfulFeatureUsage } from '@/lib/usage';
import type { MealType, MealInsert } from '@/lib/types';
import { takeOrPickPhoto } from '@/lib/platform';

interface MealScannerModalProps {
  open: boolean;
  onClose: () => void;
  onAddMeal: (meal: MealInsert) => Promise<void>;
}

const mealTypeOptions: { value: MealType; label: string }[] = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snack", label: "Snack" },
];

export function MealScannerModal({ open, onClose, onAddMeal }: MealScannerModalProps) {
  const { profile, user } = useAuthStore();
  const { isPro } = useSubscriptionStore();
  const showToast = useToastStore((s) => s.showToast);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageData, setImageData] = useState<{ data: string; mimeType: string } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<PhotoAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mealType, setMealType] = useState<MealType>("breakfast");
  const [confirming, setConfirming] = useState(false);
  const [selecting, setSelecting] = useState(false);

  const handleSelectPhoto = async () => {
    setSelecting(true);
    setError(null);
    setAnalysis(null);
    try {
      const photo = await takeOrPickPhoto();
      if (!photo) {
        if (!Capacitor.isNativePlatform()) {
          showToast("error", "Image too large. Please select an image under 4MB.");
        }
        return;
      }
      setImagePreview(photo.previewUrl);
      setImageData({ data: photo.base64, mimeType: photo.mimeType });
    } catch {
      showToast("error", "Failed to read image");
    } finally {
      setSelecting(false);
    }
  };

  const handleAnalyze = async () => {
    if (!imageData || analyzing) return;
    if (!isPro && user && !canUseFreeFeature('mealScanner', user.id, isPro)) {
      setError('You have reached your 2 free meal scans. Upgrade to Pro to keep going.');
      setAnalysis(null);
      return;
    }

    setAnalyzing(true);
    setError(null);
    try {
      const result = await analyzeMealPhoto(imageData.data, imageData.mimeType, profile);

      if (!isPro && user) {
        const recorded = recordSuccessfulFeatureUsage('mealScanner', user.id, isPro);
        if (!recorded) {
          setError('You have reached your 2 free meal scans. Upgrade to Pro to keep going.');
          setAnalysis(null);
          return;
        }
      }

      setAnalysis(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze photo');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirm = async () => {
    if (!analysis || confirming) return;
    setConfirming(true);
    try {
      await onAddMeal({
        meal_type: mealType,
        name: analysis.description || "Scanned Meal",
        calories: Math.round(analysis.calories),
        protein_g: Math.round(analysis.protein_g),
        carbs_g: Math.round(analysis.carbs_g),
        fat_g: Math.round(analysis.fat_g),
      });
      showToast("success", "Meal added to nutrition!");
      handleReset();
      onClose();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to add meal");
    } finally {
      setConfirming(false);
    }
  };

  const handleReset = () => {
    setImagePreview(null);
    setImageData(null);
    setAnalysis(null);
    setError(null);
  };

  const handleClose = () => {
    handleReset();
    onClose();
  };

  return (
    <Modal open={open} onClose={handleClose} title="Scan Meal Photo">
      <div className="space-y-4">
        {/* Image preview / upload button */}
        {!imagePreview ? (
          <button
            onClick={handleSelectPhoto}
            disabled={selecting}
            className="w-full flex flex-col items-center gap-3 py-10 rounded-3xl border-2 border-dashed border-surface-700 text-surface-200 hover:border-brand-500/50 hover:text-surface-100 transition-colors disabled:opacity-50"
          >
            {selecting ? <Spinner size={36} /> : <Camera size={36} />}
            <p className="text-sm font-medium">Select a meal photo</p>
            <p className="text-xs">Take a photo or upload from gallery</p>
          </button>
        ) : (
          <div className="relative">
            <img
              src={imagePreview}
              alt="Meal preview"
              className="w-full rounded-2xl max-h-48 object-cover"
            />
            <button
              onClick={handleReset}
              className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/60 text-white text-xs font-bold flex items-center justify-center"
            >
              X
            </button>
          </div>
        )}

        {/* Analyze button */}
        {imagePreview && !analysis && (
          <button
            onClick={handleAnalyze}
            disabled={!imageData || analyzing}
            className="btn-primary flex items-center justify-center gap-2"
          >
            {analyzing ? (
              <>
                <Spinner size={18} className="text-white" />
                Analyzing...
              </>
            ) : (
              <>
                <Upload size={18} />
                Analyze Photo
              </>
            )}
          </button>
        )}

        {/* Error */}
        {error && (
          <p className="text-error text-sm text-center bg-error/10 rounded-2xl px-4 py-3">
            {error}
          </p>
        )}

        {/* Results */}
        {analysis && (
          <div className="space-y-3 pt-2">
            <p className="text-surface-200 text-xs bg-surface-850 rounded-xl px-3 py-2">
              Estimated nutrition — values may vary depending on portion size and preparation.
            </p>

            {analysis.foods?.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {analysis.foods.map((food, i) => (
                  <span
                    key={i}
                    className="text-xs font-medium px-3 py-1.5 rounded-xl bg-surface-850 border border-surface-700 text-surface-100"
                  >
                    {food}
                  </span>
                ))}
              </div>
            )}

            <div className="card-elevated space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-surface-200 text-sm">Calories</span>
                <span className="text-white font-bold">{Math.round(analysis.calories)} kcal</span>
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <p className="text-surface-200 text-xs">Protein</p>
                  <p className="text-white font-bold text-sm">{Math.round(analysis.protein_g)}g</p>
                </div>
                <div>
                  <p className="text-surface-200 text-xs">Carbs</p>
                  <p className="text-white font-bold text-sm">{Math.round(analysis.carbs_g)}g</p>
                </div>
                <div>
                  <p className="text-surface-200 text-xs">Fat</p>
                  <p className="text-white font-bold text-sm">{Math.round(analysis.fat_g)}g</p>
                </div>
              </div>
              {analysis.description && (
                <p className="text-surface-200 text-xs pt-1">{analysis.description}</p>
              )}
            </div>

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
                    className={`py-2.5 rounded-2xl border text-xs font-medium transition-all ${
                      mealType === opt.value
                        ? "bg-brand-500/10 border-brand-500 text-brand-400"
                        : "bg-surface-850 border-surface-700 text-surface-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={handleConfirm}
              disabled={confirming}
              className="btn-primary flex items-center justify-center gap-2"
            >
              {confirming ? (
                <>
                  <Spinner size={18} className="text-white" />
                  Adding...
                </>
              ) : (
                <>
                  <Check size={18} />
                  Confirm & Add Meal
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
