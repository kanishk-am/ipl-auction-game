# Architectural & Design Decisions

## 1. Single-file Tailwind v4 CSS configuration (`@tailwindcss/vite`)
- Prompt asked: Tailwind CSS for styling.
- What we did instead: Used Tailwind CSS v4 with the official `@tailwindcss/vite` plugin instead of PostCSS + `tailwind.config.js`.
- Why: Faster builds, zero config boilerplate, and clean CSS custom properties for the stadium-at-night palette.

## 2. Dynamic server-injected meta tags & `PUBLIC_URL`
- Prompt asked: All titles, headers, share messages, and meta tags read from `APP_NAME`; read public site address from `PUBLIC_URL`.
- What we did instead: Injected `APP_NAME`, `og:title`, `og:url`, and `canonical` tags dynamically in Express when serving `index.html` in production, and also kept `document.title = APP_NAME` on the client.
- Why: Ensures renaming `APP_NAME` in `shared/constants.ts` or changing `PUBLIC_URL` updates both server-rendered share tags and the live UI without hardcoding a domain.

## 3. Express 5 + NodeNext TypeScript server build
- Prompt asked: Node.js with Express and Socket.IO, TypeScript everywhere, single Node service.
- What we did instead: Used Express 5 with `tsc -p tsconfig.server.json` compiling `server/` and `shared/` to `dist/`, while Vite builds `client/` to `dist/client/`.
- Why: Keeps one clean Node service with zero extra bundler complexity for the backend and strict ESM compatibility on Node 24.

## 4. Built-in security headers middleware (no extra dependency)
- Prompt asked: Set sensible security headers, rate limit room creation, joining, bidding, and chat.
- What we did instead: Implemented lightweight zero-dependency security headers middleware (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`) and an in-memory sliding-window rate limiter.
- Why: Fewer dependencies to maintain and full control over CSP rules needed for WebSockets, inline SVG emblems, and canvas exports.

## 5. Web Audio API procedural sound effects
- Prompt asked: Short sounds for watch list alerts, bids, sales, and unsold moments, all original.
- What we did instead: Synthesized subtle chime/gavel/tick tones using the Web Audio API (no external audio files).
- Why: Original, zero asset weight, instant playback, respects the user's sound mute toggle cleanly.

## 6. CSV/JSON player import parser on server & client
- Prompt asked: Provide an "Import players" option accepting CSV or JSON with preview, error list, and downloadable sample.
- What we did instead: Placed the shared CSV/JSON parser and validator in `shared/playerImport.ts` so the client previews exact validation errors before sending, and the server re-validates authoritatively before storing for the room.
- Why: Guarantees zero rule drift between preview and actual import, with strict upload size limits.
