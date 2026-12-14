import { Link } from 'react-router-dom';
import { Volume2, VolumeX, ShieldCheck, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function Navbar({
  muted,
  onToggleMute,
  rightSlot,
}: {
  muted: boolean;
  onToggleMute: () => void;
  rightSlot?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-indigo-500/20 bg-[#080B1A]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-amber-400 shadow-lg shadow-violet-500/30 transition-transform group-hover:scale-105">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="font-display text-lg font-extrabold tracking-tight text-white leading-none">
              BINGO <span className="bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent">ARENA</span>
            </div>
            <div className="flex items-center gap-1 text-[11px] text-slate-400 mt-0.5">
              <ShieldCheck className="h-3 w-3 text-emerald-400" />
              <span>Private Multiplayer</span>
            </div>
          </div>
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          {rightSlot}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onToggleMute}
            title={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
          >
            {muted ? (
              <VolumeX className="h-5 w-5 text-slate-400" />
            ) : (
              <Volume2 className="h-5 w-5 text-cyan-400" />
            )}
          </Button>
        </div>
      </div>
    </header>
  );
}
