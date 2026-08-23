export const FREE_FEATURE_LIMIT = 2;

export type FreeFeatureKey =
  | 'aiCoach'
  | 'workout'
  | 'mealSuggestions'
  | 'mealScanner';

export interface FreeUsageCounts {
  aiCoach: number;
  workout: number;
  mealSuggestions: number;
  mealScanner: number;
}

const EMPTY_COUNTS: FreeUsageCounts = {
  aiCoach: 0,
  workout: 0,
  mealSuggestions: 0,
  mealScanner: 0,
};

function getUsageStorageKey(userId: string): string {
  return `flexup_free_usage_${userId}`;
}

export function getFreeUsageCounts(userId?: string | null): FreeUsageCounts {
  if (!userId || typeof window === 'undefined') {
    return { ...EMPTY_COUNTS };
  }

  try {
    const raw = window.localStorage.getItem(getUsageStorageKey(userId));
    if (!raw) return { ...EMPTY_COUNTS };

    const parsed = JSON.parse(raw) as Partial<FreeUsageCounts>;
    return {
      aiCoach: Number(parsed.aiCoach ?? 0),
      workout: Number(parsed.workout ?? 0),
      mealSuggestions: Number(parsed.mealSuggestions ?? 0),
      mealScanner: Number(parsed.mealScanner ?? 0),
    };
  } catch {
    return { ...EMPTY_COUNTS };
  }
}

export function getFreeFeatureUsageCount(feature: FreeFeatureKey, userId?: string | null): number {
  return getFreeUsageCounts(userId)[feature] ?? 0;
}

export function canUseFreeFeature(
  feature: FreeFeatureKey,
  userId?: string | null,
  isPro = false,
): boolean {
  if (isPro || !userId) return true;
  return getFreeFeatureUsageCount(feature, userId) < FREE_FEATURE_LIMIT;
}

export function hasReachedFreeFeatureLimit(
  feature: FreeFeatureKey,
  userId?: string | null,
  isPro = false,
): boolean {
  if (isPro || !userId) return false;
  return getFreeFeatureUsageCount(feature, userId) >= FREE_FEATURE_LIMIT;
}

export function recordSuccessfulFeatureUsage(
  feature: FreeFeatureKey,
  userId?: string | null,
  isPro = false,
): boolean {
  if (isPro || !userId || typeof window === 'undefined') {
    return true;
  }

  const existing = getFreeUsageCounts(userId);
  if (existing[feature] >= FREE_FEATURE_LIMIT) {
    return false;
  }

  const next: FreeUsageCounts = {
    ...existing,
    [feature]: existing[feature] + 1,
  };

  try {
    window.localStorage.setItem(getUsageStorageKey(userId), JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}
