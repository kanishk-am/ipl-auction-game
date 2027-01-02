import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import './styles/index.css';

// Load AdSense unless the visitor chose "Essential Storage Only (No Ads)".
function loadAdSense() {
  try {
    if (localStorage.getItem('kaa_ad_consent_v1') === 'declined') return;
  } catch {
    // storage blocked: no saved choice
  }
  const script = document.createElement('script');
  script.id = 'adsense-lib-script';
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1478791140099914';
  document.head.appendChild(script);
}
loadAdSense();

// Makes the site installable as an app (PWA).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
