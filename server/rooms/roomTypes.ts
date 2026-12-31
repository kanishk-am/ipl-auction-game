import type {
  ActivityEvent,
  AuctionPhase,
  ChatMessage,
  LineupState,
  LotState,
  Participant,
  Player,
  PublicTeamState,
  ResultsSummary,
  RoomSettings,
} from '../../shared/types.js';

export interface ServerParticipant extends Participant {
  token: string;
  socketId: string | null;
  disconnectTimer: NodeJS.Timeout | null;
  watchList: Set<string>;
  processedRequestIds: Set<string>;
  requestIdOrder: string[];
}

export interface RoomTimers {
  voiceLead?: NodeJS.Timeout;
  lotEnd?: NodeJS.Timeout;
  lotResult?: NodeJS.Timeout;
  unsoldSelect?: NodeJS.Timeout;
  finalize?: NodeJS.Timeout;
  cleanup?: NodeJS.Timeout;
  botTimers: Map<string, NodeJS.Timeout>;
}

export interface RoomRecord {
  code: string;
  phase: AuctionPhase;
  settings: RoomSettings;
  version: number;
  paused: boolean;
  pauseReason?: string;
  createdAt: number;
  lastActivityAt: number;
  participants: Map<string, ServerParticipant>;
  kickedTokens: Set<string>;
  teams: PublicTeamState[];
  lineupsByTeamId: Map<string, LineupState>;
  allPlayers: Player[];
  playersById: Record<string, Player>;
  usingCustomPlayers: boolean;
  orderedQueue: string[]; // player IDs for main round
  queueIndex: number;
  acceleratedQueue: string[];
  acceleratedIndex: number;
  acceleratedRoundDone: boolean;
  completedLots: number;
  lotCounter: number;
  currentLot: LotState | null;
  unsoldPlayerIds: string[];
  unsoldRequestsByTeam: Map<string, Set<string>>;
  unsoldSelectEndsAt: number | null;
  finalizeEndsAt: number | null;
  lowestBasePriceLakhs: number;
  activity: ActivityEvent[];
  chat: ChatMessage[];
  results: ResultsSummary | null;
  botMaxPrices: Map<string, Map<string, number>>; // lotId -> teamId -> maxLakhs
  timers: RoomTimers;
}
