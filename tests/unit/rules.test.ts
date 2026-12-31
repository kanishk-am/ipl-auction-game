import { describe, expect, it } from 'vitest';
import {
  autoPickBestXI,
  buildResultsSummary,
  computeLineupAnalysis,
  createEmptyLineup,
  evaluateBidEligibility,
  formatMoney,
  getBidIncrement,
  getJumpBidOptions,
  getNextBidAmount,
  validateLineup,
  validateSettingsFeasibility,
} from '../../shared/rules.js';
import { DEFAULT_ROOM_SETTINGS } from '../../shared/constants.js';
import type { Player, PublicTeamState } from '../../shared/types.js';

function makePlayer(overrides: Partial<Player> & { id: string }): Player {
  return {
    name: `Player ${overrides.id}`,
    role: 'batter',
    origin: 'domestic',
    country: 'India',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'None',
    battingRating: 75,
    bowlingRating: 30,
    fieldingRating: 75,
    overallRating: 75,
    basePrice: 50,
    set: 'batter',
    ...overrides,
  };
}

function makeTeam(overrides: Partial<PublicTeamState> & { id: string }): PublicTeamState {
  return {
    name: `Team ${overrides.id}`,
    shortCode: overrides.id.slice(0, 3).toUpperCase(),
    primaryColor: '#0ea5e9',
    secondaryColor: '#0369a1',
    textColor: '#ffffff',
    emblem: 'bolt',
    ownerId: 'u1',
    ownerNickname: 'User',
    isBot: false,
    active: true,
    purseRemainingLakhs: 10000,
    squad: [],
    overseasCount: 0,
    rtmRemaining: 1,
    retainedPlayerIds: [],
    lineupReady: false,
    ...overrides,
  };
}

describe('money formatting', () => {
  it('formats lakhs and crores without decimals for whole crores', () => {
    expect(formatMoney(0)).toBe('0 L');
    expect(formatMoney(75)).toBe('75 L');
    expect(formatMoney(90)).toBe('90 L');
    expect(formatMoney(100)).toBe('1 Cr');
    expect(formatMoney(250)).toBe('2.50 Cr');
    expect(formatMoney(1025)).toBe('10.25 Cr');
    expect(formatMoney(10000)).toBe('100 Cr');
  });
});

describe('bid increments and first bid', () => {
  it('uses exact increment tiers', () => {
    expect(getBidIncrement(20)).toBe(10);
    expect(getBidIncrement(90)).toBe(10);
    expect(getBidIncrement(100)).toBe(25);
    expect(getBidIncrement(475)).toBe(25);
    expect(getBidIncrement(500)).toBe(50);
    expect(getBidIncrement(1200)).toBe(50);
  });

  it('first bid equals base price', () => {
    expect(getNextBidAmount({ currentBidLakhs: 0, basePriceLakhs: 200, leadingTeamId: null })).toBe(200);
    expect(getNextBidAmount({ currentBidLakhs: 200, basePriceLakhs: 200, leadingTeamId: 't1' })).toBe(225);
    expect(getNextBidAmount({ currentBidLakhs: 500, basePriceLakhs: 200, leadingTeamId: 't1' })).toBe(550);
  });

  it('returns jump bid options higher than next bid', () => {
    const jumps = getJumpBidOptions({ currentBidLakhs: 100, basePriceLakhs: 100, leadingTeamId: 't1' }, 3);
    expect(jumps).toEqual([150, 175, 200]);
  });
});

describe('bid eligibility & purse protection', () => {
  const dom = makePlayer({ id: 'd1', origin: 'domestic' });
  const os = makePlayer({ id: 'o1', origin: 'overseas' });
  const baseLot = {
    leadingTeamId: null,
    currentBidLakhs: 0,
    basePriceLakhs: 200,
    status: 'active' as const,
  };

  it('disallows bidding if already highest bidder', () => {
    const team = makeTeam({ id: 't1' });
    const res = evaluateBidEligibility(
      team,
      { ...baseLot, leadingTeamId: 't1', currentBidLakhs: 200 },
      dom,
      DEFAULT_ROOM_SETTINGS,
      20,
    );
    expect(res.allowed).toBe(false);
    expect(res.reason).toMatch(/highest bid/i);
  });

  it('disallows bidding if squad is full', () => {
    const squad = Array.from({ length: 25 }, (_, i) => ({
      playerId: `p${i}`,
      priceLakhs: 20,
      lotNumber: i + 1,
      round: 'main' as const,
    }));
    const team = makeTeam({ id: 't1', squad });
    const res = evaluateBidEligibility(team, baseLot, dom, DEFAULT_ROOM_SETTINGS, 20);
    expect(res.allowed).toBe(false);
    expect(res.reason).toMatch(/full/i);
  });

  it('disallows bidding on overseas when limit reached', () => {
    const team = makeTeam({ id: 't1', overseasCount: 8 });
    const res = evaluateBidEligibility(team, baseLot, os, DEFAULT_ROOM_SETTINGS, 20);
    expect(res.allowed).toBe(false);
    expect(res.reason).toMatch(/overseas/i);
  });

  it('protects minimum purse reserve needed for minSquadSize', () => {
    // Squad has 0 players, minSquadSize=18, lowestBase=20 -> after buying 1, need 17*20=340 reserve
    const team = makeTeam({ id: 't1', purseRemainingLakhs: 400 });
    const res = evaluateBidEligibility(team, baseLot, dom, DEFAULT_ROOM_SETTINGS, 20);
    expect(res.allowed).toBe(false);
    expect(res.reason).toMatch(/keep 3.40 Cr/i);
  });
});

describe('lineup validation and scoring', () => {
  it('refuses a 5th overseas player in playing XI', () => {
    const players: Record<string, Player> = {};
    const ids: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const id = `os${i}`;
      players[id] = makePlayer({ id, origin: 'overseas', role: 'batter' });
      ids.push(id);
    }
    const lineup = createEmptyLineup(1);
    lineup.playingXI[0] = 'os1';
    lineup.playingXI[1] = 'os2';
    lineup.playingXI[2] = 'os3';
    lineup.playingXI[3] = 'os4';
    lineup.playingXI[4] = 'os5';
    const check = validateLineup(lineup, new Set(ids), players, 4);
    expect(check.valid).toBe(false);
    expect(check.error).toMatch(/4 overseas/i);
  });

  it('ranks valid XI above invalid XI and breaks ties by purse remaining', () => {
    const playersById: Record<string, Player> = {};
    const roles: Player['role'][] = [
      'batter', 'batter', 'batter', 'wicketkeeper',
      'allrounder', 'allrounder',
      'bowler', 'bowler', 'bowler', 'bowler', 'batter',
    ];
    for (let i = 0; i < 11; i++) {
      const id = `p${i}`;
      playersById[id] = makePlayer({
        id,
        role: roles[i],
        bowlingRating: roles[i] === 'bowler' || roles[i] === 'allrounder' ? 82 : 25,
        overallRating: 80,
      });
    }

    const squad = Object.keys(playersById).map((id, i) => ({
      playerId: id,
      priceLakhs: 100,
      lotNumber: i + 1,
      round: 'main' as const,
    }));

    const teamRich = makeTeam({ id: 'rich', purseRemainingLakhs: 5000, squad });
    const teamPoor = makeTeam({ id: 'poor', purseRemainingLakhs: 2000, squad });
    const teamIncomplete = makeTeam({
      id: 'inc',
      purseRemainingLakhs: 9000,
      squad: squad.slice(0, 5),
    });

    const lineups = {
      rich: autoPickBestXI(squad.map((s) => s.playerId), playersById, 4),
      poor: autoPickBestXI(squad.map((s) => s.playerId), playersById, 4),
      inc: createEmptyLineup(1),
    };
    lineups.inc.backups = squad.slice(0, 5).map((s) => s.playerId);

    const summary = buildResultsSummary([teamPoor, teamIncomplete, teamRich], lineups, playersById, DEFAULT_ROOM_SETTINGS);
    expect(summary.rankings[0].teamId).toBe('rich');
    expect(summary.rankings[1].teamId).toBe('poor');
    expect(summary.rankings[2].teamId).toBe('inc');
    expect(summary.rankings[0].isWinner).toBe(true);
  });

  it('autoPickBestXI places openers at 1-2, bowlers at 9-11, and fills XI before bench/backups', () => {
    const playersById: Record<string, Player> = {
      op1: makePlayer({ id: 'op1', role: 'batter', playerType: 'Opener', overallRating: 89, battingRating: 90 }),
      op2: makePlayer({ id: 'op2', role: 'wicketkeeper', playerType: 'WK Opener', overallRating: 88, battingRating: 88 }),
      top3: makePlayer({ id: 'top3', role: 'batter', playerType: 'Top Order', overallRating: 92, battingRating: 94 }),
      mid4: makePlayer({ id: 'mid4', role: 'batter', playerType: 'Middle Order', overallRating: 87, battingRating: 88 }),
      mid5: makePlayer({ id: 'mid5', role: 'batter', playerType: 'Middle Order', overallRating: 85, battingRating: 86 }),
      fin6: makePlayer({ id: 'fin6', role: 'batter', playerType: 'Finisher', overallRating: 86, battingRating: 87 }),
      ar7: makePlayer({ id: 'ar7', role: 'allrounder', playerType: 'Spin All-Rounder', overallRating: 88, battingRating: 80, bowlingRating: 85 }),
      ar8: makePlayer({ id: 'ar8', role: 'allrounder', playerType: 'Pace All-Rounder', overallRating: 84, battingRating: 78, bowlingRating: 82 }),
      b9: makePlayer({ id: 'b9', role: 'bowler', playerType: 'Death Bowler', overallRating: 94, bowlingRating: 96 }),
      b10: makePlayer({ id: 'b10', role: 'bowler', playerType: 'Leg Spinner', overallRating: 90, bowlingRating: 91 }),
      b11: makePlayer({ id: 'b11', role: 'bowler', playerType: 'Express Pace', overallRating: 86, bowlingRating: 88 }),
      extra: makePlayer({ id: 'extra', role: 'batter', playerType: 'Middle Order', overallRating: 74 }),
    };

    const lineup = autoPickBestXI(Object.keys(playersById), playersById, 4);
    expect(lineup.playingXI[0]).toMatch(/^op/);
    expect(lineup.playingXI[1]).toMatch(/^op/);
    expect(lineup.playingXI[2]).toBe('top3');
    expect(lineup.playingXI[5]).toBe('fin6');
    expect(lineup.playingXI[6]).toMatch(/^ar/);
    expect(lineup.playingXI[8]).toMatch(/^b/);
    expect(lineup.playingXI[9]).toMatch(/^b/);
    expect(lineup.playingXI[10]).toMatch(/^b/);
    expect(lineup.playingXI.filter(Boolean)).toHaveLength(11);
    expect(lineup.bench[0]).toBe('extra');
    expect(lineup.backups).toHaveLength(0);
  });

  it('computeLineupAnalysis scores proper batting order higher than inverted order', () => {
    const playersById: Record<string, Player> = {
      op1: makePlayer({ id: 'op1', role: 'batter', playerType: 'Opener', overallRating: 90, battingRating: 92, bowlingRating: 20 }),
      op2: makePlayer({ id: 'op2', role: 'wicketkeeper', playerType: 'WK Opener', overallRating: 88, battingRating: 89, bowlingRating: 10 }),
      top3: makePlayer({ id: 'top3', role: 'batter', playerType: 'Top Order', overallRating: 91, battingRating: 93, bowlingRating: 20 }),
      mid4: makePlayer({ id: 'mid4', role: 'batter', playerType: 'Middle Order', overallRating: 87, battingRating: 88, bowlingRating: 20 }),
      mid5: makePlayer({ id: 'mid5', role: 'batter', playerType: 'Middle Order', overallRating: 85, battingRating: 86, bowlingRating: 20 }),
      fin6: makePlayer({ id: 'fin6', role: 'batter', playerType: 'Finisher', overallRating: 86, battingRating: 87, bowlingRating: 25 }),
      ar7: makePlayer({ id: 'ar7', role: 'allrounder', playerType: 'Spin All-Rounder', overallRating: 88, battingRating: 80, bowlingRating: 85, bowlingStyle: 'Slow left-arm orthodox' }),
      ar8: makePlayer({ id: 'ar8', role: 'allrounder', playerType: 'Pace All-Rounder', overallRating: 84, battingRating: 78, bowlingRating: 82, bowlingStyle: 'Right-arm fast-medium' }),
      b9: makePlayer({ id: 'b9', role: 'bowler', playerType: 'Death Bowler', overallRating: 94, battingRating: 24, bowlingRating: 96, bowlingStyle: 'Right-arm fast' }),
      b10: makePlayer({ id: 'b10', role: 'bowler', playerType: 'Leg Spinner', overallRating: 90, battingRating: 20, bowlingRating: 91, bowlingStyle: 'Right-arm leg break' }),
      b11: makePlayer({ id: 'b11', role: 'bowler', playerType: 'Express Pace', overallRating: 86, battingRating: 18, bowlingRating: 88, bowlingStyle: 'Right-arm fast' }),
    };

    const optimal = autoPickBestXI(Object.keys(playersById), playersById, 4);
    const inverted = createEmptyLineup(1);
    inverted.playingXI = [...optimal.playingXI].reverse();

    const optAnalysis = computeLineupAnalysis(optimal, [], playersById, 500);
    const invAnalysis = computeLineupAnalysis(inverted, [], playersById, 500);

    expect(optAnalysis.battingStrength).toBeGreaterThan(invAnalysis.battingStrength);
    expect(optAnalysis.balanceScore).toBeGreaterThan(invAnalysis.balanceScore);
  });

  it('enforces real IPL rules in validateSettingsFeasibility', () => {
    expect(validateSettingsFeasibility({ ...DEFAULT_ROOM_SETTINGS, minSquadSize: 15 }, 204, 10)).toMatch(/18/);
    expect(validateSettingsFeasibility({ ...DEFAULT_ROOM_SETTINGS, maxSquadSize: 28 }, 204, 10)).toMatch(/25/);
    expect(validateSettingsFeasibility({ ...DEFAULT_ROOM_SETTINGS, maxOverseasSquad: 10 }, 204, 10)).toMatch(/8 overseas/);
    expect(validateSettingsFeasibility({ ...DEFAULT_ROOM_SETTINGS, maxOverseasXI: 5 }, 204, 10)).toMatch(/4 overseas/);
    expect(validateSettingsFeasibility(DEFAULT_ROOM_SETTINGS, 204, 10)).toBeNull();
  });
});
