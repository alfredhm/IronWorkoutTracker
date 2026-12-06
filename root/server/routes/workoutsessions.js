const { WorkoutSession, validate } = require("../models/workoutsession");
const { Workout } = require("../models/workout");
const { User } = require("../models/user");
const getWorkoutSession = require("../middleware/getWorkoutSession");
const asyncMiddleware = require("../middleware/asyncMiddleware");
const mongoose = require("mongoose");
const express = require("express");
const { Exercise } = require("../models/exercise");
const { Set } = require("../models/set");
const router = express.Router();
const auth = require("../middleware/auth");
const { deleteExercisesWithSets } = require("../resources/cleanup");

// Return one complete, analytics-ready payload for the authenticated account.
router.get(
  "/me/progress",
  auth,
  asyncMiddleware(async (req, res) => {
    const userId = req.user.id;
    // Load sessions and source templates together, then add sets in one query.
    const [workoutSessions, workouts] = await Promise.all([
      WorkoutSession.find({ userId }).populate("exercises"),
      Workout.find({ userId }).populate("exercises"),
    ]);
    const sessionIds = workoutSessions.map((session) => session._id);
    const sets = sessionIds.length
      ? await Set.find({ userId, sessionId: { $in: sessionIds } })
      : [];

    // Map lookups avoid repeatedly searching templates and set arrays.
    const workoutsById = new Map(
      workouts.map((workout) => [String(workout._id), workout]),
    );
    const setsByExerciseAndSession = new Map();
    sets.forEach((set) => {
      // Ghost rows are editor placeholders, not completed workout data.
      if (set.ghost || set.reps <= 0) return;
      const key = `${set.exerciseId}:${set.sessionId}`;
      const bucket = setsByExerciseAndSession.get(key) || [];
      bucket.push(set);
      setsByExerciseAndSession.set(key, bucket);
    });

    const sessions = workoutSessions.map((session) => {
      const template = workoutsById.get(String(session.workoutTemplate));
      // Session copies can omit categories, so recover them from the source template.
      const templateCategoriesByName = new Map(
        (template?.exercises || []).map((exercise) => [
          exercise.name?.trim().toLowerCase(),
          exercise.category || [],
        ]),
      );
      const exercises = (session.exercises || []).map((exercise) => {
        const category =
          exercise.category?.length
            ? exercise.category
            : templateCategoriesByName.get(
                exercise.name?.trim().toLowerCase(),
              ) || [];
        const key = `${exercise._id}:${session._id}`;
        const completedSets = (setsByExerciseAndSession.get(key) || []).map(
          (set) => ({
            _id: set._id,
            exerciseId: set.exerciseId,
            sessionId: set.sessionId,
            reps: set.reps,
            weight: set.weight,
            weightUnit: set.weightUnit,
            bodyWeight: set.bodyWeight,
            restTimeSec: set.restTimeSec,
            notes: set.notes,
          }),
        );
        return { ...exercise.toObject(), category, sets: completedSets };
      });
      const completedSets = exercises.flatMap((exercise) =>
        exercise.sets.map((set) => ({
          ...set,
          exerciseName: exercise.name,
          categories: exercise.category || [],
        })),
      );
      return {
        id: session._id,
        name: session.name || "Workout",
        date: session.date,
        durationSec: session.durationSec,
        exercises,
        sets: completedSets,
      };
    });

    res.json({ sessions });
  }),
);

// Get all workout sessions
router.get(
  "/",
  asyncMiddleware(async (req, res) => {
    const workoutSessions = await WorkoutSession.find()
      .populate("userId", "name email")
      .populate("exercises");
    res.json(workoutSessions);
  }),
);

// Get workout session by user ID
router.get(
  "/user/:userId",
  auth,
  asyncMiddleware(async (req, res) => {
    const userId = req.params.userId;
    if (String(userId) !== String(req.user.id))
      return res.status(403).send("Cannot access another user's workout sessions.");
    const workoutSessions = await WorkoutSession.find({ userId: userId })
      .populate("userId", "name email")
      .populate("exercises");
    if (workoutSessions.length === 0) {
      return res.json([]);
    }
    res.json(workoutSessions);
  }),
);

// Get workout by exercise ID
router.get(
  "/:id",
  getWorkoutSession,
  asyncMiddleware(async (req, res) => {
    res.json(res.workoutSession);
  }),
);

// Post new exercise
router.post(
  "/",
  asyncMiddleware(async (req, res) => {
    const { error } = validate(req.body);
    if (error) return res.status(400).send(error.details[0].message);

    // Validate that user exists
    const userExists = await User.exists({ _id: req.body.userId });
    if (!userExists) {
      return res.status(400).send("User does not exist in database");
    }

    // If connected to a workout, check that workout exists
    if (req.body.workoutTemplate) {
      const workoutExists = await Workout.exists({
        _id: req.body.workoutTemplate,
      });
      if (!workoutExists) {
        return res.status(400).send("Workout does not exist in database");
      }
    }

    const workoutSession = new WorkoutSession({
      userId: req.body.userId,
      name: req.body.name,
      focusGroup: req.body.focusGroup,
      workoutTemplate: req.body.workoutTemplate,
      exercises: req.body.exercises,
      date: req.body.date,
      durationSec: req.body.durationSec,
      notes: req.body.notes || "",
    });

    const newWorkoutSession = await workoutSession.save();
    res.status(201).json(newWorkoutSession);
  }),
);

// Put/update a workout
router.put(
  "/:id",
  getWorkoutSession,
  asyncMiddleware(async (req, res) => {
    const { error } = validate(req.body);
    if (error) return res.status(400).send(error.details[0].message);

    if (req.body.userId !== undefined)
      res.workoutSession.userId = req.body.userId;
    if (req.body.name !== undefined) res.workoutSession.name = req.body.name;
    if (req.body.focusGroup !== undefined)
      res.workoutSession.focusGroup = req.body.focusGroup;
    if (req.body.workoutTemplate !== undefined)
      res.workoutSession.workoutTemplate = req.body.workoutTemplate;
    if (req.body.exercises !== undefined)
      res.workoutSession.exercises = req.body.exercises;
    if (req.body.date !== undefined) res.workoutSession.date = req.body.date;
    if (req.body.durationSec !== undefined)
      res.workoutSession.durationSec = req.body.durationSec;
    if (req.body.notes !== undefined) res.workoutSession.notes = req.body.notes;

    const updatedWorkout = await res.workoutSession.save();
    res.json(updatedWorkout);
  }),
);

// Update the exercises array in a workout session
router.put(
  "/:id/exercises",
  asyncMiddleware(async (req, res) => {
    const workoutSession = await WorkoutSession.findById(req.params.id);
    if (!workoutSession)
      return res.status(404).send("Workout session not found.");

    // Add the new exercise to the exercises array
    workoutSession.exercises.push(req.body.exerciseId);

    // Save the updated session
    await workoutSession.save();
    res.send(workoutSession);
  }),
);

// Delete an exercise in the exercises array in a workout session
router.delete(
  "/:workoutID/exercises",
  asyncMiddleware(async (req, res) => {
    const { workoutID } = req.params;
    const { exerciseID } = req.body;

    // Ensure exerciseID is in the correct format
    const exerciseObjectId = new mongoose.Types.ObjectId(exerciseID);

    // Remove the exercise from the workout's exercises array
    await WorkoutSession.findByIdAndUpdate(
      workoutID,
      { $pull: { exercises: exerciseObjectId } },
      { new: true },
    );

    // Delete the exercise itself
    await Exercise.findByIdAndDelete(exerciseObjectId);

    // Re-fetch the updated workout session
    const updatedWorkoutSession =
      await WorkoutSession.findById(workoutID).populate("exercises");
    res
      .status(200)
      .json({ message: "Exercise removed from workout session and deleted" });
  }),
);

// Delete a workout
router.delete(
  "/:id",
  getWorkoutSession,
  asyncMiddleware(async (req, res) => {
    // Delete session sets and its exercise copies and sets as one cleanup operation.
    await Set.deleteMany({ sessionId: res.workoutSession._id });
    await deleteExercisesWithSets(
      res.workoutSession.exercises.map((exercise) => exercise._id || exercise),
    );

    // Remove the workout itself
    await res.workoutSession.deleteOne();
    res.json({
      message:
        "Deleted Workout Session, all associated exercises, and their sets",
    });
  }),
);

module.exports = router;
