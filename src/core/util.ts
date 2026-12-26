import gsap from 'gsap';

export const wallet = { balance: 1000 };

export const fmt = (n: number) => n.toFixed(2);

/** Promise-based delay driven by GSAP, so it is killed together with all tweens when a scene is disposed. */
export const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    gsap.delayedCall(ms / 1000, resolve);
  });

/**
 * QA cheat switch, e.g. ?cheat=feature. Servers re-roll the REAL math until the outcome
 * matches (rejection sampling), so forced results are still legal outcomes of the model.
 * A real game exposes this only in dev/QA builds.
 */
export const cheat = new URLSearchParams(location.search).get('cheat');

export function rollUntil<T>(roll: () => T, wanted: (r: T) => boolean, tries = 20000): T {
  let r = roll();
  for (let i = 0; i < tries && !wanted(r); i++) r = roll();
  return r;
}

/** Simulated network latency for the mock servers. */
export const latency = () => wait(120 + Math.random() * 160);

/**
 * "Slam stop": lets the player cut waits short by pressing SPIN again.
 * Every reel delay goes through slam.wait(), which resolves early once triggered.
 */
export class Slam {
  private hit = false;
  private waiters: (() => void)[] = [];

  get active() {
    return this.hit;
  }

  reset() {
    this.hit = false;
    this.waiters = [];
  }

  trigger() {
    this.hit = true;
    this.waiters.forEach((w) => w());
    this.waiters = [];
  }

  wait(ms: number): Promise<void> {
    if (this.hit) return Promise.resolve();
    return new Promise((resolve) => {
      const call = gsap.delayedCall(ms / 1000, () => done());
      const done = () => {
        call.kill();
        resolve();
      };
      this.waiters.push(done);
    });
  }
}
