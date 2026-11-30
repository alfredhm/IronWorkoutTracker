import {
  analyzeTraining,
  getRecommendationSignature,
  getRecommendationWeekKey,
} from "./trainingRecommendations";

const today = new Date("2026-11-29T12:00:00");

const session = (daysAgo, exercise) => ({
  date: new Date(today.getTime() - daysAgo * 86400000),
  exercises: [exercise],
});

describe("training recommendations", () => {
  test("counts completed muscle-group sets per week rather than workouts", () => {
    const benchPress = {
      name: "Bench Press",
      category: ["Chest"],
      sets: [
        { reps: 8, weight: 100 },
        { reps: 8, weight: 100 },
        { reps: 8, weight: 100 },
      ],
    };
    const insights = analyzeTraining(
      [28, 14, 2].map((daysAgo) => session(daysAgo, benchPress)),
      today,
    );

    expect(
      insights.weeklySets.find(({ category }) => category === "Chest"),
    ).toEqual({
      category: "Chest",
      setsPerWeek: 2.25,
      minimumTarget: 5,
      maximumTarget: 10,
    });
    expect(insights.deficits.map(({ category }) => category)).toContain(
      "Chest",
    );
    expect(insights.hasRecentActivity).toBe(true);
  });

  test("does not flag five completed sets per week as a deficit", () => {
    const chestWorkout = {
      name: "Bench Press",
      category: ["Chest"],
      sets: Array.from({ length: 5 }, () => ({ reps: 8, weight: 100 })),
    };
    const insights = analyzeTraining(
      [14, 2].map((daysAgo) => session(daysAgo, chestWorkout)),
      today,
    );

    expect(
      insights.weeklySets.find(({ category }) => category === "Chest"),
    ).toMatchObject({
      setsPerWeek: 5,
      minimumTarget: 5,
      maximumTarget: 10,
    });
    expect(insights.deficits.map(({ category }) => category)).not.toContain(
      "Chest",
    );
  });

  test("requires four weeks of lift history and detects a flat estimated 1RM trend", () => {
    const flatBenchSessions = [2, 16, 30, 44].map((daysAgo) =>
      session(daysAgo, {
        name: "Bench Press",
        category: ["Chest"],
        sets: [{ reps: 8, weight: 100 }],
      }),
    );
    const insights = analyzeTraining(flatBenchSessions, today);

    expect(insights.plateaus).toEqual([
      expect.objectContaining({
        name: "Bench Press",
        fourWeekChangePercent: 0,
      }),
    ]);
  });

  test("does not call an improving lift a plateau", () => {
    const improvingSessions = [44, 30, 16, 2].map((daysAgo, index) =>
      session(daysAgo, {
        name: "Squat",
        category: ["Quadriceps"],
        sets: [{ reps: 8, weight: 100 + index * 10 }],
      }),
    );

    expect(analyzeTraining(improvingSessions, today).plateaus).toEqual([]);
  });

  test("waits for one week of history and recent activity before making recommendations", () => {
    const chestWorkout = {
      name: "Bench Press",
      category: ["Chest"],
      sets: [{ reps: 8, weight: 100 }],
    };

    expect(analyzeTraining([session(2, chestWorkout)], today)).toMatchObject({
      weeklySets: [],
      deficits: [],
      plateaus: [],
      hasWeekOfHistory: false,
      readyForRecommendations: false,
    });
    expect(
      analyzeTraining(
        [session(16, chestWorkout), session(8, chestWorkout)],
        today,
      ),
    ).toMatchObject({
      weeklySets: [],
      deficits: [],
      hasWeekOfHistory: true,
      hasRecentActivity: false,
      readyForRecommendations: false,
    });
    expect(
      analyzeTraining(
        [session(50, chestWorkout), session(2, chestWorkout)],
        today,
      ),
    ).toMatchObject({
      weeklySets: [],
      deficits: [],
      hasWeekOfHistory: false,
      hasRecentActivity: true,
      readyForRecommendations: false,
    });
  });

  test("builds stable signatures and local calendar week keys", () => {
    expect(
      getRecommendationSignature({
        deficits: [{ category: "Back" }, { category: "Chest" }],
        plateaus: [{ name: "Bench Press" }],
      }),
    ).toBe(
      getRecommendationSignature({
        deficits: [{ category: "Chest" }, { category: "Back" }],
        plateaus: [{ name: "bench press" }],
      }),
    );
    expect(getRecommendationWeekKey(new Date("2026-11-29T12:00:00"))).toBe(
      "2026-11-29",
    );
  });
});
