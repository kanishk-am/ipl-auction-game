import { ArrowLeft, Linkedin, Mail } from 'lucide-react';
import { GitHubLink } from '../components/GitHubLink.js';
import { APP_NAME, OWNER_LINKEDIN, OWNER_NAME } from '../../shared/constants.js';

interface ContactPageProps {
  contactEmail: string;
  onBack: () => void;
}

export function ContactPage({ contactEmail, onBack }: ContactPageProps) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-12 pt-6">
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
            Contact Us
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Questions, bug reports, feedback, or takedown inquiries for {APP_NAME}.
          </p>
        </header>

        <section className="space-y-4 text-sm leading-relaxed text-slate-300 sm:text-base">
          <p>
            {APP_NAME} is maintained independently by <strong>{OWNER_NAME}</strong>. You can reach out directly using the channels below:
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-800 bg-[#091628] p-5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-lime-300">
                <Mail className="h-4 w-4" aria-hidden="true" />
                Email
              </div>
              {contactEmail ? (
                <a
                  href={`mailto:${contactEmail}`}
                  className="mt-2 block break-all text-base font-bold text-white underline hover:text-lime-300"
                >
                  {contactEmail}
                </a>
              ) : (
                <p className="mt-2 text-xs text-slate-400">
                  Contact email is not configured on this server yet (set the <code className="text-slate-200">CONTACT_EMAIL</code> environment variable). Please use LinkedIn in the meantime.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#091628] p-5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
                <Linkedin className="h-4 w-4" aria-hidden="true" />
                LinkedIn
              </div>
              <a
                href={OWNER_LINKEDIN}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-block text-base font-bold text-white underline hover:text-sky-300"
              >
                {OWNER_NAME} on LinkedIn
              </a>{' '}
              <GitHubLink className="mt-2 inline-flex items-center gap-2 text-base font-bold text-white underline hover:text-sky-300" />
              <p className="mt-1 text-xs text-slate-400">Opens in a new tab.</p>
            </div>
          </div>
        </section>
      </article>
    </div>
  );
}
