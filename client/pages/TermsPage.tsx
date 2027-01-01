import { ArrowLeft } from 'lucide-react';
import { APP_NAME, DISCLAIMER_TEXT, OWNER_NAME } from '../../shared/constants.js';

interface TermsPageProps {
  onBack: () => void;
  onNavigate?: (page: 'contact' | 'privacy') => void;
}

export function TermsPage({ onBack, onNavigate }: TermsPageProps) {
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

      <article className="glass-card space-y-6 rounded-3xl p-6 text-sm leading-relaxed text-slate-300 sm:p-8 sm:text-base">
        <header>
          <h1 className="font-display text-4xl font-extrabold uppercase text-white sm:text-5xl">
            Terms of Use
          </h1>
          <p className="mt-1 text-xs text-slate-400">Last updated: December 2026</p>
        </header>

        <section className="rounded-2xl border border-amber-400/40 bg-amber-950/30 p-4 text-amber-100">
          <h2 className="font-display text-xl font-bold uppercase text-amber-300">
            Fan-Made &amp; Non-Affiliation Disclaimer
          </h2>
          <p className="mt-1 text-sm">
            {DISCLAIMER_TEXT} {APP_NAME} is an independent entertainment and strategy game created by {OWNER_NAME}. All player ratings, base prices, and scoring formulas are fictional game mechanics for mock auctions with friends. No real money, wagering, or gambling is involved.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-2xl font-bold uppercase text-lime-300">1. Acceptable Use</h2>
          <p>
            You agree to use {APP_NAME} only for friendly, lawful entertainment. You must not attempt to flood rooms, spam chat, bypass rate limits, impersonate other participants, or send malformed automated requests to disrupt other players&apos; rooms.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-2xl font-bold uppercase text-sky-300">2. Availability &amp; Room Data</h2>
          <p>
            Active auction rooms are stored in server memory and are deleted after 60 minutes of inactivity or upon server restart. We provide the game &ldquo;as is&rdquo; without any guarantee of uninterrupted uptime.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-2xl font-bold uppercase text-white">3. Intellectual Property &amp; Takedowns</h2>
          <p>
            The team badge artwork was made for this app. Team codes and colours, player names and likenesses, and any logos or trademarks visible in images refer to real teams, people and companies and belong to their respective owners. This fan-made game is not affiliated with, sponsored or endorsed by any of them.{' '}
            If you are a rights holder and believe any content should be removed or updated, please{' '}
            {onNavigate ? (
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="font-semibold text-lime-300 underline hover:text-lime-200"
              >
                contact us
              </button>
            ) : (
              'contact us'
            )}{' '}
            and we will respond promptly.
          </p>
        </section>
      </article>
    </div>
  );
}
