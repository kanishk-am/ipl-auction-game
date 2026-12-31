import { ArrowLeft, Gavel, Linkedin, ShieldCheck, Users } from 'lucide-react';
import { GitHubLink } from '../components/GitHubLink.js';
import { APP_NAME, DISCLAIMER_TEXT, OWNER_LINKEDIN, OWNER_NAME } from '../../shared/constants.js';

interface InfoPageProps {
  onBack: () => void;
  onNavigate?: (page: 'home' | 'about' | 'how-to-play' | 'contact' | 'privacy' | 'terms') => void;
}

export function AboutPage({ onBack, onNavigate }: InfoPageProps) {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-12 pt-6">
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-sm font-medium text-slate-300 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Home
      </button>

      <article className="glass-card space-y-6 rounded-3xl p-6 sm:p-8">
        <header>
          <h1 className="font-display text-4xl font-extrabold uppercase text-white sm:text-5xl">
            About {APP_NAME}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Built by {OWNER_NAME} · Free real-time multiplayer cricket auction game
          </p>
        </header>

        <section className="space-y-3 text-sm leading-relaxed text-slate-300 sm:text-base">
          <h2 className="font-display text-2xl font-bold uppercase text-lime-300">What This Game Does</h2>
          <p>
            {APP_NAME} is a free, browser-based multiplayer cricket player auction game designed for friends to play together in real time across phones, tablets, and desktops without creating an account or signing in.
          </p>
          <p>
            One player creates a private 6-character room, chooses the purse, squad limits, bid timer, and optional computer-controlled (CPU) teams, and shares the invite link. Players join, claim a franchise, bid live against a server-synchronized countdown, organize their squad on a drag-and-drop Playing XI board, and receive a full post-auction score breakdown and ranking.
          </p>
        </section>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800 bg-[#091628] p-4">
            <Gavel className="h-6 w-6 text-amber-400" aria-hidden="true" />
            <h3 className="mt-2 font-bold text-white">Server-Authoritative Bidding</h3>
            <p className="mt-1 text-xs text-slate-400">
              All purses, bid increments, overseas caps, and countdowns are validated on the Node.js + Socket.IO server so refreshing or double-tapping cannot break rules.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-[#091628] p-4">
            <Users className="h-6 w-6 text-lime-400" aria-hidden="true" />
            <h3 className="mt-2 font-bold text-white">Zero Sign-Up Needed</h3>
            <p className="mt-1 text-xs text-slate-400">
              No email, phone number, or password is required. Just enter a nickname and join a room with friends.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-[#091628] p-4">
            <ShieldCheck className="h-6 w-6 text-sky-400" aria-hidden="true" />
            <h3 className="mt-2 font-bold text-white">Built for Fair Play</h3>
            <p className="mt-1 text-xs text-slate-400">
              Includes automatic purse reserve protection, role-based Auto-Pick XI, and a transparent scoring formula.
            </p>
          </div>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-slate-300 sm:text-base">
          <h2 className="font-display text-2xl font-bold uppercase text-amber-300">About the Creator</h2>
          <p>
            {APP_NAME} was designed and engineered by <strong>{OWNER_NAME}</strong>. If you have feedback, feature suggestions, or bug reports, you can reach out via LinkedIn or the{' '}
            {onNavigate ? (
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="font-semibold text-lime-300 underline hover:text-lime-200"
              >
                Contact page
              </button>
            ) : (
              'Contact page'
            )}
            .
          </p>
          <a
            href={OWNER_LINKEDIN}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-[#091628] px-4 text-sm font-semibold text-sky-300 hover:border-sky-400"
          >
            <Linkedin className="h-4 w-4" aria-hidden="true" />
            Connect with {OWNER_NAME} on LinkedIn
          </a>{' '}
          <GitHubLink className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-[#091628] px-4 text-sm font-semibold text-sky-300 hover:border-sky-400" />
        </section>

        <p className="rounded-xl border border-slate-800 bg-[#091628] px-4 py-3 text-xs text-slate-400">
          {DISCLAIMER_TEXT}
        </p>
      </article>
    </div>
  );
}
