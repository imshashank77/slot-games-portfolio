import { BlurFilter, Container, Graphics, Sprite } from 'pixi.js';
import gsap from 'gsap';
import type { SymbolBank } from './symbols';

const MAX_SPEED = 0.55; // cells per frame at 60fps
const ACCEL = 0.05;

/**
 * One spinning reel.
 *
 * It owns rows+1 sprites (one hidden buffer above). A single number, `pos`,
 * scrolls the strip; each sprite's slot is (pos + i) mod n. When a sprite wraps
 * from the bottom back to the top it gets a new texture — random while spinning,
 * the server's final symbol during the last lap. So the reel always lands
 * exactly on the result, with a natural deceleration and bounce.
 */
export class Reel extends Container {
  readonly strip = new Container();
  private sprites: Sprite[] = [];
  private pos = 0;
  private prevPos = 0;
  private speed = 0;
  private mode: 'idle' | 'spin' | 'stopping' = 'idle';
  private target = 0;
  private final: string[] | null = null;
  private startCall?: gsap.core.Tween;
  private blur = new BlurFilter({ strength: 0, quality: 2 });

  constructor(
    private bank: SymbolBank,
    readonly rows: number,
    readonly size: number,
    private randomId: () => string,
  ) {
    super();
    const mask = new Graphics().rect(0, 0, size, rows * size).fill(0xffffff);
    this.addChild(this.strip, mask);
    this.strip.mask = mask;
    this.blur.strengthX = 0;

    for (let i = 0; i < rows + 1; i++) {
      const s = new Sprite(bank.get(randomId()));
      s.anchor.set(0.5);
      s.x = size / 2;
      this.sprites.push(s);
      this.strip.addChild(s);
    }
    this.layout();
  }

  get isIdle() {
    return this.mode === 'idle';
  }

  start(delay = 0) {
    this.final = null;
    this.startCall?.kill();
    this.startCall = gsap.delayedCall(delay, () => {
      this.mode = 'spin';
      this.speed = 0;
      this.strip.filters = [this.blur];
      // small "wind-up" tug before it starts rolling
      gsap.fromTo(this.strip, { y: 0 }, { y: -this.size * 0.12, duration: 0.09, yoyo: true, repeat: 1, ease: 'sine.out' });
    });
  }

  update(dt: number) {
    if (this.mode !== 'spin') return;
    this.speed = Math.min(MAX_SPEED, this.speed + ACCEL * dt);
    this.pos += this.speed * dt;
    this.blur.strengthY = this.speed * 16;
    this.layout();
  }

  /** Decelerate onto the given symbols (top to bottom). Resolves after the landing bounce. */
  stop(ids: string[]): Promise<void> {
    this.startCall?.kill();
    if (this.mode !== 'spin') {
      this.setSymbols(ids);
      return Promise.resolve();
    }
    this.mode = 'stopping';
    this.final = ids;
    const n = this.sprites.length;
    this.target = Math.ceil(this.pos) + n; // at least one full lap so every final symbol is fed in
    const dist = this.target - this.pos;
    const v = Math.max(this.speed, 0.2) * 60; // cells/sec
    const duration = (2 * dist) / v; // power2.out starts at 2x average speed -> no visible speed jump

    return new Promise((resolve) => {
      const proxy = { p: this.pos };
      gsap.to(proxy, {
        p: this.target,
        duration,
        ease: 'power2.out',
        onUpdate: () => {
          this.pos = proxy.p;
          this.blur.strengthY *= 0.85;
          this.layout();
        },
        onComplete: () => {
          this.pos = this.prevPos = this.target % n;
          this.setSymbols(ids);
          this.strip.filters = [];
          this.mode = 'idle';
          this.speed = 0;
          gsap.fromTo(this.strip, { y: 0 }, {
            y: this.size * 0.1, duration: 0.07, yoyo: true, repeat: 1, ease: 'sine.out',
            onComplete: () => { this.strip.y = 0; resolve(); },
          });
        },
      });
    });
  }

  /** Instantly show symbols (top to bottom). */
  setSymbols(ids: string[]) {
    const n = this.sprites.length;
    const p = Math.round(this.pos);
    this.sprites.forEach((s, i) => {
      const row = (((p + i) % n) + n) % n - 1;
      s.texture = this.bank.get(row >= 0 ? ids[row] : this.randomId());
    });
    this.layout();
  }

  getSprite(row: number): Sprite | undefined {
    const n = this.sprites.length;
    const p = Math.round(this.pos);
    return this.sprites.find((_, i) => (((p + i) % n) + n) % n - 1 === row);
  }

  private layout() {
    const n = this.sprites.length;
    for (let i = 0; i < n; i++) {
      const slot = (((this.pos + i) % n) + n) % n;
      const prevSlot = (((this.prevPos + i) % n) + n) % n;
      if (this.pos > this.prevPos && slot < prevSlot) this.onWrap(i);
      this.sprites[i].y = (slot - 1) * this.size + this.size / 2;
    }
    this.prevPos = this.pos;
  }

  private onWrap(i: number) {
    const n = this.sprites.length;
    let id = this.randomId();
    if (this.final && this.target - this.pos < n) {
      const row = (this.target + i) % n - 1;
      if (row >= 0) id = this.final[row];
    }
    this.sprites[i].texture = this.bank.get(id);
  }
}
