/**
 * Seed Hevy CSV workout history into LiftSmart MongoDB.
 *
 * Usage:
 *   node backend/scripts/seed-hevy.js <path-to-hevy-export.csv> [user-email]
 *
 * Example:
 *   node backend/scripts/seed-hevy.js ~/Downloads/workout_data.csv aashutoshdahal29@gmail.com
 *
 * Hevy CSV columns:
 *   title, start_time, end_time, description, exercise_title, superset_id,
 *   exercise_notes, set_index, set_type, weight_kg, reps, distance_km,
 *   duration_seconds, rpe
 */

require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { connectDB } = require("../src/lib/db");

// ── Inline models (avoid circular requires) ───────────────────────────────────
const User = require("../src/models/User");
const Workout = require("../src/models/Workout");

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Parse a simple CSV that may have quoted fields with commas inside */
function parseCSV(text) {
  const lines = text.split(/\r?\n/).filter(Boolean);
  const headers = splitLine(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = splitLine(line);
    const row = {};
    headers.forEach((h, i) => { row[h.trim()] = (vals[i] ?? "").trim(); });
    return row;
  });
}

function splitLine(line) {
  const result = [];
  let cur = "";
  let inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { inQuote = !inQuote; continue; }
    if (ch === "," && !inQuote) { result.push(cur); cur = ""; continue; }
    cur += ch;
  }
  result.push(cur);
  return result;
}

/** Map Hevy exercise name → muscle group */
function inferMuscle(name) {
  const n = name.toLowerCase();
  if (/bench|fly|pec|chest|incline|decline|push.?up/.test(n)) return "Chest";
  if (/shoulder|delt|lateral|overhead|press.*shoulder|arnold/.test(n)) return "Shoulders";
  if (/tricep|pushdown|skull|dip|extension.*tri/.test(n)) return "Triceps";
  if (/lat|pulldown|pull.?up|chin|row.*cable|row.*seated|row.*db|row.*dumb/.test(n)) return "Back";
  if (/bicep|curl|hammer|waiter|preacher/.test(n)) return "Biceps";
  if (/squat|leg press|lunge|hack squat/.test(n)) return "Quads";
  if (/hamstring|leg curl|rdl|deadlift|good morning/.test(n)) return "Hamstrings";
  if (/calf|calf ext|standing calf/.test(n)) return "Calves";
  if (/glute|hip thrust|abductor/.test(n)) return "Glutes";
  if (/ab|crunch|sit.?up|plank|core|cable crunch/.test(n)) return "Core";
  if (/face pull|rear delt/.test(n)) return "Rear Delts";
  if (/wrist|forearm/.test(n)) return "Forearms";
  return "Other";
}

/** Map Hevy exercise name → equipment */
function inferEquipment(name) {
  const n = name.toLowerCase();
  if (/smith machine/.test(n)) return "Smith Machine";
  if (/barbell|bb /.test(n)) return "Barbell";
  if (/dumbbell|db |dumbell/.test(n)) return "Dumbbells";
  if (/cable/.test(n)) return "Cable";
  if (/machine|seated|leg press|hack squat|pec deck|butterfly/.test(n)) return "Machine";
  if (/bodyweight|pull.?up|chin.?up|dip|push.?up|sit.?up|plank/.test(n)) return "Bodyweight";
  if (/band|resistance/.test(n)) return "Resistance Band";
  return "Other";
}

const MONTHS = { Jan:0, Feb:1, Mar:2, Apr:3, May:4, Jun:5, Jul:6, Aug:7, Sep:8, Oct:9, Nov:10, Dec:11 };

/** Parse "30 Nov 2026, 16:00" or ISO "2024-11-30" → Date object */
function parseHevyDateTime(raw) {
  if (!raw) return null;
  // ISO date
  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return new Date(raw);
  // "30 Nov 2026, 16:00"
  const m = raw.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4}),\s*(\d{1,2}):(\d{2})/);
  if (m) {
    const [, day, mon, year, hr, min] = m;
    return new Date(+year, MONTHS[mon] ?? 0, +day, +hr, +min);
  }
  // Fallback
  const d = new Date(raw.replace(" at ", " "));
  return isNaN(d.getTime()) ? null : d;
}

function parseHevyDate(raw) {
  const d = parseHevyDateTime(raw);
  return d ? d.toISOString().slice(0, 10) : null;
}

function parseDuration(start, end) {
  const s = parseHevyDateTime(start);
  const e = parseHevyDateTime(end);
  if (!s || !e) return 60;
  return Math.max(1, Math.round((e - s) / 60000));
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  const csvPath = process.argv[2];
  const userEmail = process.argv[3] || "aashutoshdahal29@gmail.com";

  if (!csvPath) {
    console.error("Usage: node seed-hevy.js <path-to-hevy-export.csv> [user-email]");
    process.exit(1);
  }

  const resolvedPath = path.resolve(csvPath);
  if (!fs.existsSync(resolvedPath)) {
    console.error(`File not found: ${resolvedPath}`);
    process.exit(1);
  }

  await connectDB();

  const user = await User.findOne({ email: userEmail.toLowerCase() });
  if (!user) {
    console.error(`No user found with email: ${userEmail}`);
    process.exit(1);
  }
  console.log(`Seeding for user: ${user.name} (${user.email})`);

  const csv = fs.readFileSync(resolvedPath, "utf8");
  const rows = parseCSV(csv);
  console.log(`Parsed ${rows.length} rows from CSV`);

  // Group rows by workout (title + start_time uniquely identifies a workout session)
  const workoutMap = new Map();
  for (const row of rows) {
    const key = `${row.title}__${row.start_time}`;
    if (!workoutMap.has(key)) {
      workoutMap.set(key, { meta: row, exercises: new Map() });
    }
    const wk = workoutMap.get(key);

    const exName = row.exercise_title;
    if (!exName) continue;

    if (!wk.exercises.has(exName)) {
      wk.exercises.set(exName, {
        id: `ex-${exName.toLowerCase().replace(/\s+/g, "-")}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: exName,
        muscle: inferMuscle(exName),
        equipment: inferEquipment(exName),
        notes: row.exercise_notes || "",
        aiTip: "",
        lastSession: "",
        sets: [],
      });
    }

    const ex = wk.exercises.get(exName);
    const weightKg = parseFloat(row.weight_kg) || 0;
    const reps = parseInt(row.reps) || 0;
    const rpe = parseFloat(row.rpe) || undefined;
    const setIdx = parseInt(row.set_index) ?? ex.sets.length;

    // Skip warmup sets (set_type === "warmup") — only count working sets
    if (row.set_type === "warmup") continue;

    ex.sets.push({
      id: `s-${setIdx}`,
      targetReps: reps,
      targetWeight: weightKg,
      reps,
      weight: weightKg,
      rpe: rpe || undefined,
      done: true,
    });
  }

  console.log(`Found ${workoutMap.size} distinct workout sessions`);

  // Check which dates already exist to avoid duplicates
  const existingWorkouts = await Workout.find({ user: user._id }, { date: 1, title: 1 }).lean();
  const existingKeys = new Set(existingWorkouts.map((w) => `${w.title}__${w.date}`));
  console.log(`${existingWorkouts.length} workouts already in DB`);

  const toInsert = [];

  for (const [, wk] of workoutMap) {
    const { meta, exercises } = wk;
    const date = parseHevyDate(meta.start_time);
    if (!date) { console.warn(`Skipping: bad date "${meta.start_time}"`); continue; }

    const dedupKey = `${meta.title}__${date}`;
    if (existingKeys.has(dedupKey)) continue; // already seeded

    const exArr = Array.from(exercises.values());

    // Calculate volume (weight × reps for all done sets)
    const volume = exArr.reduce(
      (sum, ex) => sum + ex.sets.reduce((s, set) => s + (set.weight || 0) * (set.reps || 0), 0),
      0
    );
    const totalSets = exArr.reduce((sum, ex) => sum + ex.sets.length, 0);
    const durationMin = parseDuration(meta.start_time, meta.end_time);

    toInsert.push({
      user: user._id,
      title: meta.title,
      date,
      durationMin,
      exercises: exArr,
      notes: meta.description || "",
      volume: Math.round(volume),
      totalSets,
    });
  }

  if (toInsert.length === 0) {
    console.log("Nothing new to insert — all workouts already seeded.");
    await mongoose.disconnect();
    return;
  }

  // Sort oldest first so history is in chronological order
  toInsert.sort((a, b) => a.date.localeCompare(b.date));

  console.log(`Inserting ${toInsert.length} workouts...`);

  // Batch insert in chunks of 50
  const CHUNK = 50;
  let inserted = 0;
  for (let i = 0; i < toInsert.length; i += CHUNK) {
    const chunk = toInsert.slice(i, i + CHUNK);
    await Workout.insertMany(chunk, { ordered: false });
    inserted += chunk.length;
    process.stdout.write(`\r  ${inserted}/${toInsert.length} inserted...`);
  }

  console.log(`\nDone! Seeded ${inserted} workouts for ${user.name}.`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
