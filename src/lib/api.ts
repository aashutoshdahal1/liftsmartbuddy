const BASE = import.meta.env.VITE_API_URL ?? "";

function getToken(): string | null {
  return typeof window !== "undefined" ? localStorage.getItem("ls_token") : null;
}

export function setToken(token: string) {
  if (typeof window !== "undefined") localStorage.setItem("ls_token", token);
}

export function clearToken() {
  if (typeof window !== "undefined") localStorage.removeItem("ls_token");
}

export function getGroqKey(): string {
  return typeof window !== "undefined" ? (localStorage.getItem("ls_groq_key") ?? "") : "";
}

export function setGroqKey(key: string) {
  if (typeof window !== "undefined") {
    if (key) localStorage.setItem("ls_groq_key", key);
    else localStorage.removeItem("ls_groq_key");
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const groqKey = getGroqKey();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (groqKey) headers["x-groq-key"] = groqKey;

  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { message?: string }).message ?? "Request failed");
  return data as T;
}

const get  = <T>(path: string) => request<T>(path);
const post = <T>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) });
const put  = <T>(path: string, body: unknown) => request<T>(path, { method: "PUT", body: JSON.stringify(body) });
const patch = <T>(path: string, body: unknown) => request<T>(path, { method: "PATCH", body: JSON.stringify(body) });
const del  = <T>(path: string, body?: unknown) => request<T>(path, { method: "DELETE", ...(body ? { body: JSON.stringify(body) } : {}) });

// ── Auth ──────────────────────────────────────────────────────────────────────
export const authApi = {
  register: (name: string, email: string, password: string) =>
    post<{ token: string; user: User }>("/api/auth/register", { name, email, password }),
  login: (email: string, password: string) =>
    post<{ token: string; user: User }>("/api/auth/login", { email, password }),
  me: () => get<{ user: User }>("/api/auth/me"),
};

// ── Profile ───────────────────────────────────────────────────────────────────
export const profileApi = {
  get: () => get<{ profile: User }>("/api/profile"),
  update: (data: Partial<User>) => patch<{ profile: User }>("/api/profile", data),
};

// ── Weight ────────────────────────────────────────────────────────────────────
export const weightApi = {
  list: () => get<{ entries: WeightEntryRes[] }>("/api/weight"),
  log: (date: string, kg: number) => post<{ entry: WeightEntryRes }>("/api/weight", { date, kg }),
  delete: (date: string) => del<{ message: string }>(`/api/weight/${date}`),
};

// ── Nutrition ─────────────────────────────────────────────────────────────────
export const nutritionApi = {
  get: (date?: string) => get<{ log: NutritionLogRes }>(`/api/nutrition${date ? `?date=${date}` : ""}`),
  history: (days = 7) => get<{ history: NutritionDayRes[] }>(`/api/nutrition/history?days=${days}`),
  addFood: (slot: string, item: FoodItemPayload, date?: string) =>
    post<{ log: NutritionLogRes }>("/api/nutrition/food", { slot, item, date }),
  removeFood: (slot: string, itemId: string, date?: string) =>
    del<{ log: NutritionLogRes }>("/api/nutrition/food", { slot, itemId, date }),
  setWater: (water: number, date?: string) =>
    patch<{ log: NutritionLogRes }>("/api/nutrition/water", { water, date }),
  previousDays: (days = 7) => get<{ days: PreviousDayLog[] }>(`/api/nutrition/previous-days?days=${days}`),
  copyFromDate: (fromDate: string) => post<{ log: NutritionLogRes; consumed: { calories: number; protein: number; carbs: number; fat: number } }>("/api/nutrition/copy-from-date", { fromDate }),
};

// ── Workouts ──────────────────────────────────────────────────────────────────
export const workoutsApi = {
  list: (limit = 20) => get<{ workouts: WorkoutRes[] }>(`/api/workouts?limit=${limit}`),
  save: (data: WorkoutPayload) => post<{ workout: WorkoutRes; user: User }>("/api/workouts", data),
  delete: (id: string) => del<{ message: string }>(`/api/workouts/${id}`),
};

// ── Routines ──────────────────────────────────────────────────────────────────
export const routinesApi = {
  list: () => get<{ routines: RoutineRes[] }>("/api/routines"),
  create: (title: string, exercises: RoutineExercisePayload[]) =>
    post<{ routine: RoutineRes }>("/api/routines", { title, exercises }),
  update: (id: string, data: Partial<{ title: string; exercises: RoutineExercisePayload[] }>) =>
    put<{ routine: RoutineRes }>(`/api/routines/${id}`, data),
  reorder: (ids: string[]) =>
    put<{ ok: boolean }>("/api/routines/reorder", { ids }),
  delete: (id: string) => del<{ message: string }>(`/api/routines/${id}`),
};

// ── Measurements ──────────────────────────────────────────────────────────────
export const measurementsApi = {
  list: () => get<{ records: MeasurementRes[] }>("/api/measurements"),
  create: (label: string, unit?: string) =>
    post<{ record: MeasurementRes }>("/api/measurements", { label, unit }),
  log: (id: string, date: string, value: number) =>
    post<{ record: MeasurementRes }>(`/api/measurements/${id}/log`, { date, value }),
  rename: (id: string, label: string) =>
    patch<{ record: MeasurementRes }>(`/api/measurements/${id}`, { label }),
  delete: (id: string) => del<{ message: string }>(`/api/measurements/${id}`),
};

// ── Push notifications ────────────────────────────────────────────────────────
export const pushApi = {
  getVapidKey: () => get<{ publicKey: string }>("/api/push/vapid-public-key"),
  subscribe: (sub: PushSubscriptionJSON) => post<{ ok: boolean }>("/api/push/subscribe", sub),
  unsubscribe: (endpoint: string) => del<{ ok: boolean }>("/api/push/unsubscribe", { endpoint }),
  updateTimes: (notifTimes: Record<string, string>) => patch<{ ok: boolean }>("/api/push/times", { notifTimes }),
  sendTest: () => post<{ ok: boolean }>("/api/push/test", {}),
};

// ── Progress Photos ───────────────────────────────────────────────────────────
export interface ProgressPhoto {
  _id: string;
  filename: string;
  angle: "front" | "side" | "back" | "other";
  note: string;
  takenAt: string;
  createdAt: string;
}

export const photosApi = {
  list: () => get<{ photos: ProgressPhoto[] }>("/api/photos"),
  upload: (file: File, angle: string, note: string, takenAt: string) => {
    const form = new FormData();
    form.append("photo", file);
    form.append("angle", angle);
    form.append("note", note);
    form.append("takenAt", takenAt);
    const token = getToken();
    const groqKey = getGroqKey();
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    if (groqKey) headers["x-groq-key"] = groqKey;
    return fetch(`${BASE}/api/photos`, { method: "POST", headers, body: form })
      .then((r) => r.json() as Promise<{ photo: ProgressPhoto }>);
  },
  delete: (id: string) => del<{ ok: boolean }>(`/api/photos/${id}`),
  url: (filename: string) => `${BASE}/uploads/photos/${filename}`,
};

// ── AI ────────────────────────────────────────────────────────────────────────
export const aiApi = {
  chat: (messages: { role: string; content: string }[], page?: string) =>
    post<{ reply: string }>("/api/ai/chat", { messages, page }),
  suggestions: (page: "workout" | "food" | "progress") =>
    post<{ suggestions: AiSuggestion[] }>("/api/ai/suggestions", { page }),
  workoutPlan: (focus?: string, equipment?: string) =>
    post<{ plan: AiWorkoutPlan }>("/api/ai/workout-plan", { focus, equipment }),
  mealPlan: (targetCalories: number, targetProtein: number) =>
    post<{ meals: NutritionLogRes["meals"] }>("/api/ai/meal-plan", { targetCalories, targetProtein }),
  weeklyReview: () =>
    post<WeeklyReviewRes>("/api/ai/weekly-review", {}),
  exerciseTips: (exercises: { name: string; muscle?: string; equipment?: string; sets: number; reps: number }[]) =>
    post<{ tips: (string | null)[] }>("/api/ai/exercise-tips", { exercises }),
};

// ── Response types ────────────────────────────────────────────────────────────
export interface User {
  _id: string;
  name: string;
  email: string;
  age: number;
  heightCm: number;
  weightKg: number;
  gender: "male" | "female" | "other";
  goal: "lean-bulk" | "bulk" | "cut" | "maintenance" | "lose-weight";
  activityLevel: "sedentary" | "light" | "moderate" | "high" | "athlete";
  experience: "beginner" | "intermediate" | "advanced";
  targetDays: number;
  gymAccess: "full-gym" | "home-gym" | "bodyweight";
  foodPreferences: string[];
  units: "metric" | "imperial";
  xp: number;
  xpToNext: number;
  level: number;
  streak: number;
}

export interface WeightEntryRes {
  _id: string;
  date: string;
  kg: number;
}

export interface FoodItemPayload {
  id: string;
  name: string;
  serving: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  quantity?: number;
}

export interface NutritionLogRes {
  _id: string;
  date: string;
  meals: {
    slot: "Breakfast" | "Lunch" | "Dinner" | "Snack";
    time: string;
    items: FoodItemPayload[];
  }[];
  water: number;
  waterTarget: number;
  consumed: { calories: number; protein: number; carbs: number; fat: number };
}

export interface NutritionDayRes {
  date: string;
  calories: number;
  protein: number;
}

export interface PreviousDayLog {
  date: string;
  totalCalories: number;
  meals: PreviousLogMeal[];
}

export interface PreviousLogMeal {
  slot: string;
  time?: string;
  items: { name: string; serving?: string; calories: number; protein: number; carbs: number; fat: number; quantity?: number }[];
}

export interface WeeklyReviewRes {
  review: {
    weekSummary: string;
    adjustment: {
      direction: "increase" | "decrease" | "maintain";
      targetCalories: number;
      deltaCalories: number;
      reason: string;
    };
    macroTargets: { protein: number; carbs: number; fat: number };
    foodChanges: { action: "add" | "remove" | "increase" | "decrease"; food: string; detail: string }[];
    focusNextDays: string;
  } | null;
  stats?: { avgCal: number; avgProtein: number; avgCarbs: number; avgFat: number; daysLogged: number; targetCal: number; tdee: number; weightDeltaKg: number | null };
  previousLog?: { date: string; meals: PreviousLogMeal[] };
  reason?: string;
  message?: string;
}

export interface WorkoutPayload {
  title: string;
  date?: string;
  durationMin?: number;
  exercises?: unknown[];
  notes?: string;
  volume?: number;
  totalSets?: number;
}

export interface WorkoutRes {
  _id: string;
  title: string;
  date: string;
  durationMin: number;
  exercises: unknown[];
  notes: string;
  volume: number;
  totalSets: number;
}

export interface RoutineExercisePayload {
  id?: string;
  name: string;
  sets: number;
  reps: number;
  muscle?: string;
  equipment?: string;
}

export interface RoutineRes {
  _id: string;
  title: string;
  exercises: RoutineExercisePayload[];
}

export interface MeasurementRes {
  _id: string;
  label: string;
  unit: string;
  entries: { date: string; value: number }[];
}

export interface AiSuggestion {
  title: string;
  body: string;
  tag: "nutrition" | "training" | "recovery" | "progress";
}

export interface AiWorkoutPlan {
  title: string;
  exercises: { name: string; sets: number; reps: number; muscle: string; equipment: string }[];
}
