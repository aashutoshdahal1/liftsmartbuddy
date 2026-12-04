import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronUp, Copy, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { nutritionApi, type PreviousDayLog } from "@/lib/api";
import { useAppDispatch } from "@/store";
import { setNutritionFromLog } from "@/store/nutritionSlice";
import type { Meal } from "@/lib/mock-data";

const SLOT_ORDER: Meal["slot"][] = ["Breakfast", "Lunch", "Snack", "Dinner"];

function formatDate(dateStr: string) {
  const d = new Date(dateStr + "T12:00:00");
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function DayCard({ day, onCopy }: { day: PreviousDayLog; onCopy: (fromDate: string) => void }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-2xl border border-border/50 overflow-hidden">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 hover:bg-muted/30 transition-colors"
      >
        <div className="text-left">
          <p className="text-sm font-semibold">{formatDate(day.date)}</p>
          <p className="text-xs text-muted-foreground">{day.totalCalories.toLocaleString()} kcal · {day.meals.length} meal{day.meals.length !== 1 ? "s" : ""}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={(e) => { e.stopPropagation(); onCopy(day.date); }}
            className="flex items-center gap-1.5 rounded-xl bg-primary/12 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 transition-colors"
          >
            <Copy className="size-3" />
            Use this day
          </button>
          {expanded ? <ChevronUp className="size-4 text-muted-foreground" /> : <ChevronDown className="size-4 text-muted-foreground" />}
        </div>
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <div className="border-t border-border/40 px-4 pb-4 pt-3 space-y-3">
              {SLOT_ORDER.flatMap((slot) => {
                const meal = day.meals.find((m) => m.slot === slot);
                if (!meal || meal.items.length === 0) return [];
                return [
                  <div key={slot}>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-2">{slot}</p>
                    <ul className="space-y-1.5">
                      {meal.items.map((item, i) => (
                        <li key={i} className="flex items-start justify-between gap-3 rounded-xl bg-elevated px-3 py-2">
                          <div className="min-w-0">
                            <p className="text-xs font-medium leading-tight">{item.name}</p>
                            {item.serving && <p className="text-[10px] text-muted-foreground">{item.serving}</p>}
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-xs font-semibold tabular-nums">{item.calories} kcal</p>
                            <p className="text-[10px] text-muted-foreground tabular-nums">P{item.protein}g · C{item.carbs}g · F{item.fat}g</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>,
                ];
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function PreviousDaysSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const [days, setDays] = useState<PreviousDayLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [copying, setCopying] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    nutritionApi.previousDays(7).then(({ days: d }) => {
      setDays(d ?? []);
    }).catch(() => {
      setDays([]);
      toast.error("Could not load previous food logs");
    }).finally(() => setLoading(false));
  }, [open]);

  useEffect(() => {
    if (open) document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  async function handleCopy(fromDate: string) {
    setCopying(fromDate);
    try {
      const { log, consumed } = await nutritionApi.copyFromDate(fromDate);
      const meals = (log.meals ?? []).map((m, i) => ({
        id: `${m.slot.toLowerCase()}-${i}`,
        slot: m.slot as Meal["slot"],
        time: m.time,
        items: m.items ?? [],
      }));
      dispatch(setNutritionFromLog({ meals, water: log.water, waterTarget: log.waterTarget, consumed }));
      toast.success(`Meals from ${formatDate(fromDate)} added to today`);
      onClose();
    } catch {
      toast.error("Failed to copy meals");
    } finally {
      setCopying(null);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 32 }}
            className="fixed bottom-0 left-0 right-0 z-[71] flex max-h-[88dvh] flex-col rounded-t-3xl bg-card"
          >
            <div className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-muted" />

            <div className="flex shrink-0 items-center justify-between px-5 py-4 border-b border-border/60">
              <div>
                <p className="font-display text-base font-bold">Previous food logs</p>
                <p className="text-xs text-muted-foreground">Tap "Use this day" to copy meals to today</p>
              </div>
              <button
                onClick={onClose}
                className="grid size-8 place-items-center rounded-2xl bg-elevated text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="h-14 rounded-2xl bg-muted animate-pulse" />
                ))
              ) : days.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border px-5 py-10 text-center">
                  <p className="text-sm text-muted-foreground">No previous food logs found.</p>
                  <p className="mt-1 text-xs text-muted-foreground">Start logging meals and they'll appear here.</p>
                </div>
              ) : (
                days.map((day) => (
                  <DayCard
                    key={day.date}
                    day={day}
                    onCopy={copying ? () => {} : handleCopy}
                  />
                ))
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
