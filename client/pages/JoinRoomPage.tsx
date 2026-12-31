import { ArrowLeft } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { NICKNAME_MAX, NICKNAME_MIN, ROOM_CODE_LENGTH } from '../../shared/constants.js';

interface JoinRoomPageProps {
  initialCode?: string;
  onBack: () => void;
  onSubmit: (code: string, nickname: string) => Promise<{ ok: boolean; error?: string }>;
}

export function JoinRoomPage({ initialCode = '', onBack, onSubmit }: JoinRoomPageProps) {
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [nickname, setNickname] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    const cleanName = nickname.trim();
    if (cleanCode.length !== ROOM_CODE_LENGTH) {
      setError(`Room code must be ${ROOM_CODE_LENGTH} characters.`);
      return;
    }
    if (cleanName.length < NICKNAME_MIN || cleanName.length > NICKNAME_MAX) {
      setError(`Nickname must be ${NICKNAME_MIN} to ${NICKNAME_MAX} characters.`);
      return;
    }
    setError(null);
    setSubmitting(true);
    const res = await onSubmit(cleanCode, cleanName);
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
        <p className="mt-1 text-sm text-slate-400">Enter the 6-character code shared by your host.</p>

        <form onSubmit={handleSubmit} className="room-form mt-6 space-y-4">
          <div>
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
          </div>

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
            disabled={submitting}
            className="min-h-[54px] w-full rounded-2xl bg-lime-400 px-6 text-lg font-extrabold text-slate-950 transition hover:bg-lime-300 disabled:opacity-50"
          >
            {submitting ? 'Joining…' : 'Join Lobby'}
          </button>
        </form>
      </div>
    </div>
  );
}
