import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, PlusCircle, Users, Trophy, Timer, Grid3X3, AlertTriangle } from 'lucide-react';
import {
  type GameMode,
  type WinningPattern,
  PATTERNS_5X5,
  PATTERNS_90,
  MIN_PLAYERS,
  MAX_PLAYERS,
  getDefaultPatternsForMode,
} from '@bingo/shared';
import { Navbar } from '@/components/Navbar';
import { AvatarPicker } from '@/components/AvatarPicker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { api } from '@/lib/api';
import { useGame } from '@/context/GameContext';
import { cn } from '@/lib/utils';

export function CreateRoomPage() {
  const navigate = useNavigate();
  const { setInitialSession, muted, toggleMute } = useGame();

  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState('cyber-wolf');
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [gameMode, setGameMode] = useState<GameMode>('classic_5x5');
  const [patterns, setPatterns] = useState<WinningPattern[]>(() =>
    getDefaultPatternsForMode('classic_5x5')
  );
  const [callIntervalMs, setCallIntervalMs] = useState<number>(20000);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const availablePatterns = gameMode === 'classic_5x5' ? PATTERNS_5X5 : PATTERNS_90;

  const handleModeChange = (nextMode: GameMode) => {
    setGameMode(nextMode);
    setPatterns(getDefaultPatternsForMode(nextMode));
  };

  const togglePattern = (id: WinningPattern) => {
    setPatterns((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((p) => p !== id) : prev) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (nickname.trim().length < 2) {
      setError('Please enter a nickname (at least 2 characters).');
      return;
    }
    setSubmitting(true);
    try {
      const result = await api.createRoom({
        nickname: nickname.trim(),
        avatar,
        maxPlayers,
        gameMode,
        winningPatterns: patterns,
        callIntervalMs,
      });
      setInitialSession(result);
      navigate(`/room/${result.room.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create room');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        muted={muted}
        onToggleMute={toggleMute}
        rightSlot={
          <Button asChild variant="ghost" size="sm">
            <Link to="/">
              <ArrowLeft className="h-4 w-4" /> Home
            </Link>
          </Button>
        }
      />

      <main className="flex-1 mx-auto w-full max-w-3xl px-4 py-8 sm:py-12">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">Create Private Room</CardTitle>
            <CardDescription>
              Configure your private arena, get an invite code, and invite 2 to 15 friends.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Nickname & Avatar */}
              <div className="space-y-3">
                <label className="text-sm font-semibold text-slate-200 block">
                  Your Host Nickname
                </label>
                <Input
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Enter nickname (2–20 chars)"
                  maxLength={20}
                  required
                />
              </div>

              <div className="space-y-2.5">
                <label className="text-sm font-semibold text-slate-200 block">
                  Choose Avatar
                </label>
                <AvatarPicker value={avatar} onChange={setAvatar} />
              </div>

              {/* Game Mode */}
              <div className="space-y-2.5">
                <label className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <Grid3X3 className="h-4 w-4 text-violet-400" />
                  Game Mode
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    {
                      id: 'classic_5x5' as GameMode,
                      title: 'Classic 5×5 Bingo',
                      desc: '25 numbered boxes (1–25), NO free space in center.',
                    },
                    {
                      id: 'bingo_90' as GameMode,
                      title: '90-Ball Mode',
                      desc: '3×9 ticket with 15 numbers (1–90), 1/2 lines & full house.',
                    },
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => handleModeChange(mode.id)}
                      className={cn(
                        'rounded-2xl border p-4 text-left transition-all',
                        gameMode === mode.id
                          ? 'border-violet-400 bg-violet-600/20 ring-2 ring-violet-500/40'
                          : 'border-indigo-500/20 bg-[#0B0F25]/70 hover:border-indigo-400/50'
                      )}
                    >
                      <div className="font-display font-bold text-white text-sm">{mode.title}</div>
                      <div className="text-xs text-slate-400 mt-1">{mode.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Max Players & Call Speed */}
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2.5">
                  <label className="text-sm font-semibold text-slate-200 flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-cyan-400" />
                      Max Players
                    </span>
                    <span className="font-display text-lg font-extrabold text-cyan-300">
                      {maxPlayers}
                    </span>
                  </label>
                  <input
                    type="range"
                    min={MIN_PLAYERS}
                    max={MAX_PLAYERS}
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    className="w-full accent-violet-500 cursor-pointer"
                  />
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>{MIN_PLAYERS} players min</span>
                    <span>{MAX_PLAYERS} players max</span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <label className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <Timer className="h-4 w-4 text-amber-400" />
                    Turn Time Limit
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { ms: 15000, label: 'Fast (15s)' },
                      { ms: 20000, label: 'Standard (20s)' },
                      { ms: 30000, label: 'Relaxed (30s)' },
                      { ms: 0, label: 'No Limit' },
                    ].map((opt) => (
                      <button
                        key={opt.ms}
                        type="button"
                        onClick={() => setCallIntervalMs(opt.ms)}
                        className={cn(
                          'rounded-xl border px-3 py-2 text-xs font-semibold transition-all',
                          callIntervalMs === opt.ms
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-indigo-500/20 bg-[#0B0F25]/70 text-slate-300 hover:border-indigo-400/50'
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Winning Patterns */}
              <div className="space-y-2.5">
                <label className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-emerald-400" />
                  Winning Patterns (select 1 or more)
                </label>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {availablePatterns.map((pat) => {
                    const active = patterns.includes(pat.id);
                    return (
                      <button
                        key={pat.id}
                        type="button"
                        onClick={() => togglePattern(pat.id)}
                        className={cn(
                          'rounded-xl border p-3 text-left transition-all',
                          active
                            ? 'border-emerald-400 bg-emerald-500/15'
                            : 'border-indigo-500/20 bg-[#0B0F25]/70 hover:border-indigo-400/50'
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-sm text-white">{pat.label}</span>
                          <span
                            className={cn(
                              'h-4 w-4 rounded-full border flex items-center justify-center text-[10px]',
                              active
                                ? 'border-emerald-400 bg-emerald-400 text-slate-950 font-bold'
                                : 'border-slate-600'
                            )}
                          >
                            {active ? '✓' : ''}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">{pat.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {error && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>{error}</span>
                </div>
              )}

              <Button type="submit" size="xl" className="w-full" disabled={submitting}>
                <PlusCircle className="h-5 w-5" />
                {submitting ? 'Creating Private Arena...' : 'Create Private Room'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
