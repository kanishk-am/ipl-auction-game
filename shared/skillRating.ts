import { botRatings } from './botRatings.js';
import type { BotDifficulty, Player } from './types.js';

export function skillAdjustment(player: Player, difficulty?: BotDifficulty): number {
  const model = (difficulty ? botRatings[difficulty] : lineupRatings)[player.role];
  const skills = [player.battingRating, player.bowlingRating, player.fieldingRating];
  const estimate = skills.reduce<number>((sum, skill, i) =>
    sum + model.weights[i] * (skill - model.centers[i]) / 10, model.intercept);
  // Limit extrapolation for custom player pools.
  return Math.max(-3, Math.min(3, estimate - player.overallRating));
}

// Keep the existing lineup scoring calibration independent of auction difficulty.
const lineupRatings = {
  "batter": {
    "centers": [
      81.087719,
      24.912281,
      82.561404
    ],
    "weights": [
      8.622893,
      0.046621,
      1.891172
    ],
    "intercept": 80.052632
  },
  "bowler": {
    "centers": [
      27.425532,
      80.840426,
      79.180851
    ],
    "weights": [
      -0.092828,
      8.807011,
      1.878446
    ],
    "intercept": 79.382979
  },
  "allrounder": {
    "centers": [
      73.537313,
      73.298507,
      81.492537
    ],
    "weights": [
      3.797191,
      4.085007,
      2.304438
    ],
    "intercept": 78.014925
  },
  "wicketkeeper": {
    "centers": [
      82.225806,
      10.193548,
      83.967742
    ],
    "weights": [
      8.17143,
      0.745715,
      2.651655
    ],
    "intercept": 81.451613
  }
} as const;
