/**
 * COIN VAULT — math model (pure).
 * 5x3 grid of independent cells, 20 lines in the base game.
 * 6+ coins trigger HOLD & SPIN: coins lock, 3 respins, any new coin resets respins to 3.
 * Fill all 15 cells = GRAND jackpot.
 */
import { Rng } from '../../core/Rng';
import { LINES_20, evaluateLines, type LineWin } from '../../core/paylines';

export const REG = ['SEVEN', 'BAR3', 'BAR2', 'BAR1', 'CHERRY'];
export const REG_W = [3, 5, 7, 9, 12];
export const COIN_IDS = ['coin_1', 'coin_2', 'coin_3', 'coin_5', 'coin_10', 'coin_25', 'coin_MINI', 'coin_MINOR', 'coin_MAJOR'];
export const COIN_W = [30, 25, 15, 12, 8, 3, 4, 1.5, 0.3];
export const COIN_CHANCE_BASE = 0.1;
export const COIN_CHANCE_RESPIN = 0.075;
export const TRIGGER = 6;
export const JACKPOTS = { MINI: 10, MINOR: 25, MAJOR: 100, GRAND: 1000 } as const;
export type JackpotName = keyof typeof JACKPOTS;

export const PAYS: Record<string, number[]> = {
  CHERRY: [0, 0, 0, 8, 16, 40],
  BAR1: [0, 0, 0, 12, 30, 100],
  BAR2: [0, 0, 0, 20, 50, 150],
  BAR3: [0, 0, 0, 30, 80, 250],
  SEVEN: [0, 0, 0, 60, 200, 600],
};

export const isCoin = (id: string) => id.startsWith('coin_');
export const jackpotOf = (id: string) => (id.slice(5) in JACKPOTS ? (id.slice(5) as JackpotName) : null);
export function coinValue(id: string, bet: number) {
  const jp = jackpotOf(id);
  return (jp ? JACKPOTS[jp] : Number(id.slice(5))) * bet;
}

export interface CoinCell { col: number; row: number; id: string }
export interface HSRound { landed: CoinCell[]; respinsLeft: number }
export interface HSFeature { start: CoinCell[]; rounds: HSRound[]; coinWin: number; grand: boolean; total: number }
export interface HSResult { grid: string[][]; lineWins: LineWin[]; lineWin: number; feature: HSFeature | null; totalWin: number }

const cell = (rng: Rng) => (rng.next() < COIN_CHANCE_BASE ? rng.pick(COIN_IDS, COIN_W) : rng.pick(REG, REG_W));

export function spinHoldSpin(rng: Rng, bet: number): HSResult {
  const grid = Array.from({ length: 5 }, () => Array.from({ length: 3 }, () => cell(rng)));
  const lineWins = evaluateLines(grid, LINES_20, PAYS, bet / 20);
  const lineWin = lineWins.reduce((a, w) => a + w.win, 0);

  const coins: CoinCell[] = [];
  grid.forEach((col, c) => col.forEach((id, r) => isCoin(id) && coins.push({ col: c, row: r, id })));

  let feature: HSFeature | null = null;
  if (coins.length >= TRIGGER) {
    const locked = new Map<number, string>(coins.map((k) => [k.col * 3 + k.row, k.id]));
    const rounds: HSRound[] = [];
    let respins = 3;
    while (respins > 0 && locked.size < 15) {
      const landed: CoinCell[] = [];
      for (let i = 0; i < 15; i++) {
        if (!locked.has(i) && rng.next() < COIN_CHANCE_RESPIN) {
          const id = rng.pick(COIN_IDS, COIN_W);
          locked.set(i, id);
          landed.push({ col: Math.floor(i / 3), row: i % 3, id });
        }
      }
      respins = landed.length ? 3 : respins - 1;
      rounds.push({ landed, respinsLeft: respins });
    }
    const grand = locked.size === 15;
    let coinWin = 0;
    locked.forEach((id) => (coinWin += coinValue(id, bet)));
    feature = { start: coins, rounds, coinWin, grand, total: coinWin + (grand ? JACKPOTS.GRAND * bet : 0) };
  }

  return { grid, lineWins, lineWin, feature, totalWin: lineWin + (feature?.total ?? 0) };
}
