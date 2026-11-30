import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export interface MeasurementEntry {
  date: string; // YYYY-MM-DD
  value: number; // cm
}

export interface MeasurementRecord {
  id: string;
  label: string;
  unit: string;
  entries: MeasurementEntry[];
}

interface MeasurementState {
  records: MeasurementRecord[];
}

const initialState: MeasurementState = {
  records: [],
};

const measurementSlice = createSlice({
  name: "measurement",
  initialState,
  reducers: {
    logMeasurement(state, action: PayloadAction<{ id: string; date: string; value: number }>) {
      const rec = state.records.find((r) => r.id === action.payload.id);
      if (!rec) return;
      const idx = rec.entries.findIndex((e) => e.date === action.payload.date);
      if (idx !== -1) {
        rec.entries[idx]!.value = action.payload.value;
      } else {
        rec.entries.push({ date: action.payload.date, value: action.payload.value });
        rec.entries.sort((a, b) => a.date.localeCompare(b.date));
      }
    },
    addRecord(state, action: PayloadAction<{ label: string; unit?: string }>) {
      state.records.push({
        id: `m-${Date.now()}`,
        label: action.payload.label,
        unit: action.payload.unit ?? "cm",
        entries: [],
      });
    },
    addRecordWithId(state, action: PayloadAction<{ id: string; label: string; unit: string }>) {
      if (state.records.some((r) => r.id === action.payload.id)) return;
      state.records.push({ id: action.payload.id, label: action.payload.label, unit: action.payload.unit, entries: [] });
    },
    removeRecord(state, action: PayloadAction<string>) {
      state.records = state.records.filter((r) => r.id !== action.payload);
    },
    renameRecord(state, action: PayloadAction<{ id: string; label: string }>) {
      const rec = state.records.find((r) => r.id === action.payload.id);
      if (rec) rec.label = action.payload.label;
    },
    setRecords(state, action: PayloadAction<typeof state.records>) {
      state.records = action.payload;
    },
  },
});

export const { logMeasurement, addRecord, addRecordWithId, removeRecord, renameRecord, setRecords } = measurementSlice.actions;
export default measurementSlice.reducer;
