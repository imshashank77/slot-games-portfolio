import { Application, Container, Graphics, Text } from 'pixi.js';
import gsap from 'gsap';
import { Scene } from '../../core/Scene';
import { Hud } from '../../core/Hud';
import { Rng } from '../../core/Rng';
import { cheat, fmt, latency, rollUntil, wait, wallet } from '../../core/util';
import { isBigWin, playBigWin } from '../../core/Celebrations';
import { fxTextures } from '../../core/Particles';
import { SEGMENTS, spinWheel } from './math';

const R = 240;
const N = SEGMENTS.length;
const SEG = (Math.PI * 2) / N;
const TAU = Math.PI * 2;
const CX = 640;
const CY = 340;
const PRIZE_COLORS: Record<number, number> = { 1: 0x2f80ed, 1.5: 0x27ae60, 2: 0x9b51e0, 5: 0xf2994a, 20: 0xeb5757 };

class WheelServer {
  private rng = new Rng();
  async spin(bet: number) {
    await latency();
    if (wallet.balance < bet) throw new Error('INSUFFICIENT_FUNDS');
    wallet.balance -= bet;
    const roll = () => spinWheel(this.rng, bet);
    const r = cheat === 'feature' ? rollUntil(roll, (x) => x.mult >= 20) : roll();
    wallet.balance += r.win;
    return { ...r, balance: wallet.balance };
  }
}

export default class WheelScene extends Scene {
  private hud: Hud;
  private server = new WheelServer();
  private wheel = new Container();
  private pointer = new Graphics();
  private highlight = new Graphics();
  private bulbs: Graphics[] = [];
  private lastIdx = -1;
  private busy = false;
  private elapsed = 0;

  constructor(app: Application) {
    super(app, 'Fortune Wheel', 0x0c1a1c);

    // segments
    const g = new Graphics();
    this.wheel.addChild(g);
    SEGMENTS.forEach((seg, i) => {
      const a0 = i * SEG;
      const color = seg.mult === 0 ? (i % 4 === 0 ? 0x1d2240 : 0x262c52) : PRIZE_COLORS[seg.mult];
      g.moveTo(0, 0).arc(0, 0, R, a0, a0 + SEG).lineTo(0, 0).fill(color).stroke({ width: 3, color: 0x000000, alpha: 0.35 });
      const mid = a0 + SEG / 2;
      const t = new Text({
        text: seg.mult === 0 ? 'MISS' : `×${seg.mult}`,
        style: { fontFamily: 'Arial Black, Arial', fontWeight: '900', fontSize: seg.mult === 0 ? 20 : 30, fill: seg.mult === 0 ? 0x6b7299 : 0xffffff, stroke: { color: 0x000000, width: 4 } },
      });
      t.anchor.set(0.5);
      t.position.set(Math.cos(mid) * R * 0.7, Math.sin(mid) * R * 0.7);
      t.rotation = mid + Math.PI / 2;
      this.wheel.addChild(t);
    });
    this.wheel.addChild(this.highlight);
    this.wheel.position.set(CX, CY);

    // rim, bulbs, hub
    const rim = new Graphics().circle(CX, CY, R + 10).stroke({ width: 18, color: 0xc98a00 }).circle(CX, CY, R + 19).stroke({ width: 3, color: 0xfff0a8 });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      const b = new Graphics().circle(0, 0, 5).fill(0xffffff);
      b.position.set(CX + Math.cos(a) * (R + 10), CY + Math.sin(a) * (R + 10));
      this.bulbs.push(b);
    }
    const hub = new Graphics().circle(CX, CY, 46).fill(0x111111).stroke({ width: 6, color: 0xc98a00 }).star(CX, CY, 5, 28, 12).fill(0xffcc33);

    // pointer (pivot at its top so it "flaps" when pegs pass)
    this.pointer.poly([-24, -30, 24, -30, 0, 22]).fill(0xeb5757).stroke({ width: 3, color: 0xffffff });
    this.pointer.pivot.set(0, -30);
    this.pointer.position.set(CX, CY - R - 34);

    // side info: odds table (visible weights make a nice talking point in interviews)
    const total = SEGMENTS.reduce((a, s) => a + s.w, 0);
    const odds = [...new Set(SEGMENTS.map((s) => s.mult))].sort((a, b) => b - a)
      .map((m) => {
        const w = SEGMENTS.filter((s) => s.mult === m).reduce((a, s) => a + s.w, 0);
        return `${m === 0 ? 'MISS ' : `×${m}`.padEnd(5)}  ${((w / total) * 100).toFixed(1).padStart(5)}%`;
      }).join('\n');
    const oddsText = new Text({ text: `PRIZE ODDS\n\n${odds}`, style: { fontFamily: 'Consolas, monospace', fontSize: 18, fill: 0xbfc5e6, lineHeight: 26 } });
    oddsText.position.set(70, 190);

    this.game.addChild(rim, this.wheel, ...this.bulbs, hub, this.pointer, oddsText);

    this.hud = new Hud({ bets: [0.5, 1, 2, 5, 10, 25], defaultBetIndex: 1, onSpin: () => this.spin(), onAutoStart: () => this.spin() });
    this.ui.addChild(this.hud);
    this.onTick((t) => this.tick(t.deltaMS));
  }

  start() {
    this.hud.setBalance(wallet.balance);
    this.hud.message.text = 'Weighted prize wheel — segments look equal, odds are not';
  }

  /** Pointer flaps whenever a segment boundary passes it; bulbs chase. */
  private tick(ms: number) {
    this.elapsed += ms;
    const local = (((-Math.PI / 2 - this.wheel.rotation) % TAU) + TAU) % TAU;
    const idx = Math.floor(local / SEG);
    if (idx !== this.lastIdx) {
      if (this.lastIdx !== -1) gsap.fromTo(this.pointer, { rotation: 0.45 }, { rotation: 0, duration: 0.35, ease: 'elastic.out(1, 0.4)' });
      this.lastIdx = idx;
    }
    const speed = this.busy ? 60 : 300;
    const phase = Math.floor(this.elapsed / speed);
    this.bulbs.forEach((b, i) => (b.tint = (i + phase) % 3 === 0 ? 0xffe066 : 0x5a4a20));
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
    this.highlight.clear();
    this.hud.setSpinning(true, false);
    this.hud.setWin(0);
    this.hud.setBalance(wallet.balance - bet);
    this.hud.message.text = '';
    const turbo = this.hud.turbo;

    const res = await this.server.spin(bet);

    // rotation that puts the chosen segment (with a random offset inside it) under the pointer
    const jitter = (Math.random() - 0.5) * SEG * 0.7;
    const desired = -Math.PI / 2 - (res.index + 0.5) * SEG - jitter;
    const cur = this.wheel.rotation;
    const delta = (((desired - cur) % TAU) + TAU) % TAU;
    const target = cur + delta + TAU * (turbo ? 3 : 6);
    await gsap.to(this.wheel, { rotation: target, duration: turbo ? 2.2 : 5, ease: 'power3.out' });
    this.wheel.rotation %= TAU;

    // flash the winning wedge
    const a0 = res.index * SEG;
    this.highlight.moveTo(0, 0).arc(0, 0, R, a0, a0 + SEG).lineTo(0, 0).fill({ color: 0xffffff, alpha: 0.35 });
    gsap.fromTo(this.highlight, { alpha: 1 }, { alpha: 0.2, duration: 0.25, yoyo: true, repeat: 5 });

    if (res.win > 0) {
      this.fx.burst(CX, CY - R, 30, fxTextures(this.app.renderer).coin, { speed: 11, gravity: 0.35, life: 70 });
      this.hud.message.text = `×${res.mult}  ·  WIN ${fmt(res.win)}`;
      if (isBigWin(res.win, bet)) await playBigWin(this, res.win, bet);
      else await this.hud.countWin(res.win, 0.8);
      this.hud.setWin(res.win);
    } else this.hud.message.text = 'MISS — spin again';

    this.hud.setBalance(res.balance);
    this.hud.setSpinning(false);
    this.busy = false;
    if (this.hud.consumeAuto()) {
      await wait(turbo ? 300 : 800);
      this.spin();
    }
  }
}
