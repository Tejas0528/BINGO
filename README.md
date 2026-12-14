# Bingo Arena

Real-time private multiplayer online Bingo platform built with React, TypeScript, Tailwind CSS, Express, Socket.IO, and SQLite (with Supabase PostgreSQL + RLS migration included).

## Core Features

- **Classic 5×5 Bingo (1–75)** with **25 numbered boxes and NO FREE space** in the center, plus optional **90-Ball Mode**.
- **Card Customization**: Auto-generate unique randomized cards, or manually enter numbers, prevent duplicates, validate ranges, and rearrange via drag-and-drop or click-to-swap.
- **Private Invite-Only Rooms (2–15 players)**: Unique 6-character room codes, no public directory, capacity auto-lock, no late joining after start.
- **Strict Card Privacy**: Players only ever receive their own card from the server (`GET /api/rooms/:code/my-card` and private Socket.IO `card:private` channel). Not even the host or winner broadcasts ever reveal another player's grid or progress.
- **Real-Time Sync & Server Validation**: Server-side number drawing, synchronized call history, manual/unmark daubing, and authoritative BINGO claim verification for Horizontal Line, Vertical Line, Diagonal Line, Four Corners, and Full House (plus 90-Ball 1 Line, 2 Lines, and Full House).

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
