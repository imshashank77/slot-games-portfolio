/**
 * FORTUNE WHEEL — math model (pure).
 * Segments look equal on screen but have different WEIGHTS — exactly how real bonus wheels work.
 * RTP = Σ(weight × mult) / Σweight  (computed exactly by `npm run sim`).
 */
import { Rng } from '../../core/Rng';

export const SEGMENTS = [
  { mult: 0, w: 5.5 }, { mult: 1.5, w: 8 }, { mult: 0, w: 5.5 }, { mult: 2, w: 5 },
  { mult: 0, w: 5.5 }, { mult: 1, w: 8 }, { mult: 0, w: 5.5 }, { mult: 5, w: 2 },
  { mult: 0, w: 5.5 }, { mult: 1.5, w: 8 }, { mult: 0, w: 5.5 }, { mult: 20, w: 0.5 },
];

export function spinWheel(rng: Rng, bet: number) {
  const index = rng.pick(SEGMENTS.map((_, i) => i), SEGMENTS.map((s) => s.w));
  return { index, mult: SEGMENTS[index].mult, win: SEGMENTS[index].mult * bet };
}

export const wheelRtp = () =>
  SEGMENTS.reduce((a, s) => a + s.w * s.mult, 0) / SEGMENTS.reduce((a, s) => a + s.w, 0);
