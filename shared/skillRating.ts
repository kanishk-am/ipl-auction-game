import { botRatings } from './botRatings.js';
import type { Player } from './types.js';

export function skillAdjustment(player: Player): number {
  const model = botRatings[player.role];
  const skills = [player.battingRating, player.bowlingRating, player.fieldingRating];
  const estimate = skills.reduce<number>((sum, skill, i) =>
    sum + model.weights[i] * (skill - model.centers[i]) / 10, model.intercept);
  // Limit extrapolation for custom player pools.
  return Math.max(-3, Math.min(3, estimate - player.overallRating));
}
