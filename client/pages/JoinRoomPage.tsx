import { ArrowLeft } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { NICKNAME_MAX, NICKNAME_MIN, ROOM_CODE_LENGTH } from '../../shared/constants.js';

interface JoinRoomPageProps {
  initialCode?: string;
  onBack: () => void;
  onSubmit: (code: string, nickname: string, match?: string) => Promise<{ ok: boolean; error?: string }>;
}

export function JoinRoomPage({ initialCode = '', onBack, onSubmit }: JoinRoomPageProps) {
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [nickname, setNickname] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState('code');
  const [rooms, setRooms] = useState<{code: string; players: number; capacity: number}[]>([]);
  const [selected, setSelected] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [listStatus, setListStatus] = useState('');
  useEffect(() => {
    if (mode !== 'open') return;
    const controller = new AbortController();
    setListStatus('Loading rooms…');
    setRooms([]);
    setSelected('');
    fetch((import.meta.env.VITE_SERVER_URL || '') + '/api/rooms', { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const list = await response.json();
        if (controller.signal.aborted) return;
        setRooms(list);
        setSelected(list[0]?.code ?? '');
        setListStatus(list.length ? '' : 'No open rooms yet.');
      }).catch(() => { if (!controller.signal.aborted) setListStatus('Could not load rooms. Try refreshing.'); });
    return () => controller.abort();
  }, [mode, refresh]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    const cleanName = nickname.trim();
    if (mode === 'code' && cleanCode.length !== ROOM_CODE_LENGTH) {
      setError(`Room code must be ${ROOM_CODE_LENGTH} characters.`);
      return;
    }
    if (cleanName.length < NICKNAME_MIN || cleanName.length > NICKNAME_MAX) {
      setError(`Nickname must be ${NICKNAME_MIN} to ${NICKNAME_MAX} characters.`);
      return;
    }
    setError(null);
    setSubmitting(true);
    const res = await onSubmit(mode === 'open' ? selected : mode === 'random' ? '' : cleanCode, cleanName, mode);
    setSubmitting(false);
    if (!res.ok) setError(res.error ?? 'Could not join room.');
  };

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-10 pt-6">
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-sm font-medium text-slate-300 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back
      </button>

      <div className="rounded-3xl border border-slate-800 bg-[#0f1f36] p-6 shadow-xl">
        <h1 className="font-display text-3xl font-extrabold uppercase text-white">Join Room</h1>
        <p className="mt-1 text-sm text-slate-400">Join by invite code or play with other managers.</p>

        <form onSubmit={handleSubmit} className="room-form mt-6 space-y-4">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#091628] p-1">
            {(['code', 'open', 'random'] as const).map(value => (
              <button key={value} type="button" disabled={submitting} aria-pressed={mode === value}
                onClick={() => { setMode(value); setError(null); }}
                className={`min-h-11 rounded-lg text-sm font-semibold ${mode === value ? 'bg-lime-400 text-slate-950' : 'text-slate-300'}`}>
                {{ code: 'Room code', open: 'Open rooms', random: 'Random' }[value]}
              </button>
            ))}
          </div>
          {mode === 'open' && <div className="space-y-2 text-sm text-slate-300">
            <button type="button" onClick={() => setRefresh(n => n + 1)} className="min-h-11 text-lime-300">Refresh rooms</button>
            {listStatus && <p role="status">{listStatus}</p>}
            {rooms.length > 0 && <select aria-label="Open lobby" value={selected} onChange={e => setSelected(e.target.value)}
              className="min-h-12 w-full rounded-xl border border-slate-700 bg-[#091628] px-4 text-white">
              {rooms.map(room => <option key={room.code} value={room.code}>{room.code} · {room.players}/{room.capacity} managers</option>)}
            </select>}
          </div>}
          {mode === 'code' && <div>
            <label htmlFor="join-code" className="mb-1.5 block text-sm font-semibold text-slate-200">
              Room Code
            </label>
            <input
              id="join-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, ROOM_CODE_LENGTH))}
              placeholder="ABC234"
              maxLength={ROOM_CODE_LENGTH}
              required
              autoCapitalize="characters"
              className="min-h-[56px] w-full rounded-xl border border-slate-700 bg-[#091628] px-4 text-center font-mono text-2xl font-bold tracking-[0.25em] text-amber-300 placeholder-slate-600 focus:border-lime-400 focus:outline-none"
            />
          </div>}

          <div>
            <label htmlFor="join-nickname" className="mb-1.5 block text-sm font-semibold text-slate-200">
              Your Nickname
            </label>
            <input
              id="join-nickname"
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={NICKNAME_MAX}
              placeholder="Your name"
              required
              className="min-h-[48px] w-full rounded-xl border border-slate-700 bg-[#091628] px-4 text-base text-white placeholder-slate-500 focus:border-lime-400 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-200" role="alert">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || (mode === 'open' && !selected)}
            className="min-h-[54px] w-full rounded-2xl bg-lime-400 px-6 text-lg font-extrabold text-slate-950 transition hover:bg-lime-300 disabled:opacity-50"
          >
            {submitting ? 'Joining…' : mode === 'random' ? 'Join Random Lobby' : 'Join Lobby'}
          </button>
        </form>
      </div>
    </div>
  );
}
