import { useCallback, useEffect, useRef, useState } from 'react';

export interface VoiceSettings {
  enabled: boolean;
  volume: number; // 0..1
  rate: number; // 0.7..1.4
}

const STORAGE_KEY = 'kaa_voice_settings';

function loadSettings(): VoiceSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { enabled: true, volume: 0.9, rate: 1.0 };
    const parsed = JSON.parse(raw) as Partial<VoiceSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      volume: typeof parsed.volume === 'number' ? Math.max(0, Math.min(1, parsed.volume)) : 0.9,
      rate: typeof parsed.rate === 'number' ? Math.max(0.7, Math.min(1.4, parsed.rate)) : 1.0,
    };
  } catch {
    return { enabled: true, volume: 0.9, rate: 1.0 };
  }
}

function pickPreferredVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const enIN = voices.find((v) => v.lang.toLowerCase() === 'en-in');
  if (enIN) return enIN;
  const anyEn = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
  if (anyEn) return anyEn;
  return voices[0];
}

export function useVoiceAnnouncer() {
  const supported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const [settings, setSettings] = useState<VoiceSettings>(() => loadSettings());
  const [blocked, setBlocked] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const lastAnnouncedLotIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    const load = () => {
      const list = synth.getVoices();
      if (list.length) setVoices(list);
    };
    load();
    synth.addEventListener?.('voiceschanged', load);
    return () => {
      synth.removeEventListener?.('voiceschanged', load);
    };
  }, [supported]);

  const updateSettings = useCallback((patch: Partial<VoiceSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      if (!next.enabled && supported) {
        window.speechSynthesis.cancel();
      }
      return next;
    });
  }, [supported]);

  const speakText = useCallback(
    (text: string, force = false) => {
      if (!supported) return;
      if (!force && !settings.enabled) return;
      try {
        const synth = window.speechSynthesis;
        synth.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        const voice = pickPreferredVoice(voices.length ? voices : synth.getVoices());
        if (voice) {
          utter.voice = voice;
          utter.lang = voice.lang;
        } else {
          utter.lang = 'en-IN';
        }
        utter.volume = settings.volume;
        utter.rate = settings.rate;
        utter.onstart = () => {
          setBlocked(false);
          setUnlocked(true);
        };
        utter.onerror = (ev) => {
          if (ev.error === 'not-allowed' || ev.error === 'audio-busy') {
            setBlocked(true);
          }
        };
        synth.speak(utter);
      } catch {
        setBlocked(true);
      }
    },
    [supported, settings.enabled, settings.volume, settings.rate, voices],
  );

  /**
   * Speaks a new auction lot's player name EXACTLY ONCE per lotId.
   * Re-renders, bids, reconnects, and tab switches will never repeat the same lotId.
   */
  const announceLotOnce = useCallback(
    (lotId: string, spokenText: string) => {
      if (!supported || !settings.enabled) return;
      if (lastAnnouncedLotIdRef.current === lotId) return;
      lastAnnouncedLotIdRef.current = lotId;
      speakText(spokenText, false);
    },
    [supported, settings.enabled, speakText],
  );

  const unlockVoice = useCallback(() => {
    if (!supported) return;
    setBlocked(false);
    speakText('Voice announcements enabled', true);
  }, [supported, speakText]);

  return {
    supported,
    settings,
    blocked,
    unlocked,
    updateSettings,
    announceLotOnce,
    announceSold: () => speakText('Sold!'),
    unlockVoice,
    testVoice: () => speakText('Aarav Deshmukh', true),
  };
}
