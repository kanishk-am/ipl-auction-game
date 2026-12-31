import { ArrowLeft } from 'lucide-react';
import { APP_NAME, OWNER_LINKEDIN, OWNER_NAME } from '../../shared/constants.js';

interface PrivacyPageProps {
  contactEmail: string;
  onBack: () => void;
  onOpenConsent: () => void;
}

export function PrivacyPage({ contactEmail, onBack, onOpenConsent }: PrivacyPageProps) {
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
            Privacy Policy
          </h1>
          <p className="mt-1 text-xs text-slate-400">Last updated: December 2026</p>
        </header>

        <section className="space-y-2">
          <h2 className="font-display text-2xl font-bold uppercase text-lime-300">1. What Data We Store</h2>
          <p>
            {APP_NAME} does not require registration, email addresses, passwords, or phone numbers. When you create or join an auction room:
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>Server Memory:</strong> We temporarily hold your chosen nickname, room code, random participant token, selected team, squad purchases, Playing XI lineup, watch list, and room chat messages in server memory while the room is active. Rooms are automatically deleted after 60 minutes with no connected players, or when the server restarts.
            </li>
            <li>
              <strong>Browser Storage (localStorage):</strong> Your browser stores your active room session (room code, nickname, and participant token so you can rejoin after a refresh), your voice announcer and sound-effect preferences, and your cookie/ad consent choice.
            </li>
            <li>
              <strong>Security Logs &amp; Rate Limiting:</strong> The server temporarily tracks IP addresses in memory for sliding-window rate limiting to prevent abuse on room creation and bidding. Tokens are never written to logs.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-2xl font-bold uppercase text-amber-300">
            2. Third-Party Advertising &amp; Google AdSense
          </h2>
          <p>
            When advertising is enabled on this site, third-party vendors, including Google, use cookies to serve ads based on a user&apos;s prior visits to this website or other websites.
          </p>
          <p>
            Third parties, including Google, may place and read cookies on your browser, or use web beacons and IP addresses to collect information as a result of ad serving on this website.
          </p>
          <p>
            Google&apos;s use of advertising cookies enables it and its partners to serve ads to you based on your visit to this site and/or other sites on the Internet.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-2xl font-bold uppercase text-sky-300">
            3. Opting Out &amp; Managing Consent
          </h2>
          <p>
            You may opt out of personalised advertising at any time by visiting{' '}
            <a
              href="https://www.google.com/settings/ads"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-sky-300 underline hover:text-sky-200"
            >
              Google Ads Settings
            </a>
            . Alternatively, you can opt out of a third-party vendor&apos;s use of cookies for personalised advertising by visiting{' '}
            <a
              href="https://www.aboutads.info/choices/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-sky-300 underline hover:text-sky-200"
            >
              www.aboutads.info
            </a>
            .
          </p>
          <p>
            Visitors from the EEA, the UK, and Switzerland can also review or withdraw their consent at any time using our{' '}
            <button
              type="button"
              onClick={onOpenConsent}
              className="font-semibold text-lime-300 underline hover:text-lime-200"
            >
              Privacy &amp; Cookie Settings
            </button>
            .
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-2xl font-bold uppercase text-white">4. Contact Us</h2>
          <p>
            If you have any questions about this Privacy Policy or your data, contact {OWNER_NAME}
            {contactEmail ? (
              <>
                {' '}at{' '}
                <a href={`mailto:${contactEmail}`} className="font-semibold text-lime-300 underline">
                  {contactEmail}
                </a>
              </>
            ) : null}{' '}
            or via{' '}
            <a
              href={OWNER_LINKEDIN}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-sky-300 underline"
            >
              LinkedIn
            </a>
            .
          </p>
        </section>
      </article>
    </div>
  );
}
