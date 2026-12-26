import { Container, Graphics, Rectangle, Text, Texture, type Renderer } from 'pixi.js';

export type Shape =
  | 'gem' | 'circle' | 'star' | 'hex' | 'triangle' | 'diamond' | 'heart'
  | 'text' | 'coin' | 'bar' | 'cherry' | 'blank';

export interface SymbolDef {
  id: string;
  shape: Shape;
  color: number;
  label?: string;
  labelSize?: number;
  count?: number; // for 'bar'
}

/**
 * Builds every symbol texture once at startup (procedural art, no image files needed).
 * In production you'd load a TexturePacker spritesheet with Assets.load() instead —
 * the rest of the engine only ever asks the bank for a Texture by id, so swapping is trivial.
 */
export class SymbolBank {
  private map = new Map<string, Texture>();
  readonly colors = new Map<string, number>();

  constructor(renderer: Renderer, defs: SymbolDef[], readonly size: number) {
    for (const d of defs) {
      this.map.set(d.id, drawSymbol(renderer, d, size));
      this.colors.set(d.id, d.color);
    }
  }

  get(id: string): Texture {
    const t = this.map.get(id);
    if (!t) throw new Error(`Unknown symbol: ${id}`);
    return t;
  }

  destroy() {
    this.map.forEach((t) => t.destroy(true));
    this.map.clear();
  }
}

function drawSymbol(renderer: Renderer, d: SymbolDef, S: number): Texture {
  const c = new Container();
  const g = new Graphics();
  c.addChild(g);
  const cx = S / 2;
  const cy = S / 2;
  const r = S * 0.3;
  const white = (alpha: number) => ({ color: 0xffffff, alpha });

  // tile
  g.roundRect(4, 4, S - 8, S - 8, S * 0.14).fill(0x141933).stroke({ width: 3, color: d.color, alpha: 0.55 });
  if (d.shape !== 'blank') g.roundRect(10, 10, S - 20, (S - 20) / 2, S * 0.1).fill(white(0.04));

  switch (d.shape) {
    case 'gem':
      g.poly([cx - r, cy - r * 0.35, cx - r * 0.55, cy - r * 0.9, cx + r * 0.55, cy - r * 0.9, cx + r, cy - r * 0.35, cx, cy + r]).fill(d.color);
      g.poly([cx - r * 0.55, cy - r * 0.9, cx + r * 0.55, cy - r * 0.9, cx + r * 0.3, cy - r * 0.35, cx - r * 0.3, cy - r * 0.35]).fill(white(0.35));
      g.poly([cx - r * 0.3, cy - r * 0.35, cx + r * 0.3, cy - r * 0.35, cx, cy + r]).fill(white(0.15));
      break;
    case 'circle':
      g.circle(cx, cy, r).fill(d.color);
      g.circle(cx - r * 0.35, cy - r * 0.35, r * 0.25).fill(white(0.5));
      break;
    case 'star':
      g.star(cx, cy, 5, r * 1.2, r * 0.52).fill(d.color).stroke({ width: 3, color: 0xffffff, alpha: 0.6 });
      break;
    case 'hex':
      g.regularPoly(cx, cy, r * 1.15, 6, 0).fill(d.color);
      g.regularPoly(cx, cy, r * 0.65, 6, 0).fill(white(0.22));
      break;
    case 'triangle':
      g.regularPoly(cx, cy + r * 0.15, r * 1.15, 3, 0).fill(d.color);
      g.regularPoly(cx, cy + r * 0.15, r * 0.5, 3, 0).fill(white(0.25));
      break;
    case 'diamond':
      g.regularPoly(cx, cy, r * 1.1, 4, 0).fill(d.color);
      g.regularPoly(cx, cy, r * 0.5, 4, 0).fill(white(0.3));
      break;
    case 'heart':
      g.circle(cx - r * 0.45, cy - r * 0.25, r * 0.55).fill(d.color);
      g.circle(cx + r * 0.45, cy - r * 0.25, r * 0.55).fill(d.color);
      g.poly([cx - r * 0.98, cy - r * 0.05, cx + r * 0.98, cy - r * 0.05, cx, cy + r * 0.95]).fill(d.color);
      break;
    case 'coin':
      g.circle(cx, cy, r * 1.3).fill(0x8a5a00);
      g.circle(cx, cy, r * 1.18).fill(d.color);
      g.circle(cx, cy, r * 0.95).stroke({ width: 3, color: 0xffffff, alpha: 0.55 });
      break;
    case 'bar': {
      const n = d.count ?? 1;
      const h = r * 0.52;
      const gap = r * 0.16;
      const total = n * h + (n - 1) * gap;
      for (let i = 0; i < n; i++) {
        const y = cy - total / 2 + i * (h + gap);
        g.roundRect(cx - r * 1.15, y, r * 2.3, h, 6).fill(d.color).stroke({ width: 2, color: 0xffffff, alpha: 0.6 });
      }
      break;
    }
    case 'cherry':
      g.moveTo(cx - r * 0.5, cy + r * 0.3).quadraticCurveTo(cx - r * 0.1, cy - r * 0.6, cx + r * 0.3, cy - r * 0.95)
        .stroke({ width: 5, color: 0x3fae49 });
      g.moveTo(cx + r * 0.5, cy + r * 0.3).quadraticCurveTo(cx + r * 0.4, cy - r * 0.3, cx + r * 0.3, cy - r * 0.95)
        .stroke({ width: 5, color: 0x3fae49 });
      g.circle(cx - r * 0.5, cy + r * 0.45, r * 0.48).fill(d.color);
      g.circle(cx + r * 0.5, cy + r * 0.45, r * 0.48).fill(d.color);
      g.circle(cx - r * 0.65, cy + r * 0.3, r * 0.12).fill(white(0.6));
      break;
    case 'text':
    case 'blank':
      break;
  }

  if (d.label) {
    const t = new Text({
      text: d.label,
      style: {
        fontFamily: 'Arial Black, Arial',
        fontWeight: '900',
        fontSize: d.labelSize ?? (d.shape === 'text' ? S * 0.55 : S * 0.22),
        fill: d.shape === 'text' ? d.color : 0xffffff,
        stroke: { color: 0x000000, width: Math.max(3, S * 0.04) },
        align: 'center',
      },
    });
    t.anchor.set(0.5);
    t.position.set(cx, cy);
    c.addChild(t);
  }

  const tex = renderer.generateTexture({ target: c, frame: new Rectangle(0, 0, S, S), resolution: 2, antialias: true });
  c.destroy({ children: true });
  return tex;
}
