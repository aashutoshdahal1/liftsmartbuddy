import { useAppSelector } from "@/store";
import { computeTargets } from "@/store/profileSlice";

export interface CalorieAdjustmentResult {
  baseTarget: number;       // TDEE-based target from profile alone
  adjustedTarget: number;   // baseTarget ± delta from weight trend
  delta: number;            // 0, +200, -200, etc.
  direction: "on-track" | "increase" | "decrease";
  reason: string;
  action: string;
  weeklyRateKg: number;
  /** true when no food has been logged today — targets are TDEE-based fallbacks */
  usingFallback: boolean;
}

function weeklyRate(entries: { kg: number }[]): number {
  if (entries.length < 2) return 0;
  const recent = entries.slice(-7);
  const diff = recent[recent.length - 1]!.kg - recent[0]!.kg;
  const weekFraction = (recent.length - 1) / 7;
  return weekFraction > 0 ? diff / weekFraction : 0;
}

// Target weekly rate ranges per goal
const TARGET_RATE: Record<string, { min: number; max: number }> = {
  "lean-bulk":   { min: 0.10,  max: 0.25  },
  bulk:          { min: 0.25,  max: 0.50  },
  cut:           { min: -0.75, max: -0.25 },
  maintenance:   { min: -0.05, max: 0.05  },
  "lose-weight": { min: -1.00, max: -0.25 },
};

export interface TopFood {
  name: string;
  calories: number;
  serving: string; // e.g. "300 g" or "1 cup"
}

/** Extract grams from a serving string like "300 g" or "150g". Returns null if not gram-based. */
function gramsFromServing(serving: string): number | null {
  const m = serving.match(/^(\d+(?:\.\d+)?)\s*g\b/i);
  return m ? parseFloat(m[1]!) : null;
}

/** Build a human-readable quantity adjustment suggestion with actual gram amounts. */
function buildReduceAction(topFood: TopFood | null, targetDelta: number): string {
  if (!topFood) {
    return `Reduce by ~${Math.abs(targetDelta)} kcal: cut a staple carb portion or remove a cooking oil serving.`;
  }
  const currentG = gramsFromServing(topFood.serving);
  if (currentG !== null && currentG > 0 && topFood.calories > 0) {
    // Calculate how many grams to remove to cut ~targetDelta kcal
    const calPerG = topFood.calories / currentG;
    const removeG = Math.round(Math.abs(targetDelta) / calPerG / 5) * 5; // round to nearest 5g
    const newG = Math.max(25, currentG - removeG);
    if (removeG > 0 && newG < currentG) {
      return `Reduce by ~${Math.abs(targetDelta)} kcal: cut ${topFood.name} from ${currentG}g to ${newG}g (saves ~${Math.round(removeG * calPerG)} kcal).`;
    }
  }
  return `Reduce by ~${Math.abs(targetDelta)} kcal: cut your ${topFood.name} portion by about 25%.`;
}

function buildIncreaseAction(topFood: TopFood | null, targetDelta: number): string {
  if (!topFood) {
    return `Add ~${targetDelta} kcal: an extra serving of a protein + carb combination covers it.`;
  }
  const currentG = gramsFromServing(topFood.serving);
  if (currentG !== null && currentG > 0 && topFood.calories > 0) {
    const calPerG = topFood.calories / currentG;
    const addG = Math.round(targetDelta / calPerG / 5) * 5;
    const newG = currentG + addG;
    if (addG > 0) {
      return `Add ~${targetDelta} kcal: increase ${topFood.name} from ${currentG}g to ${newG}g (adds ~${Math.round(addG * calPerG)} kcal).`;
    }
  }
  return `Add ~${targetDelta} kcal: increase your ${topFood.name} serving or add a protein snack alongside it.`;
}

export function computeAdjustment(
  goal: string,
  weightEntries: { kg: number; date: string }[],
  baseTarget: number,
  /** Total calories logged today (0 = nothing logged yet) */
  consumedCalories: number,
  /** Top calorie items logged today, used for contextual suggestions */
  topFoods: TopFood[] = [],
): CalorieAdjustmentResult {
  const topFood: TopFood | null = topFoods.length > 0 ? topFoods[0]! : null;
  const usingFallback = consumedCalories === 0;
  const rate = Math.round(weeklyRate(weightEntries) * 100) / 100;
  const range = TARGET_RATE[goal] ?? TARGET_RATE["maintenance"]!;

  // Count distinct days logged in the past 7 days
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const sevenDaysAgoStr = sevenDaysAgo.toISOString().slice(0, 10);
  const recentEntryCount = weightEntries.filter((e) => e.date >= sevenDaysAgoStr).length;
  const hasWeekOfData = recentEntryCount >= 7;

  // Not enough weight data — show TDEE target only, no adjustment suggestion
  if (!hasWeekOfData) {
    const remaining = 7 - recentEntryCount;
    return {
      baseTarget,
      adjustedTarget: baseTarget,
      delta: 0,
      direction: "on-track",
      reason: `Log weight for ${remaining} more day${remaining !== 1 ? "s" : ""} this week to unlock automatic calorie adjustments based on your actual trend.`,
      action: usingFallback ? "Start logging meals to track your intake." : `${recentEntryCount}/7 days logged this week.`,
      weeklyRateKg: rate,
      usingFallback,
    };
  }

  // Weight trend is within target range
  if (rate >= range.min && rate <= range.max) {
    return {
      baseTarget,
      adjustedTarget: baseTarget,
      delta: 0,
      direction: "on-track",
      reason: `${rate >= 0 ? "Gaining" : "Losing"} ${Math.abs(rate).toFixed(2)} kg/week — right on target for your ${goal} goal.`,
      action: "Keep it up!",
      weeklyRateKg: rate,
      usingFallback,
    };
  }

  const isCutGoal = goal === "cut" || goal === "lose-weight";

  if (rate < range.min) {
    if (isCutGoal) {
      return {
        baseTarget,
        adjustedTarget: baseTarget - 200,
        delta: -200,
        direction: "decrease",
        reason: `Losing ${Math.abs(rate).toFixed(2)} kg/week — target is ${Math.abs(range.max)}–${Math.abs(range.min)} kg/week.`,
        action: buildReduceAction(topFood, 200),
        weeklyRateKg: rate,
        usingFallback,
      };
    }
    return {
      baseTarget,
      adjustedTarget: baseTarget + 200,
      delta: 200,
      direction: "increase",
      reason: `Gaining ${rate.toFixed(2)} kg/week — below target ${range.min}–${range.max} kg/week.`,
      action: buildIncreaseAction(topFood, 200),
      weeklyRateKg: rate,
      usingFallback,
    };
  }

  // Gaining/losing too fast
  if (isCutGoal) {
    return {
      baseTarget,
      adjustedTarget: baseTarget + 200,
      delta: 200,
      direction: "increase",
      reason: `Losing ${Math.abs(rate).toFixed(2)} kg/week — too fast, risks muscle loss.`,
      action: buildIncreaseAction(topFood, 200),
      weeklyRateKg: rate,
      usingFallback,
    };
  }
  return {
    baseTarget,
    adjustedTarget: baseTarget - 200,
    delta: -200,
    direction: "decrease",
    reason: `Gaining ${rate.toFixed(2)} kg/week — above target for ${goal}, may be adding excess fat.`,
    action: buildReduceAction(topFood, 200),
    weeklyRateKg: rate,
    usingFallback,
  };
}

/** React hook — reads weight entries + profile + consumed from Redux, returns adjustment */
export function useCalorieAdjustment(): CalorieAdjustmentResult {
  const entries = useAppSelector((s) => s.weight.entries);
  const profile = useAppSelector((s) => s.profile);
  const consumedCalories = useAppSelector((s) => s.nutrition.consumed.calories);
  const meals = useAppSelector((s) => s.nutrition.meals);
  const latestWeight = entries[entries.length - 1];
  const effectiveProfile = latestWeight ? { ...profile, weightKg: latestWeight.kg } : profile;
  const base = computeTargets(effectiveProfile);

  // Build top-calorie foods from today's logged meals, including serving for gram calculation
  const topFoods: TopFood[] = meals
    .flatMap((m) => m.items)
    .sort((a, b) => b.calories - a.calories)
    .slice(0, 3)
    .map((it) => ({ name: it.name, calories: Math.round(it.calories), serving: it.serving ?? "" }));

  return computeAdjustment(profile.goal, entries, base.calories, consumedCalories, topFoods);
}
