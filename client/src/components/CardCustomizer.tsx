import { useEffect, useState } from 'react';
import {
  Dices,
  Edit3,
  ArrowLeftRight,
  Trash2,
  Wand2,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Lock,
} from 'lucide-react';
import {
  type GameMode,
  type PrivateBingoCard,
  CLASSIC_5X5_MIN,
  CLASSIC_5X5_MAX,
  getBingo90ColRange,
  validateCardGrid,
  shuffleArray,
} from '@bingo/shared';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { BingoCard5x5 } from '@/components/BingoCard5x5';
import { BingoCard90 } from '@/components/BingoCard90';
import { cn } from '@/lib/utils';

type DraftGrid = (string | null)[][];

function toDraft(grid: (number | null)[][]): DraftGrid {
  return grid.map((row) => row.map((v) => (v === null ? null : String(v))));
}

function fromDraft(draft: DraftGrid): (number | null)[][] {
  return draft.map((row) =>
    row.map((cell) => {
      if (cell === null) return null;
      const trimmed = cell.trim();
      if (!trimmed) return NaN;
      const num = Number(trimmed);
      return Number.isInteger(num) ? num : NaN;
    })
  );
}

export function CardCustomizer({
  card,
  gameMode,
  isReady,
  locked,
  onRegenerate,
  onSaveCustom,
  busy,
}: {
  card: PrivateBingoCard;
  gameMode: GameMode;
  isReady: boolean;
  locked: boolean;
  onRegenerate: () => Promise<void>;
  onSaveCustom: (grid: (number | null)[][]) => Promise<void>;
  busy: boolean;
}) {
  const [tab, setTab] = useState<'auto' | 'manual'>(card.isCustom ? 'manual' : 'auto');
  const [draft, setDraft] = useState<DraftGrid>(() => toDraft(card.grid));
  const [swapMode, setSwapMode] = useState(false);
  const [selectedCell, setSelectedCell] = useState<{ r: number; c: number } | null>(null);
  const [dragCell, setDragCell] = useState<{ r: number; c: number } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    setDraft(toDraft(card.grid));
    setSelectedCell(null);
    setSaveError(null);
  }, [card.id, card.updatedAt, gameMode]);

  const parsedGrid = fromDraft(draft);
  const validation = validateCardGrid(gameMode, parsedGrid);
  const dupSet = new Set(validation.duplicateValues);

  const isEditingDisabled = locked || isReady || busy;

  const handleCellChange = (r: number, c: number, raw: string) => {
    const digitsOnly = raw.replace(/[^0-9]/g, '').slice(0, 2);
    setSaveSuccess(false);
    setSaveError(null);
    setDraft((prev) =>
      prev.map((row, ri) => (ri === r ? row.map((cell, ci) => (ci === c ? digitsOnly : cell)) : row))
    );
  };

  const swapCells = (a: { r: number; c: number }, b: { r: number; c: number }) => {
    if (a.r === b.r && a.c === b.c) return;
    if (gameMode === 'bingo_90' && a.c !== b.c) {
      setSaveError('In 90-ball mode, numbers can only be swapped within the same column.');
      return;
    }
    setSaveSuccess(false);
    setSaveError(null);
    setDraft((prev) => {
      const next = prev.map((row) => [...row]);
      const temp = next[a.r][a.c];
      next[a.r][a.c] = next[b.r][b.c];
      next[b.r][b.c] = temp;
      return next;
    });
  };

  const handleSwapClick = (r: number, c: number) => {
    if (!swapMode || isEditingDisabled) return;
    if (draft[r][c] === null) return;
    if (!selectedCell) {
      setSelectedCell({ r, c });
      return;
    }
    swapCells(selectedCell, { r, c });
    setSelectedCell(null);
  };

  const handleClearManual = () => {
    setSaveSuccess(false);
    setSaveError(null);
    setDraft((prev) => prev.map((row) => row.map((cell) => (cell === null ? null : ''))));
  };

  const handleFillRemaining = () => {
    setSaveSuccess(false);
    setSaveError(null);

    if (gameMode === 'classic_5x5') {
      const used = new Set<number>();
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 5; c++) {
          const val = Number(draft[r][c]);
          if (Number.isInteger(val) && val >= CLASSIC_5X5_MIN && val <= CLASSIC_5X5_MAX) {
            used.add(val);
          }
        }
      }
      const available: number[] = [];
      for (let n = CLASSIC_5X5_MIN; n <= CLASSIC_5X5_MAX; n++) {
        if (!used.has(n)) available.push(n);
      }
      const pool = shuffleArray(available);
      let idx = 0;
      const seen = new Set<number>();
      setDraft((prev) =>
        prev.map((row) =>
          row.map((cell) => {
            const val = Number(cell);
            if (
              cell &&
              Number.isInteger(val) &&
              val >= CLASSIC_5X5_MIN &&
              val <= CLASSIC_5X5_MAX &&
              !seen.has(val)
            ) {
              seen.add(val);
              return String(val);
            }
            const nextNum = pool[idx++];
            seen.add(nextNum);
            return String(nextNum);
          })
        )
      );
      return;
    }

    // 90-ball fill remaining per column
    setDraft((prev) => {
      const next = prev.map((r) => [...r]);
      for (let c = 0; c < 9; c++) {
        const { min, max } = getBingo90ColRange(c);
        const usedInCol = new Set<number>();
        for (let r = 0; r < 3; r++) {
          const val = Number(next[r][c]);
          if (next[r][c] !== null && Number.isInteger(val) && val >= min && val <= max) {
            usedInCol.add(val);
          }
        }
        const pool: number[] = [];
        for (let n = min; n <= max; n++) {
          if (!usedInCol.has(n)) pool.push(n);
        }
        const shuffled = shuffleArray(pool);
        let idx = 0;
        const seenCol = new Set<number>();
        for (let r = 0; r < 3; r++) {
          if (next[r][c] === null) continue;
          const val = Number(next[r][c]);
          if (
            next[r][c] &&
            Number.isInteger(val) &&
            val >= min &&
            val <= max &&
            !seenCol.has(val)
          ) {
            seenCol.add(val);
          } else {
            const picked = shuffled[idx++];
            seenCol.add(picked);
            next[r][c] = String(picked);
          }
        }
      }
      return next;
    });
  };

  const handleShuffleGrid = () => {
    setSaveSuccess(false);
    setSaveError(null);
    if (gameMode === 'classic_5x5') {
      const flat = shuffleArray(draft.flat());
      const next: DraftGrid = [];
      for (let r = 0; r < 5; r++) {
        next.push(flat.slice(r * 5, r * 5 + 5));
      }
      setDraft(next);
    } else {
      setDraft((prev) => {
        const next = prev.map((r) => [...r]);
        for (let c = 0; c < 9; c++) {
          const vals: string[] = [];
          const rows: number[] = [];
          for (let r = 0; r < 3; r++) {
            if (next[r][c] !== null) {
              vals.push(next[r][c]!);
              rows.push(r);
            }
          }
          const shuffled = shuffleArray(vals);
          rows.forEach((r, i) => {
            next[r][c] = shuffled[i];
          });
        }
        return next;
      });
    }
  };

  const handleSave = async () => {
    setSaveError(null);
    setSaveSuccess(false);
    if (!validation.valid) {
      setSaveError(validation.errors[0] ?? 'Fix highlighted errors before saving.');
      return;
    }
    try {
      await onSaveCustom(parsedGrid);
      setSaveSuccess(true);
      setSwapMode(false);
      setSelectedCell(null);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save custom card.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
            Your Private Bingo Card
            <Badge variant="success" className="text-[11px]">
              <Lock className="h-3 w-3" /> Hidden from everyone
            </Badge>
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            {gameMode === 'classic_5x5'
              ? 'All 25 boxes require unique numbers (1–25). No FREE space in the center.'
              : '15 unique numbers across 3×9 columns (1–90).'}
          </p>
        </div>

        {isReady && !locked && (
          <Badge variant="warning" className="py-1 px-3">
            Card locked while Ready — unready to edit
          </Badge>
        )}
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as 'auto' | 'manual')}>
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="auto" className="flex-1 sm:flex-initial gap-1.5">
            <Dices className="h-4 w-4" />
            Auto-Generate
          </TabsTrigger>
          <TabsTrigger value="manual" className="flex-1 sm:flex-initial gap-1.5">
            <Edit3 className="h-4 w-4" />
            Manual & Rearrange
          </TabsTrigger>
        </TabsList>

        <TabsContent value="auto" className="space-y-4">
          {gameMode === 'classic_5x5' ? (
            <BingoCard5x5 grid={card.grid} markedNumbers={[]} disabled />
          ) : (
            <BingoCard90 grid={card.grid} markedNumbers={[]} disabled />
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button
              type="button"
              variant="cyan"
              disabled={isEditingDisabled}
              onClick={onRegenerate}
            >
              <Dices className="h-4 w-4" />
              Regenerate Unique Card
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="manual" className="space-y-4">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-indigo-500/20 bg-[#0B0F25]/80 p-3">
            <Button
              type="button"
              size="sm"
              variant={swapMode ? 'gold' : 'outline'}
              disabled={isEditingDisabled}
              onClick={() => {
                setSwapMode((s) => !s);
                setSelectedCell(null);
              }}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              {swapMode ? 'Swap Mode Active (Pick 2)' : 'Swap / Rearrange'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={isEditingDisabled}
              onClick={handleShuffleGrid}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Shuffle Order
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={isEditingDisabled}
              onClick={handleFillRemaining}
            >
              <Wand2 className="h-3.5 w-3.5" />
              Fill Remaining
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isEditingDisabled}
              onClick={handleClearManual}
              className="text-rose-300 hover:text-rose-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </Button>
          </div>

          {/* Editable Grid */}
          <div
            className={cn(
              'mx-auto rounded-3xl border border-violet-500/30 bg-[#0E132C] p-3.5 sm:p-5 shadow-xl',
              gameMode === 'classic_5x5' ? 'max-w-md' : 'max-w-2xl'
            )}
          >
            {gameMode === 'classic_5x5' ? (
              <div className="grid grid-cols-5 gap-2 sm:gap-2.5">
                {draft.map((row, r) =>
                  row.map((val, c) => {
                    const num = Number(val);
                    const isDup = Boolean(val) && dupSet.has(num);
                    const outOfRange =
                      Boolean(val) &&
                      (!Number.isInteger(num) || num < CLASSIC_5X5_MIN || num > CLASSIC_5X5_MAX);
                    const isEmpty = !val?.trim();
                    const isSelected = selectedCell?.r === r && selectedCell?.c === c;

                    return (
                      <div
                        key={`${r}-${c}`}
                        draggable={!isEditingDisabled}
                        onDragStart={() => setDragCell({ r, c })}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragCell && !isEditingDisabled) {
                            swapCells(dragCell, { r, c });
                            setDragCell(null);
                          }
                        }}
                        onClick={() => handleSwapClick(r, c)}
                        className={cn(
                          'relative aspect-square rounded-xl border transition-all',
                          isSelected && 'ring-2 ring-amber-400 border-amber-400 scale-105',
                          (isDup || outOfRange) && 'border-rose-500 bg-rose-950/40',
                          !isDup && !outOfRange && isEmpty && 'border-amber-500/40 bg-amber-950/15',
                          !isDup && !outOfRange && !isEmpty && 'border-indigo-500/35 bg-[#151D40]'
                        )}
                      >
                        <input
                          type="text"
                          inputMode="numeric"
                          disabled={isEditingDisabled || swapMode}
                          value={val ?? ''}
                          onChange={(e) => handleCellChange(r, c, e.target.value)}
                          placeholder="1-25"
                          aria-label={`Row ${r + 1} Column ${c + 1}`}
                          className={cn(
                            'h-full w-full bg-transparent text-center font-display text-lg sm:text-xl font-extrabold text-white placeholder:text-[10px] placeholder:text-slate-600 focus:outline-none',
                            swapMode && 'cursor-pointer pointer-events-none'
                          )}
                        />
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="grid gap-2">
                {draft.map((row, r) => (
                  <div key={r} className="grid grid-cols-9 gap-1.5 sm:gap-2">
                    {row.map((val, c) => {
                      if (val === null) {
                        return (
                          <div
                            key={`${r}-${c}`}
                            className="aspect-square rounded-lg bg-[#090C1E] border border-indigo-500/10"
                          />
                        );
                      }
                      const { min, max } = getBingo90ColRange(c);
                      const num = Number(val);
                      const isDup = Boolean(val) && dupSet.has(num);
                      const outOfRange =
                        Boolean(val) && (!Number.isInteger(num) || num < min || num > max);
                      const isSelected = selectedCell?.r === r && selectedCell?.c === c;

                      return (
                        <div
                          key={`${r}-${c}`}
                          onClick={() => handleSwapClick(r, c)}
                          className={cn(
                            'aspect-square rounded-lg border transition-all',
                            isSelected && 'ring-2 ring-amber-400 border-amber-400',
                            (isDup || outOfRange) && 'border-rose-500 bg-rose-950/40',
                            !isDup && !outOfRange && 'border-indigo-500/35 bg-[#151D40]'
                          )}
                        >
                          <input
                            type="text"
                            inputMode="numeric"
                            disabled={isEditingDisabled || swapMode}
                            value={val}
                            onChange={(e) => handleCellChange(r, c, e.target.value)}
                            placeholder={`${min}-${max}`}
                            className={cn(
                              'h-full w-full bg-transparent text-center font-display text-sm sm:text-base font-bold text-white placeholder:text-[9px] placeholder:text-slate-600 focus:outline-none',
                              swapMode && 'cursor-pointer pointer-events-none'
                            )}
                          />
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}

            <p className="mt-3 text-center text-xs text-slate-400">
              Tip: Drag &amp; drop cells or enable <span className="text-amber-300 font-semibold">Swap Mode</span> to rearrange numbers.
            </p>
          </div>

          {/* Validation & Save Bar */}
          <div className="space-y-2.5">
            {!validation.valid && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                <span>{validation.errors[0]}</span>
              </div>
            )}
            {saveError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                <span>{saveError}</span>
              </div>
            )}
            {saveSuccess && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Custom Bingo card validated and saved privately!</span>
              </div>
            )}

            <div className="flex justify-center">
              <Button
                type="button"
                size="lg"
                disabled={isEditingDisabled || !validation.valid}
                onClick={handleSave}
              >
                <CheckCircle2 className="h-4 w-4" />
                Save Custom Card
              </Button>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
