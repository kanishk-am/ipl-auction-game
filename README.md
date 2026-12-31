# Kanishk Auction Arena

A free, real-time multiplayer cricket player auction game that friends can play together from phones or laptops — no sign-up required.

Made by **Kanishk** · [LinkedIn](https://linkedin.com/in/kanishk-a-m)

> Fan-made game. Not affiliated with any cricket league, board, team or player.

---

## 1. Install on your computer

You need **Node.js 20 or newer** installed.

```bash
npm install
```

## 2. Run in development mode

```bash
npm run dev
```

This starts both the server (`http://localhost:3000`) and the Vite client (`http://localhost:5173`). Open `http://localhost:5173` in your browser.

## 3. Build and run production locally

```bash
npm run build
npm start
```

Now open `http://localhost:3000`. The single Node server serves both the web app and the real-time WebSocket connection on the same port.

Health check endpoint: `GET /health`

## 4. Test with two browser windows

1. Open `http://localhost:3000` in a normal window and click **Create Room**.
2. Pick a nickname, keep default settings (or enable CPU teams to play solo), and create the room.
3. Copy the 6-character room code (or invite link).
4. Open an **Incognito / Private window** and go to `http://localhost:3000`.
5. Click **Join Room**, enter the code and a different nickname.
6. Both players pick different teams in the lobby, then the host clicks **Start Auction**.

## 5. Run automated tests

```bash
npm test          # Unit tests (rules, engine, validation)
npm run typecheck # TypeScript check for client & server
npm run test:e2e  # Playwright end-to-end tests (requires npm run build first)
```

## 6. Important note about room storage

In version 1, rooms are stored in **server memory** behind the `RoomStore` interface (`server/rooms/store.ts`). This keeps hosting free and simple, which means **active rooms are lost if the server restarts**.

## 7. Push to GitHub

```bash
git init
git add .
git commit -m "Initial commit: Kanishk Auction Arena"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/kanishk-auction-arena.git
git push -u origin main
```

## 8. Deploy for free on Render

1. Sign up on [Render](https://render.com) (free web service supports long-running Node + WebSockets).
2. Click **New → Web Service** and connect your GitHub repository.
3. Render automatically detects `render.yaml`, or use:
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/health`
4. Set environment variable `PUBLIC_URL` to your Render URL (for example `https://kanishk-auction-arena.onrender.com`). This is used for canonical and share meta tags.
5. Click **Deploy**.

> **Free plan note:** Render's free web service sleeps after ~15 minutes of inactivity and wakes up automatically on the next visit (taking ~30–50 seconds on the first request). Do **not** deploy to short serverless-only hosts because real-time auction timers need a running Node process.

## 9. How to rename the game

Open `shared/constants.ts` and edit one line:

```ts
export const APP_NAME = 'Kanishk Auction Arena';
```

Every page title, header, share message, and server-injected meta tag reads from `APP_NAME`.

## 10. How to replace the player list

You have two options:

1. **Per room (no coding):** In the Lobby, the host can click **Import Custom Players**, download the sample CSV/JSON, fill it in, preview validation results, and upload it for that room only.
2. **Default for everyone:** Replace `data/players.json` (must have at least 30 valid players with unique `id` values). The server validates the file at startup and stops with a clear error if anything is invalid.

## 11. Fixing common errors

- **Port already in use:** Set a different port, e.g. `PORT=3001 npm start`.
- **"Invalid players.json":** Make sure every player has a unique `id`, ratings between `1` and `99`, and `basePrice` in whole lakhs (e.g. `200` for 2 Cr).
- **No voice on phone:** Tap **Test Voice / Enable Audio** in the lobby first. Mobile browsers block speech until you tap a button.
- **Playwright browsers missing:** Run `npx playwright install chromium` once before `npm run test:e2e`.
