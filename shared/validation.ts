import { z } from 'zod';
import {
  BID_TIMER_OPTIONS_SEC,
  MAX_CHAT_LENGTH,
  NICKNAME_MAX,
  NICKNAME_MIN,
  POOL_SIZE_OPTIONS,
  PURSE_OPTIONS_CR,
  ROOM_CODE_LENGTH,
  SET_ORDER,
} from './constants.js';

export const playerRoleSchema = z.enum(['batter', 'bowler', 'allrounder', 'wicketkeeper']);
export const playerOriginSchema = z.enum(['domestic', 'overseas']);
export const playerSetSchema = z.enum(SET_ORDER);
export const botDifficultySchema = z.enum(['easy', 'normal', 'hard']);

export const playerSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(2).max(60),
  spokenName: z.string().trim().min(1).max(80).optional(),
  role: playerRoleSchema,
  playerType: z.string().trim().min(2).max(40).optional(),
  origin: playerOriginSchema,
  country: z.string().trim().min(2).max(40),
  battingStyle: z.string().trim().min(2).max(40),
  bowlingStyle: z.string().trim().min(2).max(50),
  battingRating: z.number().int().min(1).max(99),
  bowlingRating: z.number().int().min(1).max(99),
  fieldingRating: z.number().int().min(1).max(99),
  overallRating: z.number().int().min(1).max(99),
  basePrice: z.number().int().min(10).max(500),
  set: playerSetSchema,
  imageUrl: z.string().min(1).max(500).optional(),
  franchiseId: z.string().trim().min(2).max(20).optional(),
});

export const teamDefinitionSchema = z.object({
  id: z.string().trim().min(1).max(40),
  name: z.string().trim().min(2).max(50),
  shortCode: z.string().trim().min(2).max(4).toUpperCase(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  textColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  emblem: z.string().trim().min(1).max(32),
  logoUrl: z.string().min(1).max(500).optional(),
});

export const roomSettingsSchema = z
  .object({
    openRoom: z.boolean().optional(),
    purseCr: z.number().int().refine((v) => (PURSE_OPTIONS_CR as readonly number[]).includes(v), {
      message: 'Purse must be 80, 100, 120 or 150 crore.',
    }),
    minSquadSize: z.number().int().min(18, 'IPL rules require minimum squad size of at least 18.').max(25, 'IPL rules allow at most 25 players in a squad.'),
    maxSquadSize: z.number().int().min(18, 'IPL rules require max squad size of at least 18.').max(25, 'IPL rules allow at most 25 players in a squad.'),
    maxOverseasSquad: z.number().int().min(1, 'Allow at least 1 overseas player.').max(8, 'IPL rules allow at most 8 overseas players in a squad.'),
    maxOverseasXI: z.number().int().min(1, 'Allow at least 1 overseas player in XI.').max(4, 'IPL rules allow at most 4 overseas players in the Playing XI.'),
    bidTimerSeconds: z
      .number()
      .int()
      .refine((v) => (BID_TIMER_OPTIONS_SEC as readonly number[]).includes(v), {
        message: 'Bid timer must be 10, 15 or 20 seconds.',
      }),
    poolSize: z.enum(POOL_SIZE_OPTIONS).default('full'),
    botsEnabled: z.boolean(),
    botDifficulty: botDifficultySchema,
    rtmCardsPerTeam: z.number().int().min(0).max(3).default(1),
    retentionsPerTeam: z.number().int().min(0).max(3).default(2),
  })
  .refine((s) => s.minSquadSize <= s.maxSquadSize, {
    message: 'Minimum squad size cannot exceed maximum squad size.',
  })
  .refine((s) => s.maxOverseasXI <= s.maxOverseasSquad, {
    message: 'Max overseas in XI cannot exceed max overseas in squad.',
  });

export const nicknameSchema = z
  .string()
  .trim()
  .min(NICKNAME_MIN, `Nickname must be at least ${NICKNAME_MIN} characters.`)
  .max(NICKNAME_MAX, `Nickname must be at most ${NICKNAME_MAX} characters.`);

export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .length(ROOM_CODE_LENGTH, `Room code must be ${ROOM_CODE_LENGTH} characters.`)
  .regex(/^[A-Z2-9]+$/, 'Invalid room code characters.');

export const requestIdSchema = z.string().trim().min(4).max(80);

export const createRoomPayloadSchema = z.object({
  requestId: requestIdSchema,
  nickname: nicknameSchema,
  token: z.string().trim().min(12).max(128).optional(),
  settings: roomSettingsSchema,
});

export const joinRoomPayloadSchema = z.object({
  requestId: requestIdSchema,
  code: roomCodeSchema,
  nickname: nicknameSchema,
  token: z.string().trim().min(12).max(128).optional(),
});

export const reconnectPayloadSchema = z.object({
  code: roomCodeSchema,
  token: z.string().trim().min(12).max(128),
});

export const selectTeamPayloadSchema = z.object({
  requestId: requestIdSchema,
  teamId: z.string().trim().min(1).max(40),
});

export const kickParticipantPayloadSchema = z.object({
  requestId: requestIdSchema,
  participantId: z.string().trim().min(1).max(80),
});

export const startAuctionPayloadSchema = z.object({
  requestId: requestIdSchema,
});

export const placeBidPayloadSchema = z.object({
  requestId: requestIdSchema,
  lotId: z.string().trim().min(1).max(80),
  expectedAmountLakhs: z.number().int().min(1),
  bidAmountLakhs: z.number().int().min(1).optional(),
});

export const passLotPayloadSchema = z.object({
  requestId: requestIdSchema,
  lotId: z.string().trim().min(1).max(80),
});

export const skipVotePayloadSchema = passLotPayloadSchema.extend({
  scope: z.enum(['player', 'set']),
});

export const togglePausePayloadSchema = z.object({
  requestId: requestIdSchema,
});

export const endAuctionPayloadSchema = z.object({
  requestId: requestIdSchema,
});

export const selectUnsoldPayloadSchema = z.object({
  requestId: requestIdSchema,
  playerIds: z.array(z.string().trim().min(1).max(64)).max(200),
});

export const updateLineupPayloadSchema = z.object({
  requestId: requestIdSchema,
  lineup: z.object({
    playingXI: z.array(z.string().trim().min(1).max(64).nullable()).length(11),
    bench: z.array(z.string().trim().min(1).max(64).nullable()).length(5),
    backups: z.array(z.string().trim().min(1).max(64)).max(50),
    captainId: z.string().trim().min(1).max(64).nullable(),
    wicketkeeperId: z.string().trim().min(1).max(64).nullable(),
    version: z.number().int().min(0),
  }),
});

export const markReadyPayloadSchema = z.object({
  requestId: requestIdSchema,
  ready: z.boolean(),
});

export const chatMessagePayloadSchema = z.object({
  requestId: requestIdSchema,
  text: z.string().trim().min(1).max(MAX_CHAT_LENGTH),
  isReaction: z.boolean().optional(),
});

export const toggleWatchPayloadSchema = z.object({
  requestId: requestIdSchema,
  playerId: z.string().trim().min(1).max(64),
});

export const importPlayersPayloadSchema = z.object({
  requestId: requestIdSchema,
  players: z.array(playerSchema).min(15).max(300),
});

export const restartAuctionPayloadSchema = z.object({
  requestId: requestIdSchema,
});

export const toggleRetentionPayloadSchema = z.object({
  requestId: requestIdSchema,
  playerId: z.string().trim().min(1).max(64),
});

export const rtmActionPayloadSchema = z.object({
  requestId: requestIdSchema,
  lotId: z.string().trim().min(1).max(80),
  useRtm: z.boolean(),
  stage: z.enum(['intent', 'raise', 'match']).default('intent'),
  offer: z.number().int().positive().optional(),
});

export function validatePlayersArray(raw: unknown): {
  players: z.infer<typeof playerSchema>[];
  errors: string[];
} {
  if (!Array.isArray(raw)) {
    return { players: [], errors: ['Player list must be a JSON array.'] };
  }
  const players: z.infer<typeof playerSchema>[] = [];
  const errors: string[] = [];
  const seenIds = new Set<string>();

  raw.forEach((item, index) => {
    const parsed = playerSchema.safeParse(item);
    if (!parsed.success) {
      const msg = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ');
      errors.push(`Row ${index + 1}: ${msg}`);
      return;
    }
    if (seenIds.has(parsed.data.id)) {
      errors.push(`Row ${index + 1}: Duplicate id "${parsed.data.id}".`);
      return;
    }
    seenIds.add(parsed.data.id);
    players.push(parsed.data);
  });

  return { players, errors };
}
