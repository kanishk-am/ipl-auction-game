import { useEffect, useState } from 'react';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

// The browser can fire this before React renders, so it is captured when this file loads.
let savedPrompt: InstallPromptEvent | null = null;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  savedPrompt = event as InstallPromptEvent;
});

const isInstalledApp = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function InstallButton() {
  const [installed, setInstalled] = useState(isInstalledApp);

  useEffect(() => {
    const onInstalled = () => setInstalled(true);
    window.addEventListener('appinstalled', onInstalled);
    return () => window.removeEventListener('appinstalled', onInstalled);
  }, []);

  if (installed) return null;

  const install = async () => {
    const prompt = savedPrompt;
    if (prompt) {
      savedPrompt = null; // a prompt can be used only once
      await prompt.prompt();
      await prompt.userChoice;
      return;
    }
    const isApple = /iphone|ipad|ipod/i.test(navigator.userAgent);
    window.alert(
      isApple
        ? 'To install: tap the Share button, then "Add to Home Screen".'
        : 'To install: open the browser menu, then choose "Install app" or "Add to Home screen". If you already installed it, open it from your home screen.',
    );
  };

  return (
    <button type="button" onClick={() => void install()}>
      Install app
    </button>
  );
}
