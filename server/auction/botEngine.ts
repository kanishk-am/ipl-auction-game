import {
  autoPickBestXI,
  canBowl,
  computeLineupAnalysis,
  evaluateBidEligibility,
  getBidIncrement,
  getMaxSpendForCurrentLot,
  getNextBidAmount,
} from '../../shared/rules.js';
import type { BotDifficulty, LotState, Player, PublicTeamState, RoomSettings } from '../../shared/types.js';
import { skillAdjustment } from '../../shared/skillRating.js';

function isSpinner(p: Player): boolean {
  const s = `${p.bowlingStyle} ${p.playerType ?? ''}`.toLowerCase();
  return s.includes('spin') || s.includes('break') || s.includes('orthodox');
}

function isPacer(p: Player): boolean {
  const s = `${p.bowlingStyle} ${p.playerType ?? ''}`.toLowerCase();
  return s.includes('fast') || s.includes('medium') || s.includes('pace') || s.includes('swing') || s.includes('death');
}

/**
 * Cricket-knowledge bot valuation engine tailored to Easy, Medium ('normal'), and Hard difficulties.
 */
export function computeBotMaxPrice(
  team: PublicTeamState,
  player: Player,
  playersById: Record<string, Player>,
  settings: RoomSettings,
  lowestBasePriceLakhs: number,
  difficulty: BotDifficulty,
  remainingQueueIds: string[] = [],
  randomFn: () => number = Math.random,
): number {
  const maxSpend = getMaxSpendForCurrentLot(team, settings, lowestBasePriceLakhs);
  if (maxSpend < player.basePrice) return 0;

  // 1. Realistic 120 Cr IPL auction valuation curve
  const skillWeight = difficulty === 'easy' ? 0.15 : difficulty === 'hard' ? 0.5 : 0.25;
  const rating = player.overallRating + skillAdjustment(player, difficulty) * skillWeight;
  const r = Math.max(55, rating);
  let targetLakhs: number;
  if (r >= 93) targetLakhs = 1500 + (r - 93) * 130; // 15 - 19 Cr
  else if (r >= 90) targetLakhs = 1100 + (r - 90) * 130; // 11 - 15 Cr
  else if (r >= 85) targetLakhs = 500 + (r - 85) * 120; // 5 - 11 Cr
  else if (r >= 80) targetLakhs = 200 + (r - 80) * 60; // 2 - 5 Cr
  else if (r >= 75) targetLakhs = 75 + (r - 75) * 25; // 75 L - 2 Cr
  else targetLakhs = Math.max(player.basePrice, 20 + (r - 55) * 4);

  // 2. Analyze current squad composition in cricket terms
  let wkCount = 0;
  let openerCount = 0;
  let middleCount = 0;
  let finisherCount = 0;
  let deathBowlerCount = 0;
  let paceCount = 0;
  let spinCount = 0;
  let arCount = 0;
  let pureBowlerCount = 0;

  for (const s of team.squad) {
    const p = playersById[s.playerId];
    if (!p) continue;
    const pt = (p.playerType ?? '').toLowerCase();
    if (p.role === 'wicketkeeper') wkCount++;
    if (pt.includes('opener')) openerCount++;
    if (pt.includes('middle order') || pt.includes('top order')) middleCount++;
    if (pt.includes('finisher')) finisherCount++;
    if (pt.includes('death')) deathBowlerCount++;
    if (p.role === 'allrounder') arCount++;
    if (p.role === 'bowler') pureBowlerCount++;
    if (canBowl(p)) {
      if (isSpinner(p)) spinCount++;
      else if (isPacer(p)) paceCount++;
    }
  }

  const pt = (player.playerType ?? '').toLowerCase();
  let needMult = 1.0;

  // Wicketkeeper priority
  if (player.role === 'wicketkeeper') {
    if (wkCount === 0) needMult += team.squad.length >= 6 ? 0.45 : 0.34;
    else if (wkCount === 1) needMult += 0.04;
    else needMult -= 0.38;
  }

  // Easy bots only do basic role checks; Medium & Hard use full T20 phase & slot knowledge
  if (difficulty !== 'easy') {
    if (pt.includes('opener') && openerCount < 2) needMult += 0.25;
    if ((pt.includes('middle order') || pt.includes('top order')) && middleCount < 3) needMult += 0.16;
    if (pt.includes('finisher') && finisherCount < 2) needMult += 0.24;

    if (canBowl(player)) {
      if (pt.includes('death') && deathBowlerCount < 2) needMult += 0.22; // Death bowlers are gold in IPL
      if ((pt.includes('wrist') || pt.includes('mystery') || pt.includes('leg spinner')) && spinCount < 2) {
        needMult += 0.24;
      } else if (isSpinner(player) && spinCount < 2) {
        needMult += 0.18;
      }
      if (isPacer(player) && paceCount < 3) needMult += 0.2;
      if (player.role === 'bowler' && pureBowlerCount >= 6) needMult -= 0.26;
    }

    if (player.role === 'allrounder') {
      if (arCount < 2) needMult += 0.24;
      else if (arCount >= 4) needMult -= 0.2;
    }
  } else {
    // Easy bot: simple need check
    if (canBowl(player) && paceCount + spinCount < 4) needMult += 0.12;
  }

  // 3. Overseas slot preservation
  if (player.origin === 'overseas') {
    const osSlotsLeft = settings.maxOverseasSquad - team.overseasCount;
    if (osSlotsLeft <= 0) return 0;
    if (difficulty !== 'easy' && osSlotsLeft <= 2 && player.overallRating < 85) {
      needMult -= 0.38; // Save last overseas slots for elite match-winners
    } else if (team.overseasCount === 0 && player.overallRating >= 88) {
      needMult += 0.14;
    }
  }

  // 4. Hard-only: Playing XI starter impact & queue scarcity intelligence
  if (difficulty === 'hard') {
    const currentIds = team.squad.map((s) => s.playerId);
    const withCandidate = { ...playersById, [player.id]: player };
    const beforeXI = autoPickBestXI(currentIds, playersById, settings.maxOverseasXI);
    const afterXI = autoPickBestXI([...currentIds, player.id], withCandidate, settings.maxOverseasXI);
    const makesXI = afterXI.playingXI.includes(player.id);

    if (makesXI) {
      const beforeBal = computeLineupAnalysis(beforeXI, team.squad, playersById, team.purseRemainingLakhs).balanceScore;
      const afterBal = computeLineupAnalysis(afterXI, team.squad, withCandidate, team.purseRemainingLakhs).balanceScore;
      if (afterBal > beforeBal) {
        needMult += 0.15; // Directly strengthens Playing XI balance
      }
    } else if (team.squad.length >= 11) {
      // Only a bench/backup player once XI is already stronger
      needMult -= 0.22;
    }

    if (remainingQueueIds.length > 0 && needMult >= 1.12) {
      let qualityLeftInRole = 0;
      for (const qid of remainingQueueIds) {
        const qp = playersById[qid];
        if (qp && qp.role === player.role && qp.overallRating >= Math.max(82, player.overallRating - 5)
          && (!player.playerType || qp.playerType === player.playerType)
          && (qp.origin !== 'overseas' || team.overseasCount < settings.maxOverseasSquad)) {
          qualityLeftInRole++;
        }
      }
      if (qualityLeftInRole <= 3 && player.overallRating >= 82) {
        needMult += 0.18;
      }
    }
  } else if (difficulty === 'normal' && remainingQueueIds.length > 0 && needMult >= 1.15) {
    let qualityLeftInRole = 0;
    for (const qid of remainingQueueIds) {
      const qp = playersById[qid];
      if (qp && qp.role === player.role && qp.overallRating >= 82) qualityLeftInRole++;
    }
    if (qualityLeftInRole <= 2 && player.overallRating >= 82) needMult += 0.12;
  }

  // 5. Purse pacing across remaining minimum slots
  const slotsNeeded = Math.max(1, settings.minSquadSize - team.squad.length);
  const avgPerSlot = team.purseRemainingLakhs / slotsNeeded;
  const purseScale = Math.max(0.5, Math.min(1.1, avgPerSlot / 650));

  // 6. Difficulty calibration & natural randomness
  const diffMult = difficulty === 'easy' ? 0.8 : difficulty === 'hard' ? 1.03 : 0.97;
  const noise =
    difficulty === 'easy'
      ? 0.7 + randomFn() * 0.5 // wide variance
      : difficulty === 'hard'
        ? 0.95 + randomFn() * 0.1 // sharp & consistent
        : 0.88 + randomFn() * 0.22;

  // Team need nudges the price; stacked bonuses must not double it.
  const needFactor = Math.max(0.5, Math.min(1.25, 1 + (needMult - 1) * 0.4));
  // No bot spends more than 22% of the full purse on one player (26 Cr of 120 Cr).
  const starCap = settings.purseCr * 100 * 0.22;

  const rawMax = Math.round((targetLakhs * needFactor * purseScale * diffMult * noise) / 10) * 10;
  return Math.min(maxSpend, starCap, Math.max(0, rawMax));
}

export function shouldBotBidNow(
  team: PublicTeamState,
  lot: LotState,
  player: Player,
  maxPriceLakhs: number,
  settings: RoomSettings,
  lowestBasePriceLakhs: number,
  difficulty: BotDifficulty = 'normal',
  randomFn: () => number = Math.random,
): { shouldBid: boolean; amountLakhs: number } {
  const nextBid = getNextBidAmount(lot);
  if (nextBid > maxPriceLakhs) {
    return { shouldBid: false, amountLakhs: nextBid };
  }

  // Hard bots occasionally make a tactical 1-step jump bid when far below target value
  let chosenBid = nextBid;
  if (
    difficulty === 'hard' &&
    lot.currentBidLakhs >= 100 &&
    nextBid < maxPriceLakhs * 0.48 &&
    randomFn() < 0.32
  ) {
    const jump = nextBid + getBidIncrement(nextBid);
    if (jump <= maxPriceLakhs) {
      const jumpCheck = evaluateBidEligibility(team, lot, player, settings, lowestBasePriceLakhs, jump);
      if (jumpCheck.allowed) {
        chosenBid = jump;
      }
    }
  }

  const check = evaluateBidEligibility(team, lot, player, settings, lowestBasePriceLakhs, chosenBid);
  if (!check.allowed) {
    return { shouldBid: false, amountLakhs: chosenBid };
  }
  return { shouldBid: true, amountLakhs: chosenBid };
}
