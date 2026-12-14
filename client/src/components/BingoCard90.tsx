import { Check, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';

export function BingoCard90({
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
    <div className="w-full max-w-2xl mx-auto select-none">
      <div className="rounded-3xl border border-cyan-500/30 bg-gradient-to-b from-[#171E42] to-[#0E132C] p-3.5 sm:p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <span className="font-display text-sm font-bold uppercase tracking-wider text-cyan-300">
            90-Ball Arena Ticket
          </span>
          <span className="text-xs text-slate-400">3 Rows × 9 Columns • 15 Numbers</span>
        </div>

        <div className="grid gap-2">
          {grid.map((row, r) => (
            <div key={r} className="grid grid-cols-9 gap-1.5 sm:gap-2">
              {row.map((num, c) => {
                if (num === null) {
                  return (
                    <div
                      key={`${r}-${c}`}
                      className="aspect-square rounded-lg sm:rounded-xl bg-[#0A0E22]/70 border border-indigo-500/10"
                    />
                  );
                }
                const isMarked = markedSet.has(num);
                const isCalled = calledSet.has(num);
                const isLatest = lastCalledNumber === num;

                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    disabled={disabled || !onToggleNumber}
                    onClick={() => onToggleNumber?.(num)}
                    className={cn(
                      'relative aspect-square rounded-lg sm:rounded-xl font-display text-sm sm:text-lg font-extrabold transition-all flex items-center justify-center border',
                      isMarked
                        ? 'animate-tile-daub bg-gradient-to-br from-cyan-500 to-violet-600 text-white border-white/40 shadow-md shadow-cyan-500/30'
                        : isCalled
                          ? 'bg-[#1D2754] text-cyan-200 border-cyan-400/70 hover:bg-[#25326B]'
                          : 'bg-[#111735] text-slate-200 border-indigo-500/25',
                      isLatest && !isMarked && 'ring-2 ring-amber-400 animate-pulse'
                    )}
                  >
                    <span>{num}</span>
                    {isMarked && (
                      <Check className="absolute right-0.5 top-0.5 h-3 w-3 text-white stroke-[3]" />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="mt-3.5 flex items-center justify-between text-xs text-slate-400 px-1">
          <span className="flex items-center gap-1.5 text-emerald-400/90 font-medium">
            <Lock className="h-3.5 w-3.5" />
            Private Ticket (Only visible to you)
          </span>
          <span className="font-semibold text-slate-300">
            {markedNumbers.length} / 15 marked
          </span>
        </div>
      </div>
    </div>
  );
}
