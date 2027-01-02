import type { POOL_SIZE_OPTIONS, SET_ORDER } from './constants.js';

export type PlayerRole = 'batter' | 'bowler' | 'allrounder' | 'wicketkeeper';
export type PlayerOrigin = 'domestic' | 'overseas';
export type PlayerSet = (typeof SET_ORDER)[number];
export type PoolSizeOption = (typeof POOL_SIZE_OPTIONS)[number];
export type BotDifficulty = 'easy' | 'normal' | 'hard';

export interface Player {
  id: string;
  name: string;
  spokenName?: string;
  role: PlayerRole;
  playerType?: string; // e.g. Opener, Middle Order, Finisher, Pace Bowler, Leg Spinner
  origin: PlayerOrigin;
  country: string;
  battingStyle: string;
  bowlingStyle: string;
  battingRating: number;
  bowlingRating: number;
  fieldingRating: number;
  overallRating: number;
  basePrice: number; // integer lakhs (100 = 1 Cr)
  set: PlayerSet;
  imageUrl?: string;
  franchiseId?: string; // Built-in roster franchise for retention and RTM rights
}

export interface TeamDefinition {
  id: string;
  name: string;
  shortCode: string;
  primaryColor: string;
  secondaryColor: string;
  textColor: string;
  emblem: string; // geometric emblem key rendered as custom SVG fallback
  logoUrl?: string;
}

export interface RoomSettings {
  openRoom?: boolean;
  purseCr: number;
  minSquadSize: number;
  maxSquadSize: number;
  maxOverseasSquad: number;
  maxOverseasXI: number;
  bidTimerSeconds: number;
  poolSize: PoolSizeOption;
  botsEnabled: boolean;
  botDifficulty: BotDifficulty;
  rtmCardsPerTeam: number;
  retentionsPerTeam: number;
}

export type AuctionPhase =
  | 'lobby'
  | 'bidding'
  | 'rtm_decision'
  | 'lot_result'
  | 'unsold_select'
  | 'accelerated_bidding'
  | 'lineup_finalize'
  | 'results';

export interface SquadPurchase {
  playerId: string;
  priceLakhs: number;
  lotNumber: number;
  round: 'main' | 'accelerated' | 'retained';
}

export interface LineupState {
  playingXI: (string | null)[]; // length 11
  bench: (string | null)[]; // length 5
  backups: string[];
  captainId: string | null;
  wicketkeeperId: string | null;
  version: number;
}

export interface Participant {
  id: string;
  nickname: string;
  teamId: string | null;
  isHost: boolean;
  connected: boolean;
  lastSeen: number;
  readyForResults: boolean;
}

export interface PublicTeamState {
  id: string;
  name: string;
  shortCode: string;
  primaryColor: string;
  secondaryColor: string;
  textColor: string;
  emblem: string;
  logoUrl?: string;
  ownerId: string | null;
  ownerNickname: string | null;
  isBot: boolean;
  active: boolean;
  purseRemainingLakhs: number;
  squad: SquadPurchase[];
  overseasCount: number;
  rtmRemaining: number;
  retainedPlayerIds: string[];
  lineupReady: boolean;
  publicLineup?: LineupState; // Only exposed after auction enters results
}

export type RtmStage = 'intent' | 'raise' | 'match';

export interface LotState {
  lotId: string;
  lotNumber: number;
  round: 'main' | 'accelerated';
  playerId: string;
  set: PlayerSet;
  status: 'lead' | 'active' | 'rtm' | 'sold' | 'unsold';
  basePriceLakhs: number;
  currentBidLakhs: number; // 0 if no bids yet
  leadingTeamId: string | null;
  rtmEligibleTeamIds?: string[];
  rtmStage?: RtmStage;
  rtmDeclinedTeamIds?: string[];
  rtmUsedByTeamId?: string | null;
  bidCount: number;
  passedTeamIds: string[];
  skipVotes: { player: string[]; set: string[]; required: number };
  bidHistory: {
    teamId: string;
    amountLakhs: number;
    at: number;
  }[];
  timerEndsAt: number; // server epoch ms
  timerDurationMs: number;
  voiceLeadEndsAt: number; // server epoch ms
  resultEndsAt: number | null;
  remainingPauseMs: number | null;
}

export interface ActivityEvent {
  id: string;
  type: 'bid' | 'sold' | 'unsold' | 'join' | 'leave' | 'system' | 'pause' | 'resume' | 'round';
  message: string;
  teamId?: string;
  playerId?: string;
  amountLakhs?: number;
  timestamp: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  teamShortCode?: string;
  teamColor?: string;
  text: string;
  isReaction?: boolean;
  timestamp: number;
}

export interface LineupAnalysis {
  xiCount: number;
  battingStrength: number;
  bowlingStrength: number;
  fieldingStrength: number;
  overallStrength: number;
  roleCounts: Record<PlayerRole, number>;
  bowlingOptions: number;
  overseasXI: number;
  overseasBench: number;
  overseasSquad: number;
  moneySpentLakhs: number;
  moneyLeftLakhs: number;
  averagePriceLakhs: number;
  warnings: string[];
  balanceScore: number; // 0..100
  balanceExplanation: string;
  isValidXI: boolean;
}

export interface ScoreBreakdown {
  xiQuality: number;
  batting: number;
  fielding: number;
  squadDepth: number;
  captaincy: number;
  benchDepth: number;
  roleBalance: number;
  bowlingBonus: number;
  wkBonus: number;
  valueBonus: number;
  total: number;
  validXI: boolean;
}

export interface TeamResult {
  teamId: string;
  rank: number;
  isWinner: boolean;
  isJointWinner: boolean;
  score: ScoreBreakdown;
  analysis: LineupAnalysis;
  purseRemainingLakhs: number;
  totalSquadRating: number;
  lineup: LineupState;
}

export interface ResultsSummary {
  rankings: TeamResult[];
  mostExpensiveBuy: { playerId: string; teamId: string; priceLakhs: number } | null;
  bestValueBuy: { playerId: string; teamId: string; priceLakhs: number; rating: number; valueScore: number } | null;
  generatedAt: number;
}

export interface PublicRoomState {
  code: string;
  phase: AuctionPhase;
  settings: RoomSettings;
  version: number;
  serverNow: number;
  paused: boolean;
  pauseReason?: string;
  participants: Participant[];
  teams: PublicTeamState[];
  playersById: Record<string, Player>;
  currentLot: LotState | null;
  totalLots: number;
  completedLots: number;
  upcomingPlayerIds: string[];
  unsoldPlayerIds: string[];
  unsoldRequestsByTeam: Record<string, string[]>;
  unsoldSelectEndsAt: number | null;
  finalizeEndsAt: number | null;
  lowestBasePriceLakhs: number;
  acceleratedRoundDone: boolean;
  usingCustomPlayers: boolean;
  customPlayerCount: number;
  activity: ActivityEvent[];
  chat: ChatMessage[];
  results: ResultsSummary | null;
}

export interface PrivateUserState {
  participantId: string;
  teamId: string | null;
  lineup: LineupState | null;
  watchList: string[];
}

export interface RoomSnapshotPayload {
  room: PublicRoomState;
  me: PrivateUserState;
}

export interface ActionAck<T = undefined> {
  ok: boolean;
  error?: string;
  code?: string;
  data?: T;
}
