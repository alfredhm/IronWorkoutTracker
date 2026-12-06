const mongoose = require("mongoose");
const { Exercise } = require("../models/exercise");
const { Set } = require("../models/set");

// Delete one exercise and every set that belongs to it.
const deleteExerciseWithSets = async (exerciseId) => {
  const id = new mongoose.Types.ObjectId(exerciseId);
  await Set.deleteMany({ exerciseId: id });
  return Exercise.findByIdAndDelete(id);
};

// Batch cleanup for a workout or session: remove set children before exercise parents.
const deleteExercisesWithSets = async (exerciseIds) => {
  if (!exerciseIds.length) return;
  await Set.deleteMany({ exerciseId: { $in: exerciseIds } });
  await Exercise.deleteMany({ _id: { $in: exerciseIds } });
};

module.exports = { deleteExerciseWithSets, deleteExercisesWithSets };
