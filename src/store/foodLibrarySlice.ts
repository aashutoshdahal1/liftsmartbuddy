import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { type FoodItem } from "@/lib/mock-data";

export interface CustomFoodEntry {
  id: string;
  name: string;
  // per-100g macros stored so weight can be rescaled without AI
  per100g: { calories: number; protein: number; carbs: number; fat: number };
  createdAt: string;
}

interface FoodLibraryState {
  customFoods: CustomFoodEntry[];
  favoriteIds: string[]; // ids from FOOD_DB or customFoods
  favoriteFoods: FoodItem[]; // full item snapshot for custom favourites
  recentFoods: FoodItem[]; // last 20 logged foods, most recent first
}

const LS_KEY = "ls_food_library";

function load(): FoodLibraryState {
  const defaults: FoodLibraryState = { customFoods: [], favoriteIds: [], favoriteFoods: [], recentFoods: [] };
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return { ...defaults, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return defaults;
}

function persist(state: FoodLibraryState) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(state));
  } catch { /* quota */ }
}

const initialState: FoodLibraryState = load();

const foodLibrarySlice = createSlice({
  name: "foodLibrary",
  initialState,
  reducers: {
    saveCustomFood(state, action: PayloadAction<CustomFoodEntry>) {
      const existing = state.customFoods.findIndex((f) => f.id === action.payload.id);
      if (existing >= 0) {
        state.customFoods[existing] = action.payload;
      } else {
        state.customFoods.push(action.payload);
      }
      persist(state);
    },
    removeCustomFood(state, action: PayloadAction<string>) {
      state.customFoods = state.customFoods.filter((f) => f.id !== action.payload);
      state.favoriteIds = state.favoriteIds.filter((id) => id !== action.payload);
      state.favoriteFoods = state.favoriteFoods.filter((f) => f.id !== action.payload);
      persist(state);
    },
    addFavorite(state, action: PayloadAction<FoodItem>) {
      if (!state.favoriteIds.includes(action.payload.id)) {
        state.favoriteIds.push(action.payload.id);
        // Store full snapshot so it shows up in Favourites tab even without FOOD_DB
        const existing = state.favoriteFoods.findIndex((f) => f.id === action.payload.id);
        if (existing < 0) state.favoriteFoods.push(action.payload);
      }
      persist(state);
    },
    removeFavorite(state, action: PayloadAction<string>) {
      state.favoriteIds = state.favoriteIds.filter((id) => id !== action.payload);
      state.favoriteFoods = state.favoriteFoods.filter((f) => f.id !== action.payload);
      persist(state);
    },
    trackRecentFood(state, action: PayloadAction<FoodItem>) {
      // Normalise id — strip timestamp suffixes added at log-time so same food deduplicates
      const baseId = action.payload.id.replace(/(-sug)?-\d{13}.*$/, "");
      const base: FoodItem = { ...action.payload, id: baseId };
      // Remove prior entry for same food (by name, case-insensitive), then prepend, cap at 20
      state.recentFoods = [
        base,
        ...state.recentFoods.filter(
          (f) => f.name.toLowerCase() !== base.name.toLowerCase()
        ),
      ].slice(0, 20);
      persist(state);
    },
  },
});

export const { saveCustomFood, removeCustomFood, addFavorite, removeFavorite, trackRecentFood } = foodLibrarySlice.actions;
export default foodLibrarySlice.reducer;
