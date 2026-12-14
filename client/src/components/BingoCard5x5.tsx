import { Check, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';

const HEADERS = ['B', 'I', 'N', 'G', 'O'];

export function BingoCard5x5({
  grid,
  markedNumbers,
  calledNumbers = [],
  lastCalledNumber,
  onToggleNumber,
  disabled = false,
}: {
  grid: (number | null)[][];
  markedNumbers: number[];
  calledNumbers?: number[];
  lastCalledNumber?: number | null;
  onToggleNumber?: (num: number) => void;
  disabled?: boolean;
}) {
  const markedSet = new Set(markedNumbers);
  const calledSet = new Set(calledNumbers);

  return (
    <div className="w-full max-w-md mx-auto select-none">
      <div className="rounded-3xl border border-violet-500/30 bg-gradient-to-b from-[#171E42] to-[#0E132C] p-3.5 sm:p-5 shadow-2xl shadow-violet-950/50">
        {/* Column Headers */}
        <div className="grid grid-cols-5 gap-2 sm:gap-2.5 mb-2.5">
          {HEADERS.map((letter, idx) => (
            <div
              key={letter}
              className={cn(
                'flex h-10 sm:h-11 items-center justify-center rounded-xl font-display text-lg sm:text-xl font-black tracking-wider text-white shadow-inner',
                idx === 0 && 'bg-gradient-to-br from-rose-500 to-pink-600',
                idx === 1 && 'bg-gradient-to-br from-amber-500 to-orange-600',
                idx === 2 && 'bg-gradient-to-br from-emerald-500 to-teal-600',
                idx === 3 && 'bg-gradient-to-br from-cyan-500 to-blue-600',
                idx === 4 && 'bg-gradient-to-br from-violet-500 to-purple-600'
              )}
            >
              {letter}
            </div>
          ))}
        </div>

        {/* 5x5 Number Grid — NO FREE SPACE in the center! */}
        <div className="grid grid-cols-5 gap-2 sm:gap-2.5">
          {grid.map((row, r) =>
            row.map((num, c) => {
              const value = num ?? 0;
              const isMarked = markedSet.has(value);
              const isCalled = calledSet.has(value);
              const isLatest = lastCalledNumber === value;
              const isCenter = r === 2 && c === 2;

              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  disabled={disabled || !onToggleNumber}
                  onClick={() => num !== null && onToggleNumber?.(num)}
                  title={
                    isMarked
                      ? `Marked #${value} (click to unmark)`
                      : isCalled
                        ? `Number ${value} called! Click to mark`
                        : `Number ${value} (not called yet)`
                  }
                  className={cn(
                    'relative aspect-square rounded-xl sm:rounded-2xl font-display text-lg sm:text-2xl font-extrabold transition-all duration-200 flex items-center justify-center border',
                    isMarked
                      ? 'animate-tile-daub bg-gradient-to-br from-violet-500 via-fuchsia-500 to-pink-500 text-white border-white/40 shadow-lg shadow-fuchsia-500/35 scale-[0.97]'
                      : isCalled
                        ? 'bg-[#1D2754] text-cyan-200 border-cyan-400/70 shadow-md shadow-cyan-500/20 hover:bg-[#25326B] hover:scale-[1.03]'
                        : 'bg-[#111735] text-slate-200 border-indigo-500/25 hover:border-indigo-400/45',
                    isLatest && !isMarked && 'ring-2 ring-amber-400 ring-offset-2 ring-offset-[#111631] animate-pulse',
                    isCenter && !isMarked && 'border-indigo-400/40',
                    disabled && 'cursor-default'
                  )}
                >
                  <span>{value}</span>
                  {isMarked && (
                    <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-white/25">
                      <Check className="h-2.5 w-2.5 text-white stroke-[3]" />
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Private Footer Indicator */}
        <div className="mt-3.5 flex items-center justify-between text-xs text-slate-400 px-1">
          <span className="flex items-center gap-1.5 text-emerald-400/90 font-medium">
            <Lock className="h-3.5 w-3.5" />
            Private Card (Only visible to you)
          </span>
          <span className="font-semibold text-slate-300">
            {markedNumbers.length} / 25 marked
          </span>
        </div>
      </div>
    </div>
  );
}
