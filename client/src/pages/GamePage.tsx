import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Trophy,
  Timer,
  LogOut,
  Wifi,
  WifiOff,
  Crown,
  Sparkles,
  AlertTriangle,
  EyeOff,
  Clock,
  Hand,
} from 'lucide-react';
import { getMaxBallForMode } from '@bingo/shared';
import { useGame, clearTabSession } from '@/context/GameContext';
import { api } from '@/lib/api';
import { formatPatternLabel, cn } from '@/lib/utils';
import { Navbar } from '@/components/Navbar';
import { AvatarBadge } from '@/components/AvatarPicker';
import { BingoCard5x5 } from '@/components/BingoCard5x5';
import { BingoCard90 } from '@/components/BingoCard90';
import { CalledNumbersBoard } from '@/components/CalledNumbersBoard';
import { ChatPanel } from '@/components/ChatPanel';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

function formatElapsed(startedAt: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function GamePage() {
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
    sendChat,
    chooseNumberViaSocket,
    toggleMarkViaSocket,
    claimBingo,
    disconnectRoom,
  } = useGame();

  const [elapsed, setElapsed] = useState('00:00');
  const [turnRemainingMs, setTurnRemainingMs] = useState<number>(0);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'info'; text: string } | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [choosing, setChoosing] = useState(false);

  const startedAt = room?.currentSession?.startedAt;
  const turnStartedAt = room?.currentSession?.turnStartedAt;
  const turnDurationMs = room?.currentSession?.turnDurationMs ?? 0;

  useEffect(() => {
    if (!startedAt) return;
    setElapsed(formatElapsed(startedAt));
    const timer = setInterval(() => {
      setElapsed(formatElapsed(startedAt));
    }, 1000);
    return () => clearInterval(timer);
  }, [startedAt]);

  useEffect(() => {
    if (!turnStartedAt || turnDurationMs <= 0) {
      setTurnRemainingMs(0);
      return;
    }
    const updateRemaining = () => {
      const endMs = new Date(turnStartedAt).getTime() + turnDurationMs;
      setTurnRemainingMs(Math.max(0, endMs - Date.now()));
    };
    updateRemaining();
    const timer = setInterval(updateRemaining, 250);
    return () => clearInterval(timer);
  }, [turnStartedAt, turnDurationMs]);

  if (!room || !playerId || !playerToken || !card || !room.currentSession) return null;

  const session = room.currentSession;
  const calledList = session.calledNumbers;
  const calledNums = calledList.map((c) => c.number);
  const calledSet = new Set(calledNums);
  const lastCalled = calledList[calledList.length - 1]?.number ?? null;
  const maxBall = getMaxBallForMode(room.gameMode);

  const turnPlayer = room.players.find((p) => p.id === session.currentTurnPlayerId) ?? null;
  const isMyTurn = session.currentTurnPlayerId === playerId && calledNums.length < maxBall;

  const turnSeconds = Math.ceil(turnRemainingMs / 1000);
  const turnProgressPct =
    turnDurationMs > 0 ? Math.min(100, Math.max(0, (turnRemainingMs / turnDurationMs) * 100)) : 100;

  const handleChooseNumber = async (num: number) => {
    if (!isMyTurn || choosing) return;
    setFeedback(null);
    setChoosing(true);
    try {
      await chooseNumberViaSocket(num);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not choose that number.',
      });
    } finally {
      setChoosing(false);
    }
  };

  const handleToggleNumber = async (num: number) => {
    setFeedback(null);
    try {
      await toggleMarkViaSocket(num);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Cannot mark that number yet.',
      });
    }
  };

  const handleClaimBingo = async () => {
    setFeedback(null);
    setClaiming(true);
    try {
      const res = await claimBingo();
      if (!res.accepted) {
        setFeedback({
          type: 'error',
          text: res.reason || 'Invalid BINGO claim — keep playing!',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Claim rejected by server.',
      });
    } finally {
      setClaiming(false);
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

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        muted={muted}
        onToggleMute={toggleMute}
        rightSlot={
          <div className="flex items-center gap-2 sm:gap-3">
            <Badge variant="muted" className="font-mono text-xs py-1 px-2.5">
              <Timer className="h-3.5 w-3.5 text-cyan-400" />
              {elapsed}
            </Badge>
            <Badge variant={connected ? 'success' : 'warning'}>
              {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              <span className="hidden sm:inline">{connected ? 'Synced' : 'Reconnecting'}</span>
            </Badge>
            <Button variant="ghost" size="sm" onClick={handleLeave}>
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Leave</span>
            </Button>
          </div>
        }
      />

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-5 space-y-5">
        {/* Top Active Info Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-500/20 bg-[#111631]/80 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-400">Room</span>
            <Badge variant="default" className="font-display tracking-wider">
              {room.code}
            </Badge>
            <span className="text-xs text-slate-500">•</span>
            <span className="text-xs text-slate-400">Winning Patterns:</span>
            {room.winningPatterns.map((p) => (
              <Badge key={p} variant="cyan" className="text-[11px]">
                {formatPatternLabel(p)}
              </Badge>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-emerald-300">
            <EyeOff className="h-3.5 w-3.5" />
            <span>Opponent cards are strictly private</span>
          </div>
        </div>

        {/* Turn Banner & Countdown */}
        <div
          className={cn(
            'rounded-2xl border p-4 transition-all',
            isMyTurn
              ? 'border-amber-400/70 bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-violet-600/20 shadow-lg shadow-amber-500/15'
              : 'border-indigo-500/25 bg-[#111631]/85'
          )}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {turnPlayer ? (
                <AvatarBadge avatarId={turnPlayer.avatar} size="md" />
              ) : (
                <div className="h-10 w-10 rounded-xl bg-slate-800 flex items-center justify-center">
                  <Clock className="h-5 w-5 text-slate-400" />
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  {isMyTurn ? (
                    <Badge variant="warning" className="font-bold">
                      <Hand className="h-3 w-3" /> YOUR TURN
                    </Badge>
                  ) : (
                    <Badge variant="muted">TURN IN PROGRESS</Badge>
                  )}
                </div>
                <p className="font-display text-base sm:text-lg font-bold text-white mt-0.5">
                  {calledNums.length >= maxBall
                    ? 'All numbers have been chosen! Claim BINGO if you won.'
                    : isMyTurn
                      ? `Pick any uncalled number (1–${maxBall}) on your card or below!`
                      : `Waiting for ${turnPlayer?.nickname ?? 'next player'} to choose a number...`}
                </p>
              </div>
            </div>

            {turnDurationMs > 0 && turnPlayer && calledNums.length < maxBall && (
              <div className="flex items-center gap-3 sm:min-w-[170px] justify-end">
                <div className="text-right">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Time Left
                  </div>
                  <div
                    className={cn(
                      'font-display text-2xl font-black tabular-nums',
                      turnSeconds <= 5 ? 'text-rose-400 animate-pulse' : 'text-amber-300'
                    )}
                  >
                    {turnSeconds}s
                  </div>
                </div>
              </div>
            )}
          </div>

          {turnDurationMs > 0 && turnPlayer && calledNums.length < maxBall && (
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#090D20]">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-200',
                  turnSeconds <= 5
                    ? 'bg-gradient-to-r from-rose-500 to-orange-500'
                    : isMyTurn
                      ? 'bg-gradient-to-r from-amber-400 to-emerald-400'
                      : 'bg-gradient-to-r from-violet-500 to-cyan-400'
                )}
                style={{ width: `${turnProgressPct}%` }}
              />
            </div>
          )}
        </div>

        {/* Main Gameplay Grid */}
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Center/Left: Player's Private Bingo Card & Number Picker & BINGO Button */}
          <div className="lg:col-span-7 space-y-4">
            {room.gameMode === 'classic_5x5' ? (
              <BingoCard5x5
                grid={card.grid}
                markedNumbers={card.markedNumbers}
                calledNumbers={calledNums}
                lastCalledNumber={lastCalled}
                isMyTurn={isMyTurn}
                onChooseNumber={handleChooseNumber}
                onToggleNumber={handleToggleNumber}
              />
            ) : (
              <BingoCard90
                grid={card.grid}
                markedNumbers={card.markedNumbers}
                calledNumbers={calledNums}
                lastCalledNumber={lastCalled}
                onToggleNumber={handleToggleNumber}
              />
            )}

            {/* Explicit Number Picker Panel when it's YOUR TURN */}
            {isMyTurn && (
              <Card className="max-w-md mx-auto border-amber-400/40 bg-[#141B3D]/90">
                <CardHeader className="pb-2 pt-3.5 px-4">
                  <CardTitle className="text-sm text-amber-200 flex items-center justify-between">
                    <span>Choose Number to Call (1–{maxBall})</span>
                    <span className="text-[11px] font-normal text-slate-400">
                      Passes turn immediately
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <div
                    className={cn(
                      'grid gap-1.5',
                      room.gameMode === 'classic_5x5' ? 'grid-cols-5' : 'grid-cols-9'
                    )}
                  >
                    {Array.from({ length: maxBall }, (_, i) => i + 1).map((n) => {
                      const already = calledSet.has(n);
                      return (
                        <button
                          key={n}
                          type="button"
                          disabled={already || choosing}
                          onClick={() => handleChooseNumber(n)}
                          className={cn(
                            'h-8 rounded-lg font-display text-xs font-bold transition-all border',
                            already
                              ? 'bg-[#090C1E] border-slate-800 text-slate-600 line-through cursor-not-allowed'
                              : 'bg-amber-500/15 border-amber-400/50 text-amber-200 hover:bg-amber-400 hover:text-slate-950'
                          )}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}

            {feedback && (
              <div className="max-w-md mx-auto flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs sm:text-sm text-rose-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{feedback.text}</span>
              </div>
            )}

            <div className="max-w-md mx-auto flex flex-col sm:flex-row gap-3">
              <Button
                type="button"
                size="xl"
                variant="gold"
                className="flex-1 animate-pulse-glow text-base sm:text-lg tracking-wide"
                disabled={claiming}
                onClick={handleClaimBingo}
              >
                <Trophy className="h-5 w-5" />
                {claiming ? 'Verifying on Server...' : 'CLAIM BINGO!'}
              </Button>
            </div>
          </div>

          {/* Right Sidebar: Called Numbers + Players (Names, Online Status & Turn ONLY) + Chat */}
          <div className="lg:col-span-5 space-y-5">
            <CalledNumbersBoard calledNumbers={calledList} gameMode={room.gameMode} />

            {/* Strict Privacy Player List: Names, Avatars, Online Status & Turn Order ONLY */}
            <Card>
              <CardHeader className="pb-2.5">
                <CardTitle className="text-sm flex items-center justify-between">
                  <span>Players &amp; Turn Order ({room.players.length})</span>
                  <span className="text-[11px] font-normal text-slate-400 flex items-center gap-1">
                    <Sparkles className="h-3 w-3 text-violet-400" /> Status only
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 max-h-60 overflow-y-auto">
                {room.players.map((p) => {
                  const isTurn = session.currentTurnPlayerId === p.id;
                  return (
                    <div
                      key={p.id}
                      className={cn(
                        'flex items-center justify-between rounded-xl border px-3 py-2 transition-all',
                        isTurn
                          ? 'border-amber-400/70 bg-amber-500/15'
                          : p.id === playerId
                            ? 'border-violet-500/40 bg-violet-950/25'
                            : 'border-indigo-500/20 bg-[#0B0F25]/70'
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarBadge avatarId={p.avatar} size="sm" className="h-8 w-8" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-white truncate">
                              {p.nickname}
                            </span>
                            {p.isHost && <Crown className="h-3 w-3 text-amber-400 shrink-0" />}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {isTurn && (
                          <Badge variant="warning" className="text-[10px]">
                            Choosing...
                          </Badge>
                        )}
                        <Badge variant={p.isOnline ? 'success' : 'muted'} className="text-[10px]">
                          {p.isOnline ? 'Online' : 'Offline'}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <ChatPanel messages={chat} currentPlayerId={playerId} onSend={sendChat} />
          </div>
        </div>
      </main>
    </div>
  );
}
