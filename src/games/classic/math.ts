/**
 * CRYSTAL LINES — math model (pure, no rendering).
 * 5x3, 20 fixed lines, reel strips, wild substitution, scatter pays + free spins (x3).
 */
import { Rng } from '../../core/Rng';
import { LINES_20, evaluateLines, type LineWin } from '../../core/paylines';

export const WILD = 'WILD';
export const SCATTER = 'SCATTER';

/** pays[symbol][count] in multiples of LINE bet */
export const PAYS: Record<string, number[]> = {
  J: [0, 0, 0, 12, 30, 100],
  Q: [0, 0, 0, 12, 40, 120],
  K: [0, 0, 0, 23, 50, 160],
  A: [0, 0, 0, 23, 60, 200],
  EMERALD: [0, 0, 0, 35, 100, 300],
  SAPPHIRE: [0, 0, 0, 46, 150, 400],
  AMETHYST: [0, 0, 0, 58, 200, 600],
  RUBY: [0, 0, 0, 92, 300, 1000],
  WILD: [0, 0, 0, 200, 1000, 5000],
};
/** scatter pays in multiples of TOTAL bet, by count */
export const SCATTER_PAYS = [0, 0, 0, 4, 20, 100];
export const FS_AWARD: Record<number, number> = { 3: 10, 4: 12, 5: 15 };
export const FS_MULTIPLIER = 3;

/** Symbol weights per reel → used to build reel strips. No wild on reel 1. */
const BASE_WEIGHTS: Record<string, number> = {
  J: 13, Q: 13, K: 11, A: 11, EMERALD: 7, SAPPHIRE: 6, AMETHYST: 5, RUBY: 4, WILD: 2, SCATTER: 2,
};
const REEL_WEIGHTS = [0, 1, 2, 3, 4].map((i) => ({ ...BASE_WEIGHTS, WILD: i === 0 ? 0 : BASE_WEIGHTS.WILD }));

function buildStrip(weights: Record<string, number>, seed: number): string[] {
  const strip: string[] = [];
  for (const [sym, w] of Object.entries(weights)) for (let i = 0; i < w; i++) strip.push(sym);
  const rng = new Rng(seed);
  for (let i = strip.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [strip[i], strip[j]] = [strip[j], strip[i]];
  }
  return strip;
}

export const STRIPS: string[][] = REEL_WEIGHTS.map((w, i) => buildStrip(w, 1000 + i));

export interface ClassicResult {
  grid: string[][];
  lineWins: LineWin[];
  scatter: { count: number; cells: [number, number][]; win: number };
  fsAwarded: number;
  totalWin: number;
}

export function spinClassic(rng: Rng, bet: number, free: boolean): ClassicResult {
  const grid = STRIPS.map((strip) => {
    const stop = rng.int(strip.length);
    return [0, 1, 2].map((r) => strip[(stop + r) % strip.length]);
  });
  const mult = free ? FS_MULTIPLIER : 1;

  const lineWins = evaluateLines(grid, LINES_20, PAYS, bet / 20, WILD).map((w) => ({ ...w, win: w.win * mult }));

  const cells: [number, number][] = [];
  grid.forEach((col, c) => col.forEach((s, r) => s === SCATTER && cells.push([c, r])));
  const count = Math.min(cells.length, 5);
  const scatterWin = SCATTER_PAYS[count] * bet * mult;
  const fsAwarded = FS_AWARD[count] ?? 0;

  const totalWin = lineWins.reduce((a, w) => a + w.win, 0) + scatterWin;
  return { grid, lineWins, scatter: { count, cells, win: scatterWin }, fsAwarded, totalWin };
}
