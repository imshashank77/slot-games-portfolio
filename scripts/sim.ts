/**
 * RTP simulator — runs each math model N times (default 1,000,000) and reports:
 * RTP (return to player), hit frequency, feature frequency and max win.
 *   npm run sim            # 1M spins per game
 *   npm run sim -- 5000000 # custom count
 */
import { Rng } from '../src/core/Rng';
import { spinClassic } from '../src/games/classic/math';
import { spinCascade } from '../src/games/cascade/math';
import { spinHoldSpin } from '../src/games/holdspin/math';
import { spinWheel, wheelRtp } from '../src/games/wheel/math';

declare const process: { argv: string[] }; // avoids needing @types/node

const N = Number(process.argv[2] ?? 1_000_000);
const pct = (x: number) => `${(x * 100).toFixed(2)}%`;

function row(name: string, won: number, hits: number, extra: string, max: number) {
  console.log(`${name.padEnd(16)} RTP ${pct(won / N).padStart(7)}   hit ${pct(hits / N).padStart(7)}   max ${max.toFixed(0).padStart(5)}x   ${extra}`);
}

console.log(`Simulating ${N.toLocaleString()} paid spins per game (bet = 1)\n`);

{
  const rng = new Rng(1);
  let won = 0, hits = 0, trig = 0, max = 0, fsWon = 0;
  for (let i = 0; i < N; i++) {
    const r = spinClassic(rng, 1, false);
    let win = r.totalWin;
    let left = r.fsAwarded;
    if (left) trig++;
    while (left > 0) {
      left--;
      const f = spinClassic(rng, 1, true);
      win += f.totalWin;
      fsWon += f.totalWin;
      left += f.fsAwarded;
    }
    won += win;
    if (win > 0) hits++;
    max = Math.max(max, win);
  }
  row('Crystal Lines', won, hits, `free spins 1 in ${(N / trig).toFixed(0)} (${pct(fsWon / won)} of RTP)`, max);
}

{
  const rng = new Rng(2);
  let won = 0, hits = 0, max = 0, cascades = 0, longest = 0;
  for (let i = 0; i < N; i++) {
    const r = spinCascade(rng, 1);
    won += r.totalWin;
    if (r.totalWin > 0) hits++;
    cascades += r.steps.length;
    longest = Math.max(longest, r.steps.length);
    max = Math.max(max, r.totalWin);
  }
  row('Cosmic Clusters', won, hits, `avg cascades ${(cascades / N).toFixed(2)}, longest chain ${longest}`, max);
}

{
  const rng = new Rng(3);
  let won = 0, hits = 0, max = 0, trig = 0, grands = 0, featureWon = 0;
  for (let i = 0; i < N; i++) {
    const r = spinHoldSpin(rng, 1);
    won += r.totalWin;
    if (r.totalWin > 0) hits++;
    if (r.feature) { trig++; featureWon += r.feature.total; if (r.feature.grand) grands++; }
    max = Math.max(max, r.totalWin);
  }
  row('Coin Vault', won, hits, `hold&spin 1 in ${(N / trig).toFixed(0)} (${pct(featureWon / won)} of RTP), grands ${grands}`, max);
}

{
  const rng = new Rng(4);
  let won = 0, hits = 0, max = 0;
  for (let i = 0; i < N; i++) {
    const r = spinWheel(rng, 1);
    won += r.win;
    if (r.win > 0) hits++;
    max = Math.max(max, r.win);
  }
  row('Fortune Wheel', won, hits, `theoretical ${pct(wheelRtp())}`, max);
}
