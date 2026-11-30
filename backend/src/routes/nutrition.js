const router = require("express").Router();
const { protect } = require("../middleware/auth");
const NutritionLog = require("../models/NutritionLog");

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

// GET /api/nutrition?date=YYYY-MM-DD  — get log for a date (default today)
router.get("/", protect, async (req, res) => {
  try {
    const date = req.query.date || todayStr();
    let log = await NutritionLog.findOne({ user: req.user._id, date });

    // No log for this date — create a fresh empty one
    if (!log) {
      log = await NutritionLog.create({
        user: req.user._id,
        date,
        meals: [
          { slot: "Breakfast", time: "8:00 AM",  items: [] },
          { slot: "Lunch",     time: "12:30 PM", items: [] },
          { slot: "Snack",     time: "3:30 PM",  items: [] },
          { slot: "Dinner",    time: "7:00 PM",  items: [] },
        ],
        water: 0,
        waterTarget: 9,
      });
    }

    res.json({ log });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/nutrition/food  — add food item to a meal slot
router.post("/food", protect, async (req, res) => {
  try {
    const { date, slot, item } = req.body;
    if (!slot || !item) return res.status(400).json({ message: "slot and item are required" });

    const d = date || todayStr();
    const log = await NutritionLog.findOne({ user: req.user._id, date: d });
    if (!log) return res.status(404).json({ message: "No log for this date" });

    const meal = log.meals.find((m) => m.slot === slot);
    if (!meal) return res.status(404).json({ message: "Meal slot not found" });

    meal.items.push(item);
    await log.save();
    res.json({ log });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/nutrition/food  — remove food item from a meal slot
router.delete("/food", protect, async (req, res) => {
  try {
    const { date, slot, itemId } = req.body;
    const d = date || todayStr();
    const log = await NutritionLog.findOne({ user: req.user._id, date: d });
    if (!log) return res.status(404).json({ message: "No log for this date" });

    const meal = log.meals.find((m) => m.slot === slot);
    if (!meal) return res.status(404).json({ message: "Meal slot not found" });

    meal.items = meal.items.filter((i) => i.id !== itemId);
    await log.save();
    res.json({ log });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/nutrition/history?days=7  — last N days of calorie + protein totals
router.get("/history", protect, async (req, res) => {
  try {
    const days = Math.min(parseInt(req.query.days) || 7, 30);
    const results = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const date = d.toISOString().slice(0, 10);
      const log = await NutritionLog.findOne({ user: req.user._id, date });
      const items = log ? log.meals.flatMap((m) => m.items) : [];
      results.push({
        date,
        calories: Math.round(items.reduce((s, it) => s + it.calories * (it.quantity ?? 1), 0)),
        protein:  Math.round(items.reduce((s, it) => s + it.protein  * (it.quantity ?? 1), 0)),
      });
    }
    res.json({ history: results });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/nutrition/previous-days?days=7  — full meal items for past N days (skip today)
router.get("/previous-days", protect, async (req, res) => {
  try {
    const days = Math.min(parseInt(req.query.days) || 7, 14);
    const results = [];
    for (let i = 1; i <= days; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const date = d.toISOString().slice(0, 10);
      const log = await NutritionLog.findOne({ user: req.user._id, date });
      if (!log) continue;
      const mealsWithItems = log.meals
        .map((m) => ({
          slot: m.slot,
          time: m.time,
          items: m.items.map((it) => ({
            id: it._id?.toString() ?? `${it.name}-${Date.now()}`,
            name: it.name,
            serving: it.serving,
            calories: Math.round(it.calories * (it.quantity ?? 1)),
            protein:  Math.round(it.protein  * (it.quantity ?? 1) * 10) / 10,
            carbs:    Math.round(it.carbs    * (it.quantity ?? 1) * 10) / 10,
            fat:      Math.round(it.fat      * (it.quantity ?? 1) * 10) / 10,
          })),
        }))
        .filter((m) => m.items.length > 0);
      if (mealsWithItems.length === 0) continue;
      const totalCal = mealsWithItems.flatMap((m) => m.items).reduce((s, it) => s + it.calories, 0);
      results.push({ date, meals: mealsWithItems, totalCalories: totalCal });
    }
    res.json({ days: results });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/nutrition/copy-from-date  — copy meals from a past date into today
router.post("/copy-from-date", protect, async (req, res) => {
  try {
    const { fromDate } = req.body;
    if (!fromDate) return res.status(400).json({ message: "fromDate is required" });

    const sourceLog = await NutritionLog.findOne({ user: req.user._id, date: fromDate });
    if (!sourceLog) return res.status(404).json({ message: "No log found for that date" });

    const today = todayStr();
    let todayLog = await NutritionLog.findOne({ user: req.user._id, date: today });

    // Merge: add items from source that aren't already in today's log
    const slotMap = {};
    if (todayLog) {
      for (const m of todayLog.meals) {
        slotMap[m.slot] = m;
      }
    } else {
      todayLog = new NutritionLog({
        user: req.user._id,
        date: today,
        meals: [
          { slot: "Breakfast", time: "8:00 AM",  items: [] },
          { slot: "Lunch",     time: "12:30 PM", items: [] },
          { slot: "Snack",     time: "3:30 PM",  items: [] },
          { slot: "Dinner",    time: "7:00 PM",  items: [] },
        ],
        water: 0,
        waterTarget: 9,
      });
      for (const m of todayLog.meals) {
        slotMap[m.slot] = m;
      }
    }

    for (const sourceM of sourceLog.meals) {
      const targetMeal = slotMap[sourceM.slot];
      if (!targetMeal) continue;
      for (const item of sourceM.items) {
        targetMeal.items.push({
          name: item.name,
          serving: item.serving,
          calories: item.calories,
          protein: item.protein,
          carbs: item.carbs,
          fat: item.fat,
          quantity: item.quantity ?? 1,
        });
      }
    }

    await todayLog.save();

    // Return the full updated today log in the same format as GET /api/nutrition
    const consumed = todayLog.meals.flatMap((m) => m.items).reduce(
      (acc, it) => ({
        calories: acc.calories + it.calories * (it.quantity ?? 1),
        protein:  acc.protein  + it.protein  * (it.quantity ?? 1),
        carbs:    acc.carbs    + it.carbs    * (it.quantity ?? 1),
        fat:      acc.fat      + it.fat      * (it.quantity ?? 1),
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );
    consumed.calories = Math.round(consumed.calories);
    consumed.protein  = Math.round(consumed.protein  * 10) / 10;
    consumed.carbs    = Math.round(consumed.carbs    * 10) / 10;
    consumed.fat      = Math.round(consumed.fat      * 10) / 10;

    res.json({ log: todayLog, consumed });
  } catch (err) {
    console.error("[nutrition/copy-from-date]", err.message);
    res.status(500).json({ message: err.message });
  }
});

// PATCH /api/nutrition/water  — set water count
router.patch("/water", protect, async (req, res) => {
  try {
    const { date, water } = req.body;
    const d = date || todayStr();
    const log = await NutritionLog.findOneAndUpdate(
      { user: req.user._id, date: d },
      { water },
      { returnDocument: "after" }
    );
    res.json({ log });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
