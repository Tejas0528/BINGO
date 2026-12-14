import { useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { AlertTriangle, KeyRound, Home, Loader2 } from 'lucide-react';
import { useGame } from '@/context/GameContext';
import { LobbyPage } from '@/pages/LobbyPage';
import { GamePage } from '@/pages/GamePage';
import { WinnerPage } from '@/pages/WinnerPage';
import { Navbar } from '@/components/Navbar';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export function RoomPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const {
    room,
    loading,
    error,
    kickedReason,
    muted,
    toggleMute,
    connectToRoom,
    disconnectRoom,
  } = useGame();

  useEffect(() => {
    if (!code) return;
    if (!room || room.code !== code.toUpperCase()) {
      void connectToRoom(code.toUpperCase());
    }
  }, [code, room?.code, connectToRoom]);

  if (kickedReason) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar muted={muted} onToggleMute={toggleMute} />
        <main className="flex-1 flex items-center justify-center p-4">
          <Card className="max-w-md w-full">
            <CardContent className="p-6 text-center space-y-4">
              <AlertTriangle className="h-12 w-12 text-amber-400 mx-auto" />
              <h2 className="font-display text-xl font-bold text-white">Room Session Ended</h2>
              <p className="text-sm text-slate-300">{kickedReason}</p>
              <Button
                className="w-full"
                onClick={() => {
                  disconnectRoom();
                  navigate('/');
                }}
              >
                <Home className="h-4 w-4" /> Return to Home
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  if (loading && !room) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar muted={muted} onToggleMute={toggleMute} />
        <main className="flex-1 flex flex-col items-center justify-center gap-3">
          <Loader2 className="h-10 w-10 animate-spin text-violet-400" />
          <p className="text-sm text-slate-300">Connecting to private room {code}...</p>
        </main>
      </div>
    );
  }

  if (error && !room) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar muted={muted} onToggleMute={toggleMute} />
        <main className="flex-1 flex items-center justify-center p-4">
          <Card className="max-w-md w-full">
            <CardContent className="p-6 text-center space-y-4">
              <AlertTriangle className="h-12 w-12 text-rose-400 mx-auto" />
              <h2 className="font-display text-xl font-bold text-white">Cannot Enter Room</h2>
              <p className="text-sm text-slate-300">{error}</p>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <Button asChild variant="cyan" className="flex-1">
                  <Link to={`/join?code=${encodeURIComponent(code)}`}>
                    <KeyRound className="h-4 w-4" /> Join Room
                  </Link>
                </Button>
                <Button asChild variant="outline" className="flex-1">
                  <Link to="/">
                    <Home className="h-4 w-4" /> Home
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  if (!room) return null;

  if (room.status === 'playing') return <GamePage />;
  if (room.status === 'finished') return <WinnerPage />;
  return <LobbyPage />;
}
