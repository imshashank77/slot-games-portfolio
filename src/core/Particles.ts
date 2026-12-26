import { Container, Graphics, Sprite, Texture, Ticker, type DestroyOptions, type Renderer } from 'pixi.js';

interface Particle {
  s: Sprite;
  vx: number;
  vy: number;
  vr: number;
  g: number;
  life: number;
  max: number;
}

export interface BurstOptions {
  speed?: number;
  gravity?: number;
  life?: number; // frames
  tint?: number;
  scale?: number;
  angle?: number; // direction in radians
  spread?: number; // cone width in radians
}

/** Lightweight sprite particle system (coin showers, sparks). */
export class Particles extends Container {
  private list: Particle[] = [];

  constructor(private ticker: Ticker) {
    super();
    this.eventMode = 'none';
    ticker.add(this.update, this);
  }

  burst(x: number, y: number, count: number, texture: Texture, o: BurstOptions = {}) {
    const { speed = 6, gravity = 0.25, life = 60, tint = 0xffffff, scale = 1, angle = -Math.PI / 2, spread = Math.PI * 2 } = o;
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const v = speed * (0.4 + Math.random() * 0.8);
      const s = new Sprite(texture);
      s.anchor.set(0.5);
      s.position.set(x, y);
      s.tint = tint;
      s.scale.set(scale * (0.6 + Math.random() * 0.6));
      this.addChild(s);
      const l = life * (0.7 + Math.random() * 0.6);
      this.list.push({ s, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vr: (Math.random() - 0.5) * 0.3, g: gravity, life: l, max: l });
    }
  }

  private update(t: Ticker) {
    const dt = t.deltaTime;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.vy += p.g * dt;
      p.s.x += p.vx * dt;
      p.s.y += p.vy * dt;
      p.s.rotation += p.vr * dt;
      p.life -= dt;
      p.s.alpha = Math.min(1, p.life / (p.max * 0.3));
      if (p.life <= 0) {
        p.s.destroy();
        this.list.splice(i, 1);
      }
    }
  }

  override destroy(options?: DestroyOptions) {
    this.ticker.remove(this.update, this);
    this.list = [];
    super.destroy(options);
  }
}

let cache: { coin: Texture; spark: Texture } | null = null;

/** Shared FX textures, generated once. */
export function fxTextures(renderer: Renderer) {
  if (cache) return cache;
  const coin = renderer.generateTexture({
    target: new Graphics().circle(16, 16, 15).fill(0xb07800).circle(16, 16, 13).fill(0xffc93c).circle(16, 16, 9).stroke({ width: 2, color: 0xfff3b0 }),
    resolution: 2,
  });
  const spark = renderer.generateTexture({ target: new Graphics().star(12, 12, 4, 12, 3).fill(0xffffff), resolution: 2 });
  cache = { coin, spark };
  return cache;
}
