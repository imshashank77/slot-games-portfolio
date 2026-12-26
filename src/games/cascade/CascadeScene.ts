import { Application, Container, Graphics, Sprite, Text } from 'pixi.js';
import gsap from 'gsap';
import { Scene } from '../../core/Scene';
import { SymbolBank, type SymbolDef } from '../../core/symbols';
import { Hud } from '../../core/Hud';
import { Rng } from '../../core/Rng';
import { cheat, fmt, latency, rollUntil, wait, wallet } from '../../core/util';
import { isBigWin, playBigWin } from '../../core/Celebrations';
import { fxTextures } from '../../core/Particles';
import { COLS, ROWS, SYMS, spinCascade, type CascadeResult, type CascadeStep, type Cluster } from './math';

const CELL = 72;

const SYMBOLS: SymbolDef[] = [
  { id: 'c0', shape: 'circle', color: 0xff5a5a },
  { id: 'c1', shape: 'triangle', color: 0x4cd964 },
  { id: 'c2', shape: 'diamond', color: 0x4da3ff },
  { id: 'c3', shape: 'hex', color: 0xb36bff },
  { id: 'c4', shape: 'heart', color: 0xff6bd6 },
  { id: 'c5', shape: 'star', color: 0xffcc33 },
  { id: 'c6', shape: 'gem', color: 0x3ee6d0 },
];

class CascadeServer {
  private rng = new Rng();
  async spin(bet: number): Promise<CascadeResult & { balance: number }> {
    await latency();
    if (wallet.balance < bet) throw new Error('INSUFFICIENT_FUNDS');
    wallet.balance -= bet;
    const roll = () => spinCascade(this.rng, bet);
    const r = cheat === 'feature' ? rollUntil(roll, (x) => x.steps.length >= 4) : roll();
    wallet.balance += r.totalWin;
    return { ...r, balance: wallet.balance };
  }
}

export default class CascadeScene extends Scene {
  private bank: SymbolBank;
  private hud: Hud;
  private server = new CascadeServer();
  private board = new Container(); // masked grid area
  private sprites: (Sprite | null)[][] = [];
  private multText: Text;
  private tumbleText: Text;
  private busy = false;

  constructor(app: Application) {
    super(app, 'Cosmic Clusters', 0x140c30);
    this.bank = new SymbolBank(app.renderer, SYMBOLS, CELL);

    const w = COLS * CELL;
    const h = ROWS * CELL;
    this.board.position.set((1280 - w) / 2, 72);
    const frame = new Graphics()
      .roundRect(this.board.x - 14, this.board.y - 14, w + 28, h + 28, 22)
      .fill(0x0a0720)
      .stroke({ width: 4, color: 0xb36bff, alpha: 0.7 });
    const mask = new Graphics().rect(0, 0, w, h).fill(0xffffff);
    this.board.addChild(mask);
    this.board.mask = mask;
    this.game.addChild(frame, this.board);

    const panel = (x: number, title: string, color: number) => {
      const g = new Graphics().roundRect(x - 110, 230, 220, 160, 20).fill({ color: 0x000000, alpha: 0.35 }).stroke({ width: 2, color, alpha: 0.5 });
      const t = new Text({ text: title, style: { fontFamily: 'Arial', fontSize: 15, fontWeight: 'bold', fill: 0x8a90ad, letterSpacing: 2 } });
      t.anchor.set(0.5);
      t.position.set(x, 262);
      const v = new Text({ text: '', style: { fontFamily: 'Arial Black, Arial', fontWeight: '900', fontSize: 52, fill: color } });
      v.anchor.set(0.5);
      v.position.set(x, 325);
      this.game.addChild(g, t, v);
      return v;
    };
    this.multText = panel(160, 'MULTIPLIER', 0xff6bd6);
    this.tumbleText = panel(1120, 'TUMBLE WIN', 0xffcc33);
    this.multText.text = '×1';
    this.tumbleText.text = '0.00';

    this.hud = new Hud({
      bets: [0.2, 0.5, 1, 2, 5, 10],
      defaultBetIndex: 2,
      onSpin: () => this.spin(),
      onAutoStart: () => this.spin(),
    });
    this.ui.addChild(this.hud);

    const rnd = () => SYMS[Math.floor(Math.random() * SYMS.length)];
    for (let c = 0; c < COLS; c++) {
      this.sprites.push([]);
      for (let r = 0; r < ROWS; r++) this.sprites[c].push(this.makeSprite(rnd(), c, this.y0(r)));
    }
  }

  start() {
    this.hud.setBalance(wallet.balance);
    this.hud.message.text = 'Clusters of 5+ pay · winners explode and tumble · multiplier grows each cascade';
  }

  private y0 = (r: number) => r * CELL + CELL / 2;
  private x0 = (c: number) => c * CELL + CELL / 2;

  private makeSprite(sym: string, c: number, y: number) {
    const s = new Sprite(this.bank.get(sym));
    s.anchor.set(0.5);
    s.position.set(this.x0(c), y);
    this.board.addChild(s);
    return s;
  }

  private async spin() {
    if (this.busy) return;
    const bet = this.hud.bet;
    if (wallet.balance < bet) {
      this.hud.message.text = 'Not enough balance — reset it in the lobby';
      this.hud.stopAuto();
      return;
    }
    this.busy = true;
    this.hud.setSpinning(true, false);
    this.hud.setWin(0);
    this.hud.setBalance(wallet.balance - bet);
    this.hud.message.text = '';
    this.setMultiplier(1);
    this.tumbleText.text = '0.00';

    const resP = this.server.spin(bet);
    await this.dropOut();
    const res = await resP;
    await this.dropIn(res.initial);

    let total = 0;
    for (const step of res.steps) {
      this.setMultiplier(step.multiplier);
      await this.showClusters(step.clusters);
      total += step.win;
      this.tumbleText.text = fmt(total);
      this.hud.countWin(total, 0.4);
      await this.explode(step.clusters);
      await this.gravity(step);
    }

    if (total > 0) {
      this.hud.message.text = `${res.steps.length} cascade${res.steps.length > 1 ? 's' : ''} · WIN ${fmt(total)}`;
      if (isBigWin(total, bet)) await playBigWin(this, total, bet);
      this.hud.setWin(total);
    } else this.hud.message.text = 'No clusters — try again';

    this.hud.setBalance(res.balance);
    this.hud.setSpinning(false);
    this.busy = false;
    if (this.hud.consumeAuto()) {
      await wait(this.hud.turbo ? 250 : 600);
      this.spin();
    }
  }

  private speed() {
    return this.hud.turbo ? 0.5 : 1;
  }

  private async dropOut() {
    const k = this.speed();
    const tweens = this.sprites.flatMap((col, c) =>
      col.map((s, r) => s && gsap.to(s, { y: s.y + (ROWS + 1) * CELL, duration: 0.32 * k, delay: (c * 0.035 + (ROWS - 1 - r) * 0.015) * k, ease: 'power2.in' })),
    ).filter(Boolean);
    await Promise.all(tweens);
    this.sprites.flat().forEach((s) => s?.destroy());
  }

  private async dropIn(grid: string[][]) {
    const k = this.speed();
    const tweens: gsap.core.Tween[] = [];
    this.sprites = grid.map((col, c) =>
      col.map((sym, r) => {
        const s = this.makeSprite(sym, c, this.y0(r) - (ROWS + 1) * CELL);
        tweens.push(gsap.to(s, { y: this.y0(r), duration: 0.5 * k, delay: (c * 0.05 + (ROWS - 1 - r) * 0.03) * k, ease: 'bounce.out' }));
        return s;
      }));
    await Promise.all(tweens);
  }

  private async showClusters(clusters: Cluster[]) {
    const k = this.speed();
    for (const cl of clusters) {
      cl.cells.forEach(([c, r]) => {
        const s = this.sprites[c][r]!;
        gsap.to(s.scale, { x: 1.18, y: 1.18, duration: 0.14 * k, yoyo: true, repeat: 3 });
      });
      // floating win label at the cluster's centre
      const cx = cl.cells.reduce((a, [c]) => a + this.x0(c), 0) / cl.cells.length;
      const cy = cl.cells.reduce((a, [, r]) => a + this.y0(r), 0) / cl.cells.length;
      const t = new Text({ text: `+${fmt(cl.win)}`, style: { fontFamily: 'Arial Black, Arial', fontWeight: '900', fontSize: 30, fill: 0xffffff, stroke: { color: 0x000000, width: 6 } } });
      t.anchor.set(0.5);
      t.position.set(this.board.x + cx, this.board.y + cy);
      this.overlay.addChild(t);
      gsap.to(t, { y: t.y - 60, alpha: 0, duration: 1.3 * k, delay: 0.4 * k, ease: 'power1.in', onComplete: () => t.destroy() });
    }
    await wait(650 * k);
  }

  private async explode(clusters: Cluster[]) {
    const k = this.speed();
    const spark = fxTextures(this.app.renderer).spark;
    const tweens: gsap.core.Tween[] = [];
    for (const cl of clusters) {
      const tint = this.bank.colors.get(cl.sym) ?? 0xffffff;
      for (const [c, r] of cl.cells) {
        const s = this.sprites[c][r];
        if (!s) continue;
        this.sprites[c][r] = null;
        this.fx.burst(this.board.x + s.x, this.board.y + s.y, 6, spark, { speed: 7, gravity: 0.2, tint, life: 40, scale: 0.8 });
        tweens.push(gsap.to(s.scale, { x: 0, y: 0, duration: 0.2 * k, ease: 'back.in(2)', onComplete: () => s.destroy() }));
      }
    }
    await Promise.all(tweens);
  }

  /** Survivors fall down, new symbols drop in from above. */
  private async gravity(step: CascadeStep) {
    const k = this.speed();
    const tweens: gsap.core.Tween[] = [];
    this.sprites = this.sprites.map((col, c) => {
      const keep = col.filter((s): s is Sprite => s !== null);
      const fresh = step.refill[c].map((sym, j) => this.makeSprite(sym, c, this.y0(j - step.refill[c].length) - CELL * 0.5));
      const next = [...fresh, ...keep];
      next.forEach((s, r) => {
        if (s.y !== this.y0(r)) tweens.push(gsap.to(s, { y: this.y0(r), duration: 0.42 * k, delay: c * 0.02 * k, ease: 'bounce.out' }));
      });
      return next;
    });
    await Promise.all(tweens);
  }

  private setMultiplier(m: number) {
    this.multText.text = `×${m}`;
    if (m > 1) {
      this.multText.scale.set(1.6);
      gsap.to(this.multText.scale, { x: 1, y: 1, duration: 0.4, ease: 'back.out(3)' });
    }
  }

  override dispose() {
    super.dispose();
    this.bank.destroy();
  }
}
