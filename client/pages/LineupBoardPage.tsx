import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Crown,
  Plane,
  RotateCcw,
  Shield,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BENCH_SIZE, PLAYING_XI_SIZE, ROLE_LABELS } from '../../shared/constants.js';
import {
  autoPickBestXI,
  computeLineupAnalysis,
  countOverseasInIds,
  createEmptyLineup,
  formatMoney,
  validateLineup,
} from '../../shared/rules.js';
import type { LineupState, Player, PrivateUserState, PublicRoomState } from '../../shared/types.js';
import { PlayerAvatar } from '../components/PlayerAvatar.js';

interface LineupBoardPageProps {
  room: PublicRoomState;
  me: PrivateUserState;
  clockOffsetMs: number;
  isFinalizePhase: boolean;
  onBack?: () => void;
  onSaveLineup: (lineup: LineupState) => void;
  onToggleReady?: (ready: boolean) => void;
}

type SlotKey = string; // "xi:0".."xi:10" | "bench:0".."bench:4" | "backup:<playerId>"

function parseSlotKey(key: SlotKey): { zone: 'xi' | 'bench' | 'backup'; index?: number; playerId?: string } {
  if (key.startsWith('xi:')) return { zone: 'xi', index: Number(key.slice(3)) };
  if (key.startsWith('bench:')) return { zone: 'bench', index: Number(key.slice(6)) };
  return { zone: 'backup', playerId: key.slice(7) };
}

function getPlayerAtSlot(lineup: LineupState, key: SlotKey): string | null {
  const s = parseSlotKey(key);
  if (s.zone === 'xi') return lineup.playingXI[s.index!] ?? null;
  if (s.zone === 'bench') return lineup.bench[s.index!] ?? null;
  return s.playerId ?? null;
}

function moveOrSwap(
  prev: LineupState,
  fromKey: SlotKey,
  toKey: SlotKey,
): LineupState {
  if (fromKey === toKey) return prev;
  const from = parseSlotKey(fromKey);
  const to = parseSlotKey(toKey);
  const fromPlayer = getPlayerAtSlot(prev, fromKey);
  if (!fromPlayer) return prev;

  const next: LineupState = {
    playingXI: [...prev.playingXI],
    bench: [...prev.bench],
    backups: [...prev.backups],
    captainId: prev.captainId,
    wicketkeeperId: prev.wicketkeeperId,
    version: prev.version + 1,
  };

  if (to.zone === 'backup') {
    // Move dragged player to backups
    if (from.zone === 'xi') next.playingXI[from.index!] = null;
    else if (from.zone === 'bench') next.bench[from.index!] = null;
    else return next;
    if (!next.backups.includes(fromPlayer)) next.backups.push(fromPlayer);
    return next;
  }

  const targetExisting = to.zone === 'xi' ? next.playingXI[to.index!] : next.bench[to.index!];

  // Put fromPlayer into destination
  if (to.zone === 'xi') next.playingXI[to.index!] = fromPlayer;
  else next.bench[to.index!] = fromPlayer;

  // Handle source slot (swap if target had someone)
  if (from.zone === 'xi') {
    next.playingXI[from.index!] = targetExisting;
  } else if (from.zone === 'bench') {
    next.bench[from.index!] = targetExisting;
  } else {
    // from backup
    next.backups = next.backups.filter((id) => id !== fromPlayer);
    if (targetExisting && !next.backups.includes(targetExisting)) {
      next.backups.push(targetExisting);
    }
  }

  return next;
}

function DraggablePlayerCard({
  slotKey,
  player,
  isSelected,
  isCaptain,
  isWk,
  onTap,
  onToggleCaptain,
  onToggleWk,
  compact = false,
}: {
  slotKey: SlotKey;
  player: Player;
  isSelected: boolean;
  isCaptain?: boolean;
  isWk?: boolean;
  onTap: () => void;
  onToggleCaptain?: () => void;
  onToggleWk?: () => void;
  compact?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: slotKey,
    data: { playerId: player.id },
  });

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onTap}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTap();
        }
      }}
      className={`flex min-h-[54px] touch-manipulation items-center gap-2 rounded-xl border px-2.5 py-2 transition select-none ${
        isSelected
          ? 'border-lime-400 bg-lime-950/40 ring-2 ring-lime-400/50'
          : player.origin === 'overseas'
            ? 'border-amber-400/50 bg-[#102036] hover:border-amber-300'
            : 'border-slate-700/80 bg-[#0d1d33] hover:border-slate-500'
      }`}
    >
      <PlayerAvatar player={player} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-xs font-bold text-white sm:text-sm">{player.name}</span>
          {player.origin === 'overseas' && (
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-amber-400/20 px-1 text-[9px] font-bold text-amber-300">
              <Plane className="h-2.5 w-2.5" />
              OS
            </span>
          )}
        </div>
        <div className="text-[10px] text-slate-400">
          {player.playerType ?? ROLE_LABELS[player.role]} · OVR <strong className="text-slate-200">{player.overallRating}</strong>
        </div>
      </div>

      {!compact && (onToggleCaptain || onToggleWk) && (
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
          {onToggleCaptain && (
            <button
              type="button"
              onClick={onToggleCaptain}
              aria-pressed={isCaptain}
              title="Mark as Captain"
              aria-label={`Toggle captain for ${player.name}`}
              className={`flex h-7 w-7 items-center justify-center rounded-lg border text-[10px] font-black ${
                isCaptain
                  ? 'border-amber-400 bg-amber-400 text-slate-950'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              <Crown className="h-3.5 w-3.5" />
            </button>
          )}
          {onToggleWk && (
            <button
              type="button"
              onClick={onToggleWk}
              aria-pressed={isWk}
              title="Mark as Wicketkeeper"
              aria-label={`Toggle wicketkeeper for ${player.name}`}
              className={`flex h-7 w-7 items-center justify-center rounded-lg border text-[10px] font-black ${
                isWk
                  ? 'border-sky-400 bg-sky-400 text-slate-950'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              WK
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function DroppableSlot({
  slotKey,
  label,
  player,
  isSelected,
  isHighlightTarget,
  isCaptain,
  isWk,
  onSlotTap,
  onToggleCaptain,
  onToggleWk,
}: {
  slotKey: SlotKey;
  label: string;
  player: Player | null;
  isSelected: boolean;
  isHighlightTarget: boolean;
  isCaptain?: boolean;
  isWk?: boolean;
  onSlotTap: () => void;
  onToggleCaptain?: () => void;
  onToggleWk?: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: slotKey });

  return (
    <div
      ref={setNodeRef}
      onClick={!player ? onSlotTap : undefined}
      className={`rounded-xl border border-dashed p-1 transition ${
        isOver
          ? 'border-lime-400 bg-lime-400/15'
          : isHighlightTarget && !player
            ? 'border-sky-400/70 bg-sky-950/30'
            : 'border-slate-700/70 bg-[#081424]/70'
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="w-6 shrink-0 text-center font-mono text-[11px] font-bold text-slate-500 tabular-nums">
          {label}
        </span>
        <div className="min-w-0 flex-1">
          {player ? (
            <DraggablePlayerCard
              slotKey={slotKey}
              player={player}
              isSelected={isSelected}
              isCaptain={isCaptain}
              isWk={isWk}
              onTap={onSlotTap}
              onToggleCaptain={onToggleCaptain}
              onToggleWk={onToggleWk}
            />
          ) : (
            <button
              type="button"
              onClick={onSlotTap}
              className="flex min-h-[48px] w-full items-center justify-center rounded-lg text-xs text-slate-500 hover:text-slate-300"
            >
              {isHighlightTarget ? 'Tap to place here' : 'Empty slot'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function LineupBoardPage({
  room,
  me,
  clockOffsetMs,
  isFinalizePhase,
  onBack,
  onSaveLineup,
  onToggleReady,
}: LineupBoardPageProps) {
  const myTeam = room.teams.find((t) => t.id === me.teamId) ?? null;
  const [lineup, setLineup] = useState<LineupState>(() => me.lineup ?? createEmptyLineup(1));
  const [history, setHistory] = useState<LineupState[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<SlotKey | null>(null);
  const [activeDragId, setActiveDragId] = useState<SlotKey | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);
  const saveTimerRef = useRef<number | null>(null);

  // Sync incoming server lineup if newer (e.g. newly bought player added to backups)
  useEffect(() => {
    if (!me.lineup) return;
    setLineup((prev) => {
      if (me.lineup!.version > prev.version) return me.lineup!;
      return prev;
    });
  }, [me.lineup]);

  useEffect(() => {
    if (!isFinalizePhase) return;
    const id = setInterval(() => setNowMs(Date.now() + clockOffsetMs), 250);
    return () => clearInterval(id);
  }, [isFinalizePhase, clockOffsetMs]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const scheduleSave = (next: LineupState) => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      onSaveLineup(next);
    }, 250);
  };

  const ownedIds = useMemo(() => new Set(myTeam?.squad.map((s) => s.playerId) ?? []), [myTeam]);

  const commitMove = (fromKey: SlotKey, toKey: SlotKey) => {
    const candidate = moveOrSwap(lineup, fromKey, toKey);
    if (!candidate.playingXI.includes(candidate.captainId)) candidate.captainId = null;
    if (!candidate.playingXI.includes(candidate.wicketkeeperId)) candidate.wicketkeeperId = null;
    const check = validateLineup(candidate, ownedIds, room.playersById, room.settings.maxOverseasXI);
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Move is not allowed.');
      return;
    }
    setErrorMsg(null);
    setHistory((h) => [...h.slice(-15), lineup]);
    setLineup(candidate);
    setSelectedSlot(null);
    scheduleSave(candidate);
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragId(null);
    const { active, over } = event;
    if (!over) return;
    commitMove(String(active.id), String(over.id));
  };

  const handleSlotTap = (slotKey: SlotKey) => {
    if (!selectedSlot) {
      if (getPlayerAtSlot(lineup, slotKey)) {
        setSelectedSlot(slotKey);
      }
      return;
    }
    if (selectedSlot === slotKey) {
      setSelectedSlot(null);
      return;
    }
    commitMove(selectedSlot, slotKey);
  };

  const handleAutoPick = () => {
    if (!myTeam) return;
    const picked = autoPickBestXI(
      myTeam.squad.map((s) => s.playerId),
      room.playersById,
      room.settings.maxOverseasXI,
      lineup.version,
    );
    setHistory((h) => [...h.slice(-15), lineup]);
    setErrorMsg(null);
    setLineup(picked);
    scheduleSave(picked);
  };

  const handleUndo = () => {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    const bumped = { ...prev, version: lineup.version + 1 };
    setErrorMsg(null);
    setLineup(bumped);
    scheduleSave(bumped);
  };

  const handleReset = () => {
    if (!myTeam) return;
    const reset: LineupState = {
      ...createEmptyLineup(lineup.version + 1),
      backups: myTeam.squad.map((s) => s.playerId),
    };
    setHistory((h) => [...h.slice(-15), lineup]);
    setErrorMsg(null);
    setLineup(reset);
    scheduleSave(reset);
  };

  const toggleCaptain = (playerId: string) => {
    const next = { ...lineup, captainId: lineup.captainId === playerId ? null : playerId, version: lineup.version + 1 };
    setLineup(next);
    scheduleSave(next);
  };

  const toggleWk = (playerId: string) => {
    const next = { ...lineup, wicketkeeperId: lineup.wicketkeeperId === playerId ? null : playerId, version: lineup.version + 1 };
    setLineup(next);
    scheduleSave(next);
  };

  const analysis = useMemo(
    () =>
      computeLineupAnalysis(
        lineup,
        myTeam?.squad ?? [],
        room.playersById,
        myTeam?.purseRemainingLakhs ?? 0,
      ),
    [lineup, myTeam, room.playersById],
  );

  const osXI = countOverseasInIds(lineup.playingXI, room.playersById);
  const osBadgeColor =
    osXI > room.settings.maxOverseasXI
      ? 'border-rose-400 bg-rose-950/70 text-rose-200'
      : osXI === room.settings.maxOverseasXI
        ? 'border-amber-400 bg-amber-950/60 text-amber-200'
        : 'border-slate-700 bg-[#091628] text-slate-200';

  const finalizeSecLeft = room.finalizeEndsAt
    ? Math.max(0, Math.ceil((room.finalizeEndsAt - nowMs) / 1000))
    : 0;

  const activePlayer = activeDragId
    ? (() => {
        const pid = getPlayerAtSlot(lineup, activeDragId);
        return pid ? room.playersById[pid] : null;
      })()
    : null;

  return (
    <div className="mx-auto w-full max-w-6xl px-3 pb-12 pt-4 sm:px-5">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0f1f36] px-4 py-3">
        <div className="flex items-center gap-3">
          {onBack && !isFinalizePhase && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-slate-700 px-3 text-xs font-bold text-slate-200 hover:border-lime-400"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Auction
            </button>
          )}
          <div>
            <h1 className="font-display text-2xl font-extrabold uppercase text-white sm:text-3xl">
              {isFinalizePhase ? 'Finalise Your Playing XI' : 'Lineup Board'}
            </h1>
            <p className="text-xs text-slate-400">
              Drag & drop or tap a player then tap a slot to swap.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isFinalizePhase && (
            <div className="rounded-xl border border-amber-400/50 bg-amber-950/50 px-3 py-2 font-mono text-sm font-bold text-amber-200 tabular-nums">
              Time left: {Math.floor(finalizeSecLeft / 60)}:{String(finalizeSecLeft % 60).padStart(2, '0')}
            </div>
          )}
          {isFinalizePhase && onToggleReady && (
            <button
              type="button"
              onClick={() => {
                if (saveTimerRef.current) {
                  window.clearTimeout(saveTimerRef.current);
                  saveTimerRef.current = null;
                  onSaveLineup(lineup);
                }
                onToggleReady(!myTeam?.lineupReady);
              }}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-sm font-extrabold transition ${
                myTeam?.lineupReady
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-lime-400 text-slate-950 hover:bg-lime-300'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {myTeam?.lineupReady ? 'Ready!' : "I'm Ready"}
            </button>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleAutoPick}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-lime-400 px-3.5 text-xs font-extrabold text-slate-950 hover:bg-lime-300"
          >
            <Sparkles className="h-4 w-4" />
            Auto Pick Best XI
          </button>
          <button
            type="button"
            disabled={!history.length}
            onClick={handleUndo}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0f1f36] px-3 text-xs font-bold text-slate-200 disabled:opacity-40"
          >
            <Undo2 className="h-4 w-4" />
            Undo
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0f1f36] px-3 text-xs font-bold text-slate-200 hover:border-rose-400/60"
          >
            <RotateCcw className="h-4 w-4" />
            Reset
          </button>
        </div>

        <div className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${osBadgeColor}`}>
          <Plane className="h-3.5 w-3.5" />
          Overseas {osXI} / {room.settings.maxOverseasXI}
        </div>
      </div>

      {errorMsg && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-950/60 px-4 py-2.5 text-sm font-medium text-rose-200" role="alert">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      <nav className="board-index" aria-label="Lineup sections">
        <a href="#playing-xi">Playing XI</a><a href="#bench">Bench</a><a href="#backups">Backups</a><a href="#analysis">Analysis</a>
      </nav>
      <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-5">
            {/* Playing XI */}
            <section id="playing-xi" className="rounded-2xl border border-slate-800 bg-[#0f1f36] p-4">
              <h2 className="mb-3 flex items-center gap-2 font-display text-xl font-bold uppercase text-white">
                <Shield className="h-4 w-4 text-lime-400" />
                Playing XI ({analysis.xiCount} / {PLAYING_XI_SIZE})
              </h2>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {lineup.playingXI.map((pid, idx) => {
                  const key = `xi:${idx}`;
                  const p = pid ? room.playersById[pid] ?? null : null;
                  return (
                    <DroppableSlot
                      key={key}
                      slotKey={key}
                      label={String(idx + 1)}
                      player={p}
                      isSelected={selectedSlot === key}
                      isHighlightTarget={Boolean(selectedSlot)}
                      isCaptain={Boolean(pid && lineup.captainId === pid)}
                      isWk={Boolean(pid && lineup.wicketkeeperId === pid)}
                      onSlotTap={() => handleSlotTap(key)}
                      onToggleCaptain={pid ? () => toggleCaptain(pid) : undefined}
                      onToggleWk={pid && p?.role === 'wicketkeeper' ? () => toggleWk(pid) : undefined}
                    />
                  );
                })}
              </div>
            </section>

            {/* Impact / Substitute Bench */}
            <section id="bench" className="rounded-2xl border border-slate-800 bg-[#0f1f36] p-4">
              <h2 className="mb-3 font-display text-xl font-bold uppercase text-amber-300">
                Impact / Bench ({lineup.bench.filter(Boolean).length} / {BENCH_SIZE})
              </h2>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {lineup.bench.map((pid, idx) => {
                  const key = `bench:${idx}`;
                  const p = pid ? room.playersById[pid] ?? null : null;
                  return (
                    <DroppableSlot
                      key={key}
                      slotKey={key}
                      label={`B${idx + 1}`}
                      player={p}
                      isSelected={selectedSlot === key}
                      isHighlightTarget={Boolean(selectedSlot)}
                      onSlotTap={() => handleSlotTap(key)}
                    />
                  );
                })}
              </div>
            </section>

            {/* Backups */}
            <section id="backups" className="rounded-2xl border border-slate-800 bg-[#0f1f36] p-4">
              <h2 className="mb-3 font-display text-xl font-bold uppercase text-slate-300">
                Backups ({lineup.backups.length})
              </h2>
              {lineup.backups.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">All bought players are placed in XI or Bench.</p>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {lineup.backups.map((pid) => {
                    const p = room.playersById[pid];
                    if (!p) return null;
                    const key = `backup:${pid}`;
                    return (
                      <DraggablePlayerCard
                        key={key}
                        slotKey={key}
                        player={p}
                        isSelected={selectedSlot === key}
                        onTap={() => handleSlotTap(key)}
                        compact
                      />
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Analysis Panel */}
          <aside id="analysis" className="space-y-4">
            <div className="rounded-2xl border border-slate-800 bg-[#0f1f36] p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold uppercase text-white">Squad Analysis</h2>
                <div className="rounded-xl bg-lime-400/15 px-3 py-1 font-display text-2xl font-black text-lime-300 tabular-nums">
                  {analysis.balanceScore}
                </div>
              </div>
              <p className="mt-1 text-xs text-slate-400">{analysis.balanceExplanation}</p>

              <div className="mt-4 space-y-2.5">
                {[
                  { label: 'XI skill estimate', val: analysis.overallStrength, bar: 'bg-lime-400' },
                  { label: 'Batting Strength', val: analysis.battingStrength, bar: 'bg-sky-400' },
                  { label: 'Bowling Strength', val: analysis.bowlingStrength, bar: 'bg-emerald-400' },
                  { label: 'Fielding Strength', val: analysis.fieldingStrength, bar: 'bg-amber-400' },
                ].map((m) => (
                  <div key={m.label}>
                    <div className="flex justify-between text-xs font-semibold text-slate-300">
                      <span>{m.label}</span>
                      <span className="tabular-nums">{m.val}</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800">
                      <div className={`h-full rounded-full motion-safe:transition-[width] motion-safe:duration-300 ${m.bar}`} style={{ width: `${m.val}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-y-2 border-t border-slate-800 pt-3 text-xs text-slate-300">
                <dt className="text-slate-400">Batters</dt>
                <dd className="text-right font-bold tabular-nums">{analysis.roleCounts.batter}</dd>
                <dt className="text-slate-400">Bowlers</dt>
                <dd className="text-right font-bold tabular-nums">{analysis.roleCounts.bowler}</dd>
                <dt className="text-slate-400">All-Rounders</dt>
                <dd className="text-right font-bold tabular-nums">{analysis.roleCounts.allrounder}</dd>
                <dt className="text-slate-400">Wicketkeepers</dt>
                <dd className="text-right font-bold tabular-nums">{analysis.roleCounts.wicketkeeper}</dd>
                <dt className="text-slate-400">Bowling Options</dt>
                <dd className="text-right font-bold tabular-nums">{analysis.bowlingOptions}</dd>
                <dt className="text-slate-400">Overseas (XI/Bench/All)</dt>
                <dd className="text-right font-bold tabular-nums">
                  {analysis.overseasXI}/{analysis.overseasBench}/{analysis.overseasSquad}
                </dd>
                <dt className="text-slate-400">Money Spent</dt>
                <dd className="text-right font-bold text-amber-300 tabular-nums">{formatMoney(analysis.moneySpentLakhs)}</dd>
                <dt className="text-slate-400">Money Left</dt>
                <dd className="text-right font-bold text-lime-300 tabular-nums">{formatMoney(analysis.moneyLeftLakhs)}</dd>
                <dt className="text-slate-400">Avg Price</dt>
                <dd className="text-right font-bold tabular-nums">{formatMoney(analysis.averagePriceLakhs)}</dd>
              </dl>

              {analysis.warnings.length > 0 && (
                <div className="mt-4 space-y-1.5 border-t border-slate-800 pt-3">
                  {analysis.warnings.map((w) => (
                    <div
                      key={w}
                      className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-950/40 px-2.5 py-1.5 text-xs text-rose-200"
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      {w}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>

        <DragOverlay>
          {activePlayer ? (
            <div className="w-64 rounded-xl border border-lime-400 bg-[#142a48] p-2.5 shadow-2xl">
              <div className="text-sm font-bold text-white">{activePlayer.name}</div>
              <div className="text-xs text-slate-300">
                {ROLE_LABELS[activePlayer.role]} · OVR {activePlayer.overallRating}
              </div>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
