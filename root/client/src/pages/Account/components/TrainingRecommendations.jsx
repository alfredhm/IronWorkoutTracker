import { Box, Heading, Progress, Text } from "@chakra-ui/react";
import {
  RECOMMENDED_MAXIMUM_SETS_PER_WEEK,
  RECOMMENDED_MINIMUM_SETS_PER_WEEK,
} from "../../../resources/trainingRecommendations";

const TrainingRecommendations = ({ insights, isLoading, error }) => (
  <Box
    bg="gray.800"
    color="white"
    border="1px solid"
    borderColor="gray.600"
    borderRadius="xl"
    p={4}
    mt={3}
  >
    <Heading color="white" fontSize="md" fontWeight="semibold" mb={1}>
      Training recommendations
    </Heading>
    <Text color="gray.400" fontSize="xs" mb={3}>
      Completed sets per week over up to 28 active days · recommended range{" "}
      {RECOMMENDED_MINIMUM_SETS_PER_WEEK}–{RECOMMENDED_MAXIMUM_SETS_PER_WEEK}{" "}
      per muscle group
    </Text>
    {isLoading && (
      <Text color="gray.300" fontSize="sm">
        Analyzing your recent workouts...
      </Text>
    )}
    {!isLoading && error && (
      <Text color="red.300" fontSize="sm">
        {error}
      </Text>
    )}
    {!isLoading && !error && !insights?.hasTrainingHistory && (
      <Text color="gray.300" fontSize="sm">
        Log workouts with completed sets to start your training history.
        Recommendations appear after at least one week of data.
      </Text>
    )}
    {!isLoading &&
      !error &&
      insights?.hasTrainingHistory &&
      !insights.hasWeekOfHistory && (
        <Text color="gray.300" fontSize="sm">
          Keep logging workouts. We’ll wait until your history covers at least
          one week before suggesting changes.
        </Text>
      )}
    {!isLoading &&
      !error &&
      insights?.hasWeekOfHistory &&
      !insights.hasRecentActivity && (
        <Text color="gray.300" fontSize="sm">
          No recent workout activity detected. Recommendations will resume after
          your next workout.
        </Text>
      )}
    {!isLoading && !error && insights?.readyForRecommendations && (
      <>
        <Box mb={3}>
          {insights.weeklySets.map(
            ({ category, setsPerWeek, minimumTarget, maximumTarget }) => {
              const belowTarget = setsPerWeek < minimumTarget;
              return (
                <Box
                  key={category}
                  display="flex"
                  alignItems="center"
                  gap={2}
                  mb={1}
                >
                  <Text
                    color={belowTarget ? "orange.300" : "green.300"}
                    fontSize="xs"
                    minW="82px"
                  >
                    {category}
                  </Text>
                  <Progress
                    flex={1}
                    value={Math.min((setsPerWeek / maximumTarget) * 100, 100)}
                    size="sm"
                    borderRadius="full"
                    colorScheme={belowTarget ? "orange" : "green"}
                    bg="gray.700"
                    aria-label={`${category}: ${setsPerWeek.toFixed(1)} completed sets per week`}
                  />
                  <Text
                    color={belowTarget ? "orange.300" : "green.300"}
                    fontSize="xs"
                    minW="64px"
                    textAlign="right"
                    whiteSpace="nowrap"
                  >
                    {setsPerWeek.toFixed(1)} sets
                  </Text>
                </Box>
              );
            },
          )}
        </Box>
        {insights.deficits.length > 0 && (
          <Box mb={3}>
            <Heading color="orange.200" fontSize="sm" mb={1}>
              Weekly set gaps
            </Heading>
            <Text color="gray.300" fontSize="xs" mb={1}>
              These targets assume hard, intense working sets performed with
              good form; don’t add easy sets just to reach the range.
            </Text>
            {insights.exerciseRecommendations.map(({ category, exercises }) => (
              <Text key={category} color="gray.200" fontSize="sm">
                {category}:{" "}
                {exercises.length
                  ? exercises.join(", ")
                  : `add a ${category}-focused exercise`}
              </Text>
            ))}
          </Box>
        )}
        {insights.plateaus.length > 0 && (
          <Box>
            <Heading color="yellow.200" fontSize="sm" mb={1}>
              Potential plateaus
            </Heading>
            {insights.plateaus.map(({ name }) => (
              <Text key={name} color="gray.200" fontSize="sm">
                {name}: no meaningful estimated 1RM improvement over four weeks.
              </Text>
            ))}
          </Box>
        )}
      </>
    )}
  </Box>
);

export default TrainingRecommendations;
