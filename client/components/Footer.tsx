import { Linkedin } from 'lucide-react';
import { GitHubLink } from './GitHubLink.js';
import { DISCLAIMER_TEXT, OWNER_LINKEDIN, OWNER_NAME } from '../../shared/constants.js';

export type FooterPageLink = 'about' | 'how-to-play' | 'contact' | 'privacy' | 'terms';

interface FooterProps {
  onNavigate?: (page: FooterPageLink) => void;
  onOpenConsent?: () => void;
}

export function Footer({ onNavigate, onOpenConsent }: FooterProps) {
  const socialClass =
    'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900 text-sky-400 transition hover:border-sky-400 hover:bg-sky-950/60';
  const linkClass =
    'rounded px-1.5 py-1 text-slate-400 transition hover:text-lime-300 focus-visible:text-lime-300';

  const handleLink = (e: React.MouseEvent, page: FooterPageLink) => {
    if (!onNavigate) return;
    e.preventDefault();
    onNavigate(page);
  };

  return (
    <footer className="mt-auto border-t border-slate-800/80 bg-[#050c17]/90 px-4 py-5 text-center text-xs text-slate-400">
      <div className="mx-auto flex max-w-5xl flex-col items-center gap-3">
        <nav aria-label="Footer navigation" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <a href="/about" onClick={(e) => handleLink(e, 'about')} className={linkClass}>
            About
          </a>
          <a href="/how-to-play" onClick={(e) => handleLink(e, 'how-to-play')} className={linkClass}>
            How to Play
          </a>
          <a href="/contact" onClick={(e) => handleLink(e, 'contact')} className={linkClass}>
            Contact
          </a>
          <a href="/privacy" onClick={(e) => handleLink(e, 'privacy')} className={linkClass}>
            Privacy Policy
          </a>
          <a href="/terms" onClick={(e) => handleLink(e, 'terms')} className={linkClass}>
            Terms of Use
          </a>
          {onOpenConsent && (
            <button type="button" onClick={onOpenConsent} className={linkClass}>
              Privacy &amp; Cookie Settings
            </button>
          )}
        </nav>

        <div className="flex flex-col items-center justify-center gap-2 sm:flex-row sm:gap-4">
          <div className="flex shrink-0 flex-wrap items-center justify-center gap-2">
            <span>Made by {OWNER_NAME}</span>
            <a
              href={OWNER_LINKEDIN}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${OWNER_NAME} on LinkedIn`}
              className={socialClass}
            >
              <Linkedin className="h-4 w-4" aria-hidden="true" />
            </a>
            <GitHubLink className={socialClass} iconOnly />
          </div>
          <span className="hidden text-slate-600 sm:inline">•</span>
          <p className="text-slate-500">{DISCLAIMER_TEXT}</p>
        </div>
      </div>
    </footer>
  );
}
