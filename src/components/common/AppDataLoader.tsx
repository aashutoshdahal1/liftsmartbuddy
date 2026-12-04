import { useEffect } from "react";
import { toast } from "sonner";
import { weightApi, nutritionApi, workoutsApi, measurementsApi, profileApi } from "@/lib/api";
import { useAppDispatch, useAppSelector } from "@/store";
import { ACTIVE_WORKOUT_KEY } from "@/store";
import { setBodyStats, setGoal, setActivityLevel } from "@/store/profileSlice";
import { setWeightEntries } from "@/store/weightSlice";
import { setUser } from "@/store/authSlice";
import { setGamification } from "@/store/gamificationSlice";
import { setHistory, restoreActiveWorkout } from "@/store/workoutSlice";
import { setRecords } from "@/store/measurementSlice";
import { setNutritionFromLog } from "@/store/nutritionSlice";
import { setNutritionHistory } from "@/store/nutritionHistorySlice";
import { initOfflineSync } from "@/lib/workoutQueue";

export function AppDataLoader() {
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const activeRoutineTitle = useAppSelector((s) => s.workout.activeRoutineTitle);

  // Flush any workouts saved while offline
  useEffect(() => {
    if (!token) return;
    initOfflineSync((synced, user) => {
      toast.success(`${synced} offline workout${synced > 1 ? "s" : ""} synced`);
      if (user) {
        const u = user as { xp: number; xpToNext: number; level: number; streak: number };
        dispatch(setGamification({ xp: u.xp, xpToNext: u.xpToNext, level: u.level, streak: u.streak }));
      }
    });
  // runs once after login
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Restore active workout from localStorage on every app mount (any route)
  useEffect(() => {
    if (activeRoutineTitle) return; // already in Redux — nothing to restore
    try {
      const raw = localStorage.getItem(ACTIVE_WORKOUT_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        exercises: unknown[];
        activeRoutineTitle: string;
        startedAt: number;
        notes: string;
      };
      if (saved.activeRoutineTitle && Array.isArray(saved.exercises)) {
        dispatch(restoreActiveWorkout({
          exercises: saved.exercises as never[],
          activeRoutineTitle: saved.activeRoutineTitle,
          startedAt: saved.startedAt ?? Date.now(),
          notes: saved.notes ?? "",
        }));
      }
    } catch { /* malformed — ignore */ }
  // runs once on mount regardless of route
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!token) return;

    // Load all user data in parallel on mount
    Promise.allSettled([
      profileApi.get().then(({ profile }) => {
        console.log("[AppDataLoader] profile loaded:", profile.name);
        dispatch(setBodyStats({ age: profile.age, heightCm: profile.heightCm, weightKg: profile.weightKg, gender: profile.gender }));
        dispatch(setGoal(profile.goal));
        dispatch(setActivityLevel(profile.activityLevel));
        dispatch(setUser(profile));
        dispatch(setGamification({ xp: profile.xp, xpToNext: profile.xpToNext, level: profile.level, streak: profile.streak }));
      }),

      weightApi.list().then(({ entries }) => {
        dispatch(setWeightEntries(entries.map((e) => ({ date: e.date, kg: e.kg }))));
      }),

      nutritionApi.get().then(({ log }) => {
        if (!log) return;
        const meals = (log.meals ?? []).map((m, i) => ({
          id: `${m.slot.toLowerCase()}-${i}`,
          slot: m.slot,
          time: m.time,
          items: m.items ?? [],
        }));
        const consumed = log.consumed ?? {
          calories: meals.flatMap((m) => m.items).reduce((s, it) => s + (it.calories ?? 0), 0),
          protein:  meals.flatMap((m) => m.items).reduce((s, it) => s + (it.protein ?? 0),  0),
          carbs:    meals.flatMap((m) => m.items).reduce((s, it) => s + (it.carbs ?? 0),    0),
          fat:      meals.flatMap((m) => m.items).reduce((s, it) => s + (it.fat ?? 0),      0),
        };
        dispatch(setNutritionFromLog({ meals, water: log.water, waterTarget: log.waterTarget, consumed }));
      }),

      workoutsApi.list(600).then(({ workouts }) => {
        dispatch(setHistory(workouts.map((w) => ({
          id: w._id,
          title: w.title,
          date: w.date,
          durationMin: w.durationMin,
          exercises: w.exercises as never[],
          notes: w.notes,
          volume: w.volume,
          totalSets: w.totalSets,
        }))));
      }),

      measurementsApi.list().then(({ records }) => {
        dispatch(setRecords(records.map((r) => ({
          id: r._id,
          label: r.label,
          unit: r.unit,
          entries: r.entries,
        }))));
      }),

      nutritionApi.history(7).then(({ history }) => {
        dispatch(setNutritionHistory(history ?? []));
      }),
    ]).then((results) => {
      results.forEach((r, i) => {
        if (r.status === "rejected") console.error(`[AppDataLoader] call ${i} failed:`, r.reason);
      });
    });
  }, [token, dispatch]);

  return null;
}
