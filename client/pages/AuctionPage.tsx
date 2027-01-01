import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Gavel,
  LayoutGrid,
  Menu,
  Mic,
  MicOff,
  Pause,
  Play,
  Shield,
  Square,
  Star,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ROLE_LABELS } from '../../shared/constants.js';
import {
  auctionSetLabel,
  evaluateBidEligibility,
  formatMoney,
  getJumpBidOptions,
  getMaxSpendForCurrentLot,
  getNextBidAmount,
  getSmartWarnings,
} from '../../shared/rules.js';
import type { LotState, RtmStage, PrivateUserState, PublicRoomState, PublicTeamState } from '../../shared/types.js';
import { ChatPanel } from '../components/ChatPanel.js';
import { PlayerAvatar } from '../components/PlayerAvatar.js';
import { TeamEmblem } from '../components/TeamEmblem.js';
import type { VoiceSettings } from '../hooks/useVoiceAnnouncer.js';

interface AuctionPageProps {
  room: PublicRoomState;
  me: PrivateUserState;
  clockOffsetMs: number;
  reconnecting: boolean;
  voiceSupported: boolean;
  voiceSettings: VoiceSettings;
  voiceBlocked: boolean;
  soundEnabled: boolean;
  onUpdateVoiceSettings: (patch: Partial<VoiceSettings>) => void;
  onUnlockVoice: () => void;
  onToggleSound: () => void;
  onBid: (lotId: string, expectedAmountLakhs: number, bidAmountLakhs?: number) => void;
  onPass: (lotId: string) => void;
  onVoteSkip: (lotId: string, scope: 'player' | 'set') => void;
  onTogglePause: () => void;
  onEndEarly: () => void;
  onRtmAction: (lotId: string, useRtm: boolean, stage: RtmStage, offer?: number) => void;
  onSelectUnsold: (playerIds: string[]) => void;
  onStartAccelerated: () => void;
  onToggleWatch: (playerId: string) => void;
  onSendChat: (text: string, isReaction?: boolean) => void;
  onLeave: () => void;
  onOpenLineup: () => void;
  onPlayWatchAlert: () => void;
  showJump: boolean;
  onToggleJump: () => void;
  onPlayUnsold: () => void;
  onAnnounceLot: (lotId: string, spokenText: string) => void;
}

function RtmPanel({ room, lot, myTeam, onAction }: {
  room: PublicRoomState;
  lot: LotState;
  myTeam: PublicTeamState | null;
  onAction: AuctionPageProps['onRtmAction'];
}) {
  const stage = lot.rtmStage ?? 'intent';
  const raising = stage === 'raise';
  const actorId = raising ? lot.leadingTeamId : lot.rtmEligibleTeamIds?.[0];
  const actor = room.teams.find(team => team.id === actorId);
  const minimum = getNextBidAmount(lot);
  const maximum = actor ? getMaxSpendForCurrentLot(actor, room.settings, room.lowestBasePriceLakhs) : 0;
  const price = formatMoney(lot.currentBidLakhs);
  const title = raising ? 'Final offer' : stage === 'match' ? 'Match final offer' : 'Right to match';
  return (
    <div className="panel-enter mt-3 rounded-xl border border-sky-400/50 bg-sky-950/45 p-3 text-center">
      <div className="text-sm font-bold text-sky-300">{title} · {actor?.shortCode} · {price}</div>
      {myTeam && myTeam.id === actorId ? (
        <form className="mt-2 space-y-2" onSubmit={event => {
          event.preventDefault();
          const offer = raising ? Number(new FormData(event.currentTarget).get('offer')) : undefined;
          onAction(lot.lotId, true, stage, offer);
        }}>
          {raising ? (
            <label className="flex flex-wrap items-center justify-center gap-2 text-xs">
              Final bid in lakhs ({minimum}–{maximum})
              <input name="offer" required type="number" inputMode="numeric" min={minimum} max={maximum}
                defaultValue={minimum} className="w-24 rounded bg-slate-900 p-2 text-base text-white" />
            </label>
          ) : (
            <p className="text-xs">{stage === 'intent' ? 'The highest bidder can raise once. If they hold, you buy at this price.' : 'Match to buy or decline to keep your card.'} {myTeam.rtmRemaining} RTM left.</p>
          )}
          <div className="flex gap-2">
            <button type="submit" className="min-h-11 flex-1 rounded-lg bg-sky-300 px-2 text-sm font-bold text-slate-950">
              {raising ? 'Raise once' : `Match ${price}`}
            </button>
            <button type="button" onClick={() => onAction(lot.lotId, false, stage)}
              className="min-h-11 flex-1 rounded-lg border border-slate-600 px-2 text-sm font-bold">
              {raising ? 'Hold price' : 'Decline'}
            </button>
          </div>
        </form>
      ) : <p className="mt-1 text-xs">Waiting for {actor?.name}…</p>}
    </div>
  );
}

function CircularTimer({
  secondsLeft,
  totalSeconds,
  isLead,
  paused,
}: {
  secondsLeft: number;
  totalSeconds: number;
  isLead: boolean;
  paused: boolean;
}) {
  const radius = 24;
  const circ = 2 * Math.PI * radius;
  const pct = totalSeconds > 0 ? Math.max(0, Math.min(1, secondsLeft / totalSeconds)) : 0;
  const dashOffset = circ * (1 - pct);

  const colorClass = paused
    ? 'text-slate-400 stroke-slate-500'
    : secondsLeft <= 3
      ? 'text-rose-400 stroke-rose-400'
      : secondsLeft <= 5
        ? 'text-amber-300 stroke-amber-400'
        : 'text-lime-300 stroke-lime-400';

  return (
    <div className={`relative flex h-16 w-16 shrink-0 items-center justify-center ${!paused && secondsLeft > 0 && secondsLeft <= 3 ? 'timer-closing' : ''}`} aria-label={`Timer ${Math.ceil(secondsLeft)} seconds`}>
      <svg className="h-16 w-16 -rotate-90" viewBox="0 0 60 60">
        <circle cx="30" cy="30" r={radius} fill="none" stroke="rgba(148,163,184,0.18)" strokeWidth="5" />
        <circle
          cx="30"
          cy="30"
          r={radius}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          className={`transition-all duration-150 ${colorClass}`}
        />
      </svg>
      <div className={`absolute text-center font-display text-2xl font-extrabold leading-none tabular-nums ${colorClass.split(' ')[0]}`}>
        {paused ? '⏸' : isLead ? '…' : Math.ceil(secondsLeft)}
      </div>
    </div>
  );
}

export function AuctionPage({
  room,
  me,
  clockOffsetMs,
  reconnecting,
  voiceSupported,
  voiceSettings,
  voiceBlocked,
  soundEnabled,
  onUpdateVoiceSettings,
  onUnlockVoice,
  onToggleSound,
  onBid,
  onPass,
  onVoteSkip,
  onTogglePause,
  onEndEarly,
  onRtmAction,
  onSelectUnsold,
  onStartAccelerated,
  onToggleWatch,
  onSendChat,
  onLeave,
  onOpenLineup,
  onPlayWatchAlert,
  showJump, onToggleJump,
  onPlayUnsold,
  onAnnounceLot,
}: AuctionPageProps) {
  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);

  const [showMenu, setShowMenu] = useState(false);
  const leaveDialog = useRef<HTMLDialogElement>(null);
  const [showSquadDrawer, setShowSquadDrawer] = useState(false);
  const [inspectTeam, setInspectTeam] = useState<PublicTeamState | null>(null);
  const [sideTab, setSideTab] = useState<'feed' | 'upcoming' | 'chat'>('feed');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [unsoldPicked, setUnsoldPicked] = useState<string[]>([]);


  const prevStatusRef = useRef<string | null>(null);
  const prevLotIdRef = useRef<string | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now() + clockOffsetMs), 120);
    return () => clearInterval(id);
  }, [clockOffsetMs]);

  const lot = room.currentLot;
  const player = lot ? room.playersById[lot.playerId] : null;
  const poseUrl = !room.usingCustomPlayers && player?.imageUrl?.startsWith('/poses/') ? player.imageUrl : null;
  const [loadedPose, setLoadedPose] = useState<string | null>(null);
  useEffect(() => {
    if (!poseUrl) return;
    const portrait = new Image();
    portrait.onload = () => setLoadedPose(poseUrl);
    portrait.src = poseUrl;
    return () => { portrait.onload = null; };
  }, [poseUrl]);
  const meParticipant = room.participants.find((p) => p.id === me.participantId);
  const isHost = Boolean(meParticipant?.isHost);
  const myTeam = room.teams.find((t) => t.id === me.teamId) ?? null;
  const leadingTeam = lot?.leadingTeamId ? room.teams.find((t) => t.id === lot.leadingTeamId) ?? null : null;

  // Voice announcement & watch list alert once per new lotId
  useEffect(() => {
    if (!lot || !player) return;
    if (prevLotIdRef.current !== lot.lotId) {
      prevLotIdRef.current = lot.lotId;

      prevStatusRef.current = lot.status;

      if (lot.status === 'sold' || lot.status === 'unsold') return;
      onAnnounceLot(lot.lotId, player.spokenName?.trim() || player.name);
      if (me.watchList.includes(player.id)) {
        onPlayWatchAlert();
      }
      return;
    }


    if (lot.status !== prevStatusRef.current) {
      prevStatusRef.current = lot.status;
      if (lot.status === 'unsold') onPlayUnsold();
    }
  }, [lot, player, me.watchList, onAnnounceLot, onPlayWatchAlert, onPlayUnsold]);

  const nextBid = lot ? getNextBidAmount(lot) : 0;
  const jumpOptions = lot ? getJumpBidOptions(lot, 3) : [];
  const eligibility = useMemo(() => {
    if (!myTeam || !lot || !player) {
      return { allowed: false, reason: 'Waiting for next player.' };
    }
    if (reconnecting) {
      return { allowed: false, reason: 'Reconnecting to server…' };
    }
    if (room.paused) {
      return { allowed: false, reason: 'Auction is paused.' };
    }
    return evaluateBidEligibility(myTeam, lot, player, room.settings, room.lowestBasePriceLakhs, nextBid);
  }, [myTeam, lot, player, reconnecting, room.paused, room.settings, room.lowestBasePriceLakhs, nextBid]);

  const warnings = useMemo(
    () =>
      myTeam
        ? getSmartWarnings(myTeam, room.playersById, room.settings, room.lowestBasePriceLakhs)
        : [],
    [myTeam, room.playersById, room.settings, room.lowestBasePriceLakhs],
  );

  const hasPassed = Boolean(myTeam && lot?.passedTeamIds.includes(myTeam.id));
  const secondsLeft = lot
    ? room.paused && lot.remainingPauseMs
      ? lot.remainingPauseMs / 1000
      : Math.max(0, (lot.timerEndsAt - nowMs) / 1000)
    : 0;
  const totalTimerSeconds = lot ? lot.timerDurationMs / 1000 : room.settings.bidTimerSeconds;

  const isWatchedCurrent = Boolean(player && me.watchList.includes(player.id));

  // Unsold selection phase UI
  if (room.phase === 'unsold_select') {
    const pickSecLeft = room.unsoldSelectEndsAt
      ? Math.max(0, Math.ceil((room.unsoldSelectEndsAt - nowMs) / 1000))
      : 0;
    const toggleUnsold = (id: string) => {
      const next = unsoldPicked.includes(id)
        ? unsoldPicked.filter((x) => x !== id)
        : [...unsoldPicked, id];
      setUnsoldPicked(next);
      onSelectUnsold(next);
    };
    return (
      <div className="mx-auto w-full max-w-4xl px-4 pb-12 pt-6">
        <div className="rounded-3xl border border-amber-400/40 bg-[#0f1f36] p-5 text-center sm:p-6">
          <h1 className="font-display text-3xl font-extrabold uppercase text-amber-300">
            Accelerated Round Selection
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Pick unsold players you want brought back once with a shorter 10s timer. Closing in{' '}
            <strong className="font-mono text-white tabular-nums">{pickSecLeft}s</strong>.
          </p>
          {isHost && (
            <button
              type="button"
              onClick={onStartAccelerated}
              className="mt-4 min-h-[44px] rounded-xl bg-lime-400 px-5 text-sm font-extrabold text-slate-950 hover:bg-lime-300"
            >
              Start Accelerated Round Now
            </button>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {room.unsoldPlayerIds.map((pid) => {
            const p = room.playersById[pid];
            if (!p) return null;
            const selected = unsoldPicked.includes(pid);
            return (
              <button
                key={pid}
                type="button"
                onClick={() => toggleUnsold(pid)}
                className={`flex min-h-[64px] items-center gap-3 rounded-2xl border p-3 text-left transition ${
                  selected
                    ? 'border-lime-400 bg-lime-950/35'
                    : 'border-slate-800 bg-[#0f1f36] hover:border-slate-600'
                }`}
              >
                <PlayerAvatar player={p} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-white">{p.name}</div>
                  <div className="text-xs text-slate-400">
                    {ROLE_LABELS[p.role]} · Base {formatMoney(p.basePrice)} · OVR {p.overallRating}
                  </div>
                </div>
                <span
                  className={`rounded-lg px-2 py-1 text-[11px] font-bold ${
                    selected ? 'bg-lime-400 text-slate-950' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {selected ? 'Selected' : 'Pick'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-2.5 pb-3 pt-1.5 sm:px-4 lg:h-[calc(100dvh-64px)] lg:overflow-hidden">
      {/* Compact Top Bar */}
      <header className="mb-2 flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-slate-800/90 bg-[#0b192d]/95 px-2.5 py-1.5 shadow-md sm:px-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-lime-300">
            <span className="truncate">
              {lot?.round === 'accelerated' ? 'Accelerated' : player ? auctionSetLabel(player) : 'Auction'}
            </span>
            <span className="text-slate-600">•</span>
            <span className="font-mono text-amber-300 tabular-nums">{room.code}</span>
          </div>
          <div className="text-[11px] text-slate-400 tabular-nums">
            Lot {room.completedLots + (lot ? 1 : 0)}/{room.totalLots} · Left {Math.max(0, room.totalLots - room.completedLots)}
          </div>
        </div>

        <div className="flex items-center gap-1">
          {myTeam && (
            <button
              type="button"
              onClick={() => setShowSquadDrawer(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/10 px-2.5 text-[11px] font-bold text-amber-200 hover:border-amber-400 sm:text-xs"
            >
              <Shield className="h-3.5 w-3.5 text-amber-300" />
              <span className="tabular-nums">{myTeam.squad.length}/{room.settings.maxSquadSize}</span>
              <span className="hidden font-mono text-lime-300 sm:inline tabular-nums">
                · {formatMoney(myTeam.purseRemainingLakhs)}
              </span>
            </button>
          )}
          {voiceSupported && (
            <button
              type="button"
              onClick={() => onUpdateVoiceSettings({ enabled: !voiceSettings.enabled })}
              aria-label={voiceSettings.enabled ? 'Mute voice announcer' : 'Enable voice announcer'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/80 bg-[#0f1f36] text-slate-200 hover:border-lime-400 sm:h-10 sm:w-10"
            >
              {voiceSettings.enabled ? <Mic className="h-4 w-4 text-lime-400" /> : <MicOff className="h-4 w-4 text-slate-500" />}
            </button>
          )}
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/80 bg-[#0f1f36] text-slate-200 hover:border-lime-400 sm:h-10 sm:w-10"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4 text-amber-300" /> : <VolumeX className="h-4 w-4 text-slate-500" />}
          </button>
          <button type="button" aria-haspopup="dialog" aria-label="Leave auction"
            className="min-h-10 rounded-xl border border-rose-400/40 px-3 text-xs font-bold text-rose-200 hover:bg-rose-950"
            onClick={() => leaveDialog.current?.showModal()}>
            Leave
          </button>
          <button
            type="button"
            onClick={onOpenLineup}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-950/50 px-2.5 text-xs font-bold text-sky-200 hover:bg-sky-900/60 sm:h-10"
          >
            <LayoutGrid className="h-4 w-4" />
            <span className="hidden sm:inline">Lineup</span>
          </button>
          <button
            type="button"
            onClick={() => setShowMenu((v) => !v)}
            aria-label="Open menu"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/80 bg-[#0f1f36] text-slate-200 hover:border-lime-400 sm:h-10 sm:w-10"
          >
            <Menu className="h-4 w-4" />
          </button>
        </div>
      </header>

      <dialog ref={leaveDialog} aria-labelledby="leave-title" aria-describedby="leave-detail"
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl border border-slate-700 bg-[#0f1f36] p-6 text-white shadow-2xl backdrop:bg-slate-950/80">
        <p className="font-mono text-xs tracking-widest text-slate-400">ROOM {room.code}</p>
        <h2 id="leave-title" className="mt-2 font-display text-2xl font-bold">Leave the auction?</h2>
        <p id="leave-detail" className="mt-2 text-sm leading-6 text-slate-300">
          You’ll return to the home page. Choose Rejoin auction there to come back while this room is active.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" onClick={() => leaveDialog.current?.close()}
            className="min-h-11 rounded-xl bg-lime-400 px-3 text-sm font-bold text-slate-950">Stay here</button>
          <button type="button" onClick={onLeave}
            className="min-h-11 rounded-xl border border-rose-400/50 px-3 text-sm font-bold text-rose-200 hover:bg-rose-950">Leave auction</button>
        </div>
      </dialog>

      {/* Banners */}
      {room.paused && (
        <div className="mb-2 flex items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-950/70 px-3 py-2 text-xs font-bold text-amber-200">
          <Pause className="h-4 w-4" />
          {room.pauseReason ?? 'Auction paused by host'}
        </div>
      )}
      {voiceBlocked && voiceSupported && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-sky-500/40 bg-sky-950/60 px-3 py-1.5 text-xs text-sky-200">
          <span>Browser blocked voice audio. Tap to enable.</span>
          <button
            type="button"
            onClick={onUnlockVoice}
            className="rounded-lg bg-sky-400 px-2.5 py-1 text-[11px] font-bold text-slate-950"
          >
            Enable voice
          </button>
        </div>
      )}

      {/* Main 3-Column Desktop Cockpit / Single Compact Phone Layout */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[270px_minmax(0,1fr)_310px]">
        {/* Left Column (Desktop): Teams Strip */}
        <aside className="hidden min-h-0 flex-col gap-2 lg:flex">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-lg font-bold uppercase text-slate-300">Franchises</h2>
            <span className="text-[11px] text-slate-400">Tap to inspect</span>
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto pr-1">
            {room.teams
              .filter((t) => t.active)
              .map((team) => {
                const isLeading = leadingTeam?.id === team.id;
                const isMine = myTeam?.id === team.id;
                return (
                  <button
                    key={team.id}
                    type="button"
                    onClick={() => setInspectTeam(team)}
                    className={`flex w-full items-center gap-2.5 rounded-2xl border p-2.5 text-left transition ${
                      isLeading
                        ? 'border-amber-400 bg-amber-950/30'
                        : isMine
                          ? 'border-lime-400/60 bg-lime-950/20'
                          : 'border-slate-800 bg-[#0f1f36] hover:border-slate-600'
                    }`}
                  >
                    <TeamEmblem
                      emblem={team.emblem}
                      primaryColor={team.primaryColor}
                      secondaryColor={team.secondaryColor}
                      logoUrl={team.logoUrl}
                      name={team.name}
                      size={32}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-bold text-white">
                          {team.shortCode} {isMine ? '(You)' : team.isBot ? '(CPU)' : ''}
                        </span>
                        <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                          {formatMoney(team.purseRemainingLakhs)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                        <span>Squad {team.squad.length}/{room.settings.maxSquadSize}</span>
                        <span>OS {team.overseasCount}{room.settings.rtmCardsPerTeam > 0 ? ` · RTM ${team.rtmRemaining}` : ''}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
          </div>
          {myTeam && (
            <button
              type="button"
              onClick={() => setShowSquadDrawer(true)}
              className="mt-2 min-h-[44px] w-full rounded-xl border border-slate-700 bg-[#0f1f36] text-xs font-bold text-slate-200 hover:border-lime-400"
            >
              My Squad ({myTeam.squad.length})
            </button>
          )}
        </aside>

        {/* Center Column: Active Lot Stage */}
        <main className="flex min-h-0 flex-col gap-2.5 lg:overflow-y-auto lg:pr-1">
          {/* Player Card + Price + Timer — Designed to fit completely inside 360x640 with Bid button */}
          <div
            className={`relative overflow-hidden rounded-3xl border p-3.5 shadow-2xl transition sm:p-5 ${
              isWatchedCurrent
                ? 'border-amber-400 bg-[#122540] ring-2 ring-amber-400/50'
                : 'border-slate-700/80 bg-[#0f1f36]'
            }`}
          >
            {/* SOLD / UNSOLD Overlay */}
            <AnimatePresence>
              {lot?.status === 'sold' && leadingTeam && player && (
                <motion.div
                  key={lot.lotId}
                  role="status"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  className="sale-result absolute inset-0 z-20 flex items-center justify-center text-center text-white"
                  style={{ background: `radial-gradient(ellipse at top, ${leadingTeam.primaryColor}66, transparent 75%), #071527` }}
                >
                  {poseUrl && loadedPose === poseUrl && (
                    <div className="sale-pose" aria-hidden="true">
                      <img src={poseUrl} alt="" />
                      <span className="pose-shimmer" style={{ maskImage: `url("${poseUrl}")` }} />
                    </div>
                  )}
                  <div className="sale-details flex min-w-0 flex-col items-center justify-center gap-2 p-3">
                    <div className="sale-stamp flex items-center gap-2 rounded-lg border-2 border-amber-300 px-3 py-1 font-display text-3xl font-black tracking-wider text-amber-300">
                      <Gavel size={24} aria-hidden="true" />SOLD!
                    </div>
                    <div className="text-xl font-extrabold leading-tight sm:text-2xl">{player.name}</div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                      <TeamEmblem {...leadingTeam} size={32} />
                      {leadingTeam.name}
                    </div>
                    <div className="sale-price rounded-xl px-5 py-1 font-display text-3xl font-black tabular-nums"
                      style={{ backgroundColor: leadingTeam.primaryColor, color: leadingTeam.textColor }}>
                      {formatMoney(lot.currentBidLakhs)}
                    </div>
                  </div>
                </motion.div>
              )}
              {lot?.status === 'unsold' && player && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/90 p-4 text-center backdrop-blur-sm"
                >
                  <div className="font-display text-4xl font-black uppercase tracking-widest text-slate-300">
                    UNSOLD
                  </div>
                  <div className="mt-1 text-base font-semibold text-slate-400">{player.name}</div>
                </motion.div>
              )}
            </AnimatePresence>

            {player && lot ? (
              <>
                {/* Player Header */}
                <div className="flex items-start gap-3">
                  <PlayerAvatar player={player} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-300">
                        {ROLE_LABELS[player.role]}
                      </span>
                      {player.playerType && (
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                          {player.playerType}
                        </span>
                      )}
                      <span className="truncate text-xs text-slate-400">{player.country}</span>
                      {room.settings.rtmCardsPerTeam > 0 && !room.usingCustomPlayers && player.franchiseId && (() => {
                        const rtmTeam = room.teams.find((t) => t.id === player.franchiseId && t.active && t.rtmRemaining > 0);
                        return rtmTeam ? (
                          <span
                            title={`${rtmTeam.name} holds RTM rights`}
                            className="rounded border border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-300"
                          >
                            RTM: {rtmTeam.shortCode}
                          </span>
                        ) : null;
                      })()}
                      {isWatchedCurrent && (
                        <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" aria-label="Watched player" />
                      )}
                    </div>
                    <h1 className="mt-0.5 truncate font-display text-3xl font-extrabold leading-tight text-white sm:text-4xl">
                      {player.name}
                    </h1>
                    <div className="text-[11px] text-slate-400">
                      Base <strong className="text-amber-300 tabular-nums">{formatMoney(player.basePrice)}</strong>
                      {' · '}
                      {player.battingStyle}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-bold uppercase text-slate-400">OVR</div>
                    <div className="font-display text-3xl font-black leading-none text-lime-300 tabular-nums">
                      {player.overallRating}
                    </div>
                  </div>
                </div>

                {/* Compact Rating Bars */}
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[
                    { label: 'BAT', val: player.battingRating, bar: 'bg-sky-400' },
                    { label: 'BOWL', val: player.bowlingRating, bar: 'bg-emerald-400' },
                    { label: 'FLD', val: player.fieldingRating, bar: 'bg-amber-400' },
                  ].map((r) => (
                    <div key={r.label} className="rounded-xl bg-[#091628] px-2 py-1.5">
                      <div className="flex items-center justify-between text-[10px] font-bold text-slate-300">
                        <span>{r.label}</span>
                        <span className="tabular-nums">{r.val}</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div className={`h-full rounded-full ${r.bar}`} style={{ width: `${r.val}%` }} />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Price Block + Timer */}
                <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-slate-700/80 bg-gradient-to-r from-[#081424] to-[#0d1f36] px-3.5 py-2.5 shadow-inner">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <span>{leadingTeam ? 'Current Bid' : 'Starting Price'}</span>
                      {lot.bidCount > 0 && (
                        <span className="rounded bg-lime-400/15 px-1.5 py-0.5 text-[9px] text-lime-300 tabular-nums">
                          {lot.bidCount} {lot.bidCount === 1 ? 'bid' : 'bids'}
                        </span>
                      )}
                    </div>
                    <motion.div
                      key={leadingTeam ? lot.currentBidLakhs : lot.basePriceLakhs}
                      initial={{ scale: 1.08 }}
                      animate={{ scale: 1 }}
                      transition={{ duration: 0.18 }}
                      className="font-display text-4xl font-black leading-none text-amber-300 tabular-nums sm:text-5xl"
                    >
                      {formatMoney(leadingTeam ? lot.currentBidLakhs : lot.basePriceLakhs)}
                    </motion.div>
                    {leadingTeam ? (
                      <div className="mt-1 flex items-center gap-1.5 text-xs font-bold text-white">
                        <TeamEmblem
                          emblem={leadingTeam.emblem}
                          primaryColor={leadingTeam.primaryColor}
                          secondaryColor={leadingTeam.secondaryColor}
                          logoUrl={leadingTeam.logoUrl}
                          name={leadingTeam.name}
                          size={20}
                        />
                        <span className="truncate">{leadingTeam.name}</span>
                      </div>
                    ) : (
                      <div className="mt-1 text-xs text-slate-400">No bids yet</div>
                    )}
                  </div>

                  <CircularTimer
                    secondsLeft={secondsLeft}
                    totalSeconds={totalTimerSeconds}
                    isLead={lot.status === 'lead'}
                    paused={room.paused}
                  />
                </div>

                {/* Live Bid History Chips */}
                {lot.bidHistory.length > 0 && (
                  <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {lot.bidHistory.slice(-4).reverse().map((b, idx) => {
                      const bt = room.teams.find((t) => t.id === b.teamId);
                      return (
                        <span
                          key={`${b.at}-${idx}`}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                            idx === 0
                              ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                              : 'border-slate-700 bg-slate-900/70 text-slate-400'
                          }`}
                        >
                          <span>{bt?.shortCode ?? b.teamId}</span>
                          <span>{formatMoney(b.amountLakhs)}</span>
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Bid Controls or RTM Decision — Directly inside first fold */}
                {lot.status === 'rtm' ? (
                  <RtmPanel key={lot.lotId + lot.rtmStage} room={room} lot={lot} myTeam={myTeam} onAction={onRtmAction} />
                ) : (
                <div className="mt-3 space-y-2">
                  <div className="flex items-stretch gap-2">
                    <button
                      type="button"
                      disabled={!eligibility.allowed}
                      onClick={() => onBid(lot.lotId, nextBid)}
                      className="min-h-[54px] flex-1 rounded-2xl bg-lime-400 px-4 text-lg font-extrabold text-slate-950 shadow-lg shadow-lime-500/20 transition hover:bg-lime-300 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400 disabled:shadow-none"
                    >
                      {lot.leadingTeamId === myTeam?.id
                        ? 'You Are Leading'
                        : `Bid ${formatMoney(nextBid)}`}
                    </button>
                    <button
                      type="button"
                      aria-expanded={showJump}
                      onClick={onToggleJump}
                      aria-label="Jump bid options"
                      className="flex min-h-[54px] min-w-[54px] items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-500/15 px-3 text-amber-300 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:border-slate-700 disabled:bg-slate-800 disabled:text-slate-500"
                    >
                      <Zap className="h-5 w-5" />
                    </button>
                  </div>

                  {showJump && (
                    <div className="grid grid-cols-3 gap-2">
                      {jumpOptions.map((amt) => {
                        const jumpOk = myTeam
                          ? evaluateBidEligibility(myTeam, lot, player, room.settings, room.lowestBasePriceLakhs, amt).allowed
                          : false;
                        return (
                          <button
                            key={amt}
                            type="button"
                            disabled={!eligibility.allowed || !jumpOk}
                            onClick={() => {
                              onBid(lot.lotId, nextBid, amt);

                            }}
                            className="min-h-[42px] rounded-xl border border-amber-400/50 bg-amber-950/50 text-xs font-bold text-amber-200 tabular-nums disabled:opacity-40"
                          >
                            {formatMoney(amt)}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {!eligibility.allowed && eligibility.reason && (
                    <p className="text-center text-xs font-medium text-rose-300">{eligibility.reason}</p>
                  )}

                  {/* Pass button clearly separated */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {myTeam ? (
                        <>
                          Purse <strong className="text-amber-300">{formatMoney(myTeam.purseRemainingLakhs)}</strong>
                          {' · '}Squad {myTeam.squad.length}/{room.settings.maxSquadSize}
                          {' · '}OS {myTeam.overseasCount}/{room.settings.maxOverseasSquad}
                        </>
                      ) : (
                        'Spectating'
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={!myTeam || lot.leadingTeamId === myTeam.id || hasPassed || room.paused}
                      onClick={() => onPass(lot.lotId)}
                      className="min-h-[44px] rounded-xl border border-slate-700 bg-[#0b192d] px-4 text-xs font-bold text-slate-300 transition hover:border-rose-400/60 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {hasPassed ? 'Passed' : 'Pass'}
                    </button>
                  </div>
                  {myTeam && (lot.status === 'lead' || lot.status === 'active') && (
                    <div className="border-t border-slate-700 pt-2">
                      <div className="mb-2 flex flex-wrap justify-between gap-1 text-[11px] text-slate-300">
                        <span>{auctionSetLabel(player)}</span>
                        <span>70% needed · {lot.skipVotes.required} votes</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {(['player', 'set'] as const).map(scope => {
                          const votes = lot.skipVotes[scope];
                          const voted = votes.includes(myTeam.id);
                          return (
                            <button key={scope} type="button" aria-pressed={voted}
                              disabled={voted || room.paused}
                              onClick={() => onVoteSkip(lot.lotId, scope)}
                              className="min-h-[44px] rounded-xl border border-slate-600 bg-[#091628] px-1 text-xs font-bold transition enabled:hover:border-amber-300 aria-pressed:border-amber-300 aria-pressed:text-amber-300"
                            >
                              {voted && '✓ '}{scope === 'player' ? 'Skip Player' : 'Skip Set'} · {votes.length}/{lot.skipVotes.required}
                            </button>
                          );
                        })}
                      </div>
                      {lot.leadingTeamId && (
                        <p className="mt-1 text-[11px] text-slate-400">Skipping closes bidding. Highest bid and RTM still apply.</p>
                      )}
                    </div>
                  )}
                </div>
                )}
              </>
            ) : (
              <div className="py-12 text-center text-slate-400">Preparing next lot…</div>
            )}
          </div>

          {/* Smart Warnings */}
          {warnings.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {warnings.map((w) => (
                <div
                  key={w}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-950/40 px-2.5 py-1 text-[11px] font-medium text-amber-200"
                >
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  {w}
                </div>
              ))}
            </div>
          )}

          {/* Mobile Horizontal Team Strip */}
          <div className="flex gap-2 overflow-x-auto pb-1 lg:hidden">
            {room.teams
              .filter((t) => t.active)
              .map((team) => {
                const isLeading = leadingTeam?.id === team.id;
                const isMine = myTeam?.id === team.id;
                return (
                  <button
                    key={team.id}
                    type="button"
                    onClick={() => setInspectTeam(team)}
                    className={`flex shrink-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-left ${
                      isLeading
                        ? 'border-amber-400 bg-amber-950/35'
                        : isMine
                          ? 'border-lime-400/60 bg-lime-950/25'
                          : 'border-slate-800 bg-[#0f1f36]'
                    }`}
                  >
                    <TeamEmblem
                      emblem={team.emblem}
                      primaryColor={team.primaryColor}
                      secondaryColor={team.secondaryColor}
                      logoUrl={team.logoUrl}
                      name={team.name}
                      size={26}
                    />
                    <div className="text-[11px] leading-tight">
                      <div className="font-bold text-white">{team.shortCode}</div>
                      <div className="font-mono text-amber-300 tabular-nums">{formatMoney(team.purseRemainingLakhs)}</div>
                      <div className="text-slate-400 tabular-nums">
                        {team.squad.length}/{room.settings.maxSquadSize} · OS {team.overseasCount}
                      </div>
                    </div>
                  </button>
                );
              })}
          </div>

          {/* Mobile Chat Toggle */}
          <div className="lg:hidden">
            <ChatPanel messages={room.chat} onSend={onSendChat} defaultOpen={false} />
          </div>
        </main>

        {/* Right Column: Feed / Upcoming / Chat */}
        <aside className="flex min-h-0 flex-col gap-2.5">
          <div className="flex shrink-0 gap-1 rounded-xl border border-slate-800 bg-[#0b192d] p-1">
            {(['feed', 'upcoming', 'chat'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setSideTab(tab)}
                aria-pressed={sideTab === tab}
                className={`min-h-[38px] flex-1 rounded-lg text-xs font-bold capitalize transition ${
                  sideTab === tab ? 'bg-lime-400 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {sideTab === 'feed' && (
            <div className="max-h-72 space-y-1.5 overflow-y-auto rounded-2xl border border-slate-800 bg-[#0f1f36] p-3 text-xs lg:max-h-[460px]">
              {room.activity.length === 0 ? (
                <div className="text-slate-500">No activity yet.</div>
              ) : (
                [...room.activity].reverse().map((act) => (
                  <div
                    key={act.id}
                    className={`feed-event rounded-lg px-2.5 py-1.5 leading-snug ${
                      act.type === 'sold'
                        ? 'bg-emerald-950/60 font-semibold text-emerald-200'
                        : act.type === 'unsold'
                          ? 'bg-slate-800/70 text-slate-300'
                          : act.type === 'bid'
                            ? 'bg-sky-950/40 text-sky-100'
                            : 'text-slate-400'
                    }`}
                  >
                    {act.message}
                  </div>
                ))
              )}
            </div>
          )}

          {sideTab === 'upcoming' && (
            <div className="max-h-72 space-y-1.5 overflow-y-auto rounded-2xl border border-slate-800 bg-[#0f1f36] p-3 lg:max-h-[460px]">
              {room.upcomingPlayerIds.length === 0 ? (
                <div className="text-xs text-slate-500">No more upcoming players in this round.</div>
              ) : (
                room.upcomingPlayerIds.map((pid, index) => {
                  const p = room.playersById[pid];
                  if (!p) return null;
                  const watched = me.watchList.includes(pid);
                  return (
                    <div key={pid}>
                      {(index === 0 || auctionSetLabel(room.playersById[room.upcomingPlayerIds[index - 1]]) !== auctionSetLabel(p)) && (
                        <h3 className="py-2 font-display text-sm font-bold uppercase tracking-wide text-amber-300">{auctionSetLabel(p)}</h3>
                      )}
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-[#091628] px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-white">{p.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {ROLE_LABELS[p.role]} · Base {formatMoney(p.basePrice)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleWatch(pid)}
                        aria-label={watched ? `Remove ${p.name} from watch list` : `Watch ${p.name}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 hover:border-amber-400"
                      >
                        <Star className={`h-4 w-4 ${watched ? 'fill-amber-400 text-amber-400' : 'text-slate-500'}`} />
                      </button>
                    </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {sideTab === 'chat' && (
            <ChatPanel messages={room.chat} onSend={onSendChat} defaultOpen={true} />
          )}

          <div className="hidden lg:block">
            {sideTab !== 'chat' && <ChatPanel messages={room.chat} onSend={onSendChat} defaultOpen={false} />}
          </div>
        </aside>
      </div>

      {/* Menu Modal */}
      {showMenu && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-slate-700 bg-[#0f1f36] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold uppercase text-white">Auction Menu</h3>
              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  setConfirmEnd(false);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {myTeam && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    setShowSquadDrawer(true);
                  }}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#091628] text-sm font-bold text-white"
                >
                  <Shield className="h-4 w-4 text-lime-400" />
                  My Squad ({myTeam.squad.length})
                </button>
              )}

              {voiceSupported && (
                <div className="rounded-xl border border-slate-800 bg-[#091628] p-3 text-xs">
                  <div className="mb-2 font-bold text-slate-200">Voice Settings</div>
                  <label className="mb-2 flex items-center justify-between gap-2 text-slate-400">
                    <span>Volume ({Math.round(voiceSettings.volume * 100)}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.1}
                      value={voiceSettings.volume}
                      onChange={(e) => onUpdateVoiceSettings({ volume: Number(e.target.value) })}
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 text-slate-400">
                    <span>Speed ({voiceSettings.rate.toFixed(1)}x)</span>
                    <input
                      type="range"
                      min={0.7}
                      max={1.4}
                      step={0.1}
                      value={voiceSettings.rate}
                      onChange={(e) => onUpdateVoiceSettings({ rate: Number(e.target.value) })}
                    />
                  </label>
                </div>
              )}

              {isHost && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onTogglePause();
                      setShowMenu(false);
                    }}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 text-sm font-extrabold text-slate-950"
                  >
                    {room.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                    {room.paused ? 'Resume Auction' : 'Pause Auction'}
                  </button>
                  {!confirmEnd ? (
                    <button
                      type="button"
                      onClick={() => setConfirmEnd(true)}
                      className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-rose-500/50 bg-rose-950/50 text-sm font-bold text-rose-200"
                    >
                      <Square className="h-4 w-4" />
                      End Auction Early
                    </button>
                  ) : (
                    <div className="rounded-xl border border-rose-500/50 bg-rose-950/60 p-3 text-center">
                      <p className="mb-2 text-xs text-rose-100">End bidding and move to lineup finalisation?</p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmEnd(false)}
                          className="min-h-[40px] flex-1 rounded-lg bg-slate-800 text-xs font-bold text-slate-200"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onEndEarly();
                            setShowMenu(false);
                            setConfirmEnd(false);
                          }}
                          className="min-h-[40px] flex-1 rounded-lg bg-rose-500 text-xs font-extrabold text-white"
                        >
                          Confirm End
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Squad Inspector Drawer (My Squad or Read-Only Other Team) */}
      {(showSquadDrawer || inspectTeam) && (() => {
        const team = inspectTeam ?? myTeam;
        if (!team) return null;
        return (
          <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/75 p-0 sm:items-center sm:p-4 backdrop-blur-sm">
            <div className="max-h-[82vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-700 bg-[#0f1f36] p-5 sm:rounded-3xl">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <TeamEmblem
                    emblem={team.emblem}
                    primaryColor={team.primaryColor}
                    secondaryColor={team.secondaryColor}
                    logoUrl={team.logoUrl}
                    name={team.name}
                    size={38}
                  />
                  <div>
                    <h3 className="font-display text-2xl font-bold uppercase text-white">{team.name}</h3>
                    <div className="text-xs text-slate-400 tabular-nums">
                      Purse left: <strong className="text-amber-300">{formatMoney(team.purseRemainingLakhs)}</strong>
                      {' · '}Squad {team.squad.length}/{room.settings.maxSquadSize}
                      {' · '}OS {team.overseasCount}/{room.settings.maxOverseasSquad}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowSquadDrawer(false);
                    setInspectTeam(null);
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {team.squad.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">No players bought yet.</p>
              ) : (
                <div className="mt-4 space-y-2">
                  {team.squad.map((s) => {
                    const p = room.playersById[s.playerId];
                    if (!p) return null;
                    return (
                      <div
                        key={s.playerId}
                        className="flex items-center gap-3 rounded-xl border border-slate-800 bg-[#091628] p-2.5"
                      >
                        <PlayerAvatar player={p} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-bold text-white">{p.name}</div>
                          <div className="text-xs text-slate-400">
                            {p.playerType ?? ROLE_LABELS[p.role]} · {p.country} · OVR {p.overallRating}
                          </div>
                        </div>
                        <div className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                          {formatMoney(s.priceLakhs)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
