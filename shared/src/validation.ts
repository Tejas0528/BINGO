import {
  GameMode,
  Pattern5x5,
  Pattern90,
  WinningPattern,
  ClaimValidationResult,
  PATTERNS_5X5,
  PATTERNS_90,
} from './types.js';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 15;
export const CLASSIC_5X5_MIN = 1;
export const CLASSIC_5X5_MAX = 25;
export const BINGO_90_MIN = 1;
export const BINGO_90_MAX = 90;

export function sanitizeNickname(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 20);
}

export function isValidNickname(raw: string): boolean {
  const clean = sanitizeNickname(raw);
  return clean.length >= 2 && clean.length <= 20;
}

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function getMaxBallForMode(mode: GameMode): number {
  return mode === 'classic_5x5' ? CLASSIC_5X5_MAX : BINGO_90_MAX;
}

export function getDefaultPatternsForMode(mode: GameMode): WinningPattern[] {
  return mode === 'classic_5x5'
    ? ['horizontal_line', 'vertical_line', 'diagonal_line']
    : ['one_line', 'full_house'];
}

export function validateWinningPatterns(mode: GameMode, patterns: unknown): WinningPattern[] {
  if (!Array.isArray(patterns) || patterns.length === 0) {
    throw new Error('At least one winning pattern must be selected.');
  }
  const allowed = new Set<string>(
    mode === 'classic_5x5'
      ? PATTERNS_5X5.map((p) => p.id)
      : PATTERNS_90.map((p) => p.id)
  );
  const unique: WinningPattern[] = [];
  for (const p of patterns) {
    if (typeof p !== 'string' || !allowed.has(p)) {
      throw new Error(`Invalid winning pattern "${String(p)}" for mode ${mode}.`);
    }
    if (!unique.includes(p as WinningPattern)) {
      unique.push(p as WinningPattern);
    }
  }
  return unique;
}

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates a valid 5x5 grid with 25 unique numbers from 1..75 and NO free space.
 */
export function generateClassic5x5Grid(): number[][] {
  const pool: number[] = [];
  for (let n = CLASSIC_5X5_MIN; n <= CLASSIC_5X5_MAX; n++) {
    pool.push(n);
  }
  const picked = shuffleArray(pool).slice(0, 25);
  const grid: number[][] = [];
  for (let r = 0; r < 5; r++) {
    grid.push(picked.slice(r * 5, r * 5 + 5));
  }
  return grid;
}

/**
 * Generates a valid 90-ball ticket: 3 rows x 9 columns, 5 numbers per row (15 total),
 * column ranges: col 0 (1-9), col 1 (10-19)... col 8 (80-90), sorted ascending per column.
 */
export function generateBingo90Grid(): (number | null)[][] {
  for (let attempt = 0; attempt < 100; attempt++) {
    const counts = new Array(9).fill(1); // at least 1 number per col -> 9 used, 6 left
    let remaining = 6;
    while (remaining > 0) {
      const c = Math.floor(Math.random() * 9);
      if (counts[c] < 3) {
        counts[c]++;
        remaining--;
      }
    }

    // Build column number pools
    const colNumbers: number[][] = [];
    for (let c = 0; c < 9; c++) {
      const min = c === 0 ? 1 : c * 10;
      const max = c === 8 ? 90 : c * 10 + 9;
      const pool: number[] = [];
      for (let n = min; n <= max; n++) pool.push(n);
      const chosen = shuffleArray(pool).slice(0, counts[c]).sort((a, b) => a - b);
      colNumbers.push(chosen);
    }

    // Assign row placements so every row has exactly 5 numbers
    const grid: (number | null)[][] = Array.from({ length: 3 }, () => Array(9).fill(null));
    const rowCounts = [0, 0, 0];

    // Place 3-count columns first, then 2-count, then 1-count
    const colsByCount = [0, 1, 2, 3, 4, 5, 6, 7, 8].sort((a, b) => counts[b] - counts[a]);
    let failed = false;

    for (const c of colsByCount) {
      const cnt = counts[c];
      if (cnt === 3) {
        for (let r = 0; r < 3; r++) {
          grid[r][c] = colNumbers[c][r];
          rowCounts[r]++;
        }
      } else if (cnt === 2) {
        const candidateRows = [0, 1, 2]
          .filter((r) => rowCounts[r] < 5)
          .sort((a, b) => rowCounts[a] - rowCounts[b]);
        if (candidateRows.length < 2) {
          failed = true;
          break;
        }
        const pickedRows = candidateRows.slice(0, 2).sort((a, b) => a - b);
        grid[pickedRows[0]][c] = colNumbers[c][0];
        grid[pickedRows[1]][c] = colNumbers[c][1];
        rowCounts[pickedRows[0]]++;
        rowCounts[pickedRows[1]]++;
      } else {
        const candidateRows = [0, 1, 2]
          .filter((r) => rowCounts[r] < 5)
          .sort((a, b) => rowCounts[a] - rowCounts[b]);
        if (candidateRows.length < 1) {
          failed = true;
          break;
        }
        const r = candidateRows[0];
        grid[r][c] = colNumbers[c][0];
        rowCounts[r]++;
      }
    }

    if (!failed && rowCounts.every((rc) => rc === 5)) {
      return grid;
    }
  }

  // Deterministic fallback valid 90-ball ticket
  return [
    [3, null, 22, null, 41, 55, null, 72, null],
    [null, 14, null, 33, 47, null, 64, null, 85],
    [8, 19, null, 39, null, 58, null, null, 90],
  ];
}

export function generateGridForMode(mode: GameMode): (number | null)[][] {
  return mode === 'classic_5x5' ? generateClassic5x5Grid() : generateBingo90Grid();
}

export function getBingo90ColRange(col: number): { min: number; max: number } {
  return {
    min: col === 0 ? 1 : col * 10,
    max: col === 8 ? 90 : col * 10 + 9,
  };
}

export interface GridValidationResult {
  valid: boolean;
  errors: string[];
  duplicateValues: number[];
}

export function validateCardGrid(
  mode: GameMode,
  grid: unknown
): GridValidationResult {
  const errors: string[] = [];
  const duplicateValues: number[] = [];

  if (!Array.isArray(grid)) {
    return { valid: false, errors: ['Card grid must be a 2D array.'], duplicateValues };
  }

  if (mode === 'classic_5x5') {
    if (grid.length !== 5) {
      errors.push('Classic 5×5 card must have exactly 5 rows.');
    }
    const seen = new Set<number>();
    const dupes = new Set<number>();

    for (let r = 0; r < 5; r++) {
      const row = grid[r];
      if (!Array.isArray(row) || row.length !== 5) {
        errors.push(`Row ${r + 1} must have exactly 5 cells.`);
        continue;
      }
      for (let c = 0; c < 5; c++) {
        const val = row[c];
        if (val === null || val === undefined || typeof val !== 'number' || !Number.isInteger(val)) {
          errors.push(`Cell (${r + 1}, ${c + 1}) must contain a whole number (no FREE space allowed).`);
          continue;
        }
        if (val < CLASSIC_5X5_MIN || val > CLASSIC_5X5_MAX) {
          errors.push(`Number ${val} at (${r + 1}, ${c + 1}) must be between ${CLASSIC_5X5_MIN} and ${CLASSIC_5X5_MAX}.`);
        }
        if (seen.has(val)) {
          dupes.add(val);
        }
        seen.add(val);
      }
    }

    if (dupes.size > 0) {
      duplicateValues.push(...Array.from(dupes));
      errors.push(`Duplicate numbers found: ${duplicateValues.join(', ')}.`);
    }

    return {
      valid: errors.length === 0,
      errors,
      duplicateValues,
    };
  }

  // 90-ball validation: 3 rows x 9 cols, 5 numbers per row, 15 numbers total, column ranges
  if (grid.length !== 3) {
    errors.push('90-ball ticket must have exactly 3 rows.');
  }
  const seen = new Set<number>();
  const dupes = new Set<number>();
  let totalNumbers = 0;

  for (let r = 0; r < 3; r++) {
    const row = grid[r];
    if (!Array.isArray(row) || row.length !== 9) {
      errors.push(`Row ${r + 1} must have exactly 9 columns.`);
      continue;
    }
    let rowCount = 0;
    for (let c = 0; c < 9; c++) {
      const val = row[c];
      if (val === null) continue;
      if (typeof val !== 'number' || !Number.isInteger(val)) {
        errors.push(`Invalid value at row ${r + 1}, col ${c + 1}.`);
        continue;
      }
      rowCount++;
      totalNumbers++;
      const { min, max } = getBingo90ColRange(c);
      if (val < min || val > max) {
        errors.push(`Number ${val} in column ${c + 1} must be between ${min} and ${max}.`);
      }
      if (seen.has(val)) {
        dupes.add(val);
      }
      seen.add(val);
    }
    if (rowCount !== 5) {
      errors.push(`Row ${r + 1} must contain exactly 5 numbers (currently ${rowCount}).`);
    }
  }

  if (totalNumbers !== 15) {
    errors.push(`90-ball ticket must contain 15 numbers total (currently ${totalNumbers}).`);
  }
  if (dupes.size > 0) {
    duplicateValues.push(...Array.from(dupes));
    errors.push(`Duplicate numbers found: ${duplicateValues.join(', ')}.`);
  }

  return {
    valid: errors.length === 0,
    errors,
    duplicateValues,
  };
}

export function gridSignature(grid: (number | null)[][]): string {
  return grid.map((row) => row.map((v) => (v === null ? '_' : String(v))).join(',')).join('|');
}

export function getGridNumbers(grid: (number | null)[][]): number[] {
  const nums: number[] = [];
  for (const row of grid) {
    for (const val of row) {
      if (typeof val === 'number') nums.push(val);
    }
  }
  return nums;
}

/**
 * Authoritative pattern verification.
 * A cell is satisfied ONLY if its number is BOTH in `calledSet` AND in `markedSet`.
 */
export function validateBingoClaim(
  mode: GameMode,
  grid: (number | null)[][],
  markedNumbers: number[],
  calledNumbers: number[],
  allowedPatterns: WinningPattern[]
): ClaimValidationResult {
  const calledSet = new Set(calledNumbers);
  const markedSet = new Set(markedNumbers);

  const isCellValid = (r: number, c: number): boolean => {
    const val = grid[r]?.[c];
    if (typeof val !== 'number') return false;
    return calledSet.has(val) && markedSet.has(val);
  };

  if (mode === 'classic_5x5') {
    for (const pattern of allowedPatterns as Pattern5x5[]) {
      if (pattern === 'horizontal_line') {
        for (let r = 0; r < 5; r++) {
          if ([0, 1, 2, 3, 4].every((c) => isCellValid(r, c))) {
            return { valid: true, matchedPattern: 'horizontal_line' };
          }
        }
      } else if (pattern === 'vertical_line') {
        for (let c = 0; c < 5; c++) {
          if ([0, 1, 2, 3, 4].every((r) => isCellValid(r, c))) {
            return { valid: true, matchedPattern: 'vertical_line' };
          }
        }
      } else if (pattern === 'diagonal_line') {
        const mainDiag = [0, 1, 2, 3, 4].every((i) => isCellValid(i, i));
        const antiDiag = [0, 1, 2, 3, 4].every((i) => isCellValid(i, 4 - i));
        if (mainDiag || antiDiag) {
          return { valid: true, matchedPattern: 'diagonal_line' };
        }
      } else if (pattern === 'four_corners') {
        if (
          isCellValid(0, 0) &&
          isCellValid(0, 4) &&
          isCellValid(4, 0) &&
          isCellValid(4, 4)
        ) {
          return { valid: true, matchedPattern: 'four_corners' };
        }
      } else if (pattern === 'full_house') {
        let allValid = true;
        for (let r = 0; r < 5; r++) {
          for (let c = 0; c < 5; c++) {
            if (!isCellValid(r, c)) {
              allValid = false;
              break;
            }
          }
          if (!allValid) break;
        }
        if (allValid) {
          return { valid: true, matchedPattern: 'full_house' };
        }
      }
    }

    return {
      valid: false,
      matchedPattern: null,
      reason: 'No selected winning pattern is completed with marked, called numbers yet.',
    };
  }

  // 90-ball pattern evaluation
  const completedRows = [0, 1, 2].filter((r) => {
    const rowCols = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((c) => typeof grid[r]?.[c] === 'number');
    return rowCols.length === 5 && rowCols.every((c) => isCellValid(r, c));
  });

  for (const pattern of allowedPatterns as Pattern90[]) {
    if (pattern === 'one_line' && completedRows.length >= 1) {
      return { valid: true, matchedPattern: 'one_line' };
    }
    if (pattern === 'two_lines' && completedRows.length >= 2) {
      return { valid: true, matchedPattern: 'two_lines' };
    }
    if (pattern === 'full_house' && completedRows.length === 3) {
      return { valid: true, matchedPattern: 'full_house' };
    }
  }

  return {
    valid: false,
    matchedPattern: null,
    reason: 'No selected 90-ball winning pattern is completed with marked, called numbers yet.',
  };
}
