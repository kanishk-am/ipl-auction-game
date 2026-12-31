export const APP_NAME = 'IPL Auction game';
export const OWNER_NAME = 'Kanishk';
export const OWNER_LINKEDIN = 'https://linkedin.com/in/kanishk-a-m';
export const DISCLAIMER_TEXT =
  'Fan-made game. Not affiliated with any cricket league, board, team or player.';

export const ROOM_CODE_LENGTH = 6;
// Excludes look-alike characters: O, 0, I, 1
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 16;

export const PURSE_OPTIONS_CR = [80, 100, 120, 150] as const;
export const BID_TIMER_OPTIONS_SEC = [10, 15, 20] as const;
export const POOL_SIZE_OPTIONS = ['quick', 'standard', 'full'] as const;

export const POOL_SIZE_COUNTS: Record<(typeof POOL_SIZE_OPTIONS)[number], number> = {
  quick: 60,
  standard: 120,
  full: 9999,
};

export const SET_ORDER = [
  'marquee',
  'batter',
  'allrounder',
  'wicketkeeper',
  'bowler',
  'emerging',
] as const;

export const SET_LABELS: Record<(typeof SET_ORDER)[number], string> = {
  marquee: 'Marquee Set',
  batter: 'Capped Batters',
  allrounder: 'Capped All-Rounders',
  wicketkeeper: 'Capped Wicketkeepers',
  bowler: 'Capped Bowlers',
  emerging: 'Uncapped & Emerging',
};

export const ROLE_LABELS = {
  batter: 'Batter',
  bowler: 'Bowler',
  allrounder: 'All-Rounder',
  wicketkeeper: 'Wicketkeeper',
} as const;

export const RTM_OPTIONS = [0, 1, 2, 3] as const;
export const RETENTION_OPTIONS = [0, 1, 2, 3] as const;
export const RETENTION_COSTS_LAKHS = [1500, 1100, 800] as const; // 15 Cr, 11 Cr, 8 Cr
export const RTM_DECISION_SECONDS = 8;

export const DEFAULT_ROOM_SETTINGS = {
  purseCr: 120,
  minSquadSize: 18,
  maxSquadSize: 25,
  maxOverseasSquad: 8,
  maxOverseasXI: 4,
  bidTimerSeconds: 15,
  poolSize: 'full' as const,
  botsEnabled: false,
  botDifficulty: 'normal' as const,
  rtmCardsPerTeam: 1,
  retentionsPerTeam: 2,
};

export const MIN_TEAMS_TO_START = 2;
export const MAX_TEAMS_DEFAULT = 8;
export const MAX_TEAMS_LIMIT = 10;

export const PLAYING_XI_SIZE = 11;
export const BENCH_SIZE = 5;

export const VOICE_LEAD_MS = 1500;
export const SALE_ANIMATION_MS = 2200;
export const UNSOLD_ANIMATION_MS = 1600;
export const ACCELERATED_TIMER_SECONDS = 10;
export const UNSOLD_PICK_SECONDS = 30;
export const LINEUP_FINALIZE_SECONDS = 120;
export const HOST_DISCONNECT_GRACE_MS = 30_000;
export const EMPTY_ROOM_TTL_MS = 60 * 60 * 1000; // 60 minutes

export const MAX_CHAT_LENGTH = 200;
export const MAX_IMPORT_BYTES = 512 * 1024; // 512 KB
export const MAX_IMPORT_PLAYERS = 300;
export const QUICK_REACTIONS = ['🔥', '👏', '😂', '😱', '💎', '🏏'] as const;
