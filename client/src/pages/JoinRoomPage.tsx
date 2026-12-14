import { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { ArrowLeft, LogIn, KeyRound, AlertTriangle } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { AvatarPicker } from '@/components/AvatarPicker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { api } from '@/lib/api';
import { useGame } from '@/context/GameContext';

export function JoinRoomPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setInitialSession, muted, toggleMute } = useGame();

  const [code, setCode] = useState(() => (searchParams.get('code') ?? '').toUpperCase());
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState('neon-fox');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (code.trim().length < 4) {
      setError('Please enter a valid private room code.');
      return;
    }
    if (nickname.trim().length < 2) {
      setError('Please enter a nickname (at least 2 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.joinRoom({
        code: code.trim().toUpperCase(),
        nickname: nickname.trim(),
        avatar,
      });
      setInitialSession(result);
      navigate(`/room/${result.room.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join room');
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

      <main className="flex-1 mx-auto w-full max-w-lg px-4 py-10 sm:py-16">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl flex items-center gap-2">
              <KeyRound className="h-6 w-6 text-cyan-400" />
              Join Private Room
            </CardTitle>
            <CardDescription>
              Enter the secret room code shared by your host. Rooms are invite-only.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-200 block">
                  Private Room Code
                </label>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="e.g. BNG7K2"
                  maxLength={8}
                  className="font-display text-xl font-extrabold tracking-[0.25em] uppercase text-center"
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-200 block">
                  Your Nickname
                </label>
                <Input
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Enter nickname (2–20 chars)"
                  maxLength={20}
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-200 block">
                  Choose Avatar
                </label>
                <AvatarPicker value={avatar} onChange={setAvatar} />
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <Button type="submit" size="xl" variant="cyan" className="w-full" disabled={submitting}>
                <LogIn className="h-5 w-5" />
                {submitting ? 'Joining Room...' : 'Enter Private Lobby'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
