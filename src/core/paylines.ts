/** Pure line-evaluation logic — no rendering, safe to run in the simulator or on a server. */

/** 20 classic paylines for a 5x3 grid. Each entry = row index per reel (0 = top). */
export const LINES_20: number[][] = [
  [1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [1, 0, 1, 2, 1],
  [1, 2, 1, 0, 1], [0, 1, 1, 1, 0], [2, 1, 1, 1, 2], [0, 1, 0, 1, 0], [2, 1, 2, 1, 2],
  [1, 1, 0, 1, 1], [1, 1, 2, 1, 1], [0, 0, 2, 0, 0], [2, 2, 0, 2, 2], [0, 2, 2, 2, 0],
];

export interface LineWin {
  line: number;
  sym: string;
  count: number;
  win: number;
  cells: [number, number][]; // [col, row]
}

/**
 * Left-to-right line evaluation with optional wild substitution.
 * @param grid  grid[col][row]
 * @param pays  pays[symbol][count] = multiplier of line bet
 */
export function evaluateLines(
  grid: string[][],
  lines: number[][],
  pays: Record<string, number[]>,
  lineBet: number,
  wild?: string,
): LineWin[] {
  const wins: LineWin[] = [];
  lines.forEach((line, li) => {
    const syms = line.map((row, col) => grid[col][row]);

    // Option A: a pure run of wilds pays as wild
    let w = 0;
    while (wild && w < syms.length && syms[w] === wild) w++;
    let best = { sym: wild ?? '', count: w, pay: wild && w > 0 ? pays[wild]?.[w] ?? 0 : 0 };

    // Option B: first non-wild symbol, wilds substitute
    const base = syms.find((s) => s !== wild);
    if (base && pays[base]) {
      let n = 0;
      while (n < syms.length && (syms[n] === base || syms[n] === wild)) n++;
      const p = pays[base][n] ?? 0;
      if (p > best.pay) best = { sym: base, count: n, pay: p };
    }

    if (best.pay > 0) {
      wins.push({
        line: li,
        sym: best.sym,
        count: best.count,
        win: best.pay * lineBet,
        cells: line.slice(0, best.count).map((row, col) => [col, row]),
      });
    }
  });
  return wins;
}
