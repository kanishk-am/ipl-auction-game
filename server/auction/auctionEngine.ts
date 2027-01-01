import crypto from 'node:crypto';
import {
  ACCELERATED_TIMER_SECONDS,
  EMPTY_ROOM_TTL_MS,
  HOST_DISCONNECT_GRACE_MS,
  LINEUP_FINALIZE_SECONDS,
  MIN_TEAMS_TO_START,
  POOL_SIZE_COUNTS,
  RETENTION_COSTS_LAKHS,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  RTM_DECISION_SECONDS,
  SALE_ANIMATION_MS,
  UNSOLD_ANIMATION_MS,
  UNSOLD_PICK_SECONDS,
  VOICE_LEAD_MS,
} from '../../shared/constants.js';
import {
  auctionSetLabel,
  autoPickBestXI,
  buildOrderedPool,
  buildResultsSummary,
  canTeamCanEverBid,
  createEmptyLineup,
  evaluateBidEligibility,
  formatMoney,
  getNextBidAmount,
  validateLineup,
  validateSettingsFeasibility,
} from '../../shared/rules.js';
import type {
  ActionAck,
  RtmStage,
  ActivityEvent,
  ChatMessage,
  LineupState,
  LotState,
  Player,
  PublicRoomState,
  PublicTeamState,
  RoomSettings,
  RoomSnapshotPayload,
  TeamDefinition,
} from '../../shared/types.js';
import type { RoomRecord, ServerParticipant } from '../rooms/roomTypes.js';
import type { RoomStore } from '../rooms/store.js';
import { computeBotMaxPrice, shouldBotBidNow } from './botEngine.js';

export interface EngineCallbacks {
  onStateChange: (roomCode: string) => void;
}

const MAX_ACTIVITY = 80;
const MAX_CHAT = 120;
const MAX_REQUEST_IDS = 120;

export class AuctionEngine {
  constructor(
    private store: RoomStore,
    private baseTeams: TeamDefinition[],
    private basePlayers: Player[],
    private callbacks: EngineCallbacks,
  ) {}

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        const idx = crypto.randomInt(0, ROOM_CODE_ALPHABET.length);
        code += ROOM_CODE_ALPHABET[idx];
      }
      if (!this.store.get(code)) return code;
    }
    throw new Error('Could not generate a unique room code.');
  }

  private generateToken(): string {
    return crypto.randomBytes(24).toString('base64url');
  }

  private generateId(prefix: string): string {
    return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
  }

  private bump(room: RoomRecord): void {
    room.version += 1;
    room.lastActivityAt = Date.now();
  }

  private emit(room: RoomRecord): void {
    this.bump(room);
    this.callbacks.onStateChange(room.code);
  }

  private pushActivity(
    room: RoomRecord,
    event: Omit<ActivityEvent, 'id' | 'timestamp'>,
  ): void {
    room.activity.push({
      ...event,
      id: this.generateId('act'),
      timestamp: Date.now(),
    });
    if (room.activity.length > MAX_ACTIVITY) {
      room.activity.splice(0, room.activity.length - MAX_ACTIVITY);
    }
  }

  private checkAndRecordRequestId(participant: ServerParticipant, requestId: string): boolean {
    if (participant.processedRequestIds.has(requestId)) {
      return false;
    }
    participant.processedRequestIds.add(requestId);
    participant.requestIdOrder.push(requestId);
    if (participant.requestIdOrder.length > MAX_REQUEST_IDS) {
      const old = participant.requestIdOrder.shift();
      if (old) participant.processedRequestIds.delete(old);
    }
    return true;
  }

  private clearAllTimers(room: RoomRecord): void {
    if (room.timers.voiceLead) clearTimeout(room.timers.voiceLead);
    if (room.timers.lotEnd) clearTimeout(room.timers.lotEnd);
    if (room.timers.lotResult) clearTimeout(room.timers.lotResult);
    if (room.timers.unsoldSelect) clearTimeout(room.timers.unsoldSelect);
    if (room.timers.finalize) clearTimeout(room.timers.finalize);
    if (room.timers.cleanup) clearTimeout(room.timers.cleanup);
    room.timers.voiceLead = undefined;
    room.timers.lotEnd = undefined;
    room.timers.lotResult = undefined;
    room.timers.unsoldSelect = undefined;
    room.timers.finalize = undefined;
    room.timers.cleanup = undefined;
    this.clearBotTimers(room);
  }

  private clearBotTimers(room: RoomRecord): void {
    for (const t of room.timers.botTimers.values()) {
      clearTimeout(t);
    }
    room.timers.botTimers.clear();
  }

  private scheduleEmptyRoomCleanup(room: RoomRecord): void {
    const anyConnected = [...room.participants.values()].some((p) => p.connected);
    if (anyConnected) {
      if (room.timers.cleanup) {
        clearTimeout(room.timers.cleanup);
        room.timers.cleanup = undefined;
      }
      return;
    }
    if (room.timers.cleanup) return;
    room.timers.cleanup = setTimeout(() => {
      const r = this.store.get(room.code);
      if (!r) return;
      const stillConnected = [...r.participants.values()].some((p) => p.connected);
      if (!stillConnected) {
        this.destroyRoom(r.code);
      }
    }, EMPTY_ROOM_TTL_MS);
  }

  destroyRoom(code: string): void {
    const room = this.store.get(code);
    if (!room) return;
    this.clearAllTimers(room);
    for (const p of room.participants.values()) {
      if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
    }
    this.store.delete(code);
  }

  getRoom(code: string): RoomRecord | undefined {
    return this.store.get(code);
  }

  private createInitialTeams(settings: RoomSettings): PublicTeamState[] {
    return this.baseTeams.map((t) => ({
      ...t,
      ownerId: null,
      ownerNickname: null,
      isBot: false,
      active: false,
      purseRemainingLakhs: settings.purseCr * 100,
      squad: [],
      overseasCount: 0,
      rtmRemaining: settings.rtmCardsPerTeam,
      retainedPlayerIds: [],
      lineupReady: false,
    }));
  }

  private buildPlayersMap(players: Player[]): Record<string, Player> {
    const map: Record<string, Player> = {};
    for (const p of players) map[p.id] = p;
    return map;
  }

  private computeLowestBasePrice(players: Player[]): number {
    return players.reduce((min, p) => Math.min(min, p.basePrice), 9999);
  }

  createRoom(
    nickname: string,
    settings: RoomSettings,
    socketId: string | null,
    providedToken?: string,
  ): ActionAck<{ code: string; token: string; participantId: string }> {
    const targetCount = this.basePlayers.length;
    const expectedTeams = settings.botsEnabled ? this.baseTeams.length : MIN_TEAMS_TO_START;
    const feasibilityError = validateSettingsFeasibility(
      settings,
      targetCount,
      expectedTeams,
    );
    if (feasibilityError) {
      return { ok: false, error: feasibilityError, code: 'INVALID_SETTINGS' };
    }

    const code = this.generateRoomCode();
    const token = providedToken && providedToken.length >= 12 ? providedToken : this.generateToken();
    const participantId = this.generateId('usr');
    const now = Date.now();

    const host: ServerParticipant = {
      id: participantId,
      nickname: nickname.trim(),
      teamId: null,
      isHost: true,
      connected: true,
      lastSeen: now,
      readyForResults: false,
      token,
      socketId,
      disconnectTimer: null,
      watchList: new Set(),
      processedRequestIds: new Set(),
      requestIdOrder: [],
    };

    const teams = this.createInitialTeams(settings);
    const lineupsByTeamId = new Map<string, LineupState>();
    for (const t of teams) {
      lineupsByTeamId.set(t.id, createEmptyLineup(1));
    }

    const room: RoomRecord = {
      code,
      phase: 'lobby',
      settings: { ...settings },
      version: 1,
      paused: false,
      createdAt: now,
      lastActivityAt: now,
      participants: new Map([[participantId, host]]),
      kickedTokens: new Set(),
      teams,
      lineupsByTeamId,
      allPlayers: [...this.basePlayers],
      playersById: this.buildPlayersMap(this.basePlayers),
      usingCustomPlayers: false,
      orderedQueue: [],
      queueIndex: 0,
      acceleratedQueue: [],
      acceleratedIndex: 0,
      acceleratedRoundDone: false,
      completedLots: 0,
      lotCounter: 0,
      currentLot: null,
      unsoldPlayerIds: [],
      unsoldRequestsByTeam: new Map(),
      unsoldSelectEndsAt: null,
      finalizeEndsAt: null,
      lowestBasePriceLakhs: this.computeLowestBasePrice(this.basePlayers),
      activity: [],
      chat: [],
      results: null,
      botMaxPrices: new Map(),
      timers: { botTimers: new Map() },
    };

    this.pushActivity(room, {
      type: 'system',
      message: `${host.nickname} created room ${code}.`,
    });

    this.store.set(code, room);
    this.callbacks.onStateChange(code);
    return { ok: true, data: { code, token, participantId } };
  }

  joinRoom(
    code: string,
    nickname: string,
    socketId: string | null,
    providedToken?: string,
  ): ActionAck<{ code: string; token: string; participantId: string; rejoined?: boolean }> {
    const room = this.store.get(code.toUpperCase());
    if (!room) {
      return { ok: false, error: 'Room not found. Check the 6-character code.', code: 'ROOM_NOT_FOUND' };
    }

    if (providedToken && room.kickedTokens.has(providedToken)) {
      return { ok: false, error: 'You were removed from this room.', code: 'KICKED' };
    }

    // Rejoin by token if already in room
    if (providedToken) {
      const existing = [...room.participants.values()].find((p) => p.token === providedToken);
      if (existing) {
        return this.reconnectParticipant(room, existing, socketId);
      }
    }

    if (room.phase !== 'lobby') {
      return { ok: false, error: 'Auction has already started in this room.', code: 'AUCTION_STARTED' };
    }

    if (room.participants.size >= room.teams.length) {
      return { ok: false, error: 'This room is full.', code: 'ROOM_FULL' };
    }

    const cleanName = nickname.trim();
    const nameTaken = [...room.participants.values()].some(
      (p) => p.nickname.toLowerCase() === cleanName.toLowerCase(),
    );
    if (nameTaken) {
      return { ok: false, error: 'That nickname is already taken in this room.', code: 'NICKNAME_TAKEN' };
    }

    const token = providedToken && providedToken.length >= 12 ? providedToken : this.generateToken();
    const participantId = this.generateId('usr');
    const now = Date.now();

    const participant: ServerParticipant = {
      id: participantId,
      nickname: cleanName,
      teamId: null,
      isHost: false,
      connected: true,
      lastSeen: now,
      readyForResults: false,
      token,
      socketId,
      disconnectTimer: null,
      watchList: new Set(),
      processedRequestIds: new Set(),
      requestIdOrder: [],
    };

    room.participants.set(participantId, participant);
    this.scheduleEmptyRoomCleanup(room);
    this.pushActivity(room, {
      type: 'join',
      message: `${participant.nickname} joined the room.`,
    });
    this.emit(room);

    return { ok: true, data: { code: room.code, token, participantId } };
  }

  private reconnectParticipant(
    room: RoomRecord,
    participant: ServerParticipant,
    socketId: string | null,
  ): ActionAck<{ code: string; token: string; participantId: string; rejoined: boolean }> {
    if (participant.disconnectTimer) {
      clearTimeout(participant.disconnectTimer);
      participant.disconnectTimer = null;
    }
    participant.connected = true;
    participant.socketId = socketId;
    participant.lastSeen = Date.now();
    this.scheduleEmptyRoomCleanup(room);
    this.emit(room);
    return {
      ok: true,
      data: {
        code: room.code,
        token: participant.token,
        participantId: participant.id,
        rejoined: true,
      },
    };
  }

  reconnectByToken(
    code: string,
    token: string,
    socketId: string | null,
  ): ActionAck<{ code: string; token: string; participantId: string; rejoined: boolean }> {
    const room = this.store.get(code.toUpperCase());
    if (!room) {
      return { ok: false, error: 'Room not found.', code: 'ROOM_NOT_FOUND' };
    }
    if (room.kickedTokens.has(token)) {
      return { ok: false, error: 'You were removed from this room.', code: 'KICKED' };
    }
    const participant = [...room.participants.values()].find((p) => p.token === token);
    if (!participant) {
      return { ok: false, error: 'Session expired. Please join again.', code: 'SESSION_NOT_FOUND' };
    }
    return this.reconnectParticipant(room, participant, socketId);
  }

  handleDisconnect(code: string, participantId: string, socketId: string): void {
    const room = this.store.get(code);
    if (!room) return;
    const participant = room.participants.get(participantId);
    if (!participant) return;
    // Ignore stale socket disconnects after a reconnect
    if (participant.socketId !== socketId) return;

    participant.connected = false;
    participant.lastSeen = Date.now();
    participant.socketId = null;

    if (participant.isHost) {
      if (participant.disconnectTimer) clearTimeout(participant.disconnectTimer);
      participant.disconnectTimer = setTimeout(() => {
        const r = this.store.get(code);
        if (!r) return;
        const host = r.participants.get(participantId);
        if (!host || host.connected || !host.isHost) return;
        const nextHost = [...r.participants.values()].find((p) => p.connected && p.id !== participantId);
        if (nextHost) {
          host.isHost = false;
          nextHost.isHost = true;
          this.pushActivity(r, {
            type: 'system',
            message: `${nextHost.nickname} is now the host.`,
          });
          this.emit(r);
        }
      }, HOST_DISCONNECT_GRACE_MS);
    }

    this.scheduleEmptyRoomCleanup(room);
    this.emit(room);
  }

  leaveRoom(code: string, participantId: string): void {
    const room = this.store.get(code);
    if (!room || room.phase !== 'lobby') return;
    const leaver = room.participants.get(participantId);
    if (!leaver) return;
    if (leaver.disconnectTimer) clearTimeout(leaver.disconnectTimer);

    const team = room.teams.find((t) => t.ownerId === leaver.id);
    if (team) {
      team.ownerId = null;
      team.ownerNickname = null;
      team.active = false;
    }
    room.participants.delete(participantId);

    const remaining = [...room.participants.values()];
    if (remaining.length === 0) {
      this.destroyRoom(room.code);
      return;
    }
    if (leaver.isHost) {
      const nextHost = remaining.find((p) => p.connected) ?? remaining[0];
      nextHost.isHost = true;
    }
    this.pushActivity(room, { type: 'leave', message: `${leaver.nickname} left the room.` });
    this.scheduleEmptyRoomCleanup(room);
    this.emit(room);
  }

  selectTeam(code: string, participantId: string, teamId: string, requestId: string): ActionAck {
    const room = this.store.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.phase !== 'lobby') return { ok: false, error: 'Cannot change teams after the auction starts.' };

    const participant = room.participants.get(participantId);
    if (!participant) return { ok: false, error: 'Participant not found.' };
    if (!this.checkAndRecordRequestId(participant, requestId)) return { ok: true };

    const targetTeam = room.teams.find((t) => t.id === teamId);
    if (!targetTeam) return { ok: false, error: 'Team not found.' };

    if (targetTeam.ownerId && targetTeam.ownerId !== participant.id) {
      return { ok: false, error: `${targetTeam.name} is already taken by ${targetTeam.ownerNickname}.` };
    }

    // Release previous team atomically
    if (participant.teamId && participant.teamId !== teamId) {
      const prev = room.teams.find((t) => t.id === participant.teamId);
      if (prev && prev.ownerId === participant.id) {
        prev.ownerId = null;
        prev.ownerNickname = null;
        prev.active = false;
      }
    }

    targetTeam.ownerId = participant.id;
    targetTeam.ownerNickname = participant.nickname;
    targetTeam.isBot = false;
    targetTeam.active = true;
    participant.teamId = targetTeam.id;

    this.emit(room);
    return { ok: true };
  }

  kickParticipant(code: string, hostId: string, targetId: string, requestId: string): ActionAck {
    const room = this.store.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    const host = room.participants.get(hostId);
    if (!host?.isHost) return { ok: false, error: 'Only the host can remove players.' };
    if (!this.checkAndRecordRequestId(host, requestId)) return { ok: true };
    if (hostId === targetId) return { ok: false, error: 'You cannot remove yourself.' };

    const target = room.participants.get(targetId);
    if (!target) return { ok: false, error: 'Player not found.' };

    if (target.disconnectTimer) clearTimeout(target.disconnectTimer);
    room.kickedTokens.add(target.token);

    if (target.teamId) {
      const team = room.teams.find((t) => t.id === target.teamId);
      if (team && team.ownerId === target.id) {
        team.ownerId = null;
        team.ownerNickname = null;
        team.active = false;
      }
    }

    room.participants.delete(targetId);
    this.pushActivity(room, {
      type: 'leave',
      message: `${target.nickname} was removed by the host.`,
    });
    this.emit(room);
    return { ok: true };
  }

  importCustomPlayers(
    code: string,
    hostId: string,
    players: Player[],
    requestId: string,
  ): ActionAck<{ count: number }> {
    const room = this.store.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.phase !== 'lobby') return { ok: false, error: 'Import players before starting the auction.' };

    const host = room.participants.get(hostId);
    if (!host?.isHost) return { ok: false, error: 'Only the host can import players.' };
    if (!this.checkAndRecordRequestId(host, requestId)) return { ok: true, data: { count: room.allPlayers.length } };

    const ids = new Set<string>();
    for (const p of players) {
      if (ids.has(p.id)) return { ok: false, error: `Duplicate player id "${p.id}".` };
      ids.add(p.id);
    }

    room.allPlayers = players;
    room.playersById = this.buildPlayersMap(players);
    room.usingCustomPlayers = true;
    room.lowestBasePriceLakhs = this.computeLowestBasePrice(players);
    // Clear any prior retentions since the pool changed
    for (const t of room.teams) {
      t.retainedPlayerIds = [];
      t.squad = [];
      t.overseasCount = 0;
      t.purseRemainingLakhs = room.settings.purseCr * 100;
      room.lineupsByTeamId.set(t.id, createEmptyLineup(1));
    }

    this.pushActivity(room, {
      type: 'system',
      message: `${host.nickname} imported a custom list of ${players.length} players.`,
    });
    this.emit(room);
    return { ok: true, data: { count: players.length } };
  }

  updateLobbySettings(code: string, participantId: string, nickname: string, settings: RoomSettings): ActionAck {
    const room = this.store.get(code);
    const host = room?.participants.get(participantId);
    if (!room || room.phase !== 'lobby' || !host?.isHost) {
      return { ok: false, error: 'Only the host can edit settings before the auction starts.' };
    }
    if ([...room.participants.values()].some(p => p.id !== participantId && p.nickname.toLowerCase() === nickname.toLowerCase())) {
      return { ok: false, error: 'That nickname is already taken.' };
    }
    const teams = settings.botsEnabled ? room.teams.length : Math.max(MIN_TEAMS_TO_START, room.teams.filter(t => t.ownerId).length);
    const error = validateSettingsFeasibility(settings, room.allPlayers.length, teams);
    if (error) return { ok: false, error };
    for (const team of room.teams) {
      const spent = team.squad.reduce((sum, player) => sum + player.priceLakhs, 0);
      const reserve = Math.max(0, settings.minSquadSize - team.squad.length) * room.lowestBasePriceLakhs;
      if (team.retainedPlayerIds.length > settings.retentionsPerTeam || team.overseasCount > settings.maxOverseasSquad ||
          (team.squad.length > 0 && spent + reserve > settings.purseCr * 100)) {
        return { ok: false, error: 'These settings conflict with existing retentions for ' + team.name + '.' };
      }
    }
    room.settings = settings;
    host.nickname = nickname;
    for (const team of room.teams) {
      if (team.ownerId === participantId) team.ownerNickname = nickname;
      team.rtmRemaining = settings.rtmCardsPerTeam;
      this.recomputeTeamRetentions(room, team);
    }
    this.emit(room);
    return { ok: true };
  }

  private recomputeTeamRetentions(room: RoomRecord, team: PublicTeamState): void {
    const basePurse = room.settings.purseCr * 100;
    let spent = 0;
    let osCount = 0;
    const squad: PublicTeamState['squad'] = [];
    team.retainedPlayerIds.forEach((pid, idx) => {
      const cost = RETENTION_COSTS_LAKHS[idx] ?? 800;
      const p = room.playersById[pid];
      if (!p) return;
      spent += cost;
      if (p.origin === 'overseas') osCount += 1;
      squad.push({ playerId: pid, priceLakhs: cost, lotNumber: 0, round: 'retained' });
    });
    team.purseRemainingLakhs = basePurse - spent;
    team.squad = squad;
    team.overseasCount = osCount;
    const lineup = createEmptyLineup((room.lineupsByTeamId.get(team.id)?.version ?? 1) + 1);
    lineup.backups = [...team.retainedPlayerIds];
    room.lineupsByTeamId.set(team.id, lineup);
  }

  toggleRetention(
    code: string,
    participantId: string,
    playerId: string,
    requestId: string,
  ): ActionAck {
    const room = this.store.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.phase !== 'lobby') return { ok: false, error: 'Retentions are only allowed before the auction starts.' };
    const participant = room.participants.get(participantId);
    if (!participant?.teamId) return { ok: false, error: 'Pick a team first before retaining players.' };
    if (!this.checkAndRecordRequestId(participant, requestId)) return { ok: true };

    const team = room.teams.find((t) => t.id === participant.teamId);
    if (!team) return { ok: false, error: 'Team not found.' };
    const player = room.playersById[playerId];
    if (!player) return { ok: false, error: 'Player not found.' };

    if (team.retainedPlayerIds.includes(playerId)) {
      team.retainedPlayerIds = team.retainedPlayerIds.filter((id) => id !== playerId);
      this.recomputeTeamRetentions(room, team);
      this.emit(room);
      return { ok: true };
    }

    if (room.settings.retentionsPerTeam <= 0) {
      return { ok: false, error: 'Retentions are disabled in this room.' };
    }
    if (team.retainedPlayerIds.length >= room.settings.retentionsPerTeam) {
      return { ok: false, error: `You can retain at most ${room.settings.retentionsPerTeam} players.` };
    }
    const alreadyTaken = room.teams.some((t) => t.retainedPlayerIds.includes(playerId));
    if (alreadyTaken) {
      return { ok: false, error: `${player.name} is already retained by another team.` };
    }
    if (!room.usingCustomPlayers && player.franchiseId !== team.id) {
      return {
        ok: false,
        error: `You can only retain players from ${team.name}'s 2027 squad.`,
      };
    }
    if (player.origin === 'overseas' && team.overseasCount >= room.settings.maxOverseasSquad) {
      return { ok: false, error: `Overseas limit reached (${room.settings.maxOverseasSquad}).` };
    }

    const nextCost = RETENTION_COSTS_LAKHS[team.retainedPlayerIds.length] ?? 800;
    const minSlotsLeft = Math.max(0, room.settings.minSquadSize - (team.retainedPlayerIds.length + 1));
    const reserve = minSlotsLeft * room.lowestBasePriceLakhs;
    if (team.purseRemainingLakhs - nextCost < reserve) {
      return { ok: false, error: `Not enough purse left after keeping ${formatMoney(reserve)} for remaining slots.` };
    }

    team.retainedPlayerIds.push(playerId);
    this.recomputeTeamRetentions(room, team);
    this.pushActivity(room, {
      type: 'system',
      message: `${team.shortCode} retained ${player.name} for ${formatMoney(nextCost)}.`,
      teamId: team.id,
      playerId: player.id,
    });
    this.emit(room);
    return { ok: true };
  }

  startAuction(code: string, hostId: string, requestId: string): ActionAck {
    const room = this.store.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.phase !== 'lobby') return { ok: false, error: 'Auction already started.' };

    const host = room.participants.get(hostId);
    if (!host?.isHost) return { ok: false, error: 'Only the host can start the auction.' };
    if (!this.checkAndRecordRequestId(host, requestId)) return { ok: true };

    const claimedHumanTeams = room.teams.filter((t) => t.ownerId !== null);
    if (room.settings.botsEnabled) {
      if (claimedHumanTeams.length < 1) {
        return { ok: false, error: 'Pick at least 1 team before starting.' };
      }
      // Enable bots for unclaimed teams
      for (const t of room.teams) {
        if (!t.ownerId) {
          t.isBot = true;
          t.active = true;
          t.ownerNickname = 'CPU';
        }
      }
    } else if (claimedHumanTeams.length < MIN_TEAMS_TO_START) {
      return { ok: false, error: `Need at least ${MIN_TEAMS_TO_START} active teams to start.` };
    }

    const activeTeams = room.teams.filter((t) => t.active);
    const poolTarget = room.allPlayers.length;
    const feasibilityError = validateSettingsFeasibility(room.settings, poolTarget, activeTeams.length);
    if (feasibilityError) {
      return { ok: false, error: feasibilityError };
    }

    // Auto-retain players for CPU teams if retentionsPerTeam > 0
    const retainedSet = new Set<string>();
    for (const t of activeTeams) {
      for (const pid of t.retainedPlayerIds) retainedSet.add(pid);
    }
    if (room.settings.botsEnabled && room.settings.retentionsPerTeam > 0) {
      const topCandidates = [...room.allPlayers]
        .filter((p) => !retainedSet.has(p.id))
        .sort((a, b) => b.overallRating - a.overallRating);

      for (const t of activeTeams) {
        if (!t.isBot) continue;
        while (t.retainedPlayerIds.length < room.settings.retentionsPerTeam) {
          const idx = topCandidates.findIndex((p) => {
            if (retainedSet.has(p.id)) return false;
            if (!room.usingCustomPlayers && p.franchiseId !== t.id) return false;
            if (p.origin === 'overseas' && t.overseasCount >= room.settings.maxOverseasSquad) return false;
            const cost = RETENTION_COSTS_LAKHS[t.retainedPlayerIds.length] ?? 800;
            const reserve = Math.max(0, room.settings.minSquadSize - (t.retainedPlayerIds.length + 1)) * room.lowestBasePriceLakhs;
            return t.purseRemainingLakhs - cost >= reserve;
          });
          if (idx < 0) break;
          const pick = topCandidates.splice(idx, 1)[0];
          retainedSet.add(pick.id);
          t.retainedPlayerIds.push(pick.id);
          this.recomputeTeamRetentions(room, t);
        }
      }
    }

    const availablePool = room.allPlayers.filter((p) => !retainedSet.has(p.id));
    const ordered = buildOrderedPool(availablePool, availablePool.length);
    room.orderedQueue = ordered.map((p) => p.id);
    room.queueIndex = 0;
    room.acceleratedQueue = [];
    room.acceleratedIndex = 0;
    room.acceleratedRoundDone = false;
    room.completedLots = 0;
    room.lotCounter = 0;
    room.unsoldPlayerIds = [];
    room.unsoldRequestsByTeam.clear();
    room.paused = false;

    this.pushActivity(room, {
      type: 'round',
      message: `Auction started with ${activeTeams.length} teams and ${ordered.length} players!`,
    });

    this.startNextLot(room, 'main');
    return { ok: true };
  }

  private areAllActiveTeamsFull(room: RoomRecord): boolean {
    return room.teams
      .filter((t) => t.active)
      .every((t) => t.squad.length >= room.settings.maxSquadSize);
  }

  private startNextLot(room: RoomRecord, round: 'main' | 'accelerated'): void {
    this.clearBotTimers(room);
    if (room.timers.voiceLead) clearTimeout(room.timers.voiceLead);
    if (room.timers.lotEnd) clearTimeout(room.timers.lotEnd);
    if (room.timers.lotResult) clearTimeout(room.timers.lotResult);

    if (this.areAllActiveTeamsFull(room)) {
      this.enterLineupFinalize(room);
      return;
    }

    let nextPlayerId: string | undefined;
    if (round === 'main') {
      if (room.queueIndex >= room.orderedQueue.length) {
        if (!room.acceleratedRoundDone && room.unsoldPlayerIds.length > 0) {
          this.enterUnsoldSelect(room);
        } else {
          this.enterLineupFinalize(room);
        }
        return;
      }
      nextPlayerId = room.orderedQueue[room.queueIndex++];
    } else {
      if (room.acceleratedIndex >= room.acceleratedQueue.length) {
        room.acceleratedRoundDone = true;
        this.enterLineupFinalize(room);
        return;
      }
      nextPlayerId = room.acceleratedQueue[room.acceleratedIndex++];
    }

    const player = room.playersById[nextPlayerId];
    if (!player) {
      this.startNextLot(room, round);
      return;
    }

    room.lotCounter += 1;
    const lotId = this.generateId('lot');
    const previous = room.currentLot;
    const sameSet = previous?.round === round &&
      auctionSetLabel(room.playersById[previous.playerId]) === auctionSetLabel(player);
    // Keep the threshold stable across temporary disconnects.
    const humans = room.teams.filter(t => t.active && t.ownerId && !t.isBot).length;
    const now = Date.now();
    const timerSec =
      round === 'accelerated' ? ACCELERATED_TIMER_SECONDS : room.settings.bidTimerSeconds;
    const timerDurationMs = timerSec * 1000;
    const voiceLeadEndsAt = now + VOICE_LEAD_MS;
    const timerEndsAt = voiceLeadEndsAt + timerDurationMs;

    room.phase = round === 'main' ? 'bidding' : 'accelerated_bidding';
    room.currentLot = {
      lotId,
      lotNumber: room.lotCounter,
      round,
      playerId: player.id,
      set: player.set,
      status: 'lead',
      basePriceLakhs: player.basePrice,
      currentBidLakhs: 0,
      leadingTeamId: null,
      bidCount: 0,
      passedTeamIds: [],
      skipVotes: {
        player: [],
        set: sameSet ? [...previous.skipVotes.set] : [],
        required: Math.ceil(humans * 7 / 10),
      },
      bidHistory: [],
      timerEndsAt,
      timerDurationMs,
      voiceLeadEndsAt,
      resultEndsAt: null,
      remainingPauseMs: null,
    };

    // Precompute bot max valuations for this lot with remaining queue scarcity context
    if (room.settings.botsEnabled) {
      const remainingQueue =
        round === 'main'
          ? room.orderedQueue.slice(room.queueIndex)
          : room.acceleratedQueue.slice(room.acceleratedIndex);
      const valuations = new Map<string, number>();
      for (const team of room.teams) {
        if (team.isBot && team.active) {
          valuations.set(
            team.id,
            computeBotMaxPrice(
              team,
              player,
              room.playersById,
              room.settings,
              room.lowestBasePriceLakhs,
              room.settings.botDifficulty,
              remainingQueue,
            ),
          );
        }
      }
      room.botMaxPrices.set(lotId, valuations);
    }

    room.timers.voiceLead = setTimeout(() => {
      const r = this.store.get(room.code);
      if (!r || !r.currentLot || r.currentLot.lotId !== lotId || r.paused) return;
      r.currentLot.status = 'active';
      this.scheduleLotEndTimer(r, lotId, r.currentLot.timerEndsAt - Date.now());
      this.scheduleBotBids(r, lotId);
      this.emit(r);
    }, VOICE_LEAD_MS);

    this.emit(room);
  }

  private scheduleLotEndTimer(room: RoomRecord, lotId: string, delayMs: number): void {
    if (room.timers.lotEnd) clearTimeout(room.timers.lotEnd);
    const safeDelay = Math.max(50, delayMs);
    room.timers.lotEnd = setTimeout(() => {
      const r = this.store.get(room.code);
      if (!r || !r.currentLot || r.currentLot.lotId !== lotId || r.paused) return;
      if (r.currentLot.status !== 'active' && r.currentLot.status !== 'lead') return;
      this.resolveCurrentLot(r);
    }, safeDelay);
  }

  private scheduleBotBids(room: RoomRecord, lotId: string): void {
    if (!room.settings.botsEnabled || room.paused) return;
    this.clearBotTimers(room);
    const lot = room.currentLot;
    if (!lot || lot.lotId !== lotId || lot.status !== 'active') return;
    const player = room.playersById[lot.playerId];
    if (!player) return;

    const valuations = room.botMaxPrices.get(lotId);
    if (!valuations) return;

    for (const team of room.teams) {
      if (!team.isBot || !team.active || lot.leadingTeamId === team.id) continue;
      if (lot.passedTeamIds.includes(team.id)) continue;

      const maxPrice = valuations.get(team.id) ?? 0;
      const decision = shouldBotBidNow(
        team,
        lot,
        player,
        maxPrice,
        room.settings,
        room.lowestBasePriceLakhs,
      );
      if (!decision.shouldBid) continue;

      const thinkMs =
        room.settings.botDifficulty === 'hard'
          ? 900 + Math.floor(Math.random() * 1300)
          : room.settings.botDifficulty === 'easy'
            ? 2100 + Math.floor(Math.random() * 1700)
            : 1300 + Math.floor(Math.random() * 1600);
      const t = setTimeout(() => {
        const r = this.store.get(room.code);
        if (!r || r.paused || !r.currentLot || r.currentLot.lotId !== lotId) return;
        if (r.currentLot.status !== 'active') return;
        const botTeam = r.teams.find((x) => x.id === team.id);
        if (!botTeam || r.currentLot.leadingTeamId === botTeam.id) return;
        const liveDecision = shouldBotBidNow(
          botTeam,
          r.currentLot,
          player,
          maxPrice,
          r.settings,
          r.lowestBasePriceLakhs,
          r.settings.botDifficulty,
        );
        if (liveDecision.shouldBid) {
          this.applyValidBid(r, botTeam, liveDecision.amountLakhs);
        }
      }, thinkMs);
      room.timers.botTimers.set(team.id, t);
    }
  }

  placeBid(
    code: string,
    participantId: string,
    lotId: string,
    expectedAmountLakhs: number,
    requestId: string,
    bidAmountLakhs?: number,
  ): ActionAck {
    const room = this.store.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    const participant = room.participants.get(participantId);
    if (!participant) return { ok: false, error: 'Participant not found.' };
    if (!this.checkAndRecordRequestId(participant, requestId)) return { ok: true };

    if (room.paused) return { ok: false, error: 'Auction is paused.' };
    const lot = room.currentLot;
    if (!lot || lot.lotId !== lotId || (lot.status !== 'active' && lot.status !== 'lead')) {
      return { ok: false, error: 'This lot is no longer open for bidding.', code: 'STALE_LOT' };
    }
    if (!participant.teamId) return { ok: false, error: 'You do not control a team.' };
    const team = room.teams.find((t) => t.id === participant.teamId);
    if (!team) return { ok: false, error: 'Team not found.' };

    const minNext = getNextBidAmount(lot);
    if (expectedAmountLakhs !== minNext) {
      return { ok: false, error: 'Price changed, tap again.', code: 'STALE_PRICE' };
    }

    const amountToBid = bidAmountLakhs ?? minNext;
    if (amountToBid < minNext) {
      return { ok: false, error: `Bid must be at least ${formatMoney(minNext)}.`, code: 'STALE_PRICE' };
    }

    const player = room.playersById[lot.playerId];
    const check = evaluateBidEligibility(
      team,
      lot,
      player,
      room.settings,
      room.lowestBasePriceLakhs,
      amountToBid,
    );
    if (!check.allowed) {
      return { ok: false, error: check.reason ?? 'Bid not allowed.', code: 'INELIGIBLE' };
    }

    this.applyValidBid(room, team, amountToBid);
    return { ok: true };
  }

  private applyValidBid(room: RoomRecord, team: PublicTeamState, amountLakhs: number): void {
    const lot = room.currentLot;
    if (!lot) return;

    // If a bid arrives during the 1.5s voice lead, activate immediately
    if (lot.status === 'lead') {
      if (room.timers.voiceLead) {
        clearTimeout(room.timers.voiceLead);
        room.timers.voiceLead = undefined;
      }
      lot.status = 'active';
    }

    // Remove this team from passed list if it somehow passed earlier
    lot.passedTeamIds = lot.passedTeamIds.filter((id) => id !== team.id);
    lot.currentBidLakhs = amountLakhs;
    lot.leadingTeamId = team.id;
    lot.bidCount += 1;
    lot.bidHistory.push({ teamId: team.id, amountLakhs, at: Date.now() });

    // Reset timer
    const timerSec =
      lot.round === 'accelerated' ? ACCELERATED_TIMER_SECONDS : room.settings.bidTimerSeconds;
    lot.timerDurationMs = timerSec * 1000;
    lot.timerEndsAt = Date.now() + lot.timerDurationMs;

    const player = room.playersById[lot.playerId];
    this.pushActivity(room, {
      type: 'bid',
      message: `${team.shortCode} bid ${formatMoney(amountLakhs)} for ${player?.name ?? 'player'}.`,
      teamId: team.id,
      playerId: lot.playerId,
      amountLakhs,
    });

    this.scheduleLotEndTimer(room, lot.lotId, lot.timerDurationMs);
    this.scheduleBotBids(room, lot.lotId);
    this.emit(room);
  }

  passLot(code: string, participantId: string, lotId: string, requestId: string): ActionAck {
    const room = this.store.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    const participant = room.participants.get(participantId);
    if (!participant) return { ok: false, error: 'Participant not found.' };
    if (!this.checkAndRecordRequestId(participant, requestId)) return { ok: true };

    if (room.paused) return { ok: false, error: 'Auction is paused.' };
    const lot = room.currentLot;
    if (!lot || lot.lotId !== lotId || (lot.status !== 'active' && lot.status !== 'lead')) {
      return { ok: false, error: 'This lot is no longer open.' };
    }
    if (!participant.teamId) return { ok: false, error: 'You do not control a team.' };
    if (lot.leadingTeamId === participant.teamId) {
      return { ok: false, error: 'You cannot pass while holding the highest bid.' };
    }

    if (!lot.passedTeamIds.includes(participant.teamId)) {
      lot.passedTeamIds.push(participant.teamId);
    }

    const player = room.playersById[lot.playerId];
    const eligibleOthers = room.teams.filter(
      (t) =>
        t.active &&
        t.id !== lot.leadingTeamId &&
        !lot.passedTeamIds.includes(t.id) &&
        canTeamCanEverBid(t, lot, player, room.settings, room.lowestBasePriceLakhs),
    );

    if (eligibleOthers.length === 0) {
      this.resolveCurrentLot(room);
      return { ok: true };
    }

    this.emit(room);
    return { ok: true };
  }

  voteSkip(code: string, participantId: string, lotId: string, scope: 'player' | 'set', requestId: string): ActionAck {
    const room = this.store.get(code);
    const participant = room?.participants.get(participantId);
    const team = room?.teams.find(t => t.ownerId === participantId && t.active && !t.isBot);
    if (!room || !participant?.connected || !team) return { ok: false, error: 'Only team owners can vote.' };
    if (!this.checkAndRecordRequestId(participant, requestId)) return { ok: true };
    const lot = room.currentLot;
    if (room.paused || !lot || lot.lotId !== lotId || !['lead', 'active'].includes(lot.status)
      || Date.now() >= lot.timerEndsAt) {
      return { ok: false, error: 'Voting is closed for this player.' };
    }

    const votes = lot.skipVotes[scope];
    if (votes.includes(team.id)) return { ok: true };
    votes.push(team.id);
    if (votes.length < lot.skipVotes.required) {
      this.emit(room);
      return { ok: true };
    }

    const player = room.playersById[lot.playerId];
    const label = auctionSetLabel(player);
    lot.leadingTeamId = null;
    lot.currentBidLakhs = 0;
    const buyer = this.pickSkipBuyer(room, lot, player, scope);
    if (buyer) this.recordSale(room, lot, buyer);
    if (scope === 'set') {
      const main = lot.round === 'main';
      const queue = main ? room.orderedQueue : room.acceleratedQueue;
      const index = main ? room.queueIndex : room.acceleratedIndex;
      // Accelerated requests can interleave sets. Preserve all other players in order.
      const skipped: string[] = [];
      const remaining: string[] = [];
      for (const id of queue.slice(index)) {
        if (auctionSetLabel(room.playersById[id]) === label) skipped.push(id);
        else remaining.push(id);
      }
      queue.splice(index, queue.length - index, ...skipped, ...remaining);
      if (main) {
        room.queueIndex += skipped.length;
      } else {
        room.acceleratedIndex += skipped.length;
      }
      room.completedLots += skipped.length;
      for (const id of skipped) {
        const next = room.playersById[id];
        const nextLot = { ...lot, playerId: id, lotNumber: ++room.lotCounter,
          basePriceLakhs: next.basePrice, currentBidLakhs: 0, leadingTeamId: null };
        const nextBuyer = this.pickSkipBuyer(room, nextLot, next, scope);
        if (nextBuyer) this.recordSale(room, nextLot, nextBuyer);
        else {
          if (main) room.unsoldPlayerIds.push(id);
          this.pushActivity(room, { type: 'unsold', message: `UNSOLD: ${next.name}.`, playerId: id });
        }
      }
    }
    this.pushActivity(room, {
      type: 'round',
      message: `Skip vote passed: ${scope === 'set' ? label : player.name} (${votes.length} votes).`,
    });
    if (buyer) {
      if (room.timers.voiceLead) clearTimeout(room.timers.voiceLead);
      this.finalizeSoldLot(room, buyer, true);
    } else this.resolveCurrentLot(room);
    return { ok: true };
  }

  private resolveCurrentLot(room: RoomRecord): void {
    const lot = room.currentLot;
    if (!lot) return;

    this.clearBotTimers(room);
    if (room.timers.voiceLead) {
      clearTimeout(room.timers.voiceLead);
      room.timers.voiceLead = undefined;
    }
    if (room.timers.lotEnd) {
      clearTimeout(room.timers.lotEnd);
      room.timers.lotEnd = undefined;
    }

    const player = room.playersById[lot.playerId];

    if (lot.leadingTeamId && lot.currentBidLakhs > 0) {
      const winner = room.teams.find((t) => t.id === lot.leadingTeamId);
      if (winner) {
        // Optional mock RTM rule: only the player's own 2027 franchise (player.franchiseId)
        // can exercise an RTM card for that player (provided it didn't already win the bid).
        const rtmEligible =
          room.settings.rtmCardsPerTeam > 0 && !room.usingCustomPlayers && player.franchiseId
            ? room.teams.filter((t) => {
                if (!t.active || t.id === winner.id || t.rtmRemaining <= 0) return false;
                if (t.id !== player.franchiseId) return false;
                const check = evaluateBidEligibility(
                  t,
                  { ...lot, leadingTeamId: null, status: 'active' },
                  player,
                  room.settings,
                  room.lowestBasePriceLakhs,
                  lot.currentBidLakhs,
                );
                return check.allowed;
              })
            : [];

        if (rtmEligible.length > 0) {
          room.phase = 'rtm_decision';
          lot.status = 'rtm';
          lot.rtmEligibleTeamIds = rtmEligible.map((t) => t.id);
          lot.rtmDeclinedTeamIds = [];
          lot.rtmUsedByTeamId = null;
          this.openRtmStage(room, 'intent');
          return;
        }

        this.finalizeSoldLot(room, winner);
        return;
      }
    }

    room.completedLots += 1;
    lot.status = 'unsold';
    lot.resultEndsAt = Date.now() + UNSOLD_ANIMATION_MS;
    if (lot.round === 'main' && !room.unsoldPlayerIds.includes(lot.playerId)) {
      room.unsoldPlayerIds.push(lot.playerId);
    }
    this.pushActivity(room, {
      type: 'unsold',
      message: `UNSOLD: ${player?.name ?? 'Player'}.`,
      playerId: lot.playerId,
    });

    room.phase = 'lot_result';
    const nextRound = lot.round;
    const resolvedLotId = lot.lotId;

    room.timers.lotResult = setTimeout(() => {
      const r = this.store.get(room.code);
      if (!r || !r.currentLot || r.currentLot.lotId !== resolvedLotId || r.paused) return;
      this.startNextLot(r, nextRound);
    }, UNSOLD_ANIMATION_MS);

    this.emit(room);
  }

  private pickSkipBuyer(room: RoomRecord, lot: LotState, player: Player, scope: 'player' | 'set'): PublicTeamState | null {
    if (!room.settings.botsEnabled) return null;
    const saleChance = scope === 'player' ? 0.20 : 0.35;
    if (player.set !== 'marquee' && Math.random() >= saleChance) return null;
    let bestPrice = 0;
    let winner: PublicTeamState | null = null;
    for (const team of room.teams) {
      if (!team.active || !team.isBot) continue;
      const valuation = computeBotMaxPrice(team, player, room.playersById, room.settings,
        room.lowestBasePriceLakhs, room.settings.botDifficulty);
      const price = Math.max(player.basePrice, valuation);
      if (price <= bestPrice || !evaluateBidEligibility(team, lot, player, room.settings,
        room.lowestBasePriceLakhs, price).allowed) continue;
      bestPrice = price;
      winner = team;
    }
    lot.currentBidLakhs = bestPrice;
    return winner;
  }

  private recordSale(room: RoomRecord, lot: LotState, winner: PublicTeamState): void {
    const player = room.playersById[lot.playerId];

    winner.purseRemainingLakhs -= lot.currentBidLakhs;
    winner.squad.push({
      playerId: lot.playerId,
      priceLakhs: lot.currentBidLakhs,
      lotNumber: lot.lotNumber,
      round: lot.round,
    });
    if (player?.origin === 'overseas') {
      winner.overseasCount += 1;
    }
    const lineup = room.lineupsByTeamId.get(winner.id) ?? createEmptyLineup(1);
    lineup.backups.push(lot.playerId);
    lineup.version += 1;
    room.lineupsByTeamId.set(winner.id, lineup);

    this.pushActivity(room, {
      type: 'sold',
      message: lot.rtmUsedByTeamId
        ? `RTM! ${winner.name} matched ${formatMoney(lot.currentBidLakhs)} for ${player?.name ?? 'Player'}!`
        : `SOLD! ${player?.name ?? 'Player'} to ${winner.name} for ${formatMoney(lot.currentBidLakhs)}.`,
      teamId: winner.id,
      playerId: lot.playerId,
      amountLakhs: lot.currentBidLakhs,
    });
  }

  private finalizeSoldLot(room: RoomRecord, winner: PublicTeamState, saleRecorded = false): void {
    const lot = room.currentLot;
    if (!lot) return;
    this.clearBotTimers(room);
    if (room.timers.lotEnd) {
      clearTimeout(room.timers.lotEnd);
      room.timers.lotEnd = undefined;
    }
    if (!saleRecorded) this.recordSale(room, lot, winner);
    room.completedLots += 1;
    lot.leadingTeamId = winner.id;
    lot.status = 'sold';
    lot.resultEndsAt = Date.now() + SALE_ANIMATION_MS;

    room.phase = 'lot_result';
    const nextRound = lot.round;
    const resolvedLotId = lot.lotId;

    room.timers.lotResult = setTimeout(() => {
      const r = this.store.get(room.code);
      if (!r || !r.currentLot || r.currentLot.lotId !== resolvedLotId || r.paused) return;
      this.startNextLot(r, nextRound);
    }, SALE_ANIMATION_MS);

    this.emit(room);
  }

  handleRtmAction(
    code: string,
    participantId: string,
    lotId: string,
    useRtm: boolean,
    requestId: string,
    stage: RtmStage = 'intent',
    offer?: number,
  ): ActionAck {
    const room = this.store.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.phase !== 'rtm_decision' || !room.currentLot || room.currentLot.lotId !== lotId) {
      return { ok: false, error: 'RTM window is closed.' };
    }
    const participant = room.participants.get(participantId);
    if (!participant?.teamId) return { ok: false, error: 'You do not control a team.' };
    if (!this.checkAndRecordRequestId(participant, requestId)) return { ok: true };

    if (room.currentLot.rtmStage !== stage || Date.now() >= room.currentLot.timerEndsAt) {
      return { ok: false, error: 'That RTM decision has expired.' };
    }
    return this.processRtmDecision(room, participant.teamId, useRtm, offer);
  }

  private openRtmStage(room: RoomRecord, stage: RtmStage): void {
    const lot = room.currentLot!;
    const actorId = stage === 'raise' ? lot.leadingTeamId : lot.rtmEligibleTeamIds![0];
    const actor = room.teams.find(t => t.id === actorId)!;
    this.clearBotTimers(room);
    if (room.timers.lotEnd) clearTimeout(room.timers.lotEnd);
    lot.rtmStage = stage;
    lot.timerDurationMs = RTM_DECISION_SECONDS * 1000;
    lot.timerEndsAt = Date.now() + lot.timerDurationMs;
    this.pushActivity(room, {
      type: 'system',
      message: `RTM · ${actor.shortCode} can ${stage === 'raise' ? 'raise the final offer from' : 'match'} ${formatMoney(lot.currentBidLakhs)} for ${room.playersById[lot.playerId].name}.`,
      playerId: lot.playerId,
    });

    const stillOpen = () => this.store.get(room.code) === room && room.currentLot === lot
      && lot.status === 'rtm' && lot.rtmStage === stage && room.phase === 'rtm_decision';
    room.timers.lotEnd = setTimeout(() => {
      if (stillOpen()) this.processRtmDecision(room, actor.id, false);
    }, lot.timerDurationMs);
    if (actor.isBot) {
      const ceiling = room.botMaxPrices.get(lot.lotId)?.get(actor.id) ?? 0;
      const amount = stage === 'raise' ? getNextBidAmount(lot) : lot.currentBidLakhs;
      const timer = setTimeout(() => {
        if (stillOpen()) this.processRtmDecision(room, actor.id, ceiling >= amount, amount);
      }, 1400 + Math.floor(Math.random() * 1500));
      room.timers.botTimers.set(`rtm_${actor.id}`, timer);
    }
    this.emit(room);
  }

  private processRtmDecision(room: RoomRecord, teamId: string, accept: boolean, offer?: number): ActionAck {
    const lot = room.currentLot!;
    const holder = room.teams.find(t => t.id === lot.rtmEligibleTeamIds?.[0])!;
    const leader = room.teams.find(t => t.id === lot.leadingTeamId)!;
    const raising = lot.rtmStage === 'raise';
    if (teamId !== (raising ? leader.id : holder.id)) {
      return { ok: false, error: 'Waiting for the other franchise.' };
    }
    const player = room.playersById[lot.playerId];
    const eligible = (team: PublicTeamState, price: number) => evaluateBidEligibility(
      team, { ...lot, status: 'active', leadingTeamId: null }, player, room.settings, room.lowestBasePriceLakhs, price,
    );

    if (!raising && !accept) {
      lot.rtmDeclinedTeamIds = [holder.id];
      this.finalizeSoldLot(room, leader);
      return { ok: true };
    }
    if (raising && accept) {
      if (!offer || !Number.isSafeInteger(offer) || offer < getNextBidAmount(lot)) {
        return { ok: false, error: 'Enter a valid higher final offer in lakhs.' };
      }
      const check = eligible(leader, offer);
      if (!check.allowed) return { ok: false, error: check.reason };
      lot.currentBidLakhs = offer;
      lot.bidCount++;
      lot.bidHistory.push({ teamId: leader.id, amountLakhs: offer, at: Date.now() });
      if (eligible(holder, offer).allowed) {
        this.openRtmStage(room, 'match');
      } else {
        this.finalizeSoldLot(room, leader);
      }
      return { ok: true };
    }
    if (lot.rtmStage === 'intent' && eligible(leader, getNextBidAmount(lot)).allowed) {
      this.openRtmStage(room, 'raise');
      return { ok: true };
    }
    // The holder committed to the original price if the leader kept it.
    if (holder.rtmRemaining > 0 && eligible(holder, lot.currentBidLakhs).allowed) {
      holder.rtmRemaining--;
      lot.rtmUsedByTeamId = holder.id;
      this.finalizeSoldLot(room, holder);
    } else {
      this.finalizeSoldLot(room, leader);
    }
    return { ok: true };
  }

  togglePause(code: string, hostId: string, requestId: string): ActionAck {
    const room = this.store.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    const host = room.participants.get(hostId);
    if (!host?.isHost) return { ok: false, error: 'Only the host can pause or resume.' };
    if (!this.checkAndRecordRequestId(host, requestId)) return { ok: true };

    if (room.phase !== 'bidding' && room.phase !== 'accelerated_bidding') {
      return { ok: false, error: 'Can only pause during active bidding.' };
    }

    const lot = room.currentLot;
    if (!lot) return { ok: false, error: 'No active lot.' };

    if (!room.paused) {
      room.paused = true;
      room.pauseReason = `Paused by ${host.nickname}`;
      this.clearBotTimers(room);
      if (room.timers.voiceLead) {
        clearTimeout(room.timers.voiceLead);
        room.timers.voiceLead = undefined;
      }
      if (room.timers.lotEnd) {
        clearTimeout(room.timers.lotEnd);
        room.timers.lotEnd = undefined;
      }
      lot.remainingPauseMs = Math.max(1000, lot.timerEndsAt - Date.now());
      this.pushActivity(room, { type: 'pause', message: `Auction paused by ${host.nickname}.` });
    } else {
      room.paused = false;
      room.pauseReason = undefined;
      const remaining = lot.remainingPauseMs ?? room.settings.bidTimerSeconds * 1000;
      lot.status = 'active';
      lot.remainingPauseMs = null;
      lot.timerEndsAt = Date.now() + remaining;
      this.scheduleLotEndTimer(room, lot.lotId, remaining);
      this.scheduleBotBids(room, lot.lotId);
      this.pushActivity(room, { type: 'resume', message: `Auction resumed by ${host.nickname}.` });
    }

    this.emit(room);
    return { ok: true };
  }

  private enterUnsoldSelect(room: RoomRecord): void {
    this.clearBotTimers(room);
    room.currentLot = null;
    room.phase = 'unsold_select';
    room.unsoldSelectEndsAt = Date.now() + UNSOLD_PICK_SECONDS * 1000;
    room.unsoldRequestsByTeam.clear();

    this.pushActivity(room, {
      type: 'round',
      message: `Main round complete! Teams have ${UNSOLD_PICK_SECONDS}s to request unsold players for the accelerated round.`,
    });

    if (room.timers.unsoldSelect) clearTimeout(room.timers.unsoldSelect);
    room.timers.unsoldSelect = setTimeout(() => {
      const r = this.store.get(room.code);
      if (!r || r.phase !== 'unsold_select') return;
      this.startAcceleratedRound(r);
    }, UNSOLD_PICK_SECONDS * 1000);

    this.emit(room);
  }

  selectUnsoldPlayers(
    code: string,
    participantId: string,
    playerIds: string[],
    requestId: string,
  ): ActionAck {
    const room = this.store.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.phase !== 'unsold_select') return { ok: false, error: 'Unsold selection is not open.' };
    const participant = room.participants.get(participantId);
    if (!participant?.teamId) return { ok: false, error: 'You do not control a team.' };
    if (!this.checkAndRecordRequestId(participant, requestId)) return { ok: true };

    const validSet = new Set(room.unsoldPlayerIds);
    const filtered = new Set(playerIds.filter((id) => validSet.has(id)));
    room.unsoldRequestsByTeam.set(participant.teamId, filtered);

    this.emit(room);
    return { ok: true };
  }

  startAcceleratedRoundNow(code: string, hostId: string, requestId: string): ActionAck {
    const room = this.store.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    const host = room.participants.get(hostId);
    if (!host?.isHost) return { ok: false, error: 'Only the host can start the accelerated round.' };
    if (!this.checkAndRecordRequestId(host, requestId)) return { ok: true };
    if (room.phase !== 'unsold_select') return { ok: false, error: 'Not in unsold selection phase.' };

    this.startAcceleratedRound(room);
    return { ok: true };
  }

  private startAcceleratedRound(room: RoomRecord): void {
    if (room.timers.unsoldSelect) {
      clearTimeout(room.timers.unsoldSelect);
      room.timers.unsoldSelect = undefined;
    }

    const requested = new Set<string>();
    for (const set of room.unsoldRequestsByTeam.values()) {
      for (const id of set) requested.add(id);
    }

    if (requested.size === 0) {
      room.acceleratedRoundDone = true;
      this.enterLineupFinalize(room);
      return;
    }

    room.acceleratedQueue = [...requested];
    room.acceleratedIndex = 0;
    this.pushActivity(room, {
      type: 'round',
      message: `Accelerated round starting with ${room.acceleratedQueue.length} requested unsold players!`,
    });
    this.startNextLot(room, 'accelerated');
  }

  endAuctionEarly(code: string, hostId: string, requestId: string): ActionAck {
    const room = this.store.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    const host = room.participants.get(hostId);
    if (!host?.isHost) return { ok: false, error: 'Only the host can end the auction.' };
    if (!this.checkAndRecordRequestId(host, requestId)) return { ok: true };

    if (room.phase === 'lobby' || room.phase === 'results') {
      return { ok: false, error: 'Auction is not running.' };
    }

    this.pushActivity(room, {
      type: 'system',
      message: `${host.nickname} ended the auction early. Moving to lineup finalisation.`,
    });
    this.enterLineupFinalize(room);
    return { ok: true };
  }

  private enterLineupFinalize(room: RoomRecord): void {
    this.clearBotTimers(room);
    if (room.timers.voiceLead) clearTimeout(room.timers.voiceLead);
    if (room.timers.lotEnd) clearTimeout(room.timers.lotEnd);
    if (room.timers.lotResult) clearTimeout(room.timers.lotResult);
    if (room.timers.unsoldSelect) clearTimeout(room.timers.unsoldSelect);

    room.currentLot = null;
    room.paused = false;
    room.phase = 'lineup_finalize';
    room.finalizeEndsAt = Date.now() + LINEUP_FINALIZE_SECONDS * 1000;

    // Auto-pick best XI for bots immediately
    for (const team of room.teams) {
      if (team.isBot && team.active) {
        const picked = autoPickBestXI(
          team.squad.map((s) => s.playerId),
          room.playersById,
          room.settings.maxOverseasXI,
          room.lineupsByTeamId.get(team.id)?.version ?? 1,
        );
        room.lineupsByTeamId.set(team.id, picked);
        team.lineupReady = true;
      } else {
        team.lineupReady = false;
      }
    }

    this.pushActivity(room, {
      type: 'round',
      message: `Auction complete! You have 2 minutes to finalise your Playing XI.`,
    });

    if (room.timers.finalize) clearTimeout(room.timers.finalize);
    room.timers.finalize = setTimeout(() => {
      const r = this.store.get(room.code);
      if (!r || r.phase !== 'lineup_finalize') return;
      this.finalizeResults(r);
    }, LINEUP_FINALIZE_SECONDS * 1000);

    this.emit(room);
  }

  updateLineup(
    code: string,
    participantId: string,
    nextLineup: LineupState,
    requestId: string,
  ): ActionAck<{ lineup: LineupState }> {
    const room = this.store.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    const participant = room.participants.get(participantId);
    if (!participant?.teamId) return { ok: false, error: 'You do not control a team.' };
    if (!this.checkAndRecordRequestId(participant, requestId)) {
      const existing = room.lineupsByTeamId.get(participant.teamId);
      return { ok: true, data: existing ? { lineup: existing } : undefined };
    }

    const team = room.teams.find((t) => t.id === participant.teamId);
    if (!team) return { ok: false, error: 'Team not found.' };

    const current = room.lineupsByTeamId.get(team.id) ?? createEmptyLineup(1);
    if (nextLineup.version < current.version) {
      return {
        ok: false,
        error: 'A newer lineup version exists.',
        code: 'LINEUP_CONFLICT',
        data: { lineup: current },
      };
    }

    const ownedIds = new Set(team.squad.map((s) => s.playerId));
    const check = validateLineup(nextLineup, ownedIds, room.playersById, room.settings.maxOverseasXI);
    if (!check.valid) {
      return { ok: false, error: check.error, code: 'INVALID_LINEUP', data: { lineup: current } };
    }

    const saved: LineupState = {
      ...nextLineup,
      version: Math.max(current.version + 1, nextLineup.version),
    };
    room.lineupsByTeamId.set(team.id, saved);
    this.emit(room);
    return { ok: true, data: { lineup: saved } };
  }

  markLineupReady(
    code: string,
    participantId: string,
    ready: boolean,
    requestId: string,
  ): ActionAck {
    const room = this.store.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.phase !== 'lineup_finalize') return { ok: false, error: 'Not in lineup finalisation phase.' };
    const participant = room.participants.get(participantId);
    if (!participant?.teamId) return { ok: false, error: 'You do not control a team.' };
    if (!this.checkAndRecordRequestId(participant, requestId)) return { ok: true };

    const team = room.teams.find((t) => t.id === participant.teamId);
    if (team) {
      team.lineupReady = ready;
      participant.readyForResults = ready;
    }

    const allReady = room.teams.filter((t) => t.active).every((t) => t.lineupReady);
    if (allReady) {
      this.finalizeResults(room);
      return { ok: true };
    }

    this.emit(room);
    return { ok: true };
  }

  private finalizeResults(room: RoomRecord): void {
    if (room.timers.finalize) {
      clearTimeout(room.timers.finalize);
      room.timers.finalize = undefined;
    }

    // Auto-pick any incomplete XIs
    const lineupsObj: Record<string, LineupState> = {};
    for (const team of room.teams) {
      if (!team.active) continue;
      let lineup = room.lineupsByTeamId.get(team.id) ?? createEmptyLineup(1);
      const xiFilled = lineup.playingXI.filter(Boolean).length;
      if (xiFilled < 11 && team.squad.length > 0) {
        const { captainId, wicketkeeperId } = lineup;
        lineup = autoPickBestXI(
          team.squad.map((s) => s.playerId),
          room.playersById,
          room.settings.maxOverseasXI,
          lineup.version,
        );
        if (captainId && lineup.playingXI.includes(captainId)) lineup.captainId = captainId;
        if (wicketkeeperId && lineup.playingXI.includes(wicketkeeperId)
          && room.playersById[wicketkeeperId]?.role === 'wicketkeeper') {
          lineup.wicketkeeperId = wicketkeeperId;
        }
        room.lineupsByTeamId.set(team.id, lineup);
      }
      lineupsObj[team.id] = lineup;
    }

    room.results = buildResultsSummary(room.teams, lineupsObj, room.playersById, room.settings);
    room.phase = 'results';
    room.finalizeEndsAt = null;

    this.pushActivity(room, {
      type: 'round',
      message: 'Results are in! Check the final rankings.',
    });
    this.emit(room);
  }

  restartAuction(code: string, hostId: string, requestId: string): ActionAck {
    const room = this.store.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    const host = room.participants.get(hostId);
    if (!host?.isHost) return { ok: false, error: 'Only the host can start a new auction.' };
    if (!this.checkAndRecordRequestId(host, requestId)) return { ok: true };

    this.clearBotTimers(room);
    if (room.timers.voiceLead) clearTimeout(room.timers.voiceLead);
    if (room.timers.lotEnd) clearTimeout(room.timers.lotEnd);
    if (room.timers.lotResult) clearTimeout(room.timers.lotResult);
    if (room.timers.unsoldSelect) clearTimeout(room.timers.unsoldSelect);
    if (room.timers.finalize) clearTimeout(room.timers.finalize);

    room.phase = 'lobby';
    room.paused = false;
    room.pauseReason = undefined;
    room.orderedQueue = [];
    room.queueIndex = 0;
    room.acceleratedQueue = [];
    room.acceleratedIndex = 0;
    room.acceleratedRoundDone = false;
    room.completedLots = 0;
    room.lotCounter = 0;
    room.currentLot = null;
    room.unsoldPlayerIds = [];
    room.unsoldRequestsByTeam.clear();
    room.unsoldSelectEndsAt = null;
    room.finalizeEndsAt = null;
    room.results = null;
    room.botMaxPrices.clear();

    for (const team of room.teams) {
      team.purseRemainingLakhs = room.settings.purseCr * 100;
      team.squad = [];
      team.overseasCount = 0;
      team.rtmRemaining = room.settings.rtmCardsPerTeam;
      team.retainedPlayerIds = [];
      team.lineupReady = false;
      if (team.isBot) {
        team.isBot = false;
        team.active = false;
        team.ownerNickname = null;
      }
      room.lineupsByTeamId.set(team.id, createEmptyLineup(1));
    }

    for (const p of room.participants.values()) {
      p.readyForResults = false;
    }

    this.pushActivity(room, {
      type: 'system',
      message: `${host.nickname} reset the room for a new auction.`,
    });
    this.emit(room);
    return { ok: true };
  }

  addChatMessage(
    code: string,
    participantId: string,
    text: string,
    isReaction: boolean | undefined,
    requestId: string,
  ): ActionAck {
    const room = this.store.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    const participant = room.participants.get(participantId);
    if (!participant) return { ok: false, error: 'Participant not found.' };
    if (!this.checkAndRecordRequestId(participant, requestId)) return { ok: true };

    const team = participant.teamId ? room.teams.find((t) => t.id === participant.teamId) : undefined;
    const msg: ChatMessage = {
      id: this.generateId('msg'),
      senderId: participant.id,
      senderName: participant.nickname,
      teamShortCode: team?.shortCode,
      teamColor: team?.primaryColor,
      text: text.trim(),
      isReaction,
      timestamp: Date.now(),
    };
    room.chat.push(msg);
    if (room.chat.length > MAX_CHAT) {
      room.chat.splice(0, room.chat.length - MAX_CHAT);
    }
    this.emit(room);
    return { ok: true };
  }

  toggleWatchPlayer(
    code: string,
    participantId: string,
    playerId: string,
    requestId: string,
  ): ActionAck<{ watchList: string[] }> {
    const room = this.store.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    const participant = room.participants.get(participantId);
    if (!participant) return { ok: false, error: 'Participant not found.' };
    if (!this.checkAndRecordRequestId(participant, requestId)) {
      return { ok: true, data: { watchList: [...participant.watchList] } };
    }

    if (participant.watchList.has(playerId)) {
      participant.watchList.delete(playerId);
    } else if (room.playersById[playerId]) {
      participant.watchList.add(playerId);
    }
    this.emit(room);
    return { ok: true, data: { watchList: [...participant.watchList] } };
  }

  buildSnapshotForParticipant(code: string, participantId: string): RoomSnapshotPayload | null {
    const room = this.store.get(code);
    if (!room) return null;
    const participant = room.participants.get(participantId);
    if (!participant) return null;

    const showPublicLineups = room.phase === 'results';

    const unsoldRequestsObj: Record<string, string[]> = {};
    for (const [tid, set] of room.unsoldRequestsByTeam.entries()) {
      unsoldRequestsObj[tid] = [...set];
    }

    const upcomingPlayerIds =
      (room.phase === 'accelerated_bidding' || room.currentLot?.round === 'accelerated')
        ? room.acceleratedQueue.slice(room.acceleratedIndex, room.acceleratedIndex + 25)
        : room.orderedQueue.slice(room.queueIndex, room.queueIndex + 30);

    const totalLots =
      room.phase === 'accelerated_bidding'
        ? room.orderedQueue.length + room.acceleratedQueue.length
        : room.orderedQueue.length;

    const publicRoom: PublicRoomState = {
      code: room.code,
      phase: room.phase,
      settings: room.settings,
      version: room.version,
      serverNow: Date.now(),
      paused: room.paused,
      pauseReason: room.pauseReason,
      participants: [...room.participants.values()].map((p) => ({
        id: p.id,
        nickname: p.nickname,
        teamId: p.teamId,
        isHost: p.isHost,
        connected: p.connected,
        lastSeen: p.lastSeen,
        readyForResults: p.readyForResults,
      })),
      teams: room.teams.map((t) => ({
        ...t,
        publicLineup: showPublicLineups ? room.lineupsByTeamId.get(t.id) : undefined,
      })),
      playersById: room.playersById,
      currentLot: room.currentLot ? { ...room.currentLot } : null,
      totalLots,
      completedLots: room.completedLots,
      upcomingPlayerIds,
      unsoldPlayerIds: room.unsoldPlayerIds,
      unsoldRequestsByTeam: unsoldRequestsObj,
      unsoldSelectEndsAt: room.unsoldSelectEndsAt,
      finalizeEndsAt: room.finalizeEndsAt,
      lowestBasePriceLakhs: room.lowestBasePriceLakhs,
      acceleratedRoundDone: room.acceleratedRoundDone,
      usingCustomPlayers: room.usingCustomPlayers,
      customPlayerCount: room.allPlayers.length,
      activity: room.activity.slice(-40),
      chat: room.chat.slice(-50),
      results: room.results,
    };

    return {
      room: publicRoom,
      me: {
        participantId: participant.id,
        teamId: participant.teamId,
        lineup: participant.teamId ? room.lineupsByTeamId.get(participant.teamId) ?? createEmptyLineup(1) : null,
        watchList: [...participant.watchList],
      },
    };
  }
}
