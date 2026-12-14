import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Copy,
  Check,
  Crown,
  Play,
  Settings,
  UserX,
  Power,
  LogOut,
  Share2,
  Users,
  Wifi,
  WifiOff,
  CheckCircle2,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import {
  type GameMode,
  type WinningPattern,
  PATTERNS_5X5,
  PATTERNS_90,
  MIN_PLAYERS,
  MAX_PLAYERS,
  getDefaultPatternsForMode,
} from '@bingo/shared';
import { useGame, clearTabSession } from '@/context/GameContext';
import { api } from '@/lib/api';
import { formatPatternLabel, cn } from '@/lib/utils';
import { Navbar } from '@/components/Navbar';
import { AvatarBadge } from '@/components/AvatarPicker';
import { CardCustomizer } from '@/components/CardCustomizer';
import { ChatPanel } from '@/components/ChatPanel';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

export function LobbyPage() {
  const navigate = useNavigate();
  const {
    room,
    playerId,
    playerToken,
    card,
    chat,
    connected,
    muted,
    toggleMute,
    setRoom,
    setCard,
    sendChat,
    disconnectRoom,
  } = useGame();

  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Host settings modal state
  const [editMode, setEditMode] = useState<GameMode>(room?.gameMode ?? 'classic_5x5');
  const [editMaxPlayers, setEditMaxPlayers] = useState<number>(room?.maxPlayers ?? 8);
  const [editPatterns, setEditPatterns] = useState<WinningPattern[]>(
    room?.winningPatterns ?? ['horizontal_line']
  );
  const [editInterval, setEditInterval] = useState<number>(room?.callIntervalMs ?? 20000);

  if (!room || !playerId || !playerToken || !card) return null;

  const currentPlayer = room.players.find((p) => p.id === playerId);
  const isHost = room.hostId === playerId;
  const readyCount = room.players.filter((p) => p.isReady).length;
  const canStart = isHost && room.players.length >= MIN_PLAYERS && readyCount >= MIN_PLAYERS;

  const openSettings = () => {
    setEditMode(room.gameMode);
    setEditMaxPlayers(room.maxPlayers);
    setEditPatterns(room.winningPatterns);
    setEditInterval(room.callIntervalMs);
    setSettingsOpen(true);
  };

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(room.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/join?code=${room.code}`;
    await navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleToggleReady = async () => {
    if (!currentPlayer) return;
    setActionError(null);
    setBusy(true);
    try {
      const res = await api.setReady(room.code, playerToken, !currentPlayer.isReady);
      setRoom(res.room);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update readiness');
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerate = async () => {
    setActionError(null);
    setBusy(true);
    try {
      const res = await api.regenerateCard(room.code, playerToken);
      setCard(res.card);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not regenerate card');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCustom = async (grid: (number | null)[][]) => {
    setActionError(null);
    setBusy(true);
    try {
      const res = await api.saveCustomCard(room.code, playerToken, grid);
      setCard(res.card);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async () => {
    setActionError(null);
    setBusy(true);
    try {
      const res = await api.updateSettings(room.code, playerToken, {
        gameMode: editMode,
        maxPlayers: editMaxPlayers,
        winningPatterns: editPatterns,
        callIntervalMs: editInterval,
      });
      setRoom(res.room);
      setSettingsOpen(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update settings');
    } finally {
      setBusy(false);
    }
  };

  const handleKick = async (targetId: string) => {
    setActionError(null);
    try {
      const res = await api.kickPlayer(room.code, playerToken, targetId);
      setRoom(res.room);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not remove player');
    }
  };

  const handleStartGame = async () => {
    setActionError(null);
    setBusy(true);
    try {
      const res = await api.startGame(room.code, playerToken);
      setRoom(res.room);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not start game');
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    try {
      await api.leaveRoom(room.code, playerToken);
    } catch {
      // ignore
    }
    clearTabSession(room.code);
    disconnectRoom();
    navigate('/');
  };

  const handleCloseRoom = async () => {
    try {
      await api.closeRoom(room.code, playerToken);
    } catch {
      // ignore
    }
    clearTabSession(room.code);
    disconnectRoom();
    navigate('/');
  };

  const availablePatterns = editMode === 'classic_5x5' ? PATTERNS_5X5 : PATTERNS_90;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        muted={muted}
        onToggleMute={toggleMute}
        rightSlot={
          <div className="flex items-center gap-2">
            <Badge variant={connected ? 'success' : 'warning'}>
              {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {connected ? 'Live' : 'Reconnecting'}
            </Badge>
            <Button variant="ghost" size="sm" onClick={handleLeave}>
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Leave</span>
            </Button>
          </div>
        }
      />

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-6 space-y-6">
        {/* Room Header Banner */}
        <Card className="border-violet-500/30 bg-gradient-to-r from-[#141A3B] via-[#171E45] to-[#121836]">
          <CardContent className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Private Room Code
                </span>
                <Badge variant="cyan">
                  {room.gameMode === 'classic_5x5' ? 'Classic 5×5 (1–25, No Free Space)' : '90-Ball Mode'}
                </Badge>
                <Badge variant="default">
                  <Users className="h-3 w-3" />
                  {room.players.length} / {room.maxPlayers} Players
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="font-display text-3xl sm:text-4xl font-black tracking-[0.22em] text-white">
                  {room.code}
                </span>
                <Button size="sm" variant="secondary" onClick={handleCopyCode}>
                  {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedCode ? 'Copied' : 'Copy Code'}
                </Button>
                <Button size="sm" variant="outline" onClick={handleCopyLink}>
                  {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Share2 className="h-3.5 w-3.5" />}
                  {copiedLink ? 'Invite Copied' : 'Copy Invite Link'}
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-300">
                <span className="text-slate-400 mr-1">Winning Patterns:</span>
                {room.winningPatterns.map((p) => (
                  <Badge key={p} variant="muted" className="text-[11px]">
                    {formatPatternLabel(p)}
                  </Badge>
                ))}
                <span className="text-slate-500 mx-1">•</span>
                <span className="text-slate-400">
                  Turn Timer: {room.callIntervalMs === 0 ? 'No Limit' : `${room.callIntervalMs / 1000}s / turn`}
                </span>
              </div>
            </div>

            {/* Host & Ready Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              {isHost && (
                <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
                  <DialogTrigger asChild>
                    <Button variant="secondary" onClick={openSettings}>
                      <Settings className="h-4 w-4" />
                      Settings
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Edit Room Settings</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                      <div>
                        <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                          Game Mode (changing resets cards)
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          {(['classic_5x5', 'bingo_90'] as GameMode[]).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => {
                                setEditMode(m);
                                setEditPatterns(getDefaultPatternsForMode(m));
                              }}
                              className={cn(
                                'rounded-xl border p-2.5 text-xs font-semibold text-left',
                                editMode === m
                                  ? 'border-violet-400 bg-violet-600/20 text-white'
                                  : 'border-indigo-500/20 bg-[#0B0F25] text-slate-400'
                              )}
                            >
                              {m === 'classic_5x5' ? 'Classic 5×5' : '90-Ball Mode'}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-300 flex justify-between mb-1">
                          <span>Max Players</span>
                          <span className="text-cyan-300 font-bold">{editMaxPlayers}</span>
                        </label>
                        <input
                          type="range"
                          min={Math.max(MIN_PLAYERS, room.players.length)}
                          max={MAX_PLAYERS}
                          value={editMaxPlayers}
                          onChange={(e) => setEditMaxPlayers(Number(e.target.value))}
                          className="w-full accent-violet-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                          Turn Time Limit
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          {[
                            { ms: 15000, label: 'Fast (15s)' },
                            { ms: 20000, label: 'Standard (20s)' },
                            { ms: 30000, label: 'Relaxed (30s)' },
                            { ms: 0, label: 'No Limit' },
                          ].map((o) => (
                            <button
                              key={o.ms}
                              type="button"
                              onClick={() => setEditInterval(o.ms)}
                              className={cn(
                                'rounded-lg border px-2.5 py-1.5 text-xs font-semibold',
                                editInterval === o.ms
                                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                  : 'border-indigo-500/20 bg-[#0B0F25] text-slate-300'
                              )}
                            >
                              {o.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                          Winning Patterns
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          {availablePatterns.map((p) => {
                            const active = editPatterns.includes(p.id);
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() =>
                                  setEditPatterns((prev) =>
                                    prev.includes(p.id)
                                      ? prev.length > 1
                                        ? prev.filter((x) => x !== p.id)
                                        : prev
                                      : [...prev, p.id]
                                  )
                                }
                                className={cn(
                                  'rounded-lg border px-2.5 py-2 text-xs font-semibold text-left',
                                  active
                                    ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                                    : 'border-indigo-500/20 bg-[#0B0F25] text-slate-400'
                                )}
                              >
                                {p.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <Button className="w-full" onClick={handleSaveSettings} disabled={busy}>
                        Save Room Settings
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              )}

              <Button
                variant={currentPlayer?.isReady ? 'secondary' : 'cyan'}
                onClick={handleToggleReady}
                disabled={busy}
              >
                <CheckCircle2 className="h-4 w-4" />
                {currentPlayer?.isReady ? 'Not Ready' : 'Mark Ready'}
              </Button>

              {isHost && (
                <Button
                  variant="gold"
                  disabled={!canStart || busy}
                  onClick={handleStartGame}
                  title={
                    !canStart
                      ? 'At least 2 players must join and be Ready to start'
                      : 'Start Bingo match for all players'
                  }
                >
                  <Play className="h-4 w-4 fill-current" />
                  Start Game
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {actionError && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Main 2-Column Lobby Workspace */}
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Left: Private Card Customizer */}
          <Card className="lg:col-span-7">
            <CardContent className="p-5 sm:p-6">
              <CardCustomizer
                card={card}
                gameMode={room.gameMode}
                isReady={Boolean(currentPlayer?.isReady)}
                locked={room.status !== 'lobby'}
                onRegenerate={handleRegenerate}
                onSaveCustom={handleSaveCustom}
                busy={busy}
              />
            </CardContent>
          </Card>

          {/* Right: Players List, Host Controls & Chat */}
          <div className="lg:col-span-5 space-y-5">
            <Card>
              <CardHeader className="pb-3 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base">
                    Players ({room.players.length}/{room.maxPlayers})
                  </CardTitle>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {readyCount} of {room.players.length} ready (need ≥ 2 ready to start)
                  </p>
                </div>
                {room.players.length >= room.maxPlayers && (
                  <Badge variant="warning">Room Full</Badge>
                )}
              </CardHeader>
              <CardContent className="space-y-2.5">
                {room.players.map((p) => (
                  <div
                    key={p.id}
                    className={cn(
                      'flex items-center justify-between rounded-xl border p-2.5 transition-colors',
                      p.id === playerId
                        ? 'border-violet-500/40 bg-violet-950/25'
                        : 'border-indigo-500/20 bg-[#0B0F25]/70'
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative">
                        <AvatarBadge avatarId={p.avatar} size="sm" />
                        <span
                          className={cn(
                            'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#0B0F25]',
                            p.isOnline ? 'bg-emerald-400' : 'bg-slate-500'
                          )}
                          title={p.isOnline ? 'Online' : 'Offline'}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-sm text-white truncate">
                            {p.nickname}
                          </span>
                          {p.id === playerId && (
                            <span className="text-[10px] text-violet-300 font-semibold">(You)</span>
                          )}
                          {p.isHost && (
                            <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                              <Crown className="h-2.5 w-2.5" /> Host
                            </Badge>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {p.isOnline ? 'Online' : 'Offline'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {p.isReady ? (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3" /> Ready
                        </Badge>
                      ) : (
                        <Badge variant="muted">
                          <Clock className="h-3 w-3" /> Waiting
                        </Badge>
                      )}

                      {isHost && p.id !== playerId && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-rose-400 hover:text-rose-300 hover:bg-rose-500/15"
                          title={`Remove ${p.nickname}`}
                          onClick={() => handleKick(p.id)}
                        >
                          <UserX className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}

                {isHost && (
                  <div className="pt-2 border-t border-indigo-500/20 flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={handleCloseRoom}
                    >
                      <Power className="h-3.5 w-3.5" />
                      Close Room
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            <ChatPanel messages={chat} currentPlayerId={playerId} onSend={sendChat} />
          </div>
        </div>
      </main>
    </div>
  );
}
