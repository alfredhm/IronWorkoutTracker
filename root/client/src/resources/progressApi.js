// Isolate Progress page network requests and normalize API records for analytics.
import axios from "axios";
import { numberValue } from "./progressData";

const API_URL = "http://localhost:5000/api";
const requestConfig = { withCredentials: true };

export const getProgressErrorMessage = (requestError, fallback) => {
  const responseMessage =
    requestError.response?.data?.message || requestError.response?.data;
  if (typeof responseMessage !== "string") {
    return requestError.message || fallback;
  }
  if (/<!doctype html|<html|Cannot (GET|POST|DELETE)/i.test(responseMessage)) {
    return requestError.response?.status === 404
      ? "The running API does not have this endpoint yet. Restart the backend and retry."
      : fallback;
  }
  return responseMessage;
};

/**
 * Load an analytics-ready workout session payload for the authenticated user.
 * The server joins sessions, exercises, templates, categories, and completed sets.
 */
export const fetchWorkoutSessions = async (userId) => {
  const response = await axios.get(
    `${API_URL}/workoutsessions/me/progress`,
    requestConfig,
  );
  return (response.data.sessions || []).map((session) => ({
    ...session,
    date: new Date(session.date),
    durationSec: numberValue(session.durationSec),
  }));
};

// Fetch workout analytics and profile resources concurrently.
export const fetchProgressData = async (userId) => {
  const [sessions, measurementsResponse, userResponse] = await Promise.all([
    fetchWorkoutSessions(userId),
    axios.get(`${API_URL}/users/me/measurements`, requestConfig),
    axios.get(`${API_URL}/users/me`, requestConfig),
  ]);
  return {
    sessions,
    measurements: measurementsResponse.data,
    heightInches: userResponse.data.heightInches,
  };
};

export const createMeasurement = (measurement) =>
  axios.post(`${API_URL}/users/me/measurements`, measurement, requestConfig);

export const deleteMeasurement = (measurementId) =>
  axios.delete(
    `${API_URL}/users/me/measurements/${measurementId}`,
    requestConfig,
  );
