/**
 * Seed PPL workout routines for user based on Hevy training history.
 * Run: node backend/scripts/seed-routines.js [user-email]
 */

require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const mongoose = require("mongoose");
const { connectDB } = require("../src/lib/db");
const User = require("../src/models/User");
const Routine = require("../src/models/Routine");

const PPL_ROUTINES = [
  {
    title: "Push Day (Chest, Shoulders, Triceps)",
    sortOrder: 0,
    exercises: [
      { id: "push-1", name: "Bench Press (Barbell)",               sets: 3, reps: 8,  muscle: "Chest",     equipment: "Barbell"       },
      { id: "push-2", name: "Incline Bench Press (Smith Machine)",  sets: 3, reps: 10, muscle: "Chest",     equipment: "Smith Machine" },
      { id: "push-3", name: "Decline Bench Press (Barbell)",        sets: 3, reps: 10, muscle: "Chest",     equipment: "Barbell"       },
      { id: "push-4", name: "Cable Fly Crossovers",                 sets: 3, reps: 12, muscle: "Chest",     equipment: "Cable"         },
      { id: "push-5", name: "Seated Shoulder Press (Machine)",      sets: 3, reps: 10, muscle: "Shoulders", equipment: "Machine"       },
      { id: "push-6", name: "Lateral Raise (Dumbbell)",             sets: 3, reps: 15, muscle: "Shoulders", equipment: "Dumbbells"     },
      { id: "push-7", name: "Triceps Pushdown",                     sets: 3, reps: 12, muscle: "Triceps",   equipment: "Cable"         },
      { id: "push-8", name: "Triceps Extension (Cable)",            sets: 3, reps: 12, muscle: "Triceps",   equipment: "Cable"         },
    ],
  },
  {
    title: "Pull Day (Back, Biceps, Rear Delts)",
    sortOrder: 1,
    exercises: [
      { id: "pull-1",  name: "Lat Pulldown (Cable)",               sets: 3, reps: 10, muscle: "Back",       equipment: "Cable"     },
      { id: "pull-2",  name: "Seated Cable Row - V Grip (Cable)",   sets: 3, reps: 10, muscle: "Back",       equipment: "Cable"     },
      { id: "pull-3",  name: "Dumbbell Row",                        sets: 3, reps: 10, muscle: "Back",       equipment: "Dumbbells" },
      { id: "pull-4",  name: "Face Pull",                           sets: 3, reps: 15, muscle: "Rear Delts", equipment: "Cable"     },
      { id: "pull-5",  name: "Shrug (Dumbbell)",                    sets: 3, reps: 15, muscle: "Traps",      equipment: "Dumbbells" },
      { id: "pull-6",  name: "Waiter Curl (Dumbbell)",              sets: 3, reps: 12, muscle: "Biceps",     equipment: "Dumbbells" },
      { id: "pull-7",  name: "Bicep Curl (Cable)",                  sets: 3, reps: 12, muscle: "Biceps",     equipment: "Cable"     },
      { id: "pull-8",  name: "Behind the Back Curl (Cable)",        sets: 3, reps: 12, muscle: "Biceps",     equipment: "Cable"     },
      { id: "pull-9",  name: "Wrist Roller",                        sets: 3, reps: 10, muscle: "Forearms",   equipment: "Other"     },
    ],
  },
  {
    title: "Leg and Abs",
    sortOrder: 2,
    exercises: [
      { id: "leg-1", name: "Squat (Barbell)",             sets: 3, reps: 8,  muscle: "Quads",     equipment: "Barbell" },
      { id: "leg-2", name: "Leg Extension (Machine)",     sets: 3, reps: 12, muscle: "Quads",     equipment: "Machine" },
      { id: "leg-3", name: "Lying Leg Curl (Machine)",    sets: 3, reps: 12, muscle: "Hamstrings",equipment: "Machine" },
      { id: "leg-4", name: "Calf Extension (Machine)",    sets: 4, reps: 15, muscle: "Calves",    equipment: "Machine" },
      { id: "leg-5", name: "Cable Crunch",                sets: 3, reps: 15, muscle: "Core",      equipment: "Cable"   },
      { id: "leg-6", name: "Sit Up (Weighted)",           sets: 3, reps: 15, muscle: "Core",      equipment: "Other"   },
      { id: "leg-7", name: "Leg Raise Parallel Bars",     sets: 3, reps: 15, muscle: "Core",      equipment: "Bodyweight" },
    ],
  },
];

async function main() {
  const userEmail = process.argv[2] || "aashutoshdahal29@gmail.com";

  await connectDB();

  const user = await User.findOne({ email: userEmail.toLowerCase() });
  if (!user) {
    console.error(`No user found with email: ${userEmail}`);
    process.exit(1);
  }
  console.log(`Seeding routines for: ${user.name} (${user.email})`);

  // Remove existing routines for this user to avoid dupes
  const deleted = await Routine.deleteMany({ user: user._id });
  if (deleted.deletedCount > 0) console.log(`Removed ${deleted.deletedCount} existing routines`);

  for (const routine of PPL_ROUTINES) {
    await Routine.create({ user: user._id, ...routine });
    console.log(`  ✓ Created: ${routine.title} (${routine.exercises.length} exercises)`);
  }

  console.log(`\nDone! Seeded ${PPL_ROUTINES.length} PPL routines.`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
