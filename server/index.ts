import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { Server, type Socket } from 'socket.io';
import { APP_NAME, OWNER_NAME } from '../shared/constants.js';
import type { ActionAck } from '../shared/types.js';
import {
  chatMessagePayloadSchema,
  createRoomPayloadSchema,
  endAuctionPayloadSchema,
  importPlayersPayloadSchema,
  joinRoomPayloadSchema,
  kickParticipantPayloadSchema,
  markReadyPayloadSchema,
  passLotPayloadSchema,
  skipVotePayloadSchema,
  placeBidPayloadSchema,
  reconnectPayloadSchema,
  restartAuctionPayloadSchema,
  rtmActionPayloadSchema,
  selectTeamPayloadSchema,
  selectUnsoldPayloadSchema,
  startAuctionPayloadSchema,
  togglePausePayloadSchema,
  toggleRetentionPayloadSchema,
  toggleWatchPayloadSchema,
  updateLineupPayloadSchema,
} from '../shared/validation.js';
import { AuctionEngine } from './auction/auctionEngine.js';
import { loadAndValidateGameData } from './data/loader.js';
import { InMemoryRoomStore } from './rooms/store.js';
import { RateLimiter } from './security.js';

interface SocketSession {
  roomCode: string;
  participantId: string;
}

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');
const IS_PROD = process.env.NODE_ENV === 'production';
// Frontend hosted elsewhere (e.g. Netlify), without trailing slash
const CLIENT_ORIGIN = (process.env.CLIENT_ORIGIN || '').replace(/\/+$/, '');
const CONTACT_EMAIL = (process.env.CONTACT_EMAIL || '').trim();
const ADSENSE_PUBLISHER_ID = (process.env.ADSENSE_PUBLISHER_ID || 'ca-pub-1478791140099914').trim();
const ADSENSE_SLOT_HOME = (process.env.ADSENSE_SLOT_HOME || '').trim();
const ADSENSE_SLOT_HOWTO = (process.env.ADSENSE_SLOT_HOWTO || '').trim();
const ADSENSE_SLOT_RESULTS = (process.env.ADSENSE_SLOT_RESULTS || '').trim();

// Validate data files immediately on startup
const gameData = loadAndValidateGameData();
console.log(
  `[${APP_NAME}] Loaded ${gameData.teams.length} teams and ${gameData.players.length} players.`,
);

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: IS_PROD ? (CLIENT_ORIGIN ? { origin: CLIENT_ORIGIN } : undefined) : { origin: '*' },
  maxHttpBufferSize: 1_000_000, // 1 MB max socket payload
});

const store = new InMemoryRoomStore();
const rateLimiter = new RateLimiter();
const socketSessions = new Map<string, SocketSession>();

const engine = new AuctionEngine(store, gameData.teams, gameData.players, {
  onStateChange: (roomCode) => {
    broadcastRoomState(roomCode);
  },
});

function broadcastRoomState(roomCode: string): void {
  const room = engine.getRoom(roomCode);
  if (!room) return;
  for (const participant of room.participants.values()) {
    if (!participant.connected || !participant.socketId) continue;
    const snapshot = engine.buildSnapshotForParticipant(roomCode, participant.id);
    if (snapshot) {
      io.to(participant.socketId).emit('room:state', snapshot);
    }
  }
}

// Periodically prune rate limiter buckets
setInterval(() => rateLimiter.prune(), 60_000).unref();

// Security headers middleware
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://pagead2.googlesyndication.com https://fundingchoicesmessages.google.com https://*.adtrafficquality.google",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https:",
      "frame-src 'self' https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://fundingchoicesmessages.google.com https://*.google.com",
      "connect-src 'self' ws: wss: https://pagead2.googlesyndication.com https://fundingchoicesmessages.google.com https://*.adtrafficquality.google",
      "base-uri 'self'",
      "frame-ancestors 'self'",
    ].join('; '),
  );
  next();
});

app.use(express.json({ limit: '64kb' }));

app.use('/api', (_req, res, next) => {
  if (CLIENT_ORIGIN) res.setHeader('Access-Control-Allow-Origin', CLIENT_ORIGIN);
  next();
});

// Health check endpoint
function openRooms() {
  return [...store.values()].filter(room => room.settings.openRoom && room.phase === 'lobby' &&
    room.participants.size < room.teams.length && [...room.participants.values()].some(p => p.isHost && p.connected));
}

app.get('/api/rooms', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(openRooms().map(room => ({ code: room.code, players: room.participants.size, capacity: room.teams.length })));
});

app.get('/health', (_req, res) => {
  res.status(200).json({
    ok: true,
    app: APP_NAME,
    rooms: store.size(),
    uptimeSec: Math.round(process.uptime()),
  });
});

// Basic public app metadata & AdSense config endpoint (never exposes secrets)
app.get('/api/meta', (_req, res) => {
  res.json({
    appName: APP_NAME,
    ownerName: OWNER_NAME,
    publicUrl: PUBLIC_URL,
    contactEmail: CONTACT_EMAIL,
    adsensePublisherId: ADSENSE_PUBLISHER_ID,
    adsenseSlots: {
      home: ADSENSE_SLOT_HOME,
      howToPlay: ADSENSE_SLOT_HOWTO,
      results: ADSENSE_SLOT_RESULTS,
    },
    totalPlayers: gameData.players.length,
    totalTeams: gameData.teams.length,
  });
});

// IAB ads.txt at root
app.get('/ads.txt', (_req, res) => {
  if (!ADSENSE_PUBLISHER_ID) {
    return res.status(404).type('text/plain').send('# AdSense publisher ID not configured');
  }
  const pubId = ADSENSE_PUBLISHER_ID.replace(/^ca-/, '');
  res.type('text/plain').send(`google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`);
});

// robots.txt allowing Google's crawlers (including Mediapartners-Google / Googlebot)
app.get('/robots.txt', (req, res) => {
  const baseUrl = PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
  res.type('text/plain').send(
    [
      'User-agent: *',
      'Allow: /',
      '',
      'User-agent: Mediapartners-Google',
      'Allow: /',
      '',
      `Sitemap: ${baseUrl}/sitemap.xml`,
    ].join('\n'),
  );
});

// Dynamic sitemap.xml for all public crawlable pages
app.get('/sitemap.xml', (req, res) => {
  const baseUrl = PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
  const routes = ['/', '/about', '/how-to-play', '/contact', '/privacy', '/terms'];
  const urls = routes
    .map(
      (r) => `  <url>\n    <loc>${escapeHtmlAttr(baseUrl + r)}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>${r === '/' ? '1.0' : '0.8'}</priority>\n  </url>`,
    )
    .join('\n');
  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
  );
});

// Serve built client with dynamic meta tag injection
const clientDistDir = path.resolve(process.cwd(), 'dist/client');
const indexPath = path.join(clientDistDir, 'index.html');

function escapeHtmlAttr(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

const PAGE_SEO: Record<string, { title: string; description: string }> = {
  '/': {
    title: `${APP_NAME} — Real-Time Multiplayer Cricket Auction Game`,
    description:
      'Create a private IPL auction room, bid live with friends in real-time, build your 18–25 player squad, and pick your Playing XI.',
  },
  '/about': {
    title: `About — ${APP_NAME}`,
    description: `Learn about ${APP_NAME}, built by ${OWNER_NAME}, and how the real-time multiplayer cricket auction engine works.`,
  },
  '/how-to-play': {
    title: `How to Play — ${APP_NAME}`,
    description: `Complete guide to ${APP_NAME}: room rules, bid increments, purse protection, Playing XI drag-and-drop, and scoring formula.`,
  },
  '/contact': {
    title: `Contact — ${APP_NAME}`,
    description: `Get in touch with ${OWNER_NAME} for feedback, bug reports, or copyright inquiries regarding ${APP_NAME}.`,
  },
  '/privacy': {
    title: `Privacy Policy — ${APP_NAME}`,
    description: `Privacy Policy for ${APP_NAME}, including local browser storage, server memory rooms, Google AdSense cookies, and ad personalization opt-out.`,
  },
  '/terms': {
    title: `Terms of Use — ${APP_NAME}`,
    description: `Terms of Use and fan-made non-affiliation disclaimer for ${APP_NAME}.`,
  },
};

if (fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir, { index: false }));

  app.get('/{*splat}', (req, res) => {
    try {
      let html = fs.readFileSync(indexPath, 'utf8');
      const seo = PAGE_SEO[req.path] ?? PAGE_SEO['/'];
      const safeTitle = escapeHtmlAttr(seo.title);
      const safeDesc = escapeHtmlAttr(seo.description);
      const safeOwner = escapeHtmlAttr(OWNER_NAME);
      html = html.replace(/<title>.*?<\/title>/i, `<title>${safeTitle}</title>`);
      html = html.replace(
        /<meta name="description" content=".*?"\s*\/?>/i,
        `<meta name="description" content="${safeDesc}" />`,
      );

      const extraTags = [
        `<meta property="og:title" content="${safeTitle}" />`,
        `<meta property="og:description" content="${safeDesc}" />`,
        `<meta property="og:type" content="website" />`,
        `<meta name="author" content="${safeOwner}" />`,
      ];
      if (PUBLIC_URL) {
        const canonicalPath = req.path === '/' ? '' : req.path;
        const safeUrl = escapeHtmlAttr(`${PUBLIC_URL}${canonicalPath}`);
        extraTags.push(`<link rel="canonical" href="${safeUrl}" />`);
        extraTags.push(`<meta property="og:url" content="${safeUrl}" />`);
      }
      html = html.replace('</head>', `  ${extraTags.join('\n  ')}\n</head>`);
      res.type('html').send(html);
    } catch {
      res.status(500).send('Application bundle missing. Run npm run build first.');
    }
  });
}

function getClientIp(socket: Socket): string {
  const fwd = socket.handshake.headers['x-forwarded-for'];
  if (typeof fwd === 'string') return fwd.split(',')[0].trim();
  return socket.handshake.address || 'unknown';
}

function safeAck(cb: unknown, payload: ActionAck<unknown>): void {
  if (typeof cb === 'function') {
    (cb as (res: ActionAck<unknown>) => void)(payload);
  }
}

function getSession(socket: Socket): SocketSession | null {
  return socketSessions.get(socket.id) ?? null;
}

function safeHandler(fn: () => void, cb?: unknown): void {
  try {
    fn();
  } catch (err) {
    console.error(`[${APP_NAME}] Socket handler error:`, (err as Error).message);
    safeAck(cb, { ok: false, error: 'Something went wrong. Please try again.' });
  }
}

io.on('connection', (socket) => {
  const ip = getClientIp(socket);

  socket.on('room:create', (raw, cb) =>
    safeHandler(() => {
      if (!rateLimiter.allow(`create:${ip}`, 10, 60_000)) {
        safeAck(cb, { ok: false, error: 'Too many rooms created. Please wait a minute.' });
        return;
      }
      const parsed = createRoomPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        safeAck(cb, { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid room settings.' });
        return;
      }
      const res = engine.createRoom(
        parsed.data.nickname,
        parsed.data.settings,
        socket.id,
        parsed.data.token,
      );
      if (!res.ok || !res.data) {
        safeAck(cb, res);
        return;
      }
      socketSessions.set(socket.id, {
        roomCode: res.data.code,
        participantId: res.data.participantId,
      });
      socket.join(res.data.code);
      const snapshot = engine.buildSnapshotForParticipant(res.data.code, res.data.participantId);
      safeAck(cb, { ok: true, data: { ...res.data, snapshot } });
    }, cb),
  );

  socket.on('room:join', (raw, cb) =>
    safeHandler(() => {
      if (!rateLimiter.allow(`join:${ip}`, 25, 60_000)) {
        safeAck(cb, { ok: false, error: 'Too many join attempts. Please wait a moment.' });
        return;
      }
      let payload = raw;
      if (raw?.match === 'random' || raw?.match === 'open') {
        const available = openRooms();
        const room = raw.match === 'open' ? available.find(room => room.code === raw.code)
          : available[Math.floor(Math.random() * available.length)];
        if (!room) return safeAck(cb, { ok: false, error: 'No open lobby available. Try again shortly.' });
        payload = { ...raw, code: room.code };
      }
      const parsed = joinRoomPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        safeAck(cb, { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid join details.' });
        return;
      }
      const res = engine.joinRoom(
        parsed.data.code,
        parsed.data.nickname,
        socket.id,
        parsed.data.token,
      );
      if (!res.ok || !res.data) {
        safeAck(cb, res);
        return;
      }
      socketSessions.set(socket.id, {
        roomCode: res.data.code,
        participantId: res.data.participantId,
      });
      socket.join(res.data.code);
      const snapshot = engine.buildSnapshotForParticipant(res.data.code, res.data.participantId);
      safeAck(cb, { ok: true, data: { ...res.data, snapshot } });
    }, cb),
  );

  socket.on('room:reconnect', (raw, cb) =>
    safeHandler(() => {
      const parsed = reconnectPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        safeAck(cb, { ok: false, error: 'Invalid session.' });
        return;
      }
      const res = engine.reconnectByToken(parsed.data.code, parsed.data.token, socket.id);
      if (!res.ok || !res.data) {
        safeAck(cb, res);
        return;
      }
      socketSessions.set(socket.id, {
        roomCode: res.data.code,
        participantId: res.data.participantId,
      });
      socket.join(res.data.code);
      const snapshot = engine.buildSnapshotForParticipant(res.data.code, res.data.participantId);
      safeAck(cb, { ok: true, data: { ...res.data, snapshot } });
    }, cb),
  );

  socket.on('lobby:selectTeam', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      const parsed = selectTeamPayloadSchema.safeParse(raw);
      if (!parsed.success) return safeAck(cb, { ok: false, error: 'Invalid team.' });
      safeAck(cb, engine.selectTeam(session.roomCode, session.participantId, parsed.data.teamId, parsed.data.requestId));
    }, cb),
  );

  socket.on('lobby:kick', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      const parsed = kickParticipantPayloadSchema.safeParse(raw);
      if (!parsed.success) return safeAck(cb, { ok: false, error: 'Invalid request.' });

      const room = engine.getRoom(session.roomCode);
      const target = room?.participants.get(parsed.data.participantId);
      const res = engine.kickParticipant(
        session.roomCode,
        session.participantId,
        parsed.data.participantId,
        parsed.data.requestId,
      );
      if (res.ok && target?.socketId) {
        io.to(target.socketId).emit('room:kicked', { message: 'You were removed from the room by the host.' });
        socketSessions.delete(target.socketId);
      }
      safeAck(cb, res);
    }, cb),
  );

  socket.on('lobby:updateSettings', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      const parsed = createRoomPayloadSchema.safeParse(raw);
      if (!session || !parsed.success) return safeAck(cb, { ok: false, error: 'Invalid room settings.' });
      safeAck(cb, engine.updateLobbySettings(session.roomCode, session.participantId, parsed.data.nickname, parsed.data.settings));
    }, cb),
  );

  socket.on('room:leave', () =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return;
      socketSessions.delete(socket.id);
      socket.leave(session.roomCode);
      engine.leaveRoom(session.roomCode, session.participantId);
    }),
  );

  socket.on('lobby:importPlayers', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      const parsed = importPlayersPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        return safeAck(cb, { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid player data.' });
      }
      safeAck(cb, engine.importCustomPlayers(session.roomCode, session.participantId, parsed.data.players, parsed.data.requestId));
    }, cb),
  );

  socket.on('lobby:toggleRetention', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      const parsed = toggleRetentionPayloadSchema.safeParse(raw);
      if (!parsed.success) return safeAck(cb, { ok: false, error: 'Invalid player.' });
      safeAck(cb, engine.toggleRetention(session.roomCode, session.participantId, parsed.data.playerId, parsed.data.requestId));
    }, cb),
  );

  socket.on('auction:rtm', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      const parsed = rtmActionPayloadSchema.safeParse(raw);
      if (!parsed.success) return safeAck(cb, { ok: false, error: 'Invalid RTM request.' });
      safeAck(
        cb,
        engine.handleRtmAction(
          session.roomCode,
          session.participantId,
          parsed.data.lotId,
          parsed.data.useRtm,
          parsed.data.requestId,
          parsed.data.stage,
          parsed.data.offer,
        ),
      );
    }, cb),
  );

  socket.on('auction:start', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      const parsed = startAuctionPayloadSchema.safeParse(raw);
      if (!parsed.success) return safeAck(cb, { ok: false, error: 'Invalid request.' });
      safeAck(cb, engine.startAuction(session.roomCode, session.participantId, parsed.data.requestId));
    }, cb),
  );

  socket.on('auction:bid', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      if (!rateLimiter.allow(`bid:${session.participantId}`, 15, 3_000)) {
        return safeAck(cb, { ok: false, error: 'Slow down a bit and try again.' });
      }
      const parsed = placeBidPayloadSchema.safeParse(raw);
      if (!parsed.success) return safeAck(cb, { ok: false, error: 'Invalid bid.' });
      safeAck(
        cb,
        engine.placeBid(
          session.roomCode,
          session.participantId,
          parsed.data.lotId,
          parsed.data.expectedAmountLakhs,
          parsed.data.requestId,
          parsed.data.bidAmountLakhs,
        ),
      );
    }, cb),
  );

  socket.on('auction:pass', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      const parsed = passLotPayloadSchema.safeParse(raw);
      if (!parsed.success) return safeAck(cb, { ok: false, error: 'Invalid request.' });
      safeAck(cb, engine.passLot(session.roomCode, session.participantId, parsed.data.lotId, parsed.data.requestId));
    }, cb),
  );

  socket.on('auction:skipVote', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      const parsed = skipVotePayloadSchema.safeParse(raw);
      if (!parsed.success) return safeAck(cb, { ok: false, error: 'Invalid request.' });
      const { lotId, scope, requestId } = parsed.data;
      safeAck(cb, engine.voteSkip(session.roomCode, session.participantId, lotId, scope, requestId));
    }, cb),
  );

  socket.on('auction:togglePause', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      const parsed = togglePausePayloadSchema.safeParse(raw);
      if (!parsed.success) return safeAck(cb, { ok: false, error: 'Invalid request.' });
      safeAck(cb, engine.togglePause(session.roomCode, session.participantId, parsed.data.requestId));
    }, cb),
  );

  socket.on('auction:endEarly', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      const parsed = endAuctionPayloadSchema.safeParse(raw);
      if (!parsed.success) return safeAck(cb, { ok: false, error: 'Invalid request.' });
      safeAck(cb, engine.endAuctionEarly(session.roomCode, session.participantId, parsed.data.requestId));
    }, cb),
  );

  socket.on('auction:selectUnsold', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      const parsed = selectUnsoldPayloadSchema.safeParse(raw);
      if (!parsed.success) return safeAck(cb, { ok: false, error: 'Invalid request.' });
      safeAck(cb, engine.selectUnsoldPlayers(session.roomCode, session.participantId, parsed.data.playerIds, parsed.data.requestId));
    }, cb),
  );

  socket.on('auction:startAccelerated', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      const parsed = startAuctionPayloadSchema.safeParse(raw);
      if (!parsed.success) return safeAck(cb, { ok: false, error: 'Invalid request.' });
      safeAck(cb, engine.startAcceleratedRoundNow(session.roomCode, session.participantId, parsed.data.requestId));
    }, cb),
  );

  socket.on('lineup:update', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      const parsed = updateLineupPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        return safeAck(cb, { ok: false, error: 'Invalid lineup format.' });
      }
      safeAck(cb, engine.updateLineup(session.roomCode, session.participantId, parsed.data.lineup, parsed.data.requestId));
    }, cb),
  );

  socket.on('lineup:ready', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      const parsed = markReadyPayloadSchema.safeParse(raw);
      if (!parsed.success) return safeAck(cb, { ok: false, error: 'Invalid request.' });
      safeAck(cb, engine.markLineupReady(session.roomCode, session.participantId, parsed.data.ready, parsed.data.requestId));
    }, cb),
  );

  socket.on('results:restart', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      const parsed = restartAuctionPayloadSchema.safeParse(raw);
      if (!parsed.success) return safeAck(cb, { ok: false, error: 'Invalid request.' });
      safeAck(cb, engine.restartAuction(session.roomCode, session.participantId, parsed.data.requestId));
    }, cb),
  );

  socket.on('chat:send', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      if (!rateLimiter.allow(`chat:${session.participantId}`, 8, 5_000)) {
        return safeAck(cb, { ok: false, error: 'Sending messages too quickly.' });
      }
      const parsed = chatMessagePayloadSchema.safeParse(raw);
      if (!parsed.success) return safeAck(cb, { ok: false, error: 'Message is empty or too long.' });
      safeAck(
        cb,
        engine.addChatMessage(
          session.roomCode,
          session.participantId,
          parsed.data.text,
          parsed.data.isReaction,
          parsed.data.requestId,
        ),
      );
    }, cb),
  );

  socket.on('watch:toggle', (raw, cb) =>
    safeHandler(() => {
      const session = getSession(socket);
      if (!session) return safeAck(cb, { ok: false, error: 'Not in a room.' });
      const parsed = toggleWatchPayloadSchema.safeParse(raw);
      if (!parsed.success) return safeAck(cb, { ok: false, error: 'Invalid request.' });
      safeAck(cb, engine.toggleWatchPlayer(session.roomCode, session.participantId, parsed.data.playerId, parsed.data.requestId));
    }, cb),
  );

  socket.on('disconnect', () => {
    const session = socketSessions.get(socket.id);
    if (!session) return;
    socketSessions.delete(socket.id);
    engine.handleDisconnect(session.roomCode, session.participantId, socket.id);
  });
});

server.listen(PORT, () => {
  console.log(`[${APP_NAME}] Server listening on http://localhost:${PORT}`);
});
