/**
 * COSMIC CLUSTERS — math model (pure).
 * 7x7 grid, cluster pays (5+ orthogonally connected), tumbling/cascading wins,
 * multiplier +1 per cascade. The server pre-computes the whole cascade chain;
 * the client only replays it.
 */
import { Rng } from '../../core/Rng';

export const COLS = 7;
export const ROWS = 7;
export const MIN_CLUSTER = 5;
export const SYMS = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
export const WEIGHTS = [22, 20, 18, 15, 12, 8, 5];
/** pay for a 5-cluster, in multiples of total bet */
export const BASE = [0.5, 0.6, 0.8, 1, 1.5, 2.5, 5];
const SIZE_F: Record<number, number> = { 5: 1, 6: 1.5, 7: 2, 8: 3, 9: 4, 10: 5, 11: 7, 12: 10, 13: 14, 14: 18, 15: 25 };
const sizeFactor = (n: number) => (n >= 16 ? 40 : SIZE_F[n]);

export interface Cluster {
  sym: string;
  cells: [number, number][]; // [col, row]
  win: number;
}

export interface CascadeStep {
  clusters: Cluster[];
  multiplier: number;
  win: number;
  /** new symbols per column, top -> bottom, that drop in after removal */
  refill: string[][];
}

export interface CascadeResult {
  initial: string[][];
  steps: CascadeStep[];
  totalWin: number;
}

const draw = (rng: Rng) => rng.pick(SYMS, WEIGHTS);

export function findClusters(grid: string[][]): { sym: string; cells: [number, number][] }[] {
  const seen = grid.map((col) => col.map(() => false));
  const out: { sym: string; cells: [number, number][] }[] = [];
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (seen[c][r]) continue;
      const sym = grid[c][r];
      const cells: [number, number][] = [];
      const stack: [number, number][] = [[c, r]];
      seen[c][r] = true;
      while (stack.length) {
        const [x, y] = stack.pop()!;
        cells.push([x, y]);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS && !seen[nx][ny] && grid[nx][ny] === sym) {
            seen[nx][ny] = true;
            stack.push([nx, ny]);
          }
        }
      }
      if (cells.length >= MIN_CLUSTER) out.push({ sym, cells });
    }
  }
  return out;
}

export function spinCascade(rng: Rng, bet: number): CascadeResult {
  let grid = Array.from({ length: COLS }, () => Array.from({ length: ROWS }, () => draw(rng)));
  const initial = grid.map((c) => [...c]);
  const steps: CascadeStep[] = [];
  let totalWin = 0;

  for (let mult = 1; steps.length < 50; mult++) {
    const found = findClusters(grid);
    if (!found.length) break;
    const clusters = found.map((f) => ({ ...f, win: bet * BASE[SYMS.indexOf(f.sym)] * sizeFactor(f.cells.length) * mult }));
    const win = clusters.reduce((a, cl) => a + cl.win, 0);

    const removed = grid.map((col) => col.map(() => false));
    clusters.forEach((cl) => cl.cells.forEach(([c, r]) => (removed[c][r] = true)));
    const refill: string[][] = [];
    grid = grid.map((col, c) => {
      const keep = col.filter((_, r) => !removed[c][r]);
      const fresh = Array.from({ length: ROWS - keep.length }, () => draw(rng));
      refill.push(fresh);
      return [...fresh, ...keep];
    });

    steps.push({ clusters, multiplier: mult, win, refill });
    totalWin += win;
  }
  return { initial, steps, totalWin };
}
