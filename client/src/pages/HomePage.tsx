import { Link } from 'react-router-dom';
import {
  PlusCircle,
  LogIn,
  ShieldCheck,
  Users,
  Grid3X3,
  Zap,
  Trophy,
  EyeOff,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Navbar } from '@/components/Navbar';
import { useGame } from '@/context/GameContext';

export function HomePage() {
  const { muted, toggleMute } = useGame();

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar muted={muted} onToggleMute={toggleMute} />

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-10 sm:py-16 space-y-16">
        {/* Hero Section */}
        <section className="grid gap-10 lg:grid-cols-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <Badge className="py-1 px-3 text-xs border-cyan-500/40 bg-cyan-500/10 text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              Private Invite-Only Multiplayer • 2 to 15 Players
            </Badge>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-[1.08]">
              Classic 5×5 Bingo,{' '}
              <span className="bg-gradient-to-r from-violet-400 via-fuchsia-400 to-cyan-400 bg-clip-text text-transparent">
                Reimagined for Friends.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
              Create a private room in seconds, arrange numbers{' '}
              <span className="text-white font-semibold">1 to 25</span> across your personal 5×5
              card with <span className="text-white font-semibold">no free space</span>, and take
              turns calling numbers live—with{' '}
              <span className="text-emerald-300 font-semibold">complete card privacy</span>{' '}
              between every player.
            </p>

            <div className="flex flex-col sm:flex-row gap-3.5 pt-2">
              <Button asChild size="xl" className="w-full sm:w-auto">
                <Link to="/create">
                  <PlusCircle className="h-5 w-5" />
                  Create Private Room
                </Link>
              </Button>
              <Button asChild size="xl" variant="outline" className="w-full sm:w-auto">
                <Link to="/join">
                  <LogIn className="h-5 w-5" />
                  Join with Room Code
                </Link>
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-2 text-xs sm:text-sm text-slate-400">
              <span className="flex items-center gap-1.5">
                <EyeOff className="h-4 w-4 text-emerald-400" />
                Zero opponent card leaks
              </span>
              <span className="flex items-center gap-1.5">
                <Zap className="h-4 w-4 text-amber-400" />
                Live synchronized calls
              </span>
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-cyan-400" />
                Server-verified BINGO claims
              </span>
            </div>
          </div>

          {/* Decorative Live Preview Card */}
          <div className="lg:col-span-5">
            <div className="relative rounded-3xl border border-violet-500/30 bg-gradient-to-b from-[#161D3D] to-[#0D1128] p-5 shadow-2xl shadow-violet-950/60">
              <div className="flex items-center justify-between mb-4">
                <span className="font-display text-sm font-bold text-slate-200">
                  Private 5×5 Arena Card
                </span>
                <Badge variant="success">25 Numbers • No Free Space</Badge>
              </div>
              <div className="grid grid-cols-5 gap-2 mb-2">
                {['B', 'I', 'N', 'G', 'O'].map((l, idx) => (
                  <div
                    key={l}
                    className={`h-8 rounded-lg flex items-center justify-center font-display font-black text-sm text-white ${
                      [
                        'bg-rose-500',
                        'bg-amber-500',
                        'bg-emerald-500',
                        'bg-cyan-500',
                        'bg-violet-500',
                      ][idx]
                    }`}
                  >
                    {l}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-5 gap-2">
                {[
                  12, 4, 19, 8, 25,
                  3, 17, 22, 1, 14,
                  9, 24, 13, 6, 20,
                  15, 2, 11, 21, 7,
                  18, 10, 5, 16, 23,
                ].map((num, i) => {
                  const marked = [0, 6, 12, 18, 24, 2, 10].includes(i);
                  return (
                    <div
                      key={num}
                      className={`aspect-square rounded-xl flex items-center justify-center font-display font-bold text-sm border ${
                        marked
                          ? 'bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white border-white/40 shadow-md shadow-fuchsia-500/30'
                          : 'bg-[#0B0F25] text-slate-300 border-indigo-500/20'
                      }`}
                    >
                      {num}
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
                <span>Pattern: Diagonal Line</span>
                <span className="text-amber-300 font-semibold">Latest Pick: #23</span>
              </div>
            </div>
          </div>
        </section>

        {/* How to Play Section */}
        <section className="space-y-6">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              How to Play Bingo Arena
            </h2>
            <p className="text-sm text-slate-400">
              Built for fast, fair, private game nights with friends.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Users,
                step: '01',
                title: 'Create or Join Privately',
                desc: 'Host creates a private room (2–15 players) and shares a secret 6-character code. No public listings.',
                color: 'text-violet-400',
              },
              {
                icon: Grid3X3,
                step: '02',
                title: 'Customize Numbers 1–25',
                desc: 'Auto-generate a unique card or manually enter and rearrange all 25 numbers (1–25) with no FREE center.',
                color: 'text-cyan-400',
              },
              {
                icon: Zap,
                step: '03',
                title: 'Take Turns Choosing',
                desc: 'Members take turns picking numbers manually! As soon as a player chooses, it updates for all and moves to the next member.',
                color: 'text-amber-400',
              },
              {
                icon: Trophy,
                step: '04',
                title: 'Claim & Verify BINGO',
                desc: 'Hit BINGO! when you complete a host-selected pattern. The server verifies and crowns the winner without exposing cards.',
                color: 'text-emerald-400',
              },
            ].map((item) => (
              <Card key={item.step} className="border-indigo-500/20 hover:border-violet-500/40 transition-colors">
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-950/80 border border-indigo-500/25">
                      <item.icon className={`h-5 w-5 ${item.color}`} />
                    </div>
                    <span className="font-display text-xs font-black text-slate-500">
                      STEP {item.step}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-bold text-white">{item.title}</h3>
                  <p className="text-xs leading-relaxed text-slate-400">{item.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
