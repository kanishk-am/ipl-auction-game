import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { ActionAck, LineupState, Player, RoomSettings, RoomSnapshotPayload, RtmStage } from '../../shared/types.js';

const SESSION_KEY = 'kaa_active_session';

export interface SavedSession {
  code: string;
  token: string;
  nickname: string;
  leftAuction?: boolean;
}

export function loadSavedSession(): SavedSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSession>;
    if (parsed.code && parsed.token) {
      return {
        code: String(parsed.code),
        token: String(parsed.token),
        leftAuction: parsed.leftAuction === true,
        nickname: String(parsed.nickname ?? ''),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSession(session: SavedSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

function makeRequestId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function useAuctionSocket() {
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [snapshot, setSnapshot] = useState<RoomSnapshotPayload | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [toast, setToast] = useState<{ text: string; tone: 'error' | 'info' | 'success' } | null>(null);
  const [savedSession, setSavedSession] = useState<SavedSession | null>(() => loadSavedSession());
  const versionRef = useRef(0);

  const showToast = useCallback((text: string, tone: 'error' | 'info' | 'success' = 'info') => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const applySnapshot = useCallback((next: RoomSnapshotPayload) => {
    if (next.room.version < versionRef.current && versionRef.current > 0) {
      // Ignore stale state versions (allow reset if room code changed)
      return;
    }
    versionRef.current = next.room.version;
    setClockOffsetMs(next.room.serverNow - Date.now());
    setSnapshot(next);
  }, []);

  useEffect(() => {
    const socket = io(import.meta.env.VITE_SERVER_URL || window.location.origin, {
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 3000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      setReconnecting(false);

      const active = loadSavedSession();
      if (active && !active.leftAuction) {
        socket.emit('room:reconnect', { code: active.code, token: active.token }, (res: ActionAck<{ snapshot?: RoomSnapshotPayload }>) => {
          if (res?.ok && res.data?.snapshot) {
            versionRef.current = 0;
            applySnapshot(res.data.snapshot);
          } else if (res && !res.ok && (res.code === 'ROOM_NOT_FOUND' || res.code === 'KICKED' || res.code === 'SESSION_NOT_FOUND')) {
            // Only clear saved session if server explicitly rejected it
            saveSession(null);
            setSavedSession(null);
          }
        });
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
      if (loadSavedSession() && !loadSavedSession()?.leftAuction) {
        setReconnecting(true);
      }
    });

    socket.on('room:state', (payload: RoomSnapshotPayload) => {
      applySnapshot(payload);
    });

    socket.on('room:kicked', (payload: { message?: string }) => {
      saveSession(null);
      setSavedSession(null);
      setSnapshot(null);
      versionRef.current = 0;
      showToast(payload?.message ?? 'You were removed from the room.', 'error');
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [applySnapshot, showToast]);

  const emitWithAck = useCallback(
    <T = undefined>(event: string, payload: Record<string, unknown>): Promise<ActionAck<T>> => {
      return new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          resolve({ ok: false, error: 'Not connected to server. Reconnecting…' });
          return;
        }
        socket.emit(event, { ...payload, requestId: makeRequestId() }, (res: ActionAck<T>) => {
          resolve(res ?? { ok: false, error: 'No response from server.' });
        });
      });
    },
    [],
  );

  const createRoom = useCallback(
    async (nickname: string, settings: RoomSettings) => {
      const res = await emitWithAck<{ code: string; token: string; participantId: string; snapshot: RoomSnapshotPayload }>(
        'room:create',
        { nickname, settings },
      );
      if (res.ok && res.data) {
        const session = { code: res.data.code, token: res.data.token, nickname };
        saveSession(session);
        setSavedSession(session);
        versionRef.current = 0;
        applySnapshot(res.data.snapshot);
      } else {
        showToast(res.error ?? 'Could not create room.', 'error');
      }
      return res;
    },
    [emitWithAck, applySnapshot, showToast],
  );

  const joinRoom = useCallback(
    async (code: string, nickname: string, match?: string) => {
      const existing = loadSavedSession();
      const token = existing && existing.code.toUpperCase() === code.toUpperCase() ? existing.token : undefined;
      const res = await emitWithAck<{ code: string; token: string; participantId: string; snapshot: RoomSnapshotPayload }>(
        'room:join',
        { code: code.toUpperCase(), nickname, token, match },
      );
      if (res.ok && res.data) {
        const session = { code: res.data.code, token: res.data.token, nickname };
        saveSession(session);
        setSavedSession(session);
        versionRef.current = 0;
        applySnapshot(res.data.snapshot);
      } else {
        showToast(res.error ?? 'Could not join room.', 'error');
      }
      return res;
    },
    [emitWithAck, applySnapshot, showToast],
  );

  const rejoinSavedRoom = useCallback(async () => {
    const active = loadSavedSession();
    if (!active) return { ok: false, error: 'No saved room.' };
    const res = await emitWithAck<{ snapshot?: RoomSnapshotPayload }>('room:reconnect', {
      code: active.code,
      token: active.token,
    });
    if (res.ok && res.data?.snapshot) {
      const session = { ...active, leftAuction: false };
      saveSession(session);
      setSavedSession(session);
      versionRef.current = 0;
      applySnapshot(res.data.snapshot);
    } else {
      if (['ROOM_NOT_FOUND', 'SESSION_NOT_FOUND', 'KICKED'].includes(res.code ?? '')) {
        saveSession(null);
        setSavedSession(null);
      }
      showToast(res.error ?? 'Could not rejoin room.', 'error');
    }
    return res;
  }, [emitWithAck, applySnapshot, showToast]);

  const leaveAuction = () => {
    const active = loadSavedSession();
    if (!active) return;
    const session = { ...active, leftAuction: true };
    saveSession(session);
    setSavedSession(session);
    socketRef.current?.disconnect();
    setSnapshot(null);
    versionRef.current = 0;
    setReconnecting(false);
    socketRef.current?.connect();
  };

  const updateRoomSettings = async (nickname: string, settings: RoomSettings) => {
    const res = await emitWithAck('lobby:updateSettings', { nickname, settings });
    const active = loadSavedSession();
    if (res.ok && active) {
      const session = { ...active, nickname };
      saveSession(session);
      setSavedSession(session);
    }
    return res;
  };

  const leaveRoomLocal = useCallback(() => {
    socketRef.current?.emit('room:leave');
    saveSession(null);
    setSavedSession(null);
    setSnapshot(null);
    versionRef.current = 0;
  }, []);

  const selectTeam = useCallback(
    async (teamId: string) => {
      const res = await emitWithAck('lobby:selectTeam', { teamId });
      if (!res.ok) showToast(res.error ?? 'Could not pick team.', 'error');
      return res;
    },
    [emitWithAck, showToast],
  );

  const kickParticipant = useCallback(
    async (participantId: string) => {
      const res = await emitWithAck('lobby:kick', { participantId });
      if (!res.ok) showToast(res.error ?? 'Could not remove player.', 'error');
      return res;
    },
    [emitWithAck, showToast],
  );

  const importPlayers = useCallback(
    async (players: Player[]) => {
      const res = await emitWithAck<{ count: number }>('lobby:importPlayers', { players });
      if (res.ok) {
        showToast(`Imported ${res.data?.count ?? players.length} custom players for this room.`, 'success');
      } else {
        showToast(res.error ?? 'Import failed.', 'error');
      }
      return res;
    },
    [emitWithAck, showToast],
  );

  const startAuction = useCallback(async () => {
    const res = await emitWithAck('auction:start', {});
    if (!res.ok) showToast(res.error ?? 'Could not start auction.', 'error');
    return res;
  }, [emitWithAck, showToast]);

  const placeBid = useCallback(
    async (lotId: string, expectedAmountLakhs: number, bidAmountLakhs?: number) => {
      const res = await emitWithAck('auction:bid', { lotId, expectedAmountLakhs, bidAmountLakhs });
      if (!res.ok) showToast(res.error ?? 'Bid rejected.', 'error');
      return res;
    },
    [emitWithAck, showToast],
  );

  const passLot = useCallback(
    async (lotId: string) => {
      const res = await emitWithAck('auction:pass', { lotId });
      if (!res.ok) showToast(res.error ?? 'Could not pass.', 'error');
      return res;
    },
    [emitWithAck, showToast],
  );

  const voteSkip = useCallback(
    async (lotId: string, scope: 'player' | 'set') => {
      const res = await emitWithAck('auction:skipVote', { lotId, scope });
      if (!res.ok) showToast(res.error ?? 'Could not vote.', 'error');
      return res;
    },
    [emitWithAck, showToast],
  );

  const togglePause = useCallback(async () => {
    const res = await emitWithAck('auction:togglePause', {});
    if (!res.ok) showToast(res.error ?? 'Could not pause.', 'error');
    return res;
  }, [emitWithAck, showToast]);

  const endAuctionEarly = useCallback(async () => {
    const res = await emitWithAck('auction:endEarly', {});
    if (!res.ok) showToast(res.error ?? 'Could not end auction.', 'error');
    return res;
  }, [emitWithAck, showToast]);

  const selectUnsold = useCallback(
    async (playerIds: string[]) => {
      const res = await emitWithAck('auction:selectUnsold', { playerIds });
      if (!res.ok) showToast(res.error ?? 'Could not save selection.', 'error');
      return res;
    },
    [emitWithAck, showToast],
  );

  const startAccelerated = useCallback(async () => {
    const res = await emitWithAck('auction:startAccelerated', {});
    if (!res.ok) showToast(res.error ?? 'Could not start accelerated round.', 'error');
    return res;
  }, [emitWithAck, showToast]);

  const updateLineup = useCallback(
    async (lineup: LineupState) => {
      const res = await emitWithAck<{ lineup: LineupState }>('lineup:update', { lineup });
      if (!res.ok) showToast(res.error ?? 'Could not save lineup.', 'error');
      return res;
    },
    [emitWithAck, showToast],
  );

  const markLineupReady = useCallback(
    async (ready: boolean) => {
      const res = await emitWithAck('lineup:ready', { ready });
      if (!res.ok) showToast(res.error ?? 'Could not update ready status.', 'error');
      return res;
    },
    [emitWithAck, showToast],
  );

  const restartAuction = useCallback(async () => {
    const res = await emitWithAck('results:restart', {});
    if (!res.ok) showToast(res.error ?? 'Could not restart auction.', 'error');
    return res;
  }, [emitWithAck, showToast]);

  const sendChat = useCallback(
    async (text: string, isReaction = false) => {
      const res = await emitWithAck('chat:send', { text, isReaction });
      if (!res.ok) showToast(res.error ?? 'Could not send message.', 'error');
      return res;
    },
    [emitWithAck, showToast],
  );

  const toggleWatch = useCallback(
    async (playerId: string) => {
      const res = await emitWithAck('watch:toggle', { playerId });
      if (!res.ok) showToast(res.error ?? 'Could not update watch list.', 'error');
      return res;
    },
    [emitWithAck, showToast],
  );

  const toggleRetention = useCallback(
    async (playerId: string) => {
      const res = await emitWithAck('lobby:toggleRetention', { playerId });
      if (!res.ok) showToast(res.error ?? 'Could not update retention.', 'error');
      return res;
    },
    [emitWithAck, showToast],
  );

  const respondRtm = useCallback(
    async (lotId: string, useRtm: boolean, stage: RtmStage, offer?: number) => {
      const res = await emitWithAck('auction:rtm', { lotId, useRtm, stage, offer });
      if (!res.ok) showToast(res.error ?? 'RTM action failed.', 'error');
      return res;
    },
    [emitWithAck, showToast],
  );

  return {
    connected,
    reconnecting,
    snapshot,
    clockOffsetMs,
    toast,
    dismissToast: () => setToast(null),
    showToast,
    savedSession,
    createRoom,
    joinRoom,
    rejoinSavedRoom,
    leaveRoomLocal,
    leaveAuction,
    updateRoomSettings,
    selectTeam,
    kickParticipant,
    importPlayers,
    startAuction,
    placeBid,
    passLot,
    voteSkip,
    togglePause,
    endAuctionEarly,
    selectUnsold,
    startAccelerated,
    updateLineup,
    markLineupReady,
    restartAuction,
    sendChat,
    toggleWatch,
    toggleRetention,
    respondRtm,
  };
}
