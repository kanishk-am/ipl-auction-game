import { useCallback, useRef, useState } from 'react';

const SOUND_KEY = 'kaa_sound_enabled';

function loadSoundEnabled(): boolean {
  try {
    const val = localStorage.getItem(SOUND_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function useSoundEffects() {
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => loadSoundEnabled());
  const ctxRef = useRef<AudioContext | null>(null);

  const setSoundEnabled = useCallback((enabled: boolean) => {
    setSoundEnabledState(enabled);
    try {
      localStorage.setItem(SOUND_KEY, String(enabled));
    } catch {
      // ignore
    }
  }, []);

  const playTone = useCallback(
    (freq: number, durationMs: number, type: OscillatorType = 'sine', gainVal = 0.08, delayMs = 0) => {
      if (!soundEnabled || typeof window === 'undefined') return;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!ctxRef.current) ctxRef.current = new AudioCtx();
        const ctx = ctxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime + delayMs / 1000);
        gain.gain.setValueAtTime(0.0001, ctx.currentTime + delayMs / 1000);
        gain.gain.exponentialRampToValueAtTime(gainVal, ctx.currentTime + delayMs / 1000 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + (delayMs + durationMs) / 1000);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + delayMs / 1000);
        osc.stop(ctx.currentTime + (delayMs + durationMs + 30) / 1000);
      } catch {
        // ignore audio errors
      }
    },
    [soundEnabled],
  );

  const playBid = useCallback(() => playTone(620, 80, 'triangle', 0.06), [playTone]);
  const playSold = useCallback((won: boolean) => {
    if (!soundEnabled) return;
    const hammer = new Audio('/auction-gavel.wav');
    hammer.volume = 0.8;
    void hammer.play().catch(() => {});
    if (won) {
      playTone(185, 90, 'triangle', 0.10);
      playTone(740, 180, 'sine', 0.075, 85);
      playTone(1110, 430, 'sine', 0.085, 200);
      return;
    }
    playTone(523.25, 140, 'triangle', 0.08, 0);
    playTone(659.25, 140, 'triangle', 0.08, 90);
    playTone(783.99, 260, 'triangle', 0.09, 180);
  }, [playTone, soundEnabled]);
  const playUnsold = useCallback(() => {
    playTone(260, 160, 'sine', 0.06, 0);
    playTone(210, 220, 'sine', 0.05, 120);
  }, [playTone]);
  const playWatchAlert = useCallback(() => {
    playTone(880, 100, 'sine', 0.07, 0);
    playTone(1046.5, 160, 'sine', 0.08, 110);
  }, [playTone]);
  const playTick = useCallback(() => playTone(440, 45, 'sine', 0.03), [playTone]);

  return {
    soundEnabled,
    setSoundEnabled,
    playBid,
    playSold,
    playUnsold,
    playWatchAlert,
    playTick,
  };
}
