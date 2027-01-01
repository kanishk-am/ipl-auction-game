import {
  Check,
  Copy,
  Download,
  Lock,
  Play,
  Share2,
  Trash2,
  Upload,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useMemo, useState, type ChangeEvent } from 'react';
import { APP_NAME, MIN_TEAMS_TO_START, RETENTION_COSTS_LAKHS, ROLE_LABELS } from '../../shared/constants.js';
import {
  generateSamplePlayersCsv,
  generateSamplePlayersJson,
  parseImportedPlayers,
  type ImportParseResult,
} from '../../shared/playerImport.js';
import { formatMoney } from '../../shared/rules.js';
import type { Player, PrivateUserState, RoomSettings, PublicRoomState } from '../../shared/types.js';
import { PlayerAvatar } from '../components/PlayerAvatar.js';
import { CreateRoomPage } from './CreateRoomPage.js';
import { TeamEmblem } from '../components/TeamEmblem.js';

interface LobbyPageProps {
  room: PublicRoomState;
  me: PrivateUserState;
  voiceSupported: boolean;
  onSelectTeam: (teamId: string) => void;
  onKick: (participantId: string) => void;
  onStartAuction: () => void;
  onTestVoice: () => void;
  onImportPlayers: (players: Player[]) => Promise<{ ok: boolean; error?: string }>;
  onToggleRetention: (playerId: string) => void;
  onEdit: (nickname: string, settings: RoomSettings) => Promise<{ ok: boolean; error?: string }>;
  onLeave: () => void;
}

export function LobbyPage({
  room,
  me,
  voiceSupported,
  onSelectTeam,
  onKick,
  onStartAuction,
  onTestVoice,
  onImportPlayers,
  onToggleRetention,
  onEdit,
  onLeave,
}: LobbyPageProps) {
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importPreview, setImportPreview] = useState<ImportParseResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [retentionSearch, setRetentionSearch] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);

  const myTeam = room.teams.find((t) => t.id === me.teamId) ?? null;
  const allRetainedIds = useMemo(
    () => new Set(room.teams.flatMap((t) => t.retainedPlayerIds)),
    [room.teams],
  );
  const retentionCandidates = useMemo(() => {
    if (!myTeam) return [];
    const q = retentionSearch.trim().toLowerCase();
    return Object.values(room.playersById)
      .filter((p) => {
        if (!room.usingCustomPlayers && p.franchiseId !== myTeam.id) return false;
        return !q || p.name.toLowerCase().includes(q) || (p.playerType ?? '').toLowerCase().includes(q);
      })
      .sort((a, b) => b.overallRating - a.overallRating)
      .slice(0, room.usingCustomPlayers ? 24 : 25);
  }, [room.playersById, room.usingCustomPlayers, myTeam, retentionSearch]);

  const meParticipant = room.participants.find((p) => p.id === me.participantId);
  const isHost = Boolean(meParticipant?.isHost);
  const claimedCount = room.teams.filter((t) => t.ownerId !== null).length;
  const canStart = room.settings.botsEnabled ? claimedCount >= 1 : claimedCount >= MIN_TEAMS_TO_START;

  const inviteUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?join=${room.code}` : room.code;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback ignore
    }
  };

  const handleWhatsApp = () => {
    const text = `Join my live cricket auction room on ${APP_NAME}!\nRoom code: ${room.code}\n${inviteUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const downloadSample = (kind: 'csv' | 'json') => {
    const content = kind === 'csv' ? generateSamplePlayersCsv() : generateSamplePlayersJson();
    const blob = new Blob([content], { type: kind === 'csv' ? 'text/csv' : 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sample-players.${kind}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseImportedPlayers(file.name, text);
    setImportPreview(parsed);
  };

  const confirmImport = async () => {
    if (!importPreview || importPreview.validPlayers.length < 15) return;
    setImporting(true);
    const res = await onImportPlayers(importPreview.validPlayers);
    setImporting(false);
    if (res.ok) {
      setShowImport(false);
      setImportPreview(null);
    }
  };

  if (editing && meParticipant?.isHost) return <CreateRoomPage
    initial={{ nickname: meParticipant.nickname, settings: room.settings, playerCount: Object.keys(room.playersById).length, teamCount: Math.max(2, claimedCount) }}
    onBack={() => setEditing(false)} onSubmit={async (nickname, settings) => {
      const result = await onEdit(nickname, settings);
      if (result.ok) setEditing(false);
      return result;
    }} />;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-12 pt-5">
      {/* Room Code Banner */}
      <div className="lobby-banner panel-enter rounded-3xl border border-slate-800 bg-[#0f1f36] p-5 text-center shadow-xl sm:p-6">
        <div className="text-xs font-semibold uppercase tracking-widest text-slate-400">Room Code</div>
        <div
          data-testid="lobby-room-code"
          className="mt-1 font-mono text-5xl font-black tracking-[0.22em] text-amber-300 tabular-nums sm:text-6xl"
        >
          {room.code}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-600 bg-[#091628] px-4 text-sm font-semibold text-white transition hover:border-lime-400"
          >
            {copied ? <Check className="h-4 w-4 text-lime-400" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Link Copied' : 'Copy Link'}
          </button>
          <button
            type="button"
            onClick={handleWhatsApp}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white transition hover:bg-emerald-500"
          >
            <Share2 className="h-4 w-4" />
            Share on WhatsApp
          </button>
          {isHost && <button type="button" className="rounded-xl border border-sky-500/50 px-4 py-2 text-sky-200" onClick={() => setEditing(true)}>Edit Room Details</button>}
          {voiceSupported && (
            <button
              type="button"
              onClick={onTestVoice}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-sky-500/50 bg-sky-950/50 px-4 text-sm font-semibold text-sky-200 transition hover:bg-sky-900/60"
            >
              <Volume2 className="h-4 w-4" />
              Test Voice / Enable Audio
            </button>
          )}
          <button
            type="button"
            onClick={onLeave}
            className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 px-3 text-xs font-semibold text-slate-400 hover:border-rose-500/50 hover:text-rose-300"
          >
            Leave
          </button>
        </div>
        {!voiceSupported && (
          <p className="mt-3 text-xs text-slate-400">
            Voice announcements are not supported by this browser. The auction works normally without sound.
          </p>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Teams Grid */}
        <div className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold uppercase text-white">Pick Your Team</h2>
            <span className="text-xs font-semibold text-slate-400">
              {claimedCount} / {room.teams.length} claimed
            </span>
          </div>
          <div aria-hidden="true" className="mb-3 h-1 overflow-hidden rounded-full bg-slate-800">
            <div className="claim-progress h-full origin-left rounded-full bg-lime-400"
              style={{ transform: `scaleX(${claimedCount / Math.max(1, room.teams.length)})` }} />
          </div>
          <label className="mb-3 inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm text-slate-300">
            <input type="checkbox" checked={availableOnly} onChange={event => setAvailableOnly(event.target.checked)} />
            Available teams only
          </label>
          {availableOnly && claimedCount === room.teams.length && <p className="mb-3 text-sm">All teams have been claimed.</p>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {room.teams.filter(team => !availableOnly || !team.ownerId).map((team) => {
              const isMine = team.ownerId === me.participantId;
              const isTaken = Boolean(team.ownerId && !isMine);
              return (
                <button
                  key={team.id}
                  type="button"
                  disabled={isTaken}
                  aria-disabled={isTaken}
                  aria-pressed={isMine}
                  onClick={() => {
                    if (!isTaken) onSelectTeam(team.id);
                  }}
                  className={`team-choice relative flex min-h-[72px] items-center gap-3 overflow-hidden rounded-2xl border p-3.5 text-left transition ${
                    isMine
                      ? 'border-lime-400 bg-lime-950/35 ring-1 ring-lime-400/50 shadow-lg'
                      : isTaken
                        ? 'pointer-events-none cursor-not-allowed border-slate-800/80 bg-[#081220] opacity-55 select-none'
                        : 'border-slate-700/80 bg-[#0f1f36] hover:border-slate-500 hover:bg-[#142845] active:scale-[0.99]'
                  }`}
                >
                  <span
                    className="absolute inset-y-0 left-0 w-1.5"
                    style={{ backgroundColor: team.primaryColor }}
                    aria-hidden="true"
                  />
                  <TeamEmblem
                    emblem={team.emblem}
                    primaryColor={team.primaryColor}
                    secondaryColor={team.secondaryColor}
                    logoUrl={team.logoUrl}
                    name={team.name}
                    size={44}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-base font-bold text-white">{team.name}</span>
                    </div>
                    <div className="mt-0.5 text-xs">
                      {isMine ? (
                        <span className="panel-enter inline-flex items-center gap-1 font-semibold text-lime-300"><Check size={14} aria-hidden="true" />Your team</span>
                      ) : isTaken ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-300/90">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          Locked · {team.ownerNickname}
                        </span>
                      ) : room.settings.botsEnabled ? (
                        <span className="text-amber-300/90">Available (CPU if unclaimed)</span>
                      ) : (
                        <span className="text-slate-400">Available — tap to pick</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sidebar: Players + Host Controls */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-[#0f1f36] p-4">
            <h3 className="font-display text-xl font-bold uppercase text-white">
              Connected ({room.participants.length})
            </h3>
            <ul className="mt-3 space-y-2">
              {room.participants.map((p) => {
                const t = room.teams.find((x) => x.id === p.teamId);
                return (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#091628] px-3 py-2 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {p.connected ? (
                        <Wifi className="h-3.5 w-3.5 shrink-0 text-lime-400" aria-label="Online" />
                      ) : (
                        <WifiOff className="h-3.5 w-3.5 shrink-0 text-rose-400" aria-label="Offline" />
                      )}
                      <span className="truncate font-semibold text-white">
                        {p.nickname}
                        {p.isHost && (
                          <span className="ml-1.5 rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            HOST
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {t && (
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                          style={{ backgroundColor: t.primaryColor, color: t.textColor }}
                        >
                          {t.shortCode}
                        </span>
                      )}
                      {isHost && p.id !== me.participantId && (
                        <button
                          type="button"
                          onClick={() => onKick(p.id)}
                          aria-label={`Remove ${p.nickname}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-950 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0f1f36] p-4">
            <h3 className="font-display text-xl font-bold uppercase text-white">Room Rules</h3>
            <dl className="mt-2.5 grid grid-cols-2 gap-y-2 text-xs text-slate-300">
              <dt className="text-slate-400">Purse</dt>
              <dd className="text-right font-semibold text-amber-300">{room.settings.purseCr} Cr</dd>
              <dt className="text-slate-400">Squad Size</dt>
              <dd className="text-right font-semibold">
                {room.settings.minSquadSize}–{room.settings.maxSquadSize}
              </dd>
              <dt className="text-slate-400">Overseas Max</dt>
              <dd className="text-right font-semibold">
                {room.settings.maxOverseasSquad} squad / {room.settings.maxOverseasXI} XI
              </dd>
              <dt className="text-slate-400">Bid Timer</dt>
              <dd className="text-right font-semibold">{room.settings.bidTimerSeconds}s</dd>
              <dt className="text-slate-400">Players</dt>
              <dd className="text-right font-semibold">
                {room.usingCustomPlayers ? `Custom (${room.customPlayerCount})` : `${room.customPlayerCount} IPL Players`}
              </dd>
              <dt className="text-slate-400">Retentions / RTM</dt>
              <dd className="text-right font-semibold tabular-nums">
                {room.settings.retentionsPerTeam} / {room.settings.rtmCardsPerTeam}
              </dd>
              <dt className="text-slate-400">CPU Teams</dt>
              <dd className="text-right font-semibold capitalize">
                {room.settings.botsEnabled
                  ? room.settings.botDifficulty === 'normal'
                    ? 'Medium'
                    : room.settings.botDifficulty
                  : 'Off'}
              </dd>
            </dl>

            {isHost && (
              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowImport((v) => !v)}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#091628] px-3 text-sm font-semibold text-slate-200 hover:border-slate-500"
                >
                  <Upload className="h-4 w-4" />
                  Import Custom Players
                </button>
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={onStartAuction}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-lime-400 px-4 text-base font-extrabold text-slate-950 transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Play className="h-5 w-5 fill-current" />
                  Start Auction
                </button>
                {!canStart && (
                  <p className="text-center text-xs text-amber-300">
                    {room.settings.botsEnabled
                      ? 'Pick your team to start.'
                      : `At least ${MIN_TEAMS_TO_START} active teams are required to start.`}
                  </p>
                )}
              </div>
            )}
            {!isHost && (
              <p className="mt-4 text-center text-xs text-slate-400">
                Waiting for the host to start the auction…
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Pre-Auction Retentions */}
      {room.settings.retentionsPerTeam > 0 && myTeam && (
        <div className="mt-6 rounded-2xl border border-slate-800 bg-[#0f1f36] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-bold uppercase text-white">
                {room.usingCustomPlayers
                  ? `Retain Players (${myTeam.retainedPlayerIds.length} / ${room.settings.retentionsPerTeam})`
                  : `Retain ${myTeam.shortCode} 2027 Squad (${myTeam.retainedPlayerIds.length} / ${room.settings.retentionsPerTeam})`}
              </h2>
              <p className="text-xs text-slate-400">
                {room.usingCustomPlayers
                  ? `Optional: retain up to ${room.settings.retentionsPerTeam} players`
                  : `Optional: retain up to ${room.settings.retentionsPerTeam} players from ${myTeam.name}'s 2027 squad`}{' '}
                (Slabs:{' '}
                {RETENTION_COSTS_LAKHS.slice(0, room.settings.retentionsPerTeam)
                  .map((c) => formatMoney(c))
                  .join(' / ')}
                ). Remaining purse: <strong className="text-amber-300">{formatMoney(myTeam.purseRemainingLakhs)}</strong>
              </p>
            </div>
            <input
              type="text"
              value={retentionSearch}
              onChange={(e) => setRetentionSearch(e.target.value)}
              placeholder="Search player to retain…"
              className="min-h-[40px] w-full rounded-xl border border-slate-700 bg-[#091628] px-3 text-sm text-white placeholder-slate-500 sm:w-64"
            />
          </div>

          {myTeam.retainedPlayerIds.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {myTeam.retainedPlayerIds.map((pid, idx) => {
                const p = room.playersById[pid];
                if (!p) return null;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => onToggleRetention(pid)}
                    className="inline-flex items-center gap-2 rounded-xl border border-lime-400/60 bg-lime-950/40 px-3 py-1.5 text-xs font-bold text-lime-200 hover:border-rose-400"
                  >
                    <span>
                      {p.name} ({formatMoney(RETENTION_COSTS_LAKHS[idx] ?? 800)})
                    </span>
                    <span className="text-rose-300">×</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-3 grid max-h-60 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
            {retentionCandidates.map((p) => {
              const isMine = myTeam.retainedPlayerIds.includes(p.id);
              const takenByOther = !isMine && allRetainedIds.has(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={takenByOther}
                  onClick={() => onToggleRetention(p.id)}
                  className={`flex items-center gap-2.5 rounded-xl border p-2 text-left transition ${
                    isMine
                      ? 'border-lime-400 bg-lime-950/35'
                      : takenByOther
                        ? 'cursor-not-allowed border-slate-800 bg-[#091628]/50 opacity-45'
                        : 'border-slate-800 bg-[#091628] hover:border-slate-600'
                  }`}
                >
                  <PlayerAvatar player={p} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-white">{p.name}</div>
                    <div className="text-[10px] text-slate-400">
                      {p.playerType ?? ROLE_LABELS[p.role]} · OVR {p.overallRating}
                    </div>
                  </div>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                    {isMine ? 'Retained' : takenByOther ? 'Taken' : 'Retain'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Custom Player Import Panel */}
      {showImport && isHost && (
        <div className="mt-6 rounded-2xl border border-slate-700 bg-[#0f1f36] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-2xl font-bold uppercase text-white">Import Players (CSV or JSON)</h3>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => downloadSample('csv')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-600 px-3 text-xs font-semibold text-slate-200 hover:border-lime-400"
              >
                <Download className="h-3.5 w-3.5" />
                Sample CSV
              </button>
              <button
                type="button"
                onClick={() => downloadSample('json')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-600 px-3 text-xs font-semibold text-slate-200 hover:border-lime-400"
              >
                <Download className="h-3.5 w-3.5" />
                Sample JSON
              </button>
            </div>
          </div>

          <input
            type="file"
            accept=".csv,.json"
            onChange={handleFileChange}
            className="mt-4 block w-full text-sm text-slate-300 file:mr-4 file:rounded-xl file:border-0 file:bg-lime-400 file:px-4 file:py-2 file:text-sm file:font-bold file:text-slate-950 hover:file:bg-lime-300"
          />

          {importPreview && (
            <div className="mt-4 space-y-3">
              {importPreview.fatalError ? (
                <div className="rounded-xl border border-rose-500/50 bg-rose-950/50 p-3 text-sm text-rose-200">
                  {importPreview.fatalError}
                </div>
              ) : (
                <>
                  <div className="text-sm text-slate-200">
                    Valid rows: <strong className="text-lime-400">{importPreview.validPlayers.length}</strong> ·
                    Invalid rows: <strong className="text-rose-400">{importPreview.errors.length}</strong>
                  </div>
                  {importPreview.errors.length > 0 && (
                    <ul className="max-h-36 overflow-y-auto rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
                      {importPreview.errors.slice(0, 20).map((err, i) => (
                        <li key={i}>
                          Row {err.row}: {err.reason}
                        </li>
                      ))}
                    </ul>
                  )}
                  <button
                    type="button"
                    disabled={importing || importPreview.validPlayers.length < 15}
                    onClick={confirmImport}
                    className="min-h-[44px] rounded-xl bg-lime-400 px-5 text-sm font-extrabold text-slate-950 disabled:opacity-50"
                  >
                    {importing
                      ? 'Importing…'
                      : `Use ${importPreview.validPlayers.length} Players for This Room`}
                  </button>
                  {importPreview.validPlayers.length < 15 && (
                    <p className="text-xs text-amber-300">Need at least 15 valid players to import.</p>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
