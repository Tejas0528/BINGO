# Bingo Arena

Real-time private multiplayer online Bingo platform built with React, TypeScript, Tailwind CSS, Express, Socket.IO, and SQLite (with Supabase PostgreSQL + RLS migration included).

## Core Features

- **Classic 5×5 Bingo (1–25)** with **25 numbered boxes and NO FREE space** in the center, plus optional **90-Ball Mode**.
- **Card Customization**: Auto-generate unique randomized arrangements of numbers **1–25**, or manually enter numbers, prevent duplicates, validate ranges, and rearrange via drag-and-drop or click-to-swap.
- **Private Invite-Only Rooms (2–15 players)**: Unique 6-character room codes, no public directory, capacity auto-lock, no late joining after start.
- **Strict Card Privacy**: Players only ever receive their own card from the server (`GET /api/rooms/:code/my-card` and private Socket.IO `card:private` channel). Not even the host or winner broadcasts ever reveal another player's grid or progress.
- **Turn-Based Number Choosing & Real-Time Sync**: Players take turns choosing uncalled numbers manually within the host's turn timer (15s / 20s / 30s / No Limit). Choosing a number immediately broadcasts it to all players and advances the turn (and resets the timer) to the next member. Includes manual/unmark daubing and authoritative BINGO claim verification.

## Running Locally

### Development Mode (Hot Reload)
```bash
npm run dev
```
- Frontend Vite dev server: `http://localhost:5173`
- Backend API & Socket.IO server: `http://localhost:3001`

### Production Build & Start
```bash
npm run build
npm start
```
Serves both the compiled React frontend and backend API/WebSockets from `http://localhost:3001`.

### Automated Multiplayer Tests
```bash
npm test
```

## Database
- Local runtime uses Node's built-in `node:sqlite` (`server/src/db/schema.sql`).
- Production Supabase PostgreSQL schema with Row Level Security policies is provided in `supabase/migrations/001_initial_schema.sql`.
