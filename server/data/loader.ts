import fs from 'node:fs';
import path from 'node:path';
import type { Player, TeamDefinition } from '../../shared/types.js';
import { teamDefinitionSchema, validatePlayersArray } from '../../shared/validation.js';

export interface LoadedGameData {
  teams: TeamDefinition[];
  players: Player[];
  playersById: Record<string, Player>;
}

export function loadAndValidateGameData(dataDir = path.resolve(process.cwd(), 'data')): LoadedGameData {
  const teamsPath = path.join(dataDir, 'teams.json');
  const playersPath = path.join(dataDir, 'players.json');

  if (!fs.existsSync(teamsPath)) {
    throw new Error(`Missing teams data file: ${teamsPath}`);
  }
  if (!fs.existsSync(playersPath)) {
    throw new Error(`Missing players data file: ${playersPath}`);
  }

  let rawTeams: unknown;
  try {
    rawTeams = JSON.parse(fs.readFileSync(teamsPath, 'utf8'));
  } catch (err) {
    throw new Error(`Failed to parse teams.json: ${(err as Error).message}`);
  }

  if (!Array.isArray(rawTeams) || rawTeams.length < 2) {
    throw new Error('teams.json must be an array with at least 2 teams.');
  }

  const teams: TeamDefinition[] = [];
  const seenTeamIds = new Set<string>();
  rawTeams.forEach((t, i) => {
    const parsed = teamDefinitionSchema.safeParse(t);
    if (!parsed.success) {
      throw new Error(
        `Invalid team at index ${i}: ${parsed.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`).join(', ')}`,
      );
    }
    if (seenTeamIds.has(parsed.data.id)) {
      throw new Error(`Duplicate team id in teams.json: "${parsed.data.id}"`);
    }
    seenTeamIds.add(parsed.data.id);
    teams.push(parsed.data);
  });

  let rawPlayers: unknown;
  try {
    rawPlayers = JSON.parse(fs.readFileSync(playersPath, 'utf8'));
  } catch (err) {
    throw new Error(`Failed to parse players.json: ${(err as Error).message}`);
  }

  const { players, errors } = validatePlayersArray(rawPlayers);
  if (errors.length > 0) {
    throw new Error(`Invalid players.json:\n${errors.slice(0, 15).join('\n')}`);
  }
  if (players.length < 30) {
    throw new Error(`players.json must contain at least 30 valid players (found ${players.length}).`);
  }

  const playersById: Record<string, Player> = {};
  for (const p of players) {
    playersById[p.id] = p;
  }

  return { teams, players, playersById };
}
