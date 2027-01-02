import { AlertCircle, ArrowLeft, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  BID_TIMER_OPTIONS_SEC,
  DEFAULT_ROOM_SETTINGS,
  NICKNAME_MAX,
  NICKNAME_MIN,
  PURSE_OPTIONS_CR,
  RETENTION_OPTIONS,
  RTM_OPTIONS,
} from '../../shared/constants.js';
import { validateSettingsFeasibility } from '../../shared/rules.js';
import type { BotDifficulty, RoomSettings } from '../../shared/types.js';

interface CreateRoomPageProps {
  initial?: { nickname: string; settings: RoomSettings; playerCount: number; teamCount: number };
  onBack: () => void;
  onSubmit: (nickname: string, settings: RoomSettings) => Promise<{ ok: boolean; error?: string }>;
}

export function CreateRoomPage({ onBack, onSubmit, initial }: CreateRoomPageProps) {
  const [nickname, setNickname] = useState(initial?.nickname ?? '');
  const [settings, setSettings] = useState<RoomSettings>({ ...(initial?.settings ?? DEFAULT_ROOM_SETTINGS) });
  const [totalAvailablePlayers, setTotalAvailablePlayers] = useState(249);
  const [totalTeams, setTotalTeams] = useState(10);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${import.meta.env.VITE_SERVER_URL || ''}/api/meta`)
      .then((r) => (r.ok ? r.json() : null))
      .then((meta: { totalPlayers?: number; totalTeams?: number } | null) => {
        if (meta?.totalPlayers) setTotalAvailablePlayers(meta.totalPlayers);
        if (meta?.totalTeams) setTotalTeams(meta.totalTeams);
      })
      .catch(() => {});
  }, []);

  const poolCount = initial?.playerCount ?? totalAvailablePlayers;
  const expectedTeams = settings.botsEnabled ? totalTeams : initial?.teamCount ?? 2;
  const feasibilityError = validateSettingsFeasibility(settings, poolCount, expectedTeams);
  const canCreate = !feasibilityError && !submitting;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = nickname.trim();
    if (clean.length < NICKNAME_MIN || clean.length > NICKNAME_MAX) {
      setError(`Nickname must be ${NICKNAME_MIN} to ${NICKNAME_MAX} characters.`);
      return;
    }
    if (feasibilityError) {
      setError(feasibilityError);
      return;
    }
    setError(null);
    setSubmitting(true);
    const res = await onSubmit(clean, settings);
    setSubmitting(false);
    if (!res.ok) setError(res.error ?? 'Could not create room.');
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-10 pt-6">
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-sm font-medium text-slate-300 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back
      </button>

      <div className="rounded-3xl border border-slate-800 bg-[#0f1f36]/95 p-5 shadow-2xl backdrop-blur sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-display text-3xl font-extrabold uppercase text-white sm:text-4xl">
            {initial ? 'Edit Room Details' : 'Create Auction Room'}
          </h1>
          <span className="inline-flex items-center gap-1 rounded-full border border-lime-400/40 bg-lime-400/10 px-2.5 py-1 text-[11px] font-bold text-lime-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Real IPL Rules
          </span>
        </div>
        <p className="mt-1 text-sm text-slate-400">
          Real IPL rules enforced: 120 Cr default purse, 18–25 squad size, max 8 overseas in squad, max 4 overseas in Playing XI.
        </p>

        <form onSubmit={handleSubmit} className="room-form mt-6 space-y-5">
          <label className="flex min-h-12 items-center gap-3 rounded-xl border border-slate-700 bg-[#091628] px-4 py-3 text-white">
            <input type="checkbox" checked={!!settings.openRoom} className="accent-lime-400"
              onChange={e => setSettings({ ...settings, openRoom: e.target.checked })} />
            <span>Open room <small className="block text-slate-400">Let other managers find and join this lobby.</small></span>
          </label>
          <div>
            <label htmlFor="host-nickname" className="mb-1.5 block text-sm font-semibold text-slate-200">
              Your Nickname
            </label>
            <input
              id="host-nickname"
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={NICKNAME_MAX}
              placeholder="e.g. DhoniFan"
              required
              className="min-h-[48px] w-full rounded-xl border border-slate-700 bg-[#091628] px-4 text-base text-white placeholder-slate-500 focus:border-lime-400 focus:outline-none"
            />
          </div>

          <div>
            <span className="mb-2 block text-sm font-semibold text-slate-200">Purse per Team</span>
            <div className="grid grid-cols-4 gap-2">
              {PURSE_OPTIONS_CR.map((cr) => (
                <button
                  key={cr}
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, purseCr: cr }))}
                  className={`min-h-[44px] rounded-xl border text-sm font-bold tabular-nums transition ${
                    settings.purseCr === cr
                      ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                      : 'border-slate-700 bg-[#091628] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {cr} Cr
                </button>
              ))}
            </div>
          </div>

          <details className="squad-limits">
            <summary>Squad limits <small>{settings.minSquadSize}–{settings.maxSquadSize} players · {settings.maxOverseasXI} overseas in XI</small></summary>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="min-squad" className="mb-1.5 block text-sm font-semibold text-slate-200">
                Min Squad Size (IPL: 18)
              </label>
              <input
                id="min-squad"
                type="number"
                min={18}
                max={25}
                value={settings.minSquadSize}
                onChange={(e) => setSettings((s) => ({ ...s, minSquadSize: Number(e.target.value) || 0 }))}
                className="min-h-[46px] w-full rounded-xl border border-slate-700 bg-[#091628] px-3 text-base text-white tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="max-squad" className="mb-1.5 block text-sm font-semibold text-slate-200">
                Max Squad Size (IPL: 25)
              </label>
              <input
                id="max-squad"
                type="number"
                min={18}
                max={25}
                value={settings.maxSquadSize}
                onChange={(e) => setSettings((s) => ({ ...s, maxSquadSize: Number(e.target.value) || 0 }))}
                className="min-h-[46px] w-full rounded-xl border border-slate-700 bg-[#091628] px-3 text-base text-white tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="max-os-squad" className="mb-1.5 block text-sm font-semibold text-slate-200">
                Max Overseas Squad (IPL: 8)
              </label>
              <input
                id="max-os-squad"
                type="number"
                min={1}
                max={8}
                value={settings.maxOverseasSquad}
                onChange={(e) => setSettings((s) => ({ ...s, maxOverseasSquad: Number(e.target.value) || 0 }))}
                className="min-h-[46px] w-full rounded-xl border border-slate-700 bg-[#091628] px-3 text-base text-white tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="max-os-xi" className="mb-1.5 block text-sm font-semibold text-slate-200">
                Max Overseas XI (IPL: 4)
              </label>
              <input
                id="max-os-xi"
                type="number"
                min={1}
                max={4}
                value={settings.maxOverseasXI}
                onChange={(e) => setSettings((s) => ({ ...s, maxOverseasXI: Number(e.target.value) || 0 }))}
                className="min-h-[46px] w-full rounded-xl border border-slate-700 bg-[#091628] px-3 text-base text-white tabular-nums"
              />
            </div>
          </div>

          </details>
          <div>
            <span className="mb-2 block text-sm font-semibold text-slate-200">Bid Timer</span>
            <div className="grid grid-cols-3 gap-2">
              {BID_TIMER_OPTIONS_SEC.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, bidTimerSeconds: sec }))}
                  className={`min-h-[44px] rounded-xl border text-sm font-bold tabular-nums transition ${
                    settings.bidTimerSeconds === sec
                      ? 'border-lime-400 bg-lime-400/15 text-lime-300'
                      : 'border-slate-700 bg-[#091628] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="mb-2 block text-sm font-semibold text-slate-200">Retentions / Team</span>
              <div className="grid grid-cols-4 gap-1.5">
                {RETENTION_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, retentionsPerTeam: n }))}
                    className={`min-h-[42px] rounded-xl border text-xs font-bold tabular-nums transition ${
                      settings.retentionsPerTeam === n
                        ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                        : 'border-slate-700 bg-[#091628] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-2 block text-sm font-semibold text-slate-200">RTM Cards / Team (optional)</span>
              <div className="grid grid-cols-4 gap-1.5">
                {RTM_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, rtmCardsPerTeam: n }))}
                    aria-label={`${n} RTM cards per team`}
                    aria-pressed={settings.rtmCardsPerTeam === n}
                    className={`min-h-[42px] rounded-xl border text-xs font-bold tabular-nums transition ${
                      settings.rtmCardsPerTeam === n
                        ? 'border-sky-400 bg-sky-400/15 text-sky-300'
                        : 'border-slate-700 bg-[#091628] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-700/80 bg-[#091628] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-white">Computer Teams (CPU)</div>
                <div className="text-xs text-slate-400">
                  Fill all {totalTeams} IPL franchises with rule-based bots
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Computer teams"
                aria-checked={settings.botsEnabled}
                onClick={() => setSettings((s) => ({ ...s, botsEnabled: !s.botsEnabled }))}
                className={`cpu-switch inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-bold transition ${
                  settings.botsEnabled
                    ? 'bg-lime-400 text-slate-950'
                    : 'border border-slate-600 bg-slate-800 text-slate-300'
                }`}
              >
                <span aria-hidden="true" className="switch-track" />
                {settings.botsEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            {settings.botsEnabled && (
              <div className="panel-enter mt-3 grid grid-cols-3 gap-2">
                {(
                  [
                    { value: 'easy', label: 'Easy' },
                    { value: 'normal', label: 'Medium' },
                    { value: 'hard', label: 'Hard' },
                  ] as { value: BotDifficulty; label: string }[]
                ).map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={settings.botDifficulty === value}
                    onClick={() => setSettings((s) => ({ ...s, botDifficulty: value }))}
                    className={`min-h-[40px] rounded-lg border text-xs font-bold ${
                      settings.botDifficulty === value
                        ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                        : 'border-slate-700 bg-slate-900 text-slate-400'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {(feasibilityError || error) && (
            <div
              className="flex items-start gap-2.5 rounded-2xl border border-rose-500/50 bg-rose-950/60 px-4 py-3 text-sm font-medium text-rose-100"
              role="alert"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <div>
                <div className="font-bold text-rose-300">Cannot create room with these settings</div>
                <div>{feasibilityError ?? error}</div>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={!canCreate}
            className="min-h-[54px] w-full rounded-2xl bg-lime-400 px-6 text-lg font-extrabold text-slate-950 transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
          >
            {submitting ? (initial ? 'Saving…' : 'Creating Room…') : feasibilityError ? 'Fix Settings Above to Continue' : initial ? 'Save Changes' : 'Create Room'}
          </button>
        </form>
      </div>
    </div>
  );
}
