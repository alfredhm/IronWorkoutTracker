import muscleGroups from "./muscle-groups";
import {
  getMuscleGroupSetCounts,
  getSetWeightPounds,
  numberValue,
} from "./progressData";

export const RECOMMENDED_MINIMUM_SETS_PER_WEEK = 5;
export const RECOMMENDED_MAXIMUM_SETS_PER_WEEK = 10;
const FREQUENCY_WINDOW_DAYS = 28;
const PLATEAU_WINDOW_DAYS = 56;
const MIN_PLATEAU_SESSIONS = 4;
const MIN_PLATEAU_SPAN_DAYS = 28;
const MEANINGFUL_PROGRESS_PERCENT = 2;
const MIN_TRAINING_HISTORY_DAYS = 7;
const RECENT_ACTIVITY_DAYS = 7;
const ACTIVITY_GAP_DAYS = 14;
const DAY_IN_MS = 24 * 60 * 60 * 1000;
const WEEK_IN_MS = 7 * DAY_IN_MS;

const daysBefore = (date, days) => {
  const result = new Date(date);
  result.setDate(result.getDate() - days);
  return result;
};

const hasCompletedSets = (session) =>
  (session.exercises || []).some((exercise) =>
    (exercise.sets || []).some((set) => numberValue(set.reps) > 0),
  );

// Restrict the activity baseline to real, completed workouts with valid dates.
const getCompletedSessionDates = (sessions, now) =>
  sessions
    .filter(hasCompletedSets)
    .map((session) => new Date(session.date))
    .filter((date) => !Number.isNaN(date.getTime()) && date <= now)
    .sort((first, second) => first - second);

// A break longer than two weeks starts a new activity period for recommendations.
const getActivePeriodStart = (sessionDates) => {
  if (sessionDates.length === 0) return null;

  let periodStart = sessionDates[sessionDates.length - 1];
  for (let index = sessionDates.length - 1; index > 0; index -= 1) {
    const gap = sessionDates[index] - sessionDates[index - 1];
    if (gap > ACTIVITY_GAP_DAYS * DAY_IN_MS) break;
    periodStart = sessionDates[index - 1];
  }
  return periodStart;
};

// Estimate the best one-rep max from an exercise's valid weighted working sets.
const getEstimatedOneRepMax = (exercise) =>
  (exercise.sets || []).reduce((best, set) => {
    const weight = getSetWeightPounds(set);
    const reps = numberValue(set.reps);
    if (weight <= 0 || reps < 1 || reps > 30) return best;
    return Math.max(best, weight * (1 + reps / 30));
  }, 0);

// Return the regression's projected four-week change, or null with too little history.
const getFourWeekChangePercent = (points) => {
  if (points.length < MIN_PLATEAU_SESSIONS) return null;

  const orderedPoints = points
    .slice()
    .sort((first, second) => first.date - second.date);
  const firstPoint = orderedPoints[0];
  const lastPoint = orderedPoints[orderedPoints.length - 1];
  const spanDays = (lastPoint.date - firstPoint.date) / DAY_IN_MS;
  if (spanDays < MIN_PLATEAU_SPAN_DAYS) return null;

  const origin = firstPoint.date.getTime();
  const weeksFromStart = orderedPoints.map(
    (point) => (point.date.getTime() - origin) / WEEK_IN_MS,
  );
  const averageWeek =
    weeksFromStart.reduce((total, value) => total + value, 0) /
    weeksFromStart.length;
  const averageEstimatedMax =
    orderedPoints.reduce((total, point) => total + point.estimatedMax, 0) /
    orderedPoints.length;

  const slopeNumerator = orderedPoints.reduce(
    (total, point, index) =>
      total +
      (weeksFromStart[index] - averageWeek) *
        (point.estimatedMax - averageEstimatedMax),
    0,
  );
  const slopeDenominator = weeksFromStart.reduce(
    (total, week) => total + (week - averageWeek) ** 2,
    0,
  );
  const weeklySlope =
    slopeDenominator === 0 ? 0 : slopeNumerator / slopeDenominator;

  return (weeklySlope * 4 * 100) / averageEstimatedMax;
};

/**
 * Finds lifts with little estimated-1RM progress across comparable sessions.
 * Requires four sessions spanning four weeks and uses the latest eight weeks
 * of data, so a short or sparse history is not mistaken for a plateau.
 */
const getExercisePlateaus = (sessions, now) => {
  const cutoff = daysBefore(now, PLATEAU_WINDOW_DAYS);
  const lifts = new Map();

  sessions.forEach((session) => {
    const date = new Date(session.date);
    if (Number.isNaN(date.getTime()) || date < cutoff || date > now) return;

    // Keep only the best estimate per exercise in each workout session.
    const sessionLifts = new Map();
    (session.exercises || []).forEach((exercise) => {
      const name = exercise.name?.trim();
      if (!name) return;

      // Epley estimated 1RM lets sets with different weights and reps be compared.
      const estimatedMax = getEstimatedOneRepMax(exercise);
      if (estimatedMax === 0) return;

      const key = name.toLowerCase();
      sessionLifts.set(key, Math.max(sessionLifts.get(key) || 0, estimatedMax));
      if (!lifts.has(key)) lifts.set(key, { name, points: [] });
    });
    sessionLifts.forEach((estimatedMax, key) => {
      lifts.get(key).points.push({ date, estimatedMax });
    });
  });

  return [...lifts.values()]
    .map(({ name, points }) => {
      // Linear regression projects estimated 1RM progress across four weeks.
      const fourWeekChangePercent = getFourWeekChangePercent(points);
      if (
        fourWeekChangePercent === null ||
        fourWeekChangePercent >= MEANINGFUL_PROGRESS_PERCENT
      ) {
        return null;
      }

      return { name, fourWeekChangePercent };
    })
    .filter(Boolean)
    .sort(
      (first, second) =>
        first.fourWeekChangePercent - second.fourWeekChangePercent,
    );
};

/**
 * Summarizes completed sets per muscle group and lift trends for a user.
 * Waits for a week of history and recent activity before making recommendations.
 */
export const analyzeTraining = (sessions, now = new Date()) => {
  const cutoff = daysBefore(now, FREQUENCY_WINDOW_DAYS);
  const completedSessionDates = getCompletedSessionDates(sessions, now);
  const hasTrainingHistory = completedSessionDates.length > 0;
  const lastActivity = completedSessionDates[completedSessionDates.length - 1];
  const activityPeriodStart = getActivePeriodStart(completedSessionDates);
  const hasWeekOfHistory =
    hasTrainingHistory &&
    now.getTime() - activityPeriodStart.getTime() >=
      MIN_TRAINING_HISTORY_DAYS * DAY_IN_MS;
  const hasRecentActivity =
    hasTrainingHistory &&
    now.getTime() - lastActivity.getTime() <= RECENT_ACTIVITY_DAYS * DAY_IN_MS;
  const readyForRecommendations = hasWeekOfHistory && hasRecentActivity;
  const recentSessions = sessions.filter((session) => {
    const date = new Date(session.date);
    return (
      !Number.isNaN(date.getTime()) &&
      date >= cutoff &&
      date >= activityPeriodStart &&
      date <= now
    );
  });
  const observedDays = hasTrainingHistory
    ? Math.min(
        FREQUENCY_WINDOW_DAYS,
        (now.getTime() - activityPeriodStart.getTime()) / DAY_IN_MS,
      )
    : 0;
  const observedWeeks = observedDays / 7;

  const setsByMuscleGroup = readyForRecommendations
    ? new Map(getMuscleGroupSetCounts(recentSessions))
    : new Map();
  const weeklySets = readyForRecommendations
    ? muscleGroups.map((category) => {
        const totalSets = setsByMuscleGroup.get(category) || 0;
        return {
          category,
          setsPerWeek: totalSets / observedWeeks,
          minimumTarget: RECOMMENDED_MINIMUM_SETS_PER_WEEK,
          maximumTarget: RECOMMENDED_MAXIMUM_SETS_PER_WEEK,
        };
      })
    : [];
  const deficits = weeklySets.filter(
    (item) => item.setsPerWeek < item.minimumTarget,
  );

  return {
    weeklySets,
    deficits,
    plateaus: readyForRecommendations ? getExercisePlateaus(sessions, now) : [],
    hasTrainingHistory,
    hasWeekOfHistory,
    hasRecentActivity,
    readyForRecommendations,
  };
};

/**
 * Creates a stable comparison key from recommendation subjects, excluding
 * changing numeric values so weekly alerts only fire when recommendations change.
 */
export const getRecommendationSignature = ({ deficits = [], plateaus = [] }) =>
  JSON.stringify({
    deficits: deficits.map(({ category }) => category).sort(),
    plateaus: plateaus.map(({ name }) => name.toLowerCase()).sort(),
  });

/**
 * Returns the local Sunday-start week identifier used to limit alerts to once
 * per calendar week for each user.
 */
export const getRecommendationWeekKey = (date = new Date()) => {
  const weekStart = new Date(date);
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  return `${weekStart.getFullYear()}-${String(
    weekStart.getMonth() + 1,
  ).padStart(2, "0")}-${String(weekStart.getDate()).padStart(2, "0")}`;
};
