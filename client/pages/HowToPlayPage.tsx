import { ArrowLeft, Calculator, Gavel, LayoutGrid, ShieldAlert, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { APP_NAME } from '../../shared/constants.js';
import { ScoreGuide } from '../components/ScoreGuide.js';

interface HowToPlayPageProps {
  onBack: () => void;
  adSlot?: ReactNode;
}

export function HowToPlayPage({ onBack, adSlot }: HowToPlayPageProps) {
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

      <article className="glass-card space-y-8 rounded-3xl p-6 sm:p-8">
        <header>
          <h1 className="font-display text-4xl font-extrabold uppercase text-white sm:text-5xl">
            How to Play {APP_NAME}
          </h1>
          <p className="mt-2 text-sm text-slate-400 sm:text-base">
            A complete guide to room setup, bidding rules, purse protection, Playing XI selection, and final scoring.
          </p>
        </header>

        <section className="space-y-3 text-sm leading-relaxed text-slate-300 sm:text-base">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase text-lime-300">
            <Users className="h-5 w-5" aria-hidden="true" />
            1. Creating & Joining a Room
          </h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Create Room:</strong> The host enters a nickname (2–16 characters) and configures the purse (80, 100, 120, or 150 Cr), squad size (default 18–25), overseas limits (default 8 in squad, 4 in Playing XI), bid timer (10s, 15s, or 20s), player pool size, and optional CPU teams.
            </li>
            <li>
              <strong>Share & Pick Teams:</strong> The server generates a unique 6-character code (excluding look-alike characters O, 0, I, and 1). Friends join using the code or invite link and claim one franchise each. Two players can never claim the same team.
            </li>
            <li>
              <strong>Custom Lists:</strong> Before starting, the host can optionally import a custom CSV or JSON player list for that room, or use the built-in 249-player IPL 2027 roster.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-slate-300 sm:text-base">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase text-amber-300">
            <Gavel className="h-5 w-5" aria-hidden="true" />
            2. Live Bidding & Auction Sets
          </h2>
          <p>
            Players appear in authentic auction set order: <strong>Marquee Set → Capped Batters → Capped All-Rounders → Capped Wicketkeepers → Capped Bowlers → Uncapped &amp; Emerging</strong>. Inside each set, players are shuffled uniquely for each room.
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Bid Increments:</strong> Below 1 Cr, bids rise by <strong>10 L</strong>. From 1 Cr to below 5 Cr, bids rise by <strong>25 L</strong>. At 5 Cr and above, bids rise by <strong>50 L</strong>. The opening bid equals the player&apos;s base price.
            </li>
            <li>
              <strong>Timer &amp; Voice Lead:</strong> Each new lot has a 1.5-second lead so the Web Speech voice announcer can read the player&apos;s name once before the bid countdown runs out. Every accepted bid resets the timer.
            </li>
            <li>
              <strong>Optional RTM</strong> — The player’s listed franchise can match the winning bid. The leader can raise once or hold. If the leader raises, the franchise can match the final offer or decline. A card is spent only on a successful match. Custom player lists have no RTM rights.
            </li>
            <li>
              <strong>Passing &amp; Accelerated Round:</strong> If all eligible teams pass, the lot closes immediately. Unsold players from the main round can be requested by teams for a faster 10-second accelerated round.
            </li>
          </ul>
        </section>

        {adSlot && <div className="my-4">{adSlot}</div>}

        <section className="space-y-3 text-sm leading-relaxed text-slate-300 sm:text-base">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase text-rose-300">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            3. Purse Protection & Squad Rules
          </h2>
          <p>
            To prevent any team from getting stuck unable to finish its minimum squad, the server automatically disables bidding and explains the reason whenever:
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Your team already holds the highest bid on the current player.</li>
            <li>Your squad has reached the maximum squad size (default 25).</li>
            <li>The player is overseas and your squad already has the maximum overseas players (default 8).</li>
            <li>Winning at the next bid would leave less money than required to fill remaining minimum squad slots at the lowest base price.</li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-slate-300 sm:text-base">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase text-sky-300">
            <LayoutGrid className="h-5 w-5" aria-hidden="true" />
            4. Drag-and-Drop Lineup Board
          </h2>
          <p>
            Both during and after the auction (with a 2-minute finalisation window), you can arrange your bought players into <strong>Playing XI (11 batting-order slots)</strong>, <strong>Impact / Bench (5 slots)</strong>, and <strong>Backups</strong>. You can drag and drop, tap-to-swap on phones, mark a Captain and Wicketkeeper, or click <strong>Auto Pick Best XI</strong> to place openers at #1–#2, middle-order and finishers at #3–#6, all-rounders at #7–#8, and bowlers at #9–#11.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-slate-300 sm:text-base">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase text-lime-300">
            <Calculator className="h-5 w-5" aria-hidden="true" />
            5. Scoring & Tie-Breakers
          </h2>
          <ScoreGuide />
        </section>
      </article>
    </div>
  );
}
