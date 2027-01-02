import { MotionConfig } from 'framer-motion';
import { WifiOff, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { APP_NAME, OWNER_NAME } from '../shared/constants.js';
import { AdUnit } from './components/AdUnit.js';
import { ConsentBanner, ConsentModal } from './components/ConsentModal.js';
import { Footer, type FooterPageLink } from './components/Footer.js';
import { useAdConsent } from './hooks/useAdConsent.js';
import { useAuctionSocket } from './hooks/useAuctionSocket.js';
import { setPageSeo, useSiteMeta } from './hooks/useSiteMeta.js';
import { useSoundEffects } from './hooks/useSoundEffects.js';
import { useVoiceAnnouncer } from './hooks/useVoiceAnnouncer.js';
import { AboutPage } from './pages/AboutPage.js';
import { AuctionPage } from './pages/AuctionPage.js';
import { ContactPage } from './pages/ContactPage.js';
import { CreateRoomPage } from './pages/CreateRoomPage.js';
import { HomePage } from './pages/HomePage.js';
import { InstallButton } from './components/InstallButton.js';
import { HowToPlayPage } from './pages/HowToPlayPage.js';
import { JoinRoomPage } from './pages/JoinRoomPage.js';
import { LineupBoardPage } from './pages/LineupBoardPage.js';
import { LobbyPage } from './pages/LobbyPage.js';
import { PrivacyPage } from './pages/PrivacyPage.js';
import { ResultsPage } from './pages/ResultsPage.js';
import { TermsPage } from './pages/TermsPage.js';

type RouteView =
  | 'home'
  | 'create'
  | 'join'
  | 'about'
  | 'how-to-play'
  | 'contact'
  | 'privacy'
  | 'terms';

function viewFromPath(pathname: string): RouteView {
  if (pathname === '/about') return 'about';
  if (pathname === '/how-to-play') return 'how-to-play';
  if (pathname === '/contact') return 'contact';
  if (pathname === '/privacy') return 'privacy';
  if (pathname === '/terms') return 'terms';
  return 'home';
}

function pathFromView(v: RouteView): string {
  if (v === 'about' || v === 'how-to-play' || v === 'contact' || v === 'privacy' || v === 'terms') {
    return `/${v}`;
  }
  return '/';
}

export function App() {
  const siteMeta = useSiteMeta();
  const adsEnabled = Boolean(siteMeta.adsensePublisherId);
  const consent = useAdConsent(adsEnabled);
  const auction = useAuctionSocket();
  const voice = useVoiceAnnouncer();
  const sfx = useSoundEffects();

  const [view, setView] = useState<RouteView>(() =>
    typeof window !== 'undefined' ? viewFromPath(window.location.pathname) : 'home',
  );
  const [joinCodePrefill, setJoinCodePrefill] = useState('');
  const [lineupOverlayOpen, setLineupOverlayOpen] = useState(false);

  const navigate = useCallback((next: RouteView) => {
    setView(next);
    const targetPath = pathFromView(next);
    if (typeof window !== 'undefined' && window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  useEffect(() => {
    const onPop = () => setView(viewFromPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Pre-fill room code from ?join=XXXXXX invite link
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('join');
    if (code) {
      setJoinCodePrefill(code.toUpperCase());
      setView('join');
    }
  }, []);

  const room = auction.snapshot?.room ?? null;
  const me = auction.snapshot?.me ?? null;
  const lastSold = useRef<string | null>(null);
  const lot = room?.currentLot;
  const [showJump, setShowJump] = useState(false);
  const previousBid = useRef({ id: '', count: 0 });
  useEffect(() => {
    if (lot && previousBid.current.id === lot.lotId && lot.bidCount > previousBid.current.count) sfx.playBid();
    previousBid.current = { id: lot?.lotId ?? '', count: lot?.bidCount ?? 0 };
  }, [lot, sfx.playBid]);
  useEffect(() => {
    if (lot?.status !== 'sold') return;
    const key = `${room?.code}/${lot.lotId}`;
    if (lastSold.current === key) return;
    lastSold.current = key;
    voice.announceSold();
    sfx.playSold(Boolean(me?.teamId && lot.leadingTeamId === me.teamId));
  }, [room?.code, lot, me?.teamId, voice.announceSold, sfx.playSold]);

  // Unique page title & description per view/phase
  useEffect(() => {
    if (room && me) {
      const phaseLabel =
        room.phase === 'lobby'
          ? `Lobby ${room.code}`
          : room.phase === 'results'
            ? `Results ${room.code}`
            : `Live Auction ${room.code}`;
      setPageSeo(
        `${phaseLabel} — ${APP_NAME}`,
        `Private multiplayer cricket auction room ${room.code}.`,
      );
      return;
    }

    const seoMap: Record<RouteView, { title: string; desc: string }> = {
      home: {
        title: `${APP_NAME} — Real-Time Multiplayer Cricket Auction Game`,
        desc: 'Create a private IPL auction room, bid live with friends in real-time, build your 18–25 player squad, and pick your Playing XI.',
      },
      create: {
        title: `Create Room — ${APP_NAME}`,
        desc: 'Configure purse, squad limits, overseas cap, and bid timer for your private cricket auction room.',
      },
      join: {
        title: `Join Room — ${APP_NAME}`,
        desc: 'Enter a 6-character room code to join your friends in a live cricket player auction.',
      },
      about: {
        title: `About — ${APP_NAME}`,
        desc: `Learn about ${APP_NAME}, built by ${OWNER_NAME}, and how the real-time multiplayer cricket auction engine works.`,
      },
      'how-to-play': {
        title: `How to Play — ${APP_NAME}`,
        desc: `Complete guide to ${APP_NAME}: room rules, bid increments, purse protection, Playing XI drag-and-drop, and scoring formula.`,
      },
      contact: {
        title: `Contact — ${APP_NAME}`,
        desc: `Get in touch with ${OWNER_NAME} for feedback, bug reports, or inquiries regarding ${APP_NAME}.`,
      },
      privacy: {
        title: `Privacy Policy — ${APP_NAME}`,
        desc: `Privacy Policy for ${APP_NAME}, including browser storage, Google AdSense cookies, and ad personalization opt-out.`,
      },
      terms: {
        title: `Terms of Use — ${APP_NAME}`,
        desc: `Terms of Use and fan-made non-affiliation disclaimer for ${APP_NAME}.`,
      },
    };
    const meta = seoMap[view];
    setPageSeo(meta.title, meta.desc);
  }, [view, room, me]);

  const handleFooterNavigate = (page: FooterPageLink) => {
    navigate(page);
  };

  const renderInfoPage = () => {
    if (view === 'about') {
      return <AboutPage onBack={() => navigate('home')} onNavigate={(p) => navigate(p)} />;
    }
    if (view === 'how-to-play') {
      return (
        <HowToPlayPage
          onBack={() => navigate('home')}
          adSlot={
            <AdUnit
              publisherId={siteMeta.adsensePublisherId}
              slotId={siteMeta.adsenseSlots.howToPlay}
              consent={consent.choice}
            />
          }
        />
      );
    }
    if (view === 'contact') {
      return <ContactPage contactEmail={siteMeta.contactEmail} onBack={() => navigate('home')} />;
    }
    if (view === 'privacy') {
      return (
        <PrivacyPage
          contactEmail={siteMeta.contactEmail}
          onBack={() => navigate('home')}
          onOpenConsent={consent.openPreferences}
        />
      );
    }
    if (view === 'terms') {
      return (
        <TermsPage
          onBack={() => navigate('home')}
          onNavigate={(p) => navigate(p)}
        />
      );
    }
    return null;
  };

  const renderContent = () => {
    const infoPage = renderInfoPage();
    if (infoPage) return infoPage;

    if (!room || !me) {
      if (view === 'create') {
        return (
          <CreateRoomPage
            onBack={() => navigate('home')}
            onSubmit={async (nickname, settings) => {
              const res = await auction.createRoom(nickname, settings);
              return res;
            }}
          />
        );
      }
      if (view === 'join') {
        return (
          <JoinRoomPage
            initialCode={joinCodePrefill}
            onBack={() => navigate('home')}
            onSubmit={async (code, nickname, match) => {
              const res = await auction.joinRoom(code, nickname, match);
              return res;
            }}
          />
        );
      }
      return (
        <HomePage
          savedSession={auction.savedSession}
          onCreate={() => navigate('create')}
          onJoin={() => navigate('join')}
          onRejoin={() => auction.rejoinSavedRoom()}
          adSlot={
            <AdUnit
              publisherId={siteMeta.adsensePublisherId}
              slotId={siteMeta.adsenseSlots.home}
              consent={consent.choice}
            />
          }
        />
      );
    }

    if (room.phase === 'lobby') {
      return (
        <LobbyPage
          room={room}
          me={me}
          voiceSupported={voice.supported}
          onSelectTeam={auction.selectTeam}
          onKick={auction.kickParticipant}
          onStartAuction={auction.startAuction}
          onTestVoice={voice.unlockVoice}
          onImportPlayers={auction.importPlayers}
          onToggleRetention={auction.toggleRetention}
          onEdit={auction.updateRoomSettings}
          onLeave={auction.leaveRoomLocal}
        />
      );
    }

    if (room.phase === 'lineup_finalize') {
      return (
        <LineupBoardPage
          room={room}
          me={me}
          clockOffsetMs={auction.clockOffsetMs}
          isFinalizePhase={true}
          onSaveLineup={auction.updateLineup}
          onToggleReady={auction.markLineupReady}
        />
      );
    }

    if (room.phase === 'results') {
      return (
        <ResultsPage
          room={room}
          me={me}
          onRestart={auction.restartAuction}
          onNotify={(msg) => auction.showToast(msg, 'success')}
          adSlot={
            <AdUnit
              publisherId={siteMeta.adsensePublisherId}
              slotId={siteMeta.adsenseSlots.results}
              consent={consent.choice}
            />
          }
        />
      );
    }

    if (lineupOverlayOpen) {
      return (
        <LineupBoardPage
          room={room}
          me={me}
          clockOffsetMs={auction.clockOffsetMs}
          isFinalizePhase={false}
          onBack={() => setLineupOverlayOpen(false)}
          onSaveLineup={auction.updateLineup}
        />
      );
    }

    return (
      <AuctionPage
        room={room}
        me={me}
        clockOffsetMs={auction.clockOffsetMs}
        reconnecting={auction.reconnecting}
        voiceSupported={voice.supported}
        voiceSettings={voice.settings}
        voiceBlocked={voice.blocked}
        soundEnabled={sfx.soundEnabled}
        onUpdateVoiceSettings={voice.updateSettings}
        onUnlockVoice={voice.unlockVoice}
        onToggleSound={() => sfx.setSoundEnabled(!sfx.soundEnabled)}
        onBid={auction.placeBid}
        onPass={auction.passLot}
        onVoteSkip={auction.voteSkip}
        onTogglePause={auction.togglePause}
        onEndEarly={auction.endAuctionEarly}
        onRtmAction={auction.respondRtm}
        onSelectUnsold={auction.selectUnsold}
        onStartAccelerated={auction.startAccelerated}
        onToggleWatch={auction.toggleWatch}
        onSendChat={auction.sendChat}
        onLeave={() => { auction.leaveAuction(); navigate('home'); }}
        onOpenLineup={() => setLineupOverlayOpen(true)}
        onPlayWatchAlert={sfx.playWatchAlert}
        showJump={showJump}
        onToggleJump={() => setShowJump(open => !open)}
        onPlayUnsold={sfx.playUnsold}
        onAnnounceLot={voice.announceLotOnce}
      />
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-[100dvh] flex-col safe-pt safe-pb">
        {auction.reconnecting && (
          <div
            role="status"
            className="flex items-center justify-center gap-2 bg-rose-600 px-4 py-2 text-xs font-bold text-white"
          >
            <WifiOff className="h-4 w-4" />
            Reconnecting to server… bidding is temporarily paused.
          </div>
        )}

        {auction.toast && (
          <div
            role="alert"
            className={`fixed left-1/2 top-4 z-50 flex w-[92vw] max-w-md -translate-x-1/2 items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold shadow-2xl ${
              auction.toast.tone === 'error'
                ? 'border-rose-400/60 bg-rose-950/95 text-rose-100'
                : auction.toast.tone === 'success'
                  ? 'border-lime-400/60 bg-lime-950/95 text-lime-100'
                  : 'border-sky-400/60 bg-sky-950/95 text-sky-100'
            }`}
          >
            <span>{auction.toast.text}</span>
            <button
              type="button"
              onClick={auction.dismissToast}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {!room && (
          <header className="club-masthead">
            <a href="/" onClick={event => { event.preventDefault(); navigate('home'); }} className="club-brand">
              <span aria-hidden="true">Ⅲ</span> {APP_NAME}
            </a>
            <nav aria-label="Main navigation">
              <button onClick={() => navigate('how-to-play')} aria-current={view === 'how-to-play' ? 'page' : undefined}>How to play</button>
              <InstallButton />
              <button onClick={() => navigate('join')} aria-current={view === 'join' ? 'page' : undefined}>Enter with code ↗</button>
            </nav>
          </header>
        )}
        <div key={`${view}-${room?.phase ?? 'public'}-${lineupOverlayOpen}`} className="page-enter flex flex-1 flex-col">
          {renderContent()}
        </div>
        <Footer onNavigate={handleFooterNavigate} onOpenConsent={consent.openPreferences} />

        <ConsentBanner
          visible={consent.showBanner}
          onAcceptAll={() => consent.saveChoice('personalized')}
          onNonPersonalized={() => consent.saveChoice('non-personalized')}
          onManage={() => consent.setModalOpen(true)}
        />
        <ConsentModal
          open={consent.modalOpen}
          currentChoice={consent.choice}
          adsEnabled={adsEnabled}
          onClose={() => consent.setModalOpen(false)}
          onSelect={(c) => consent.saveChoice(c)}
        />
      </div>
    </MotionConfig>
  );
}
