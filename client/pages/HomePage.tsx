import { Gavel, LayoutGrid, Mic, ShieldCheck, Radio, Trophy, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { APP_NAME } from '../../shared/constants.js';
import type { SavedSession } from '../hooks/useAuctionSocket.js';
import { StadiumBackdrop } from '../components/StadiumBackdrop.js';

interface HomePageProps {
  savedSession: SavedSession | null;
  onCreate: () => void;
  onJoin: () => void;
  onRejoin: () => void;
  adSlot?: ReactNode;
}

const HOME_TEAMS = [
  ['CSK', 'Chennai Supreme Kings', '/logos/chennai.svg'],
  ['MI', 'Mumbai Icons', '/logos/mumbai.svg'],
  ['RCB', 'Royal Champions Bengaluru', '/logos/bengaluru.svg'],
  ['KKR', 'Kolkata King Riders', '/logos/kolkata.svg'],
  ['SRH', 'Sun Raiders Hyderabad', '/logos/hyderabad.svg'],
  ['RR', 'Rajasthan Rulers', '/logos/rajasthan.svg'],
  ['DC', 'Delhi Commanders', '/logos/delhi.svg'],
  ['PBKS', 'Punjab Brave Kings', '/logos/punjab.svg'],
  ['GT', 'Gujarat Thunders', '/logos/gujarat.svg'],
  ['LSG', 'Lucknow Star Gladiators', '/logos/lucknow.svg'],
];

export function HomePage({ savedSession, onCreate, onJoin, onRejoin, adSlot }: HomePageProps) {
  return (
    <div className="stadium-home mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 pb-8 pt-4 sm:px-6 sm:pt-10">
      {savedSession && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-lime-400/45 bg-lime-950/40 px-4 py-3 shadow-lg">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold text-white">
              {savedSession.leftAuction ? 'You left the auction' : 'Your saved auction'}
            </h2>
            <p className="mt-1 break-words text-sm text-slate-300">
              Room <span className="font-mono font-bold tracking-wider text-lime-300">{savedSession.code}</span>
              {savedSession.nickname && ` · ${savedSession.nickname}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onRejoin}
            className="min-h-[44px] w-full rounded-xl bg-lime-400 px-4 py-2 text-sm font-extrabold text-slate-950 transition hover:bg-lime-300 active:scale-[0.98] sm:w-auto"
          >
            Rejoin auction
          </button>
        </div>
      )}

      <div className="arena-hero glass-card relative overflow-hidden rounded-3xl p-6 text-center shadow-2xl sm:p-10">
        <StadiumBackdrop />
        <div className="cover-copy relative max-w-2xl">
          <div className="mb-3 inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-widest text-amber-300">
            <Radio className="h-4 w-4" aria-hidden="true" />
            10-Team Live IPL Mock Auction
          </div>
          <h1 className="font-display text-5xl font-black uppercase tracking-tight text-white sm:text-7xl">
            {APP_NAME}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-lg">
            Create a private IPL auction room, bid live with friends in real auction set order, build your 18–25 player squad, and pick your Playing XI.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-slate-300 sm:text-xs">
            <span className="rounded-full border border-slate-700/80 bg-[#081527] px-3 py-1">10 IPL Franchises</span>
            <span className="rounded-full border border-slate-700/80 bg-[#081527] px-3 py-1">Squad: 18–25 Players</span>
            <span className="rounded-full border border-slate-700/80 bg-[#081527] px-3 py-1">Max 8 Overseas (4 in XI)</span>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={onCreate}
              className="flex min-h-[56px] items-center justify-center gap-2.5 rounded-2xl bg-lime-400 px-6 py-4 text-lg font-extrabold text-slate-950 shadow-lg shadow-lime-500/25 transition hover:bg-lime-300 active:scale-[0.98]"
            >
              <Gavel className="h-5 w-5" aria-hidden="true" />
              Create Room
            </button>
            <button
              type="button"
              onClick={onJoin}
              className="flex min-h-[56px] items-center justify-center gap-2.5 rounded-2xl border border-slate-600/80 bg-[#09182c] px-6 py-4 text-lg font-bold text-white transition hover:border-lime-400/60 hover:bg-[#112645] active:scale-[0.98]"
            >
              <Users className="h-5 w-5 text-lime-400" aria-hidden="true" />
              Join Room
            </button>
          </div>
        </div>
      </div>

      <section className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-5" aria-label="Teams">
        {HOME_TEAMS.map(([code, fullName, logo]) => (
          <div key={code} className="glass-card flex flex-col items-center rounded-2xl p-3 text-center">
            <img src={logo} alt="" width={56} height={56} />
            <div className="mt-1 text-sm font-extrabold text-white">{code}</div>
            <div className="text-[11px] leading-tight text-slate-400">{fullName}</div>
          </div>
        ))}
      </section>

      <section className="mt-8 sm:mt-10" aria-labelledby="how-to-play">
        <h2 id="how-to-play" className="font-display text-center text-2xl font-bold uppercase tracking-wide text-slate-200 sm:text-3xl">
          How to Play
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          {[
            {
              step: '01',
              title: 'Create & Share',
              desc: 'Host picks rules and shares a 6-character code or WhatsApp link. Friends pick their IPL teams in the lobby.',
            },
            {
              step: '02',
              title: 'Bid Live',
              desc: 'Voice announces each player once. Bid with smart purse protection, jump bids, watch list, and optional CPU teams.',
            },
            {
              step: '03',
              title: 'Pick XI & Win',
              desc: 'Drag and drop your squad into a Playing XI, bench, and backups. Teams are scored and ranked automatically.',
            },
          ].map((item) => (
            <div key={item.step} className="arena-step glass-card rounded-2xl p-4 transition hover:border-slate-600 sm:p-5">
              <div className="font-display text-3xl font-black text-amber-400 tabular-nums">{item.step}</div>
              <h3 className="mt-1 text-base font-bold text-white sm:text-lg">{item.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400 sm:text-sm">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {adSlot}

      <section className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3" aria-label="Features">
        {[
          { icon: Mic, label: 'Voice Announcer' },
          { icon: LayoutGrid, label: 'Drag & Drop XI Board' },
          { icon: ShieldCheck, label: 'Server-Verified Rules' },
          { icon: Trophy, label: 'Shareable Result Card' },
        ].map(({ icon: Icon, label }) => (
          <div
            key={label}
            className="flex items-center gap-2.5 rounded-xl border border-slate-800/90 bg-[#0b192d]/85 px-3 py-2.5 text-xs font-semibold text-slate-300 sm:text-sm"
          >
            <Icon className="h-4 w-4 shrink-0 text-lime-400" aria-hidden="true" />
            <span className="truncate">{label}</span>
          </div>
        ))}
      </section>
    </div>
  );
}
