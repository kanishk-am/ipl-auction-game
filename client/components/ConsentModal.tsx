import { Shield, X } from 'lucide-react';
import type { ConsentChoice } from '../hooks/useAdConsent.js';

interface ConsentBannerProps {
  visible: boolean;
  onAcceptAll: () => void;
  onNonPersonalized: () => void;
  onManage: () => void;
}

export function ConsentBanner({
  visible,
  onAcceptAll,
  onNonPersonalized,
  onManage,
}: ConsentBannerProps) {
  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Privacy and cookie consent"
      className="fixed bottom-3 left-3 right-3 z-50 mx-auto max-w-3xl rounded-2xl border border-slate-700 bg-[#0b192d]/98 p-4 shadow-2xl backdrop-blur"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-xs leading-relaxed text-slate-300">
          <div className="mb-1 flex items-center gap-1.5 font-bold text-white">
            <Shield className="h-4 w-4 text-lime-400" aria-hidden="true" />
            Privacy &amp; Cookie Choices (EEA / UK / Switzerland)
          </div>
          We use browser storage for your auction session. When ads are enabled, Google and partners may use cookies for ad serving. Choose how you want ads shown.
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={onManage}
            className="min-h-[40px] rounded-xl border border-slate-600 px-3 text-xs font-semibold text-slate-200 hover:border-slate-400"
          >
            Manage
          </button>
          <button
            type="button"
            onClick={onNonPersonalized}
            className="min-h-[40px] rounded-xl border border-slate-600 bg-slate-800 px-3 text-xs font-bold text-white hover:bg-slate-700"
          >
            Non-Personalised
          </button>
          <button
            type="button"
            onClick={onAcceptAll}
            className="min-h-[40px] rounded-xl bg-lime-400 px-4 text-xs font-extrabold text-slate-950 hover:bg-lime-300"
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}

interface ConsentModalProps {
  open: boolean;
  currentChoice: ConsentChoice;
  adsEnabled: boolean;
  onClose: () => void;
  onSelect: (choice: Exclude<ConsentChoice, 'unset'>) => void;
}

export function ConsentModal({
  open,
  currentChoice,
  adsEnabled,
  onClose,
  onSelect,
}: ConsentModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-slate-700 bg-[#0f1f36] p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold uppercase text-white">
            Privacy &amp; Cookie Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy settings"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-300">
          Essential browser storage keeps your room session and audio preferences working.{' '}
          {adsEnabled
            ? 'Choose your advertising cookie preference below:'
            : 'Advertising is currently disabled on this server.'}
        </p>

        <div className="mt-4 space-y-2.5">
          <button
            type="button"
            onClick={() => onSelect('personalized')}
            className={`w-full rounded-2xl border p-3 text-left transition ${
              currentChoice === 'personalized'
                ? 'border-lime-400 bg-lime-950/35'
                : 'border-slate-700 bg-[#091628] hover:border-slate-500'
            }`}
          >
            <div className="text-sm font-bold text-white">Allow Personalised Ads</div>
            <div className="text-xs text-slate-400">
              Google and partners may use cookies to show relevant ads.
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelect('non-personalized')}
            className={`w-full rounded-2xl border p-3 text-left transition ${
              currentChoice === 'non-personalized'
                ? 'border-lime-400 bg-lime-950/35'
                : 'border-slate-700 bg-[#091628] hover:border-slate-500'
            }`}
          >
            <div className="text-sm font-bold text-white">Non-Personalised Ads Only</div>
            <div className="text-xs text-slate-400">
              Ads are shown without personalised interest profiling.
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelect('declined')}
            className={`w-full rounded-2xl border p-3 text-left transition ${
              currentChoice === 'declined'
                ? 'border-lime-400 bg-lime-950/35'
                : 'border-slate-700 bg-[#091628] hover:border-slate-500'
            }`}
          >
            <div className="text-sm font-bold text-white">Essential Storage Only (No Ads)</div>
            <div className="text-xs text-slate-400">
              Do not load third-party advertising scripts.
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
