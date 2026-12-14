import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import confetti from 'canvas-confetti';
import { Trophy, RotateCcw, Home, ShieldCheck, Hash, Sparkles } from 'lucide-react';
import { useGame, clearTabSession } from '@/context/GameContext';
import { api } from '@/lib/api';
import { formatPatternLabel } from '@/lib/utils';
import { Navbar } from '@/components/Navbar';
import { AvatarBadge } from '@/components/AvatarPicker';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';

export function WinnerPage() {
  const navigate = useNavigate();
  const { room, playerId, playerToken, muted, toggleMute, setRoom, disconnectRoom } = useGame();
  const [busy, setBusy] = useState(false);

  const winner = room?.currentSession?.winner ?? null;

  useEffect(() => {
    if (!winner) return;
    try {
      confetti({
        particleCount: 110,
        spread: 75,
        origin: { y: 0.6 },
      });
    } catch {
      // ignore if headless browser lacks canvas
    }
  }, [winner?.playerId]);

  if (!room || !playerId || !playerToken) return null;

  const isHost = room.hostId === playerId;
  const didIWin = winner?.playerId === playerId;

  const handlePlayAgain = async () => {
    setBusy(true);
    try {
      const res = await api.playAgain(room.code, playerToken);
      setRoom(res.room);
    } finally {
      setBusy(false);
    }
  };

  const handleReturnHome = async () => {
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
      <Navbar muted={muted} onToggleMute={toggleMute} />

      <main className="flex-1 mx-auto w-full max-w-2xl px-4 py-10 sm:py-16 flex items-center">
        <Card className="w-full border-amber-400/35 bg-gradient-to-b from-[#171E45] to-[#0E132D] shadow-2xl shadow-violet-950/60">
          <CardContent className="p-6 sm:p-10 text-center space-y-6">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-300 via-amber-500 to-orange-600 shadow-xl shadow-amber-500/35">
              <Trophy className="h-10 w-10 text-slate-950" />
            </div>

            {winner ? (
              <>
                <div className="space-y-2">
                  <Badge variant={didIWin ? 'success' : 'warning'} className="px-3 py-1">
                    <Sparkles className="h-3.5 w-3.5" />
                    {didIWin ? 'Victory! You Won This Round!' : 'Official Verified Winner'}
                  </Badge>
                  <h1 className="font-display text-3xl sm:text-4xl font-black text-white">
                    {winner.nickname} Wins BINGO!
                  </h1>
                </div>

                <div className="flex flex-col items-center gap-3 py-2">
                  <AvatarBadge avatarId={winner.avatar} size="xl" />
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Badge variant="cyan" className="text-xs py-1 px-3">
                      Pattern: {formatPatternLabel(winner.pattern)}
                    </Badge>
                    <Badge variant="muted" className="text-xs py-1 px-3">
                      <Hash className="h-3 w-3" />
                      {winner.totalCalls} Numbers Called
                    </Badge>
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <h1 className="font-display text-3xl font-black text-white">Round Finished</h1>
                <p className="text-sm text-slate-400">
                  All numbers were called without a claimed winner.
                </p>
              </div>
            )}

            <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>
                Winner verified on the server. All players&apos; Bingo cards remain completely private.
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
              {isHost ? (
                <Button size="xl" variant="gold" onClick={handlePlayAgain} disabled={busy}>
                  <RotateCcw className="h-5 w-5" />
                  {busy ? 'Resetting Lobby...' : 'Play Again'}
                </Button>
              ) : (
                <div className="flex items-center justify-center rounded-xl border border-indigo-500/25 bg-[#0B0F25] px-5 py-3 text-sm text-slate-300">
                  Waiting for host to start another round...
                </div>
              )}

              <Button size="xl" variant="outline" onClick={handleReturnHome}>
                <Home className="h-5 w-5" />
                Return to Home
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
