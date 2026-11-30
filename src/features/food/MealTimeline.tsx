import { AnimatePresence, motion } from "framer-motion";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useAppDispatch, useAppSelector } from "@/store";
import { removeFood, addFood } from "@/store/nutritionSlice";
import { nutritionApi } from "@/lib/api";
import type { FoodItem, Meal } from "@/lib/mock-data";

function EditItemSheet({
  item,
  mealId,
  slot,
  onClose,
}: {
  item: FoodItem;
  mealId: string;
  slot: Meal["slot"];
  onClose: () => void;
}) {
  const dispatch = useAppDispatch();
  const isGrams = /\d+\s*g\b/.test(item.serving);
  const baseGrams = isGrams ? parseFloat(item.serving) || 100 : null;
  // Detect original base macros (per-unit) from the stored item
  // The item is already scaled — we reverse to per-unit so we can re-scale
  const [qty, setQty] = useState(baseGrams ?? 1);

  // Re-derive base per-unit values from stored item + original serving
  const origGrams = baseGrams ?? 1;
  const baseCal = item.calories / origGrams;
  const baseProt = item.protein / origGrams;
  const baseCarb = item.carbs / origGrams;
  const baseFat = item.fat / origGrams;

  const scaled: FoodItem = {
    ...item,
    serving: baseGrams !== null ? `${qty} g` : `${qty} serving${qty !== 1 ? "s" : ""}`,
    calories: Math.round(baseCal * qty),
    protein: Math.round(baseProt * qty * 10) / 10,
    carbs: Math.round(baseCarb * qty * 10) / 10,
    fat: Math.round(baseFat * qty * 10) / 10,
  };

  function save() {
    dispatch(removeFood({ mealId, itemId: item.id }));
    dispatch(addFood({ slot, item: scaled }));
    nutritionApi.removeFood(slot, item.id).catch(() => {});
    nutritionApi.addFood(slot, scaled).catch(() => {});
    onClose();
  }

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="fixed inset-0 z-[72] bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <motion.div
        initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
        transition={{ type: "spring", stiffness: 320, damping: 34 }}
        className="fixed bottom-0 left-0 right-0 z-[73] rounded-t-3xl bg-card px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="mx-auto mt-3 mb-4 h-1 w-10 rounded-full bg-muted" />

        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h3 className="font-display text-lg font-bold leading-tight">{item.name}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">Edit quantity</p>
          </div>
          <button onClick={onClose} className="mt-0.5 grid size-9 place-items-center rounded-xl bg-elevated text-muted-foreground hover:text-foreground">
            <X className="size-4" />
          </button>
        </div>

        <div className="mb-4 flex items-baseline gap-2">
          <span className="font-display text-4xl font-bold tabular-nums">{scaled.calories}</span>
          <span className="text-base text-muted-foreground">kcal</span>
          <span className="ml-2 text-sm text-muted-foreground tabular-nums">P{scaled.protein}g · C{scaled.carbs}g · F{scaled.fat}g</span>
        </div>

        <div className="mb-4">
          <p className="mb-2 text-xs font-semibold text-muted-foreground">
            {baseGrams !== null ? "Amount (g)" : `Servings (1 serving = ${item.serving})`}
          </p>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setQty((q) => Math.max(baseGrams !== null ? 10 : 1, q - (baseGrams !== null ? 25 : 1)))}
              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-muted text-lg font-bold text-muted-foreground hover:text-foreground transition-colors"
            >
              −
            </button>
            <input
              type="number" inputMode="decimal" value={qty}
              onChange={(e) => { const v = parseFloat(e.target.value); if (!isNaN(v) && v > 0) setQty(v); }}
              onBlur={(e) => { const v = parseFloat(e.target.value); setQty(Math.max(1, isNaN(v) ? (baseGrams ?? 1) : v)); }}
              className="h-11 flex-1 rounded-2xl bg-muted text-center text-lg font-bold tabular-nums text-foreground border-0 focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
            <button
              onClick={() => setQty((q) => q + (baseGrams !== null ? 25 : 1))}
              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-muted text-lg font-bold text-muted-foreground hover:text-foreground transition-colors"
            >
              +
            </button>
          </div>
          <div className="mt-2 flex gap-2">
            {(baseGrams !== null ? [50, 100, 150, 200, 250] : [1, 2, 3, 4, 5]).map((w) => (
              <button
                key={w} onClick={() => setQty(w)}
                className={`flex-1 rounded-xl py-1.5 text-xs font-semibold transition-colors ${
                  qty === w ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={save}
          className="mb-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
        >
          Save changes
        </button>
      </motion.div>
    </>
  );
}

const slotEmoji: Record<Meal["slot"], string> = {
  Breakfast: "🌅",
  Lunch: "🥗",
  Dinner: "🍽️",
  Snack: "🥤",
};

export function MealTimeline({ onAdd }: { onAdd: (slot: Meal["slot"]) => void }) {
  const dispatch = useAppDispatch();
  const meals = useAppSelector((s) => s.nutrition.meals);
  const [editTarget, setEditTarget] = useState<{ item: FoodItem; mealId: string; slot: Meal["slot"] } | null>(null);

  const filledMeals = meals.filter((m) => m.items.length > 0);

  if (filledMeals.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
        No meals logged yet. Tap + on a meal type or use Add Meal below.
      </div>
    );
  }

  return (
    <div className="relative space-y-4 pl-6">
      <span className="absolute left-2 top-3 bottom-3 w-px bg-border" aria-hidden />
      <AnimatePresence>
        {editTarget && (
          <EditItemSheet
            key={editTarget.item.id}
            item={editTarget.item}
            mealId={editTarget.mealId}
            slot={editTarget.slot}
            onClose={() => setEditTarget(null)}
          />
        )}
      </AnimatePresence>
      {filledMeals.map((meal, i) => {
        const kcal = meal.items.reduce((a, b) => a + b.calories, 0);
        const protein = meal.items.reduce((a, b) => a + b.protein, 0);
        return (
          <motion.section
            key={meal.id}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.07, duration: 0.45 }}
            className="relative"
          >
            <span className="absolute -left-[18px] top-6 size-2.5 rounded-full bg-primary ring-4 ring-background" />
            <div className="surface-card rounded-3xl p-5">
              <header className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span aria-hidden className="text-lg">
                    {slotEmoji[meal.slot]}
                  </span>
                  <div>
                    <h3 className="font-display text-base font-semibold">{meal.slot}</h3>
                    <p className="text-xs text-muted-foreground">
                      {meal.time} · {Math.round(kcal)} kcal · {Math.round(protein * 10) / 10} g protein
                    </p>
                  </div>
                </div>
                <Button
                  size="icon"
                  variant="secondary"
                  aria-label={`Add food to ${meal.slot}`}
                  onClick={() => onAdd(meal.slot)}
                >
                  <Plus className="size-4" />
                </Button>
              </header>

              <ul className="mt-4 space-y-2">
                {meal.items.map((item) => (
                  <li
                    key={item.id}
                    className="group flex items-center justify-between gap-3 rounded-2xl bg-elevated px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="truncate text-sm font-medium">{item.name}</p>
                        {item.isCheatMeal && (
                          <span className="shrink-0 text-[10px] font-semibold text-orange-400">
                            🍕 Cheat{item.cheatMealName ? ` · ${item.cheatMealName}` : ""}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {item.serving} · P {Math.round(item.protein * 10) / 10} · C {Math.round(item.carbs * 10) / 10} · F {Math.round(item.fat * 10) / 10}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-sm font-semibold tabular-nums">{item.calories}</span>
                      <button
                        aria-label={`Edit ${item.name}`}
                        onClick={() => setEditTarget({ item, mealId: meal.id, slot: meal.slot })}
                        className="text-muted-foreground transition-colors hover:text-primary sm:opacity-0 sm:group-hover:opacity-100"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                      <button
                        aria-label={`Remove ${item.name}`}
                        onClick={() => {
                          dispatch(removeFood({ mealId: meal.id, itemId: item.id }));
                          nutritionApi.removeFood(meal.slot, item.id).catch(() => {});
                        }}
                        className="text-muted-foreground transition-colors hover:text-destructive sm:opacity-0 sm:group-hover:opacity-100"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </motion.section>
        );
      })}
    </div>
  );
}
