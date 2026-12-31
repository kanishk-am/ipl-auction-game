import { BENCH_SIZE, PLAYING_XI_SIZE, SET_ORDER, SET_LABELS } from './constants.js';
import { skillAdjustment } from './skillRating.js';
import type {
  LineupAnalysis,
  LineupState,
  LotState,
  Player,
  PlayerRole,
  PublicTeamState,
  ResultsSummary,
  RoomSettings,
  ScoreBreakdown,
  SquadPurchase,
  TeamResult,
} from './types.js';

/**
 * Format integer lakhs into friendly currency text.
 * Never uses floating-point arithmetic for calculations; only for display.
 */
export function formatMoney(lakhs: number): string {
  const safe = Math.max(0, Math.round(lakhs));
  if (safe < 100) {
    return `${safe} L`;
  }
  const crores = Math.floor(safe / 100);
  const rem = safe % 100;
  if (rem === 0) {
    return `${crores} Cr`;
  }
  return `${crores}.${String(rem).padStart(2, '0')} Cr`;
}

/**
 * Bid increment rules (integer lakhs):
 * - Below 1 Cr (< 100 L): +10 L
 * - 1 Cr to below 5 Cr (100..499 L): +25 L
 * - 5 Cr and above (>= 500 L): +50 L
 */
export function getBidIncrement(currentPriceLakhs: number): number {
  if (currentPriceLakhs < 100) return 10;
  if (currentPriceLakhs < 500) return 25;
  return 50;
}

export function getNextBidAmount(lot: Pick<LotState, 'currentBidLakhs' | 'basePriceLakhs' | 'leadingTeamId'>): number {
  if (!lot.leadingTeamId || lot.currentBidLakhs <= 0) {
    return lot.basePriceLakhs;
  }
  return lot.currentBidLakhs + getBidIncrement(lot.currentBidLakhs);
}

/**
 * Returns 3 jump bid amounts higher than the immediate next bid.
 */
export function getJumpBidOptions(
  lot: Pick<LotState, 'currentBidLakhs' | 'basePriceLakhs' | 'leadingTeamId'>,
  count = 3,
): number[] {
  const options: number[] = [];
  let price = getNextBidAmount(lot);
  for (let i = 0; i < count; i++) {
    price = price + getBidIncrement(price);
    options.push(price);
  }
  return options;
}

/**
 * Compute minimum purse reserve needed AFTER buying one more player
 * so the team can still fill minSquadSize at lowestBasePriceLakhs.
 */
export function getMinReserveAfterBuy(
  currentSquadCount: number,
  settings: Pick<RoomSettings, 'minSquadSize'>,
  lowestBasePriceLakhs: number,
): number {
  const slotsLeftAfterBuy = Math.max(0, settings.minSquadSize - (currentSquadCount + 1));
  return slotsLeftAfterBuy * lowestBasePriceLakhs;
}

export function getMaxSpendForCurrentLot(
  team: Pick<PublicTeamState, 'purseRemainingLakhs' | 'squad'>,
  settings: Pick<RoomSettings, 'minSquadSize'>,
  lowestBasePriceLakhs: number,
): number {
  const reserve = getMinReserveAfterBuy(team.squad.length, settings, lowestBasePriceLakhs);
  return Math.max(0, team.purseRemainingLakhs - reserve);
}

export interface BidEligibilityResult {
  allowed: boolean;
  reason?: string;
}

export function evaluateBidEligibility(
  team: Pick<PublicTeamState, 'id' | 'purseRemainingLakhs' | 'squad' | 'overseasCount' | 'active'>,
  lot: Pick<LotState, 'leadingTeamId' | 'currentBidLakhs' | 'basePriceLakhs' | 'status'>,
  player: Pick<Player, 'origin'>,
  settings: Pick<RoomSettings, 'minSquadSize' | 'maxSquadSize' | 'maxOverseasSquad'>,
  lowestBasePriceLakhs: number,
  overrideAmountLakhs?: number,
): BidEligibilityResult {
  if (!team.active) {
    return { allowed: false, reason: 'Your team is not active.' };
  }
  if (lot.status !== 'active' && lot.status !== 'lead') {
    return { allowed: false, reason: 'Bidding is not open right now.' };
  }
  if (lot.leadingTeamId === team.id) {
    return { allowed: false, reason: 'You already hold the highest bid.' };
  }
  if (team.squad.length >= settings.maxSquadSize) {
    return { allowed: false, reason: `Squad is full (${settings.maxSquadSize}/${settings.maxSquadSize}).` };
  }
  if (player.origin === 'overseas' && team.overseasCount >= settings.maxOverseasSquad) {
    return {
      allowed: false,
      reason: `Overseas limit reached (${team.overseasCount}/${settings.maxOverseasSquad}).`,
    };
  }

  const nextBid = overrideAmountLakhs ?? getNextBidAmount(lot);
  if (overrideAmountLakhs !== undefined) {
    const minNext = getNextBidAmount(lot);
    if (overrideAmountLakhs < minNext) {
      return { allowed: false, reason: `Bid must be at least ${formatMoney(minNext)}.` };
    }
  }

  if (nextBid > team.purseRemainingLakhs) {
    return {
      allowed: false,
      reason: `Not enough purse left (${formatMoney(team.purseRemainingLakhs)} available).`,
    };
  }

  const reserve = getMinReserveAfterBuy(team.squad.length, settings, lowestBasePriceLakhs);
  if (team.purseRemainingLakhs - nextBid < reserve) {
    return {
      allowed: false,
      reason: `Must keep ${formatMoney(reserve)} to reach ${settings.minSquadSize} players.`,
    };
  }

  return { allowed: true };
}

export function canTeamCanEverBid(
  team: Pick<PublicTeamState, 'id' | 'purseRemainingLakhs' | 'squad' | 'overseasCount' | 'active'>,
  lot: Pick<LotState, 'leadingTeamId' | 'currentBidLakhs' | 'basePriceLakhs' | 'status'>,
  player: Pick<Player, 'origin'>,
  settings: Pick<RoomSettings, 'minSquadSize' | 'maxSquadSize' | 'maxOverseasSquad'>,
  lowestBasePriceLakhs: number,
): boolean {
  if (lot.leadingTeamId === team.id) return false;
  return evaluateBidEligibility(team, lot, player, settings, lowestBasePriceLakhs).allowed;
}

export function getSmartWarnings(
  team: Pick<PublicTeamState, 'purseRemainingLakhs' | 'squad' | 'overseasCount'>,
  playersById: Record<string, Player>,
  settings: Pick<RoomSettings, 'minSquadSize' | 'maxSquadSize' | 'maxOverseasSquad'>,
  lowestBasePriceLakhs: number,
): string[] {
  const warnings: string[] = [];
  let wkCount = 0;
  let bowlerCount = 0;
  for (const s of team.squad) {
    const p = playersById[s.playerId];
    if (!p) continue;
    if (p.role === 'wicketkeeper') wkCount++;
    if (p.role === 'bowler' || p.role === 'allrounder') bowlerCount++;
  }

  if (team.squad.length >= 3 && wkCount === 0) {
    warnings.push('You still need a wicketkeeper.');
  }
  const osLeft = settings.maxOverseasSquad - team.overseasCount;
  if (osLeft <= 2 && osLeft > 0) {
    warnings.push(`Only ${osLeft} overseas ${osLeft === 1 ? 'place' : 'places'} left.`);
  } else if (osLeft === 0) {
    warnings.push('Overseas squad quota is full.');
  }

  const reserve = Math.max(0, settings.minSquadSize - team.squad.length) * lowestBasePriceLakhs;
  if (reserve > 0) {
    warnings.push(`Keep at least ${formatMoney(reserve)} to complete your squad.`);
  }
  if (team.squad.length >= 6 && bowlerCount < 4) {
    warnings.push('Add more bowling options soon.');
  }
  return warnings;
}

export function createEmptyLineup(version = 1): LineupState {
  return {
    playingXI: Array(PLAYING_XI_SIZE).fill(null),
    bench: Array(BENCH_SIZE).fill(null),
    backups: [],
    captainId: null,
    wicketkeeperId: null,
    version,
  };
}

export function canBowl(player: Player): boolean {
  return player.role === 'bowler' || player.role === 'allrounder' || player.bowlingRating >= 58;
}

export function countOverseasInIds(
  ids: (string | null)[],
  playersById: Record<string, Player>,
): number {
  let count = 0;
  for (const id of ids) {
    if (id && playersById[id]?.origin === 'overseas') count++;
  }
  return count;
}

export function validateLineup(
  lineup: LineupState,
  ownedPlayerIds: Set<string>,
  playersById: Record<string, Player>,
  maxOverseasXI: number,
): { valid: boolean; error?: string } {
  if (lineup.playingXI.length !== PLAYING_XI_SIZE) {
    return { valid: false, error: `Playing XI must have exactly ${PLAYING_XI_SIZE} slots.` };
  }
  if (lineup.bench.length !== BENCH_SIZE) {
    return { valid: false, error: `Bench must have exactly ${BENCH_SIZE} slots.` };
  }

  const seen = new Set<string>();
  const checkId = (id: string) => {
    if (!ownedPlayerIds.has(id)) {
      return `Player ${id} is not in your squad.`;
    }
    if (seen.has(id)) {
      return 'A player cannot appear in more than one slot.';
    }
    seen.add(id);
    return null;
  };

  for (const id of lineup.playingXI) {
    if (id) {
      const err = checkId(id);
      if (err) return { valid: false, error: err };
    }
  }
  for (const id of lineup.bench) {
    if (id) {
      const err = checkId(id);
      if (err) return { valid: false, error: err };
    }
  }
  for (const id of lineup.backups) {
    const err = checkId(id);
    if (err) return { valid: false, error: err };
  }

  if (seen.size !== ownedPlayerIds.size) {
    return { valid: false, error: 'All squad players must be placed in XI, bench, or backups.' };
  }
  if (lineup.captainId && !lineup.playingXI.includes(lineup.captainId)) {
    return { valid: false, error: 'Select a captain from the Playing XI.' };
  }
  if (lineup.wicketkeeperId && (!lineup.playingXI.includes(lineup.wicketkeeperId)
    || playersById[lineup.wicketkeeperId]?.role !== 'wicketkeeper')) {
    return { valid: false, error: 'Select a specialist wicketkeeper from the Playing XI.' };
  }

  const osXI = countOverseasInIds(lineup.playingXI, playersById);
  if (osXI > maxOverseasXI) {
    return {
      valid: false,
      error: `Playing XI cannot have more than ${maxOverseasXI} overseas players (currently ${osXI}).`,
    };
  }

  return { valid: true };
}

/**
 * Position-fit multiplier (0.55 to 1.15) evaluating how well a player's
 * cricket profile & role fits a specific Playing XI slot (0 = #1 Opener .. 10 = #11).
 */
export function getSlotFitMultiplier(player: Player, slotIdx: number): number {
  const pt = (player.playerType ?? '').toLowerCase();
  const isOpener = pt.includes('opener');
  const isTopOrder = pt.includes('top order');
  const isMiddle = pt.includes('middle order');
  const isFinisher = pt.includes('finisher');

  if (slotIdx <= 1) {
    // Openers (#1–#2)
    if (isOpener) return 1.12;
    if (isTopOrder) return 1.02;
    if (player.role === 'batter' || player.role === 'wicketkeeper') return 0.94;
    if (player.role === 'allrounder') return 0.82;
    return 0.58; // Specialist bowler opening hurts batting strength
  }
  if (slotIdx === 2) {
    // #3 Top Order
    if (isTopOrder || isOpener) return 1.1;
    if (isMiddle || player.role === 'batter' || player.role === 'wicketkeeper') return 1.0;
    if (player.role === 'allrounder') return 0.86;
    return 0.62;
  }
  if (slotIdx === 3 || slotIdx === 4) {
    // #4–#5 Middle Order
    if (isMiddle || player.role === 'wicketkeeper') return 1.1;
    if (isTopOrder || isFinisher) return 1.02;
    if (player.role === 'allrounder') return 0.95;
    return 0.68;
  }
  if (slotIdx === 5) {
    // #6 Finisher
    if (isFinisher) return 1.12;
    if (player.role === 'allrounder') return 1.04;
    if (isMiddle || player.role === 'wicketkeeper') return 0.98;
    return 0.72;
  }
  if (slotIdx === 6 || slotIdx === 7) {
    // #7–#8 All-Rounders
    if (player.role === 'allrounder') return 1.12;
    if (isFinisher) return 0.98;
    if (player.role === 'bowler' && player.battingRating >= 45) return 0.96;
    if (player.role === 'bowler') return 0.84;
    return 0.88;
  }
  // #9–#11 Specialist Bowlers
  if (player.role === 'bowler') return 1.12;
  if (player.role === 'allrounder') return 1.0;
  return 0.68; // Specialist batter stuck at #9-#11
}

function getBowlingCategory(player: Player): 'pace' | 'spin' | 'none' {
  const bs = player.bowlingStyle.toLowerCase();
  const pt = (player.playerType ?? '').toLowerCase();
  if (bs === 'none' && !canBowl(player)) return 'none';
  if (bs.includes('fast') || bs.includes('medium') || pt.includes('pace') || pt.includes('swing') || pt.includes('death')) {
    return 'pace';
  }
  if (bs.includes('spin') || bs.includes('break') || bs.includes('orthodox') || pt.includes('spin')) {
    return 'spin';
  }
  return canBowl(player) ? 'pace' : 'none';
}

function captainRating(player: Player, slot: number) {
  return player.overallRating * 0.7 + player.fieldingRating * 0.2 + Math.min(1, getSlotFitMultiplier(player, slot)) * 10;
}

function assignLeaders(lineup: LineupState, byId: Record<string, Player>) {
  let bestCaptain = -1;
  let bestKeeper = -1;
  lineup.playingXI.forEach((id, slot) => {
    if (!id) return;
    const player = byId[id];
    const rating = captainRating(player, slot);
    if (rating > bestCaptain) {
      bestCaptain = rating;
      lineup.captainId = id;
    }
    if (player.role === 'wicketkeeper' && player.fieldingRating > bestKeeper) {
      bestKeeper = player.fieldingRating;
      lineup.wicketkeeperId = id;
    }
  });
}

// Evaluate reserves against the same score used at the end of the auction.
// Purse and total spend are constant across substitutions.
function refineStarters(
  xi: (string | null)[], players: Player[], byId: Record<string, Player>, cap: number,
) {
  const evaluate = () => {
    const starters = new Set(xi);
    const lineup = createEmptyLineup();
    lineup.playingXI = xi;
    assignLeaders(lineup, byId);
    lineup.bench = players.filter(p => !starters.has(p.id)).slice(0, BENCH_SIZE).map(p => p.id);
    const { score, analysis } = calculateTeamScore(lineup, [], byId, 0, cap);
    const quality = analysis.overallStrength + analysis.battingStrength + analysis.bowlingStrength
      + analysis.fieldingStrength + analysis.balanceScore;
    return { total: score.total, quality, analysis };
  };
  let current = evaluate();
  for (let pass = 0; pass < 4; pass++) {
    let best = current;
    let bestSlot = -1;
    let bestId = '';
    for (const candidate of players) {
      if (xi.includes(candidate.id)) continue;
      for (let slot = 0; slot < xi.length; slot++) {
        const previous = xi[slot]!;
        const outgoing = byId[previous];
        // A short bench can inflate its average by demoting a star.
        if (candidate.overallRating < outgoing.overallRating && current.analysis.bowlingOptions >= 5) continue;
        if (candidate.origin === 'overseas' && outgoing.origin === 'domestic'
          && current.analysis.overseasXI >= cap) continue;
        if (outgoing.role === 'wicketkeeper' && current.analysis.roleCounts.wicketkeeper === 1
          && candidate.role !== 'wicketkeeper') continue;
        if (canBowl(outgoing) && current.analysis.bowlingOptions <= 5 && !canBowl(candidate)) continue;
        xi[slot] = candidate.id;
        const trial = evaluate();
        xi[slot] = previous;
        if (trial.analysis.balanceScore < current.analysis.balanceScore || trial.quality < current.quality) continue;
        if (trial.total > best.total || (trial.total === best.total && trial.quality > best.quality)) {
          best = trial;
          bestSlot = slot;
          bestId = candidate.id;
        }
      }
    }
    if (bestSlot < 0) break;
    xi[bestSlot] = bestId;
    current = best;
  }
}

export function autoPickBestXI(
  ownedIds: string[],
  playersById: Record<string, Player>,
  maxOverseasXI: number,
  currentVersion = 1,
): LineupState {
  const players = [...new Set(ownedIds)]
    .map((id) => playersById[id])
    .filter((p): p is Player => Boolean(p))
    .sort((a, b) => b.overallRating - a.overallRating);

  const chosen: Player[] = [];
  let overseasUsed = 0;

  const canAdd = (p: Player): boolean => {
    if (chosen.length >= PLAYING_XI_SIZE) return false;
    if (chosen.some((c) => c.id === p.id)) return false;
    if (p.origin === 'overseas' && overseasUsed >= maxOverseasXI) return false;
    return true;
  };

  const tryAdd = (p: Player): boolean => {
    if (!canAdd(p)) return false;
    chosen.push(p);
    if (p.origin === 'overseas') overseasUsed++;
    return true;
  };

  const typeOf = (p: Player) => (p.playerType ?? '').toLowerCase();

  // 1. Ensure 1 best wicketkeeper
  const wks = players.filter((p) => p.role === 'wicketkeeper');
  if (wks[0]) tryAdd(wks[0]);

  // 2. Ensure up to 2 openers
  for (const p of players.filter((x) => typeOf(x).includes('opener')).slice(0, 2)) {
    tryAdd(p);
  }

  // 3. Ensure at least 5 bowling options with pace + spin balance
  const allRounders = players.filter((x) => x.role === 'allrounder');
  const pureBowlers = players.filter((x) => x.role === 'bowler');

  let bowlersPicked = chosen.filter((p) => canBowl(p)).length;
  for (const p of allRounders.slice(0, 2)) {
    if (bowlersPicked >= 5 || chosen.length >= PLAYING_XI_SIZE) break;
    if (tryAdd(p)) bowlersPicked++;
  }
  // Pick at least 1 spinner and 2 pacers if available
  const hasSpin = () => chosen.some((p) => getBowlingCategory(p) === 'spin');
  const hasPace = () => chosen.some((p) => getBowlingCategory(p) === 'pace');
  if (!hasSpin()) {
    const spinner = pureBowlers.find((p) => getBowlingCategory(p) === 'spin');
    if (spinner && tryAdd(spinner)) bowlersPicked++;
  }
  if (!hasPace()) {
    const pacer = pureBowlers.find((p) => getBowlingCategory(p) === 'pace');
    if (pacer && tryAdd(pacer)) bowlersPicked++;
  }
  for (const p of pureBowlers) {
    if (bowlersPicked >= 5 || chosen.length >= PLAYING_XI_SIZE) break;
    if (tryAdd(p)) bowlersPicked++;
  }
  for (const p of allRounders) {
    if (bowlersPicked >= 5 || chosen.length >= PLAYING_XI_SIZE) break;
    if (tryAdd(p)) bowlersPicked++;
  }

  // 4. Pick top-order / middle-order / finishers
  for (const p of players.filter((x) => x.role === 'batter' || x.role === 'wicketkeeper')) {
    if (chosen.length >= PLAYING_XI_SIZE) break;
    tryAdd(p);
  }

  // 5. Fill any remaining XI slots by overall rating
  for (const p of players) {
    if (chosen.length >= PLAYING_XI_SIZE) break;
    tryAdd(p);
  }

  // 6. Initial role-ordered slot assignment (0..10)
  const playingXI: (string | null)[] = Array(PLAYING_XI_SIZE).fill(null);
  const unassigned = [...chosen];

  const takeBestFor = (slotIdx: number, predicate: (p: Player) => boolean) => {
    if (playingXI[slotIdx] !== null || unassigned.length === 0) return;
    const matches = unassigned.filter(predicate);
    if (matches.length > 0) {
      matches.sort((a, b) => b.overallRating - a.overallRating);
      const pick = matches[0];
      playingXI[slotIdx] = pick.id;
      const idx = unassigned.indexOf(pick);
      if (idx >= 0) unassigned.splice(idx, 1);
    }
  };

  takeBestFor(0, (p) => typeOf(p).includes('opener'));
  takeBestFor(1, (p) => typeOf(p).includes('opener'));
  takeBestFor(2, (p) => typeOf(p).includes('top order'));
  if (playingXI[2] === null) takeBestFor(2, (p) => p.role === 'batter');
  takeBestFor(3, (p) => typeOf(p).includes('middle order') || p.role === 'wicketkeeper');
  takeBestFor(4, (p) => typeOf(p).includes('middle order') || p.role === 'wicketkeeper');
  if (playingXI[4] === null) takeBestFor(4, (p) => p.role === 'batter');
  takeBestFor(5, (p) => typeOf(p).includes('finisher'));
  if (playingXI[5] === null) takeBestFor(5, (p) => p.role === 'allrounder');
  takeBestFor(6, (p) => p.role === 'allrounder');
  takeBestFor(7, (p) => p.role === 'allrounder');
  if (playingXI[7] === null) takeBestFor(7, (p) => p.role === 'bowler' && p.battingRating >= 50);
  takeBestFor(8, (p) => p.role === 'bowler');
  takeBestFor(9, (p) => p.role === 'bowler');
  takeBestFor(10, (p) => p.role === 'bowler');

  for (let i = 0; i < PLAYING_XI_SIZE; i++) {
    if (playingXI[i] !== null || unassigned.length === 0) continue;
    unassigned.sort((a, b) =>
      i <= 5
        ? b.battingRating - a.battingRating || b.overallRating - a.overallRating
        : b.bowlingRating - a.bowlingRating || b.overallRating - a.overallRating,
    );
    const pick = unassigned.shift();
    if (pick) playingXI[i] = pick.id;
  }

  // 7. 2-opt Hill-Climbing Optimizer: maximize position-aware XI strength
  const slotUtility = (pid: string | null, idx: number): number => {
    if (!pid) return 0;
    const p = playersById[pid];
    if (!p) return 0;
    const fit = getSlotFitMultiplier(p, idx);
    const primaryStat = idx <= 5 ? p.battingRating : idx <= 7 ? (p.battingRating + p.bowlingRating) / 2 : p.bowlingRating;
    return primaryStat * fit + p.overallRating * 0.2;
  };

  let improved = true;
  for (let pass = 0; pass < 4 && improved; pass++) {
    improved = false;
    for (let i = 0; i < PLAYING_XI_SIZE; i++) {
      for (let j = i + 1; j < PLAYING_XI_SIZE; j++) {
        const before = slotUtility(playingXI[i], i) + slotUtility(playingXI[j], j);
        const after = slotUtility(playingXI[j], i) + slotUtility(playingXI[i], j);
        if (after > before + 0.01) {
          [playingXI[i], playingXI[j]] = [playingXI[j], playingXI[i]];
          improved = true;
        }
      }
    }
  }

  if (players.length > PLAYING_XI_SIZE && !playingXI.includes(null)) {
    refineStarters(playingXI, players, playersById, maxOverseasXI);
  }
  const chosenIds = new Set(playingXI.filter((id): id is string => Boolean(id)));
  const remaining = players.filter((p) => !chosenIds.has(p.id));

  // Bench and Backups are ONLY filled after XI selection
  const bench: (string | null)[] = Array(BENCH_SIZE).fill(null);
  remaining.slice(0, BENCH_SIZE).forEach((p, idx) => {
    bench[idx] = p.id;
  });

  const backups = remaining.slice(BENCH_SIZE).map((p) => p.id);

  const lineup: LineupState = {
    playingXI,
    bench,
    backups,
    captainId: null,
    wicketkeeperId: null,
    version: currentVersion + 1,
  };
  assignLeaders(lineup, playersById);
  return lineup;
}

const BATTING_SLOT_WEIGHTS = [1.18, 1.15, 1.14, 1.1, 1.06, 1.02, 0.92, 0.84, 0.65, 0.55, 0.48];

export function computeLineupAnalysis(
  lineup: LineupState,
  squad: SquadPurchase[],
  playersById: Record<string, Player>,
  purseRemainingLakhs: number,
): LineupAnalysis {
  const xiEntries = lineup.playingXI
    .map((id, slotIdx) => {
      const p = id ? playersById[id] : undefined;
      return p ? { player: p, slotIdx } : null;
    })
    .filter((e): e is { player: Player; slotIdx: number } => Boolean(e));

  const xiPlayers = xiEntries.map((e) => e.player);
  const benchPlayers = lineup.bench
    .map((id) => (id ? playersById[id] : undefined))
    .filter((p): p is Player => Boolean(p));

  const xiCount = xiPlayers.length;
  const avg = (arr: number[]) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0);

  // Position-aware Batting Strength: weighs slot importance + playerType/role fit at that slot
  let batWeightedSum = 0;
  let batWeightTotal = 0;
  let fitSum = 0;
  let outOfPositionCount = 0;

  for (const { player, slotIdx } of xiEntries) {
    const slotW = BATTING_SLOT_WEIGHTS[slotIdx] ?? 0.6;
    const fit = getSlotFitMultiplier(player, slotIdx);
    fitSum += fit;
    if (fit < 0.85) outOfPositionCount++;
    batWeightedSum += player.battingRating * fit * slotW;
    batWeightTotal += slotW;
  }

  const battingStrength = batWeightTotal > 0 ? Math.min(99, Math.round(batWeightedSum / batWeightTotal)) : 0;

  // Position-aware Bowling Strength: top 5-6 bowling options + pace/spin variety bonus + slot fit
  const bowlersInXI = xiEntries
    .filter((e) => canBowl(e.player))
    .sort((a, b) => b.player.bowlingRating - a.player.bowlingRating);
  const primaryBowlers = bowlersInXI.slice(0, 6);
  const hasPace = bowlersInXI.some((e) => getBowlingCategory(e.player) === 'pace');
  const hasSpin = bowlersInXI.some((e) => getBowlingCategory(e.player) === 'spin');
  const varietyBonus = (hasPace ? 2 : -4) + (hasSpin ? 2 : -4);
  const avgBowlerFit = primaryBowlers.length
    ? primaryBowlers.reduce((s, e) => s + getSlotFitMultiplier(e.player, e.slotIdx), 0) / primaryBowlers.length
    : 1;
  const baseBowl = primaryBowlers.length
    ? primaryBowlers.reduce((s, e) => s + e.player.bowlingRating, 0) / primaryBowlers.length
    : 0;
  const bowlingStrength = primaryBowlers.length
    ? Math.max(0, Math.min(99, Math.round(baseBowl * Math.min(1.06, avgBowlerFit) + varietyBonus)))
    : 0;

  // Fielding Strength: average XI fielding + WK specialist bonus
  const hasWK = xiPlayers.some((p) => p.role === 'wicketkeeper');
  const baseField = avg(xiPlayers.map((p) => p.fieldingRating));
  const fieldingStrength = xiCount > 0 ? Math.min(99, Math.max(0, baseField + (hasWK ? 2 : -6))) : 0;

  const overallStrength = avg(xiPlayers.map(p => p.overallRating + skillAdjustment(p) * 0.5));

  const roleCounts: Record<PlayerRole, number> = {
    batter: 0,
    bowler: 0,
    allrounder: 0,
    wicketkeeper: 0,
  };
  let bowlingOptions = 0;
  for (const p of xiPlayers) {
    roleCounts[p.role]++;
    if (canBowl(p)) bowlingOptions++;
  }

  const overseasXI = xiPlayers.filter((p) => p.origin === 'overseas').length;
  const overseasBench = benchPlayers.filter((p) => p.origin === 'overseas').length;
  const overseasSquad = squad.filter((s) => playersById[s.playerId]?.origin === 'overseas').length;

  const moneySpentLakhs = squad.reduce((sum, s) => sum + s.priceLakhs, 0);
  const averagePriceLakhs = squad.length ? Math.round(moneySpentLakhs / squad.length) : 0;

  const warnings: string[] = [];
  if (xiCount < PLAYING_XI_SIZE) warnings.push('Fewer than 11 players');
  if (roleCounts.wicketkeeper === 0) warnings.push('No wicketkeeper');
  else if (!lineup.wicketkeeperId) warnings.push('Select your wicketkeeper');
  if (xiCount && !lineup.captainId) warnings.push('Select your captain');
  if (bowlingOptions < 5) warnings.push(`Add ${5 - bowlingOptions} more bowling option${bowlingOptions === 4 ? '' : 's'}`);
  if (bowlingOptions >= 5 && (!hasPace || !hasSpin)) {
    warnings.push(!hasSpin ? 'No specialist spin option' : 'No pace bowling option');
  }
  if (outOfPositionCount >= 2) {
    warnings.push(`${outOfPositionCount} players out of natural batting position`);
  }

  // Position-aware Balance Score 0..100
  let score = 0;
  if (xiCount > 0) {
    const completeness = (xiCount / PLAYING_XI_SIZE) * 26;
    const wkScore = roleCounts.wicketkeeper >= 1 ? 14 : 0;
    const bowlScore = Math.min(5, bowlingOptions) * 4.5; // max 22.5
    const varietyScore = (hasPace ? 2.5 : 0) + (hasSpin ? 2.5 : 0); // max 5
    const avgFit = fitSum / xiCount; // ~0.65..1.10
    const positionFitScore = Math.max(0, Math.min(22.5, ((avgFit - 0.65) / 0.42) * 22.5));
    const arBonus = Math.min(10, roleCounts.allrounder * 5);
    score = Math.min(100, Math.round(completeness + wkScore + bowlScore + varietyScore + positionFitScore + arBonus));
  }

  let balanceExplanation = 'Add players to your XI to see your balance score.';
  if (xiCount > 0) {
    if (warnings.length === 0 && score >= 85) {
      balanceExplanation = 'Well-balanced XI with proper batting order, WK cover & pace/spin attack.';
    } else if (warnings.length > 0) {
      balanceExplanation = `Needs attention: ${warnings.join(' · ')}.`;
    } else {
      balanceExplanation = 'Solid foundation; fine-tune batting order or add an all-rounder.';
    }
  }

  return {
    xiCount,
    battingStrength,
    bowlingStrength,
    fieldingStrength,
    overallStrength,
    roleCounts,
    bowlingOptions,
    overseasXI,
    overseasBench,
    overseasSquad,
    moneySpentLakhs,
    moneyLeftLakhs: purseRemainingLakhs,
    averagePriceLakhs,
    warnings,
    balanceScore: score,
    balanceExplanation,
    isValidXI: xiCount === PLAYING_XI_SIZE,
  };
}

export function calculateTeamScore(
  lineup: LineupState,
  squad: SquadPurchase[],
  playersById: Record<string, Player>,
  purseRemainingLakhs: number,
  maxOverseasXI: number,
): { score: ScoreBreakdown; analysis: LineupAnalysis; totalSquadRating: number } {
  const analysis = computeLineupAnalysis(lineup, squad, playersById, purseRemainingLakhs);
  const osValid = analysis.overseasXI <= maxOverseasXI;
  const validXI = analysis.xiCount === PLAYING_XI_SIZE && osValid;

  const benchPlayers = lineup.bench
    .map((id) => (id ? playersById[id] : undefined))
    .filter((p): p is Player => Boolean(p));

  const totalSquadRating = squad.reduce((sum, s) => sum + (playersById[s.playerId]?.overallRating ?? 0), 0);
  const points = (rating: number, weight: number) => Number((Math.min(100, rating) * weight / 100).toFixed(2));
  const filled = analysis.xiCount / PLAYING_XI_SIZE;
  const xiQuality = points(analysis.overallStrength * filled, 25);
  const batting = points(analysis.battingStrength * filled, 15);
  const bowlingBonus = points(analysis.bowlingStrength * Math.min(1, analysis.bowlingOptions / 5), 15);
  const fielding = points(analysis.fieldingStrength * filled, 8);
  const roleBalance = points(analysis.balanceScore, 10);
  const benchDepth = points(benchPlayers.reduce((sum, p) => sum + p.overallRating, 0) / BENCH_SIZE, 7);
  const squadDepth = points(totalSquadRating / Math.max(1, squad.length), 5);
  const captain = lineup.captainId ? playersById[lineup.captainId] : undefined;
  const captainSlot = captain ? lineup.playingXI.indexOf(captain.id) : -1;
  const captaincy = captain && captainSlot >= 0 ? points(captainRating(captain, captainSlot), 7) : 0;
  const keeper = lineup.wicketkeeperId ? playersById[lineup.wicketkeeperId] : undefined;
  const wkBonus = keeper?.role === 'wicketkeeper' && lineup.playingXI.includes(keeper.id)
    ? points(keeper.fieldingRating, 5) : 0;

  // Value for money bonus (0..3)
  let valueBonus = 0;
  if (squad.length > 0 && analysis.moneySpentLakhs > 0) {
    const croreSpent = analysis.moneySpentLakhs / 100;
    valueBonus = Number(Math.min(3, totalSquadRating / (croreSpent * 350)).toFixed(2));
  }

  const components = { xiQuality, batting, bowlingBonus, fielding, roleBalance, benchDepth, squadDepth, captaincy, wkBonus, valueBonus };
  const total = Number(Object.values(components).reduce((sum, value) => sum + value, 0).toFixed(2));

  return {
    score: {
      ...components,
      total,
      validXI,
    },
    analysis,
    totalSquadRating,
  };
}

export function buildResultsSummary(
  teams: PublicTeamState[],
  lineupsByTeamId: Record<string, LineupState>,
  playersById: Record<string, Player>,
  settings: RoomSettings,
): ResultsSummary {
  const activeTeams = teams.filter((t) => t.active);

  const entries: TeamResult[] = activeTeams.map((team) => {
    const lineup = lineupsByTeamId[team.id] ?? autoPickBestXI(team.squad.map((s) => s.playerId), playersById, settings.maxOverseasXI);
    const { score, analysis, totalSquadRating } = calculateTeamScore(
      lineup,
      team.squad,
      playersById,
      team.purseRemainingLakhs,
      settings.maxOverseasXI,
    );
    return {
      teamId: team.id,
      rank: 0,
      isWinner: false,
      isJointWinner: false,
      score,
      analysis,
      purseRemainingLakhs: team.purseRemainingLakhs,
      totalSquadRating,
      lineup,
    };
  });

  // Sort: validXI first, then total score, then purseRemaining, then totalSquadRating
  entries.sort((a, b) => {
    if (a.score.validXI !== b.score.validXI) return a.score.validXI ? -1 : 1;
    if (b.score.total !== a.score.total) return b.score.total - a.score.total;
    if (b.purseRemainingLakhs !== a.purseRemainingLakhs) return b.purseRemainingLakhs - a.purseRemainingLakhs;
    return b.totalSquadRating - a.totalSquadRating;
  });

  const isTied = (a: TeamResult, b: TeamResult) =>
    a.score.validXI === b.score.validXI &&
    a.score.total === b.score.total &&
    a.purseRemainingLakhs === b.purseRemainingLakhs &&
    a.totalSquadRating === b.totalSquadRating;

  entries.forEach((entry, idx) => {
    if (idx === 0) {
      entry.rank = 1;
    } else if (isTied(entry, entries[idx - 1])) {
      entry.rank = entries[idx - 1].rank;
    } else {
      entry.rank = idx + 1;
    }
  });

  const winners = entries.filter((e) => e.rank === 1);
  for (const w of winners) {
    w.isWinner = true;
    w.isJointWinner = winners.length > 1;
  }

  let mostExpensiveBuy: ResultsSummary['mostExpensiveBuy'] = null;
  let bestValueBuy: ResultsSummary['bestValueBuy'] = null;

  for (const team of activeTeams) {
    for (const s of team.squad) {
      const p = playersById[s.playerId];
      if (!p) continue;
      if (!mostExpensiveBuy || s.priceLakhs > mostExpensiveBuy.priceLakhs) {
        mostExpensiveBuy = { playerId: s.playerId, teamId: team.id, priceLakhs: s.priceLakhs };
      }
      const valueScore = Number(((p.overallRating * 100) / Math.max(10, s.priceLakhs)).toFixed(2));
      if (!bestValueBuy || valueScore > bestValueBuy.valueScore) {
        bestValueBuy = {
          playerId: s.playerId,
          teamId: team.id,
          priceLakhs: s.priceLakhs,
          rating: p.overallRating,
          valueScore,
        };
      }
    }
  }

  return {
    rankings: entries,
    mostExpensiveBuy,
    bestValueBuy,
    generatedAt: Date.now(),
  };
}

export function validateSettingsFeasibility(
  settings: RoomSettings,
  totalAvailablePlayers: number,
  teamCount: number,
): string | null {
  if (settings.minSquadSize < 18 || settings.minSquadSize > 25) {
    return 'IPL rules require Minimum Squad Size between 18 and 25 players.';
  }
  if (settings.maxSquadSize < 18 || settings.maxSquadSize > 25) {
    return 'IPL rules require Maximum Squad Size between 18 and 25 players.';
  }
  if (settings.minSquadSize > settings.maxSquadSize) {
    return 'Minimum squad size cannot be greater than maximum squad size.';
  }
  if (settings.maxOverseasSquad < 1 || settings.maxOverseasSquad > 8) {
    return 'IPL rules allow at most 8 overseas players in a squad (1 to 8).';
  }
  if (settings.maxOverseasXI < 1 || settings.maxOverseasXI > 4) {
    return 'IPL rules allow at most 4 overseas players in the Playing XI (1 to 4).';
  }
  if (settings.maxOverseasXI > settings.maxOverseasSquad) {
    return 'Max overseas in Playing XI cannot exceed max overseas in squad.';
  }
  const needed = settings.minSquadSize * teamCount;
  if (totalAvailablePlayers < needed) {
    return `Pool has ${totalAvailablePlayers} players, which is not enough for ${teamCount} teams to reach a minimum squad of ${settings.minSquadSize} (${needed} needed). Lower minimum squad size.`;
  }
  return null;
}

export function shuffleArray<T>(arr: T[], randomFn: () => number = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function auctionSubgroup(p: Player): number {
  if (p.set !== 'bowler' && p.set !== 'emerging') return 0;
  if (p.role === 'bowler') return getBowlingCategory(p) === 'spin' ? 4 : 3;
  return p.role === 'batter' ? 0 : p.role === 'allrounder' ? 1 : 2;
}

export function auctionSetLabel(p: Player): string {
  if (p.set !== 'bowler' && p.set !== 'emerging') return SET_LABELS[p.set];
  const group = ['Batters', 'All-Rounders', 'Wicketkeepers', 'Fast Bowlers', 'Spinners'][auctionSubgroup(p)];
  return `${p.set === 'emerging' ? 'Uncapped / Emerging' : 'Capped'} ${group}`;
}

export function buildOrderedPool(
  allPlayers: Player[],
  targetCount: number,
  randomFn: () => number = Math.random,
): Player[] {
  const bySet = new Map<string, Player[]>();
  for (const s of SET_ORDER) {
    bySet.set(s, []);
  }
  for (const p of allPlayers) {
    const list = bySet.get(p.set) ?? [];
    list.push(p);
    bySet.set(p.set, list);
  }

  const ordered: Player[] = [];
  if (targetCount >= allPlayers.length) {
    for (const s of SET_ORDER) {
      ordered.push(...shuffleArray(bySet.get(s) ?? [], randomFn).sort((a,b) => auctionSubgroup(a) - auctionSubgroup(b)));
    }
    return ordered;
  }

  // Proportional selection per set, guaranteeing marquee players first and enough wicketkeepers
  const total = allPlayers.length;
  const selectedIds = new Set<string>();
  const pickedBySet = new Map<string, Player[]>();

  for (const s of SET_ORDER) {
    const list = shuffleArray(bySet.get(s) ?? [], randomFn);
    const ratio = list.length / total;
    const take = s === 'marquee' ? Math.min(list.length, Math.max(8, Math.round(targetCount * ratio))) : Math.max(1, Math.round(targetCount * ratio));
    const slice = list.slice(0, take);
    slice.forEach((p) => selectedIds.add(p.id));
    pickedBySet.set(s, slice);
  }

  // Trim or top-up to exact targetCount
  let current = SET_ORDER.flatMap((s) => pickedBySet.get(s) ?? []);
  if (current.length > targetCount) {
    const trimSets = [...SET_ORDER].reverse();
    for (const s of trimSets) {
      while (current.length > targetCount) {
        const list = pickedBySet.get(s) ?? [];
        if (list.length <= 2) break;
        const removed = list.pop();
        if (removed) {
          selectedIds.delete(removed.id);
          current = SET_ORDER.flatMap((st) => pickedBySet.get(st) ?? []);
        }
      }
    }
  } else if (current.length < targetCount) {
    const leftovers = shuffleArray(allPlayers.filter((p) => !selectedIds.has(p.id)), randomFn);
    for (const p of leftovers) {
      if (current.length >= targetCount) break;
      const list = pickedBySet.get(p.set) ?? [];
      list.push(p);
      pickedBySet.set(p.set, list);
      selectedIds.add(p.id);
      current.push(p);
    }
  }

  for (const s of SET_ORDER) {
    ordered.push(...(pickedBySet.get(s) ?? []).sort((a,b) => auctionSubgroup(a) - auctionSubgroup(b)));
  }
  return ordered;
}
