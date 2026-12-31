import { useEffect, useState } from 'react';
import { APP_NAME, OWNER_NAME } from '../../shared/constants.js';

export interface SiteMeta {
  appName: string;
  ownerName: string;
  publicUrl: string;
  contactEmail: string;
  adsensePublisherId: string;
  adsenseSlots: {
    home: string;
    howToPlay: string;
    results: string;
  };
  totalPlayers: number;
  totalTeams: number;
}

const DEFAULT_META: SiteMeta = {
  appName: APP_NAME,
  ownerName: OWNER_NAME,
  publicUrl: '',
  contactEmail: '',
  adsensePublisherId: '',
  adsenseSlots: { home: '', howToPlay: '', results: '' },
  totalPlayers: 249,
  totalTeams: 10,
};

export function useSiteMeta(): SiteMeta {
  const [meta, setMeta] = useState<SiteMeta>(DEFAULT_META);

  useEffect(() => {
    fetch(`${import.meta.env.VITE_SERVER_URL || ''}/api/meta`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: Partial<SiteMeta> | null) => {
        if (data) setMeta((prev) => ({ ...prev, ...data }));
      })
      .catch(() => {});
  }, []);

  return meta;
}

export function setPageSeo(title: string, description: string): void {
  if (typeof document === 'undefined') return;
  document.title = title;
  let metaDesc = document.querySelector('meta[name="description"]');
  if (!metaDesc) {
    metaDesc = document.createElement('meta');
    metaDesc.setAttribute('name', 'description');
    document.head.appendChild(metaDesc);
  }
  metaDesc.setAttribute('content', description);
}
