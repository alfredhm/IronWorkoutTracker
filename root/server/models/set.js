const Joi = require("joi");
const mongoose = require("mongoose");
const { Exercise } = require("./exercise");

const setSchema = new mongoose.Schema({
  exerciseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Exercise",
    required: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  sessionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "WorkoutSession",
  },
  reps: {
    type: Number,
    min: 0,
    max: 100,
    default: 0,
  },
  weight: {
    type: Number,
    min: 0,
    max: 2000,
    default: 0,
  },
  weightUnit: {
    type: String,
    enum: ["lb", "kg"],
    default: "lb",
  },
  notes: {
    type: String,
    max: 250,
  },
  bodyWeight: {
    type: Boolean,
    default: false,
  },
  restTimeSec: {
    type: Number,
    min: 0,
  },
  ghost: {
    type: Boolean,
    default: true,
  },
});

// Speed ownership lookups and the exercise/session pair used by progress queries.
setSchema.index({ userId: 1, sessionId: 1, exerciseId: 1 });
// Find every set for one exercise within one workout session.
setSchema.index({ exerciseId: 1, sessionId: 1 });

const Set = mongoose.model("Set", setSchema);

// Validator function
async function validateSet(set) {
  const schema = Joi.object({
    exerciseId: Joi.string()
      .required()
      .pattern(/^[0-9a-fA-F]{24}$/)
      .error((errors) => {
        errors.forEach((err) => {
          switch (err.code) {
            case "any.empty":
              err.message = "Exercise ID is required";
              break;
            case "string.pattern.base":
              err.message = "Invalid Exercise ID format";
              break;
          }
        });
        return errors;
      }),
    userId: Joi.string()
      .required()
      .pattern(/^[0-9a-fA-F]{24}$/)
      .error((errors) => {
        errors.forEach((err) => {
          switch (err.code) {
            case "any.empty":
              err.message = "User ID is required";
              break;
            case "string.pattern.base":
              err.message = "Invalid User ID format";
              break;
          }
        });
        return errors;
      }),
    sessionId: Joi.string()
      .pattern(/^[0-9a-fA-F]{24}$/)
      .error((errors) => {
        errors.forEach((err) => {
          switch (err.code) {
            case "any.empty":
              err.message = "Session ID is required";
              break;
            case "string.pattern.base":
              err.message = "Invalid Session ID format";
              break;
          }
        });
        return errors;
      }),
    reps: Joi.number()
      .allow("")
      .min(0)
      .max(100)
      .default(0)
      .error((errors) => {
        errors.forEach((err) => {
          switch (err.code) {
            case "number.min":
              err.message = `Minimum Number of Reps is 1`;
              break;
            case "number.max":
              err.message = `Maximum Number of Reps is 100`;
              break;
          }
        });
        return errors;
      }),
    weight: Joi.number()
      .allow("")
      .default(0)
      .min(0)
      .max(2000)
      .error((errors) => {
        errors.forEach((err) => {
          switch (err.code) {
            case "number.min":
              err.message = `Minimum Weight is 0`;
              break;
          }
        });
        return errors;
      }),
    notes: Joi.string()
      .allow("")
      .max(250)
      .error((errors) => {
        errors.forEach((err) => {
          switch (err.code) {
            case "string.max":
              err.message = `Max Notes Length is 250 Characters`;
              break;
          }
        });
        return errors;
      }),
    bodyWeight: Joi.boolean().default(false),
    weightUnit: Joi.string().valid("lb", "kg").default("lb"),
    restTimeSec: Joi.number()
      .min(0)
      .error((errors) => {
        errors.forEach((err) => {
          switch (err.code) {
            case "number.min":
              err.message = `Minimum Number of Reps is 1`;
              break;
          }
        });
        return errors;
      }),
    ghost: Joi.boolean().default(true),
  });

  // Validate using Joi Schema
  const { error } = schema.validate(set);
  if (error) {
    throw error;
  }

  // Validate that exercise exists
  const exerciseExists = await Exercise.exists({ _id: set.exerciseId });
  if (!exerciseExists) {
    throw new Error("Exercise does not exist in database");
  }

  // If all is good, return set
  return set;
}

exports.Set = Set;
exports.validate = validateSet;
