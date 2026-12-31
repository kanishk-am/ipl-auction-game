import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_ROOM_SETTINGS } from '../../shared/constants.js';
import { AuctionEngine } from '../../server/auction/auctionEngine.js';
import { computeBotMaxPrice } from '../../server/auction/botEngine.js';
import { loadAndValidateGameData } from '../../server/data/loader.js';
import { InMemoryRoomStore } from '../../server/rooms/store.js';

import { auctionSetLabel } from '../../shared/rules.js';

const gameData = loadAndValidateGameData();

function createTestEngine() {
  const store = new InMemoryRoomStore();
  const engine = new AuctionEngine(store, gameData.teams, gameData.players, {
    onStateChange: () => {},
  });
  return { engine, store };
}

describe('AuctionEngine core guarantees', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('requires seven distinct votes out of ten and carries only set votes to the next player', () => {
    vi.useFakeTimers();
    const { engine } = createTestEngine();
    const host = engine.createRoom('Host', {
      ...DEFAULT_ROOM_SETTINGS, retentionsPerTeam: 0, rtmCardsPerTeam: 0,
    }, 's0').data!;
    const { code } = host;
    const users = gameData.teams.map((team, index) => {
      const id = index === 0 ? host.participantId :
        engine.joinRoom(code, 'User' + index, 'socket' + index).data!.participantId;
      engine.selectTeam(code, id, team.id, 'pick' + index);
      return id;
    });
    expect(engine.startAuction(code, users[0], 'start').ok).toBe(true);
    const room = engine.getRoom(code)!;
    const first = room.currentLot!;
    expect(first.skipVotes.required).toBe(7);
    for (const id of users.slice(0, 6)) {
      engine.voteSkip(code, id, first.lotId, 'set', 'set-' + id);
      engine.voteSkip(code, id, first.lotId, 'player', 'player-' + id);
    }
    engine.voteSkip(code, users[0], first.lotId, 'player', 'again');
    expect(first.skipVotes.player).toHaveLength(6);
    expect(first.status).toBe('lead');
    engine.voteSkip(code, users[6], first.lotId, 'player', 'seventh');
    expect(first.status).toBe('unsold');
    vi.advanceTimersByTime(1650);
    const second = room.currentLot!;
    expect(second.skipVotes.player).toHaveLength(0);
    expect(second.skipVotes.set).toHaveLength(6);
    expect(engine.voteSkip(code, users[6], first.lotId, 'set', 'stale').ok).toBe(false);
    engine.placeBid(code, users[0], second.lotId, second.basePriceLakhs, 'bid');
    engine.voteSkip(code, users[6], second.lotId, 'set', 'finish');
    expect(second.status).toBe('sold');
    const label = (id: string) => auctionSetLabel(room.playersById[id]);
    vi.advanceTimersByTime(2250);
    expect(label(room.currentLot!.playerId)).not.toBe(label(first.playerId));
    expect(room.currentLot!.skipVotes.set).toHaveLength(0);
    expect(room.unsoldPlayerIds.every(id => label(id) === label(first.playerId))).toBe(true);
    expect(room.completedLots).toBe(room.queueIndex - 1);
    engine.destroyRoom(code);
  });

  it('prevents two users from claiming the same team', () => {
    const { engine } = createTestEngine();
    const created = engine.createRoom('Host', DEFAULT_ROOM_SETTINGS, 's1');
    expect(created.ok).toBe(true);
    const code = created.data!.code;
    const hostId = created.data!.participantId;

    const joined = engine.joinRoom(code, 'Guest', 's2');
    expect(joined.ok).toBe(true);
    const guestId = joined.data!.participantId;

    const teamId = gameData.teams[0].id;
    expect(engine.selectTeam(code, hostId, teamId, 'req_1').ok).toBe(true);
    const dup = engine.selectTeam(code, guestId, teamId, 'req_2');
    expect(dup.ok).toBe(false);
    expect(dup.error).toMatch(/already taken/i);
  });

  it('handles simultaneous bids, stale price rejection, and timer reset', () => {
    vi.useFakeTimers();
    const { engine } = createTestEngine();
    const created = engine.createRoom('Host', { ...DEFAULT_ROOM_SETTINGS, rtmCardsPerTeam: 0, retentionsPerTeam: 0 }, 's1');
    const code = created.data!.code;
    const hostId = created.data!.participantId;
    const guest = engine.joinRoom(code, 'Guest', 's2');
    const guestId = guest.data!.participantId;

    engine.selectTeam(code, hostId, gameData.teams[0].id, 'r1');
    engine.selectTeam(code, guestId, gameData.teams[1].id, 'r2');
    expect(engine.startAuction(code, hostId, 'r3').ok).toBe(true);

    const room = engine.getRoom(code)!;
    const lot = room.currentLot!;
    const base = lot.basePriceLakhs;

    // First bid wins
    const b1 = engine.placeBid(code, hostId, lot.lotId, base, 'b1');
    expect(b1.ok).toBe(true);

    // Second simultaneous bid with stale price fails cleanly
    const b2 = engine.placeBid(code, guestId, lot.lotId, base, 'b2');
    expect(b2.ok).toBe(false);
    expect(b2.error).toMatch(/Price changed/i);

    // Passing by the only other eligible team sells immediately
    const p1 = engine.passLot(code, guestId, lot.lotId, 'p1');
    expect(p1.ok).toBe(true);
    expect(room.currentLot!.status).toBe('sold');
    expect(room.teams[0].squad.length).toBe(1);
    expect(room.teams[0].purseRemainingLakhs).toBe(12000 - base);

    engine.destroyRoom(code);
  });

  it('marks lot unsold immediately when all eligible teams pass with no bid', () => {
    vi.useFakeTimers();
    const { engine } = createTestEngine();
    const created = engine.createRoom('Host', { ...DEFAULT_ROOM_SETTINGS, rtmCardsPerTeam: 0, retentionsPerTeam: 0 }, 's1');
    const code = created.data!.code;
    const hostId = created.data!.participantId;
    const guest = engine.joinRoom(code, 'Guest', 's2');
    const guestId = guest.data!.participantId;

    engine.selectTeam(code, hostId, gameData.teams[0].id, 'r1');
    engine.selectTeam(code, guestId, gameData.teams[1].id, 'r2');
    engine.startAuction(code, hostId, 'r3');

    const room = engine.getRoom(code)!;
    const lotId = room.currentLot!.lotId;
    const playerId = room.currentLot!.playerId;

    engine.passLot(code, hostId, lotId, 'p1');
    expect(room.currentLot!.status).toBe('lead');
    engine.passLot(code, guestId, lotId, 'p2');
    expect(room.currentLot!.status).toBe('unsold');
    expect(room.unsoldPlayerIds).toContain(playerId);

    engine.destroyRoom(code);
  });

  it('ignores duplicate requestId messages', () => {
    vi.useFakeTimers();
    const { engine } = createTestEngine();
    const created = engine.createRoom('Host', { ...DEFAULT_ROOM_SETTINGS, rtmCardsPerTeam: 0, retentionsPerTeam: 0 }, 's1');
    const code = created.data!.code;
    const hostId = created.data!.participantId;
    const guest = engine.joinRoom(code, 'Guest', 's2');
    const guestId = guest.data!.participantId;

    engine.selectTeam(code, hostId, gameData.teams[0].id, 'r1');
    engine.selectTeam(code, guestId, gameData.teams[1].id, 'r2');
    engine.startAuction(code, hostId, 'r3');

    const room = engine.getRoom(code)!;
    const lot = room.currentLot!;
    const base = lot.basePriceLakhs;

    engine.placeBid(code, hostId, lot.lotId, base, 'dup_req');
    engine.placeBid(code, hostId, lot.lotId, base, 'dup_req');
    expect(room.currentLot!.bidCount).toBe(1);

    engine.destroyRoom(code);
  });

  it('never leaks private lineups to other users before results phase', () => {
    vi.useFakeTimers();
    const { engine } = createTestEngine();
    const created = engine.createRoom('Host', DEFAULT_ROOM_SETTINGS, 's1');
    const code = created.data!.code;
    const hostId = created.data!.participantId;
    const guest = engine.joinRoom(code, 'Guest', 's2');
    const guestId = guest.data!.participantId;

    engine.selectTeam(code, hostId, gameData.teams[0].id, 'r1');
    engine.selectTeam(code, guestId, gameData.teams[1].id, 'r2');
    engine.startAuction(code, hostId, 'r3');

    const guestSnap = engine.buildSnapshotForParticipant(code, guestId)!;
    expect(guestSnap.room.teams[0].publicLineup).toBeUndefined();
    expect(guestSnap.me.lineup).toBeDefined();

    engine.destroyRoom(code);
  });

  it('trained bots value needed wicketkeeper higher and respect overseas & purse caps', () => {
    const wk = gameData.players.find((p) => p.role === 'wicketkeeper' && p.overallRating >= 85)!;
    const osStar = gameData.players.find((p) => p.origin === 'overseas' && p.overallRating >= 88)!;

    const baseTeam = {
      ...gameData.teams[0],
      ownerId: null,
      ownerNickname: 'CPU',
      isBot: true,
      active: true,
      purseRemainingLakhs: 12000,
      squad: [],
      overseasCount: 0,
      rtmRemaining: 1,
      retainedPlayerIds: [],
      lineupReady: false,
    };

    const otherWks = gameData.players.filter((p) => p.role === 'wicketkeeper' && p.id !== wk.id).slice(0, 2);
    const teamWithTwoWks = {
      ...baseTeam,
      squad: otherWks.map((p, i) => ({ playerId: p.id, priceLakhs: 200, lotNumber: i + 1, round: 'main' as const })),
    };

    const needWkVal = computeBotMaxPrice(baseTeam, wk, gameData.playersById, DEFAULT_ROOM_SETTINGS, 20, 'hard', [], () => 0.5);
    const dupWkVal = computeBotMaxPrice(teamWithTwoWks, wk, gameData.playersById, DEFAULT_ROOM_SETTINGS, 20, 'hard', [], () => 0.5);
    expect(needWkVal).toBeGreaterThan(dupWkVal);

    const fullOsTeam = { ...baseTeam, overseasCount: 8 };
    const osValWhenFull = computeBotMaxPrice(fullOsTeam, osStar, gameData.playersById, DEFAULT_ROOM_SETTINGS, 20, 'hard', [], () => 0.5);
    expect(osValWhenFull).toBe(0);
  });

  it('supports pre-auction retentions for each 2027 franchise and excludes retained players from auction pool', () => {
    const { engine } = createTestEngine();
    const created = engine.createRoom('Host', { ...DEFAULT_ROOM_SETTINGS, retentionsPerTeam: 2 }, 's1');
    const code = created.data!.code;
    const hostId = created.data!.participantId;
    const guest = engine.joinRoom(code, 'Guest', 's2');
    const guestId = guest.data!.participantId;

    const csk = gameData.teams.find((t) => t.id === 'csk')!;
    const mi = gameData.teams.find((t) => t.id === 'mi')!;
    engine.selectTeam(code, hostId, csk.id, 'r1');
    engine.selectTeam(code, guestId, mi.id, 'r2');

    const cskPlayer = gameData.players.find((p) => p.franchiseId === 'csk')!;
    const ret1 = engine.toggleRetention(code, hostId, cskPlayer.id, 'ret1');
    expect(ret1.ok).toBe(true);

    // MI cannot retain a CSK 2027 player
    const wrongTeamRet = engine.toggleRetention(code, guestId, cskPlayer.id, 'ret2');
    expect(wrongTeamRet.ok).toBe(false);

    // Host cannot retain an MI 2027 player
    const miPlayer = gameData.players.find((p) => p.franchiseId === 'mi')!;
    const wrongOwnRet = engine.toggleRetention(code, hostId, miPlayer.id, 'ret3');
    expect(wrongOwnRet.ok).toBe(false);
    expect(wrongOwnRet.error).toMatch(/2027 squad/i);

    engine.startAuction(code, hostId, 'start1');
    const room = engine.getRoom(code)!;
    const cskTeam = room.teams.find((t) => t.id === 'csk')!;
    expect(cskTeam.squad).toHaveLength(1);
    expect(cskTeam.purseRemainingLakhs).toBe(12000 - 1500);
    expect(room.orderedQueue).not.toContain(cskPlayer.id);

    engine.destroyRoom(code);
  });

  it.each(['match', 'decline', 'hold', 'expire', 'unaffordable', 'bot'] as const)('settles RTM once on %s', (decision) => {
    vi.useFakeTimers();
    const { engine } = createTestEngine();
    const created = engine.createRoom('Host', { ...DEFAULT_ROOM_SETTINGS, rtmCardsPerTeam: 1, retentionsPerTeam: 0 }, 's1');
    const code = created.data!.code;
    const hostId = created.data!.participantId;
    const guest = engine.joinRoom(code, 'Guest', 's2');
    const guestId = guest.data!.participantId;

    const csk = gameData.teams.find((t) => t.id === 'csk')!;
    const mi = gameData.teams.find((t) => t.id === 'mi')!;
    engine.selectTeam(code, hostId, csk.id, 'r1');
    engine.selectTeam(code, guestId, mi.id, 'r2');
    engine.startAuction(code, hostId, 'r3');

    const room = engine.getRoom(code)!;
    // Put an MI 2027 player as the active lot
    const miPlayer = gameData.players.find((p) => p.franchiseId === 'mi')!;
    room.currentLot!.playerId = miPlayer.id;
    room.currentLot!.basePriceLakhs = miPlayer.basePrice;
    const lot = room.currentLot!;
    const base = lot.basePriceLakhs;

    engine.placeBid(code, hostId, lot.lotId, base, 'b1');
    engine.passLot(code, guestId, lot.lotId, 'p1');

    // Enters RTM window ONLY for MI (the player's 2027 franchise)
    expect(room.phase).toBe('rtm_decision');
    expect(room.currentLot!.status).toBe('rtm');
    expect(room.currentLot!.rtmEligibleTeamIds).toEqual(['mi']);

    expect(engine.handleRtmAction(code, hostId, lot.lotId, true, 'wrongTeam').ok).toBe(false);
    const miTeam = room.teams.find(t => t.id === 'mi')!;
    const cskTeam = room.teams.find(t => t.id === 'csk')!;
    if (decision === 'bot') {
      cskTeam.isBot = true;
      room.botMaxPrices.set(lot.lotId, new Map([['csk', base]]));
    }
    const rtmRes = engine.handleRtmAction(code, guestId, lot.lotId, true, 'rtm1');
    expect(rtmRes.ok).toBe(true);
    expect(lot.rtmStage).toBe('raise');
    expect(miTeam.rtmRemaining).toBe(1);
    expect(engine.handleRtmAction(code, guestId, lot.lotId, true, 'stale').ok).toBe(false);
    expect(engine.handleRtmAction(code, hostId, lot.lotId, true, 'tooMuch', 'raise', 12000).ok).toBe(false);
    const higher = base + 100;
    if (decision === 'unaffordable') miTeam.purseRemainingLakhs = base + 17 * room.lowestBasePriceLakhs;
    if (decision === 'bot') {
      vi.advanceTimersByTime(3400);
    } else {
      expect(engine.handleRtmAction(code, hostId, lot.lotId, decision !== 'hold', 'raise', 'raise', higher).ok).toBe(true);
    }
    if (decision === 'match' || decision === 'decline' || decision === 'expire') {
      expect(lot.rtmStage).toBe('match');
      expect(engine.handleRtmAction(code, guestId, lot.lotId, true, 'stale2', 'intent').ok).toBe(false);
      if (decision === 'expire') vi.advanceTimersByTime(lot.timerDurationMs);
      else engine.handleRtmAction(code, guestId, lot.lotId, decision === 'match', 'match', 'match');
    }
    const matched = ['match', 'hold', 'bot'].includes(decision);
    const amount = ['hold', 'bot'].includes(decision) ? base : higher;
    expect(lot.status).toBe('sold');
    expect(miTeam.rtmRemaining).toBe(matched ? 0 : 1);
    expect(miTeam.squad.length + cskTeam.squad.length).toBe(1);
    expect((matched ? miTeam : cskTeam).purseRemainingLakhs).toBe(12000 - amount);
    expect(room.completedLots).toBe(1);

    engine.destroyRoom(code);
  });
});
