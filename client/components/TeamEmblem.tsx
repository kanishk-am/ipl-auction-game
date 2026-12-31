import { useEffect, useState } from 'react';

interface TeamEmblemProps {
  emblem: string;
  primaryColor: string;
  secondaryColor: string;
  logoUrl?: string;
  name?: string;
  size?: number;
  className?: string;
}

export function TeamEmblem({
  emblem,
  primaryColor,
  secondaryColor,
  logoUrl,
  name = 'Team logo',
  size = 32,
  className = '',
}: TeamEmblemProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  if (logoUrl && !imgFailed) {
    return (
      <div
        style={{ width: size, height: size, borderColor: `${primaryColor}66` }}
        className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-slate-950/90 p-0.5 shadow ${className}`}
      >
        <img
          src={logoUrl}
          alt={name}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`grad-${emblem}-${primaryColor.slice(1)}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={primaryColor} />
          <stop offset="100%" stopColor={secondaryColor} />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx="10"
        fill={`url(#grad-${emblem}-${primaryColor.slice(1)})`}
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1.5"
      />
      {emblem === 'bolt' && (
        <path d="M22 7L11 22h8l-1 11 11-15h-8l1-11z" fill="#ffffff" fillOpacity="0.95" />
      )}
      {emblem === 'crown' && (
        <path d="M8 27l3-13 6 6 3-8 3 8 6-6 3 13H8z" fill="#ffffff" fillOpacity="0.95" />
      )}
      {emblem === 'shield' && (
        <path d="M20 7l10 4v8c0 6.5-4.3 11.4-10 14-5.7-2.6-10-7.5-10-14v-8l10-4z" fill="none" stroke="#ffffff" strokeWidth="2.6" strokeLinejoin="round" />
      )}
      {emblem === 'star' && (
        <path d="M20 8l3.5 7.2 7.9 1.1-5.7 5.5 1.4 7.9L20 26l-7.1 3.7 1.4-7.9-5.7-5.5 7.9-1.1L20 8z" fill="#ffffff" fillOpacity="0.95" />
      )}
      {emblem === 'wave' && (
        <path d="M8 22c3-5 6-5 9 0s6 5 9 0 4-3 6-1" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
      )}
      {emblem === 'wing' && (
        <path d="M9 26c4-9 11-14 22-14-3 7-7 12-13 15l-9-1z" fill="#ffffff" fillOpacity="0.95" />
      )}
      {emblem === 'peak' && (
        <path d="M8 28l9-15 5 8 4-5 6 12H8z" fill="#ffffff" fillOpacity="0.95" />
      )}
      {emblem === 'diamond' && (
        <path d="M20 7l11 13-11 13L9 20 20 7z" fill="#ffffff" fillOpacity="0.92" />
      )}
    </svg>
  );
}
