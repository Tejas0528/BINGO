import { useState } from 'react';
import { History, ChevronDown, ChevronUp } from 'lucide-react';
import { type CalledNumberEntry, type GameMode, getMaxBallForMode } from '@bingo/shared';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

export function CalledNumbersBoard({
  calledNumbers,
  gameMode,
}: {
  calledNumbers: CalledNumberEntry[];
  gameMode: GameMode;
}) {
  const [showFullBoard, setShowFullBoard] = useState(false);
  const latest = calledNumbers[calledNumbers.length - 1] ?? null;
  const recent = [...calledNumbers].reverse().slice(0, 12);
  const calledSet = new Set(calledNumbers.map((c) => c.number));
  const maxBall = getMaxBallForMode(gameMode);

  return (
    <div className="space-y-4">
      {/* Current Hero Ball */}
      <div className="flex items-center gap-4 rounded-2xl border border-indigo-500/25 bg-[#111631]/90 p-4 shadow-xl">
        <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
          {latest ? (
            <div
              key={latest.number}
              className="animate-ball-pop flex h-20 w-20 flex-col items-center justify-center rounded-full bg-gradient-to-br from-amber-300 via-orange-500 to-rose-600 text-slate-950 shadow-xl shadow-orange-500/35 ring-4 ring-white/20"
            >
              <span className="text-[10px] font-black uppercase tracking-widest opacity-75 leading-none">
                PICK
              </span>
              <span className="font-display text-3xl font-black leading-none mt-0.5">
                {latest.number}
              </span>
            </div>
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-dashed border-indigo-500/40 bg-[#0B0F25] text-xs font-semibold text-slate-400 text-center px-2">
              Waiting
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            Latest Chosen Number
          </div>
          <div className="font-display text-xl sm:text-2xl font-extrabold text-white mt-0.5">
            {latest ? `Number ${latest.number}` : 'Waiting for first pick...'}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {latest?.calledByNickname
              ? `Chosen by ${latest.calledByNickname} • `
              : ''}
            {calledNumbers.length} of {maxBall} chosen
          </div>
        </div>
      </div>

      {/* Recent History Strip */}
      <div className="rounded-2xl border border-indigo-500/20 bg-[#111631]/80 p-3.5">
        <div className="flex items-center justify-between mb-2.5">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <History className="h-3.5 w-3.5 text-violet-400" />
            Chosen History ({calledNumbers.length})
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs text-cyan-300"
            onClick={() => setShowFullBoard((s) => !s)}
          >
            {showFullBoard ? (
              <>
                Hide Board <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                All {maxBall} Numbers <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </Button>
        </div>

        {recent.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">No numbers chosen yet.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {recent.map((entry, idx) => (
              <div
                key={entry.number}
                title={entry.calledByNickname ? `Chosen by ${entry.calledByNickname}` : undefined}
                className={cn(
                  'flex h-8 min-w-[2.25rem] items-center justify-center rounded-lg px-2 font-display text-xs font-bold border',
                  idx === 0
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-[#0B0F25] border-indigo-500/25 text-slate-300'
                )}
              >
                #{entry.number}
              </div>
            ))}
          </div>
        )}

        {showFullBoard && (
          <div
            className={cn(
              'mt-3 pt-3 border-t border-indigo-500/20 grid gap-1.5',
              gameMode === 'classic_5x5' ? 'grid-cols-5' : 'grid-cols-10 sm:grid-cols-15'
            )}
          >
            {Array.from({ length: maxBall }, (_, i) => i + 1).map((n) => {
              const hit = calledSet.has(n);
              const isLast = latest?.number === n;
              return (
                <div
                  key={n}
                  className={cn(
                    'flex h-7 items-center justify-center rounded-md text-xs font-bold transition-colors',
                    isLast
                      ? 'bg-amber-400 text-slate-950'
                      : hit
                        ? 'bg-violet-600/80 text-white'
                        : 'bg-[#090C1E] text-slate-600'
                  )}
                >
                  {n}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
