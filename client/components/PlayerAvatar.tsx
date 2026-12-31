import { Plane } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Player } from '../../shared/types.js';

interface PlayerAvatarProps {
  player: Pick<Player, 'name' | 'role' | 'origin' | 'imageUrl'>;
  size?: 'sm' | 'md' | 'lg';
}

const ROLE_BG: Record<Player['role'], string> = {
  batter: 'from-sky-500 to-blue-700',
  bowler: 'from-emerald-500 to-teal-700',
  allrounder: 'from-purple-500 to-indigo-700',
  wicketkeeper: 'from-amber-400 to-orange-600',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function PlayerAvatar({ player, size = 'md' }: PlayerAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [player.imageUrl, player.name]);

  const dims =
    size === 'sm' ? 'h-10 w-10 text-xs' : size === 'lg' ? 'h-20 w-20 text-2xl' : 'h-12 w-12 text-base';

  const showPhoto = Boolean(player.imageUrl && !imgFailed);

  return (
    <div className="relative shrink-0">
      <div
        className={`relative flex ${dims} items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br ${ROLE_BG[player.role]} font-display font-extrabold text-white shadow-lg ${
          player.origin === 'overseas' ? 'ring-2 ring-amber-400/90' : 'ring-1 ring-white/25'
        }`}
      >
        {showPhoto ? (
          <img
            src={player.imageUrl}
            alt={player.name}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover object-top"
          />
        ) : (
          <span>{getInitials(player.name)}</span>
        )}
      </div>
      {player.origin === 'overseas' && (
        <span
          title="Overseas player"
          className="absolute -right-1.5 -top-1.5 flex items-center gap-0.5 rounded-full border border-amber-300/80 bg-slate-950 px-1.5 py-0.5 text-[9px] font-bold leading-none text-amber-300 shadow"
        >
          <Plane className="h-2.5 w-2.5" aria-hidden="true" />
          OS
        </span>
      )}
    </div>
  );
}
