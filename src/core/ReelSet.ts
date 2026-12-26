import { Container, Graphics, Sprite } from 'pixi.js';
import gsap from 'gsap';
import { Reel } from './Reel';
import type { SymbolBank } from './symbols';
import { Slam } from './util';

export interface StopOptions {
  turbo?: boolean;
  /** first reel index that gets an anticipation (tease) delay, or -1 */
  anticipateFrom?: number;
}

/** A row of reels: staggered start, staggered stop, slam-stop and anticipation. */
export class ReelSet extends Container {
  readonly reels: Reel[] = [];
  readonly slam = new Slam();
  private glow = new Graphics();

  constructor(bank: SymbolBank, readonly cols: number, readonly rows: number, readonly size: number, readonly gap: number,
    randomId: (col: number) => string) {
    super();
    for (let c = 0; c < cols; c++) {
      const reel = new Reel(bank, rows, size, () => randomId(c));
      reel.x = c * (size + gap);
      this.reels.push(reel);
      this.addChild(reel);
    }
    this.addChild(this.glow);
  }

  update(dt: number) {
    this.reels.forEach((r) => r.update(dt));
  }

  setGrid(grid: string[][]) {
    this.reels.forEach((r, c) => r.setSymbols(grid[c]));
  }

  start(turbo = false) {
    this.slam.reset();
    this.reels.forEach((r, i) => r.start(i * (turbo ? 0.02 : 0.08)));
  }

  /** Wait the minimum spin time (skippable with slam). */
  minSpin(ms: number) {
    return this.slam.wait(ms);
  }

  async stop(grid: string[][], opts: StopOptions = {}) {
    const { turbo = false, anticipateFrom = -1 } = opts;
    const landed: Promise<void>[] = [];
    for (let c = 0; c < this.cols; c++) {
      if (c > 0) await this.slam.wait(turbo ? 60 : 170);
      if (anticipateFrom >= 0 && c >= anticipateFrom && !this.slam.active) {
        this.showGlow(c);
        await this.slam.wait(1100);
      }
      landed.push(this.reels[c].stop(grid[c]));
    }
    this.hideGlow();
    await Promise.all(landed);
  }

  getSprite(col: number, row: number): Sprite | undefined {
    return this.reels[col]?.getSprite(row);
  }

  cellCenter(col: number, row: number) {
    return { x: col * (this.size + this.gap) + this.size / 2, y: row * this.size + this.size / 2 };
  }

  private showGlow(c: number) {
    gsap.killTweensOf(this.glow);
    this.glow.clear()
      .roundRect(c * (this.size + this.gap) - 5, -5, this.size + 10, this.rows * this.size + 10, 16)
      .stroke({ width: 6, color: 0xff6bd6 });
    gsap.fromTo(this.glow, { alpha: 0.3 }, { alpha: 1, duration: 0.2, yoyo: true, repeat: -1 });
  }

  private hideGlow() {
    gsap.killTweensOf(this.glow);
    this.glow.clear();
  }
}
