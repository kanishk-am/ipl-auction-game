import { useEffect, useRef } from 'react';
import type { ConsentChoice } from '../hooks/useAdConsent.js';

interface AdUnitProps {
  publisherId: string;
  slotId: string;
  consent: ConsentChoice;
  className?: string;
}

/**
 * Policy-compliant Google AdSense manual ad unit:
 * - Renders NOTHING when publisherId or slotId is empty, or if user declined ads.
 * - Reserves vertical space to prevent layout shift (CLS).
 * - Clearly labeled "Advertisement" with no fake buttons, arrows, or auto-refresh.
 */
export function AdUnit({ publisherId, slotId, consent, className = '' }: AdUnitProps) {
  const pushedRef = useRef(false);

  const shouldRender =
    Boolean(publisherId) &&
    Boolean(slotId) &&
    consent !== 'declined' &&
    consent !== 'unset';

  useEffect(() => {
    if (!shouldRender) return;

    // Load AdSense script once if not already present
    const scriptId = 'adsense-lib-script';
    if (!document.getElementById(scriptId)) {
      const s = document.createElement('script');
      s.id = scriptId;
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(publisherId)}`;
      document.head.appendChild(s);
    }

    if (!pushedRef.current) {
      pushedRef.current = true;
      try {
        const win = window as unknown as { adsbygoogle?: unknown[] };
        win.adsbygoogle = win.adsbygoogle || [];
        win.adsbygoogle.push({});
      } catch {
        // ignore adblock or script load delay
      }
    }
  }, [shouldRender, publisherId, slotId]);

  if (!shouldRender) return null;

  return (
    <aside
      aria-label="Advertisement"
      className={`my-6 rounded-2xl border border-slate-800/80 bg-[#091628]/70 p-3 text-center ${className}`}
    >
      <div className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
        Advertisement
      </div>
      <div className="min-h-[100px] w-full overflow-hidden">
        <ins
          className="adsbygoogle block"
          style={{ display: 'block' }}
          data-ad-client={publisherId}
          data-ad-slot={slotId}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
}
