import { useCallback, useEffect, useState } from 'react';

export type ConsentChoice = 'unset' | 'personalized' | 'non-personalized' | 'declined';

const CONSENT_KEY = 'kaa_ad_consent_v1';

function loadConsent(): ConsentChoice {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (raw === 'personalized' || raw === 'non-personalized' || raw === 'declined') {
      return raw;
    }
    return 'unset';
  } catch {
    return 'unset';
  }
}

export function useAdConsent(adsEnabled: boolean) {
  const [choice, setChoice] = useState<ConsentChoice>(() => loadConsent());
  const [modalOpen, setModalOpen] = useState(false);

  // Only prompt if AdSense is actually configured and user hasn't chosen yet
  const showBanner = adsEnabled && choice === 'unset' && !modalOpen;

  const saveChoice = useCallback((next: Exclude<ConsentChoice, 'unset'>) => {
    setChoice(next);
    setModalOpen(false);
    try {
      localStorage.setItem(CONSENT_KEY, next);
    } catch {
      // ignore
      return;
    }
    // A script that already loaded can only be removed by reloading the page.
    if (next === 'declined' && document.getElementById('adsense-lib-script')) {
      window.location.reload();
    }
  }, []);

  const openPreferences = useCallback(() => {
    // If Google's certified Privacy & messaging CMP is present, invoke its revocation UI
    const win = window as unknown as {
      googlefc?: { showRevocationMessage?: () => void };
    };
    if (typeof win.googlefc?.showRevocationMessage === 'function') {
      try {
        win.googlefc.showRevocationMessage();
        return;
      } catch {
        // fallback to local modal
      }
    }
    setModalOpen(true);
  }, []);

  useEffect(() => {
    if (!adsEnabled) return;
    const win = window as unknown as {
      adsbygoogle?: { requestNonPersonalizedAds?: number };
    };
    if (choice === 'non-personalized') {
      win.adsbygoogle = win.adsbygoogle || ({} as { requestNonPersonalizedAds?: number });
      win.adsbygoogle.requestNonPersonalizedAds = 1;
    } else if (choice === 'personalized') {
      win.adsbygoogle = win.adsbygoogle || ({} as { requestNonPersonalizedAds?: number });
      win.adsbygoogle.requestNonPersonalizedAds = 0;
    }
  }, [adsEnabled, choice]);

  return {
    choice,
    showBanner,
    modalOpen,
    setModalOpen,
    saveChoice,
    openPreferences,
  };
}
