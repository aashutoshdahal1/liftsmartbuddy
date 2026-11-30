import { motion } from "framer-motion";
import { CheckCircle2, Flame, Scale, Sparkles, TrendingDown, TrendingUp, Zap } from "lucide-react";
import { useAppSelector } from "@/store";
import { computeTargets } from "@/store/profileSlice";
import { useCalorieAdjustment } from "@/lib/calorie-adjustment";

interface FeedbackItem {
  icon: React.ElementType;
  color: string;
  bg: string;
  label: string;
  detail: string;
}

function FeedbackRow({ item }: { item: FeedbackItem }) {
  const Icon = item.icon;
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-elevated px-4 py-3">
      <span className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-xl ${item.bg}`}>
        <Icon className={`size-3.5 ${item.color}`} />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold leading-snug">{item.label}</p>
        <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">{item.detail}</p>
      </div>
    </div>
  );
}

export function MealFeedbackCard() {
  const nutrition = useAppSelector((s) => s.nutrition);
  const profile = useAppSelector((s) => s.profile);
  const weightEntries = useAppSelector((s) => s.weight.entries);
  const latestWeight = weightEntries[weightEntries.length - 1];
  const adj = useCalorieAdjustment();

  const targets = {
    ...computeTargets(latestWeight ? { ...profile, weightKg: latestWeight.kg } : profile),
    calories: adj.adjustedTarget,
  };

  const { consumed, meals } = nutrition;
  const totalItems = meals.reduce((n, m) => n + m.items.length, 0);

  // No food logged yet — show empty state
  if (totalItems === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="surface-card rounded-3xl p-5"
      >
        <div className="flex items-center gap-2.5 mb-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-2xl gradient-primary text-primary-foreground">
            <Sparkles className="size-4" />
          </span>
          <div>
            <p className="text-sm font-bold">Today's meal feedback</p>
            <p className="text-[10px] text-muted-foreground">Log a meal to get feedback</p>
          </div>
        </div>
        <div className="rounded-2xl border border-dashed border-border px-5 py-6 text-center">
          <p className="text-sm text-muted-foreground">No meals logged yet.</p>
          <p className="mt-1 text-xs text-muted-foreground">Tap + on a meal or use Add Meal to start tracking.</p>
        </div>
      </motion.div>
    );
  }

  const calPct = Math.round((consumed.calories / targets.calories) * 100);
  const proteinPct = Math.round((consumed.protein / targets.protein) * 100);
  const carbsPct = Math.round((consumed.carbs / targets.carbs) * 100);
  const fatPct = Math.round((consumed.fat / targets.fat) * 100);
  const calLeft = targets.calories - Math.round(consumed.calories);
  const proteinLeft = targets.protein - Math.round(consumed.protein);

  const feedback: FeedbackItem[] = [];

  // Calories
  if (calPct >= 95 && calPct <= 110) {
    feedback.push({
      icon: CheckCircle2,
      color: "text-emerald-500",
      bg: "bg-emerald-500/12",
      label: `Calories on track · ${Math.round(consumed.calories).toLocaleString()} / ${targets.calories.toLocaleString()} kcal`,
      detail: "You're within your daily target — great consistency.",
    });
  } else if (calPct > 110) {
    const over = Math.round(consumed.calories) - targets.calories;
    feedback.push({
      icon: TrendingUp,
      color: "text-amber-500",
      bg: "bg-amber-500/12",
      label: `${over.toLocaleString()} kcal over target`,
      detail: `You've hit ${calPct}% of your ${targets.calories.toLocaleString()} kcal target. Lighten up on dinner if the day isn't done.`,
    });
  } else if (calPct < 50) {
    feedback.push({
      icon: TrendingDown,
      color: "text-blue-400",
      bg: "bg-blue-400/12",
      label: `${calLeft.toLocaleString()} kcal still to eat today`,
      detail: `Only at ${calPct}% of target — undereating consistently can slow metabolism and muscle recovery.`,
    });
  } else {
    feedback.push({
      icon: Flame,
      color: "text-orange-400",
      bg: "bg-orange-400/12",
      label: `${calLeft > 0 ? calLeft.toLocaleString() + " kcal left" : "On track"}`,
      detail: `${calPct}% of your ${targets.calories.toLocaleString()} kcal goal logged so far today.`,
    });
  }

  // Protein
  if (proteinPct < 60) {
    feedback.push({
      icon: Zap,
      color: "text-violet-400",
      bg: "bg-violet-400/12",
      label: `Low protein · ${Math.round(consumed.protein)}g of ${targets.protein}g logged`,
      detail: `${proteinLeft}g to go. Add a chicken breast (~30g), Greek yogurt (~15g), or eggs (~18g) to close the gap.`,
    });
  } else if (proteinPct >= 90) {
    feedback.push({
      icon: CheckCircle2,
      color: "text-emerald-500",
      bg: "bg-emerald-500/12",
      label: `Protein solid · ${Math.round(consumed.protein)}g / ${targets.protein}g`,
      detail: proteinPct >= 100
        ? "Hit your protein target — your muscles have what they need to recover."
        : `Almost there — ${proteinLeft}g more and you've nailed it.`,
    });
  }

  // High fat warning (>130% of target and fat is the main macro overage)
  if (fatPct > 130 && fatPct > carbsPct) {
    const over = Math.round(consumed.fat) - targets.fat;
    feedback.push({
      icon: Scale,
      color: "text-amber-400",
      bg: "bg-amber-400/12",
      label: `Fat ${over}g over target`,
      detail: `At ${fatPct}% of your fat budget. High fat at this rate adds calories fast — go lighter on oil, nuts, or cheese at the next meal.`,
    });
  }

  // High carbs warning
  if (carbsPct > 130 && carbsPct > fatPct) {
    const over = Math.round(consumed.carbs) - targets.carbs;
    feedback.push({
      icon: Scale,
      color: "text-amber-400",
      bg: "bg-amber-400/12",
      label: `Carbs ${over}g over target`,
      detail: `At ${carbsPct}% of your carb budget. Try reducing rice, bread, or starchy sides at the next meal.`,
    });
  }

  // Per-meal highest calorie item callout
  const allItems = meals.flatMap((m) => m.items);
  const topItem = allItems.length > 0
    ? allItems.reduce((best, it) => it.calories > best.calories ? it : best)
    : null;
  if (topItem && topItem.calories > 400) {
    feedback.push({
      icon: Flame,
      color: "text-orange-400",
      bg: "bg-orange-400/12",
      label: `Biggest item: ${topItem.name} · ${Math.round(topItem.calories)} kcal`,
      detail: `This is ${Math.round((topItem.calories / consumed.calories) * 100)}% of what you've logged today. ${topItem.calories > 600 ? "Consider a smaller portion next time." : "Reasonable — just keep it in mind."}`,
    });
  }

  // All-good if nothing negative
  if (feedback.length === 0) {
    feedback.push({
      icon: CheckCircle2,
      color: "text-emerald-500",
      bg: "bg-emerald-500/12",
      label: "Looking good so far",
      detail: "Your macros are well-balanced. Keep logging as the day goes on.",
    });
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="surface-card rounded-3xl p-5 space-y-3"
    >
      {/* Header */}
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-2xl gradient-primary text-primary-foreground">
          <Sparkles className="size-4" />
        </span>
        <div>
          <p className="text-sm font-bold">Today's meal feedback</p>
          <p className="text-[10px] text-muted-foreground">
            {totalItems} item{totalItems !== 1 ? "s" : ""} logged · {Math.round(consumed.calories).toLocaleString()} kcal · {Math.round(consumed.protein)}g protein
          </p>
        </div>
      </div>

      {/* Feedback rows */}
      <div className="space-y-2">
        {feedback.map((item, i) => (
          <FeedbackRow key={i} item={item} />
        ))}
      </div>
    </motion.div>
  );
}
