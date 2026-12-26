import { Application, Container, Graphics, Text } from 'pixi.js';
import gsap from 'gsap';
import { Scene } from '../../core/Scene';
import { SymbolBank, type SymbolDef } from '../../core/symbols';
import { Reel } from '../../core/Reel';
import { Hud } from '../../core/Hud';
import { Rng } from '../../core/Rng';
import { LINES_20 } from '../../core/paylines';
import { Slam, cheat, fmt, latency, rollUntil, wait, wallet } from '../../core/util';
import { isBigWin, playBigWin, pulse, showBanner } from '../../core/Celebrations';
import { fxTextures } from '../../core/Particles';
import {
  COIN_IDS, COIN_W, JACKPOTS, REG, REG_W, coinValue, jackpotOf, spinHoldSpin,
  type HSFeature, type HSResult, type JackpotName,
} from './math';

const S = 140;
const G = 8;
const JP_COLORS: Record<JackpotName, number> = { MINI: 0x4cd964, MINOR: 0x4da3ff, MAJOR: 0xb36bff, GRAND: 0xffcc33 };

const SYMBOLS: SymbolDef[] = [
  { id: 'SEVEN', shape: 'text', color: 0xff3b3b, label: '7', labelSize: 96 },
  { id: 'BAR3', shape: 'bar', color: 0xff9f40, count: 3 },
  { id: 'BAR2', shape: 'bar', color: 0x4da3ff, count: 2 },
  { id: 'BAR1', shape: 'bar', color: 0x4cd964, count: 1 },
  { id: 'CHERRY', shape: 'cherry', color: 0xff3b5c },
  { id: 'BLANK', shape: 'blank', color: 0x5a3d1e },
  ...COIN_IDS.map((id): SymbolDef => {
    const jp = jackpotOf(id);
    return jp
      ? { id, shape: 'coin', color: JP_COLORS[jp], label: jp, labelSize: 24 }
      : { id, shape: 'coin', color: 0xffc93c, label: `${id.slice(5)}x`, labelSize: 34 };
  }),
];

const pickVisual = <T,>(items: readonly T[], w: readonly number[]) => {
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) if ((r -= w[i]) < 0) return items[i];
  return items[0];
};

class HoldSpinServer {
  private rng = new Rng();
  async spin(bet: number): Promise<HSResult & { balance: number }> {
    await latency();
    if (wallet.balance < bet) throw new Error('INSUFFICIENT_FUNDS');
    wallet.balance -= bet;
    const roll = () => spinHoldSpin(this.rng, bet);
    const r = cheat === 'feature' ? rollUntil(roll, (x) => x.feature !== null)
      : cheat === 'grand' ? rollUntil(roll, (x) => !!x.feature?.grand, 2_000_000)
      : roll();
    wallet.balance += r.totalWin;
    return { ...r, balance: wallet.balance };
  }
}

export default class HoldSpinScene extends Scene {
  private bank: SymbolBank;
  private hud: Hud;
  private server = new HoldSpinServer();
  private slam = new Slam();
  private grid = new Container();
  private reels: Reel[] = []; // index = col * 3 + row
  private lockG = new Graphics();
  private lineG = new Graphics();
  private jpTexts = {} as Record<JackpotName, Text>;
  private respinText: Text;
  private state: 'idle' | 'spinning' | 'feature' = 'idle';
  private featureMode = false;
  private stopPulse = () => {};

  constructor(app: Application) {
    super(app, 'Coin Vault', 0x1c1008);
    this.bank = new SymbolBank(app.renderer, SYMBOLS, S);

    const w = 5 * S + 4 * G;
    const h = 3 * S + 2 * G;
    this.grid.position.set((1280 - w) / 2, 150);
    const frame = new Graphics()
      .roundRect(this.grid.x - 16, this.grid.y - 16, w + 32, h + 32, 24)
      .fill(0x0d0703)
      .stroke({ width: 4, color: 0xffc93c, alpha: 0.75 });
    this.game.addChild(frame, this.grid);

    for (let c = 0; c < 5; c++) {
      for (let r = 0; r < 3; r++) {
        const reel = new Reel(this.bank, 1, S, () => this.randomVisual());
        reel.position.set(c * (S + G), r * (S + G));
        this.reels.push(reel);
        this.grid.addChild(reel);
      }
    }
    this.grid.addChild(this.lockG, this.lineG);

    // jackpot plaques
    (Object.keys(JACKPOTS) as JackpotName[]).forEach((name, i) => {
      const x = 640 + (i - 1.5) * 200;
      const color = JP_COLORS[name];
      const plaque = new Graphics().roundRect(x - 90, 72, 180, 58, 14).fill({ color: 0x000000, alpha: 0.5 }).stroke({ width: 3, color });
      const label = new Text({ text: name, style: { fontFamily: 'Arial Black, Arial', fontWeight: '900', fontSize: 14, fill: color, letterSpacing: 2 } });
      label.anchor.set(0.5);
      label.position.set(x, 88);
      const val = new Text({ text: '', style: { fontFamily: 'Arial Black, Arial', fontWeight: '900', fontSize: 22, fill: 0xffffff } });
      val.anchor.set(0.5);
      val.position.set(x, 112);
      this.jpTexts[name] = val;
      this.game.addChild(plaque, label, val);
    });

    this.respinText = new Text({ text: '', style: { fontFamily: 'Arial Black, Arial', fontWeight: '900', fontSize: 26, fill: 0xffc93c, align: 'center', stroke: { color: 0x000000, width: 6 } } });
    this.respinText.anchor.set(0.5);
    this.respinText.position.set(137, 370);

    this.hud = new Hud({
      bets: [0.2, 0.5, 1, 2, 5, 10],
      defaultBetIndex: 2,
      onSpin: () => this.onSpinPressed(),
      onAutoStart: () => this.state === 'idle' && this.spin(),
      onBetChange: (bet) => this.updateJackpots(bet),
    });
    this.ui.addChild(this.hud, this.respinText);
    this.onTick((t) => this.reels.forEach((r) => r.update(t.deltaTime)));
    this.reels.forEach((r) => r.setSymbols([pickVisual(REG, REG_W)]));
  }

  start() {
    this.hud.setBalance(wallet.balance);
    this.updateJackpots(this.hud.bet);
    this.hud.message.text = '20 lines · land 6+ COINS to trigger HOLD & SPIN';
  }

  private reel(col: number, row: number) {
    return this.reels[col * 3 + row];
  }

  private randomVisual(): string {
    if (this.featureMode) return Math.random() < 0.3 ? pickVisual(COIN_IDS, COIN_W) : 'BLANK';
    return Math.random() < 0.12 ? pickVisual(COIN_IDS, COIN_W) : pickVisual(REG, REG_W);
  }

  private updateJackpots(bet: number) {
    (Object.keys(JACKPOTS) as JackpotName[]).forEach((n) => (this.jpTexts[n].text = fmt(JACKPOTS[n] * bet)));
  }

  private onSpinPressed() {
    if (this.state === 'spinning') this.slam.trigger();
    else if (this.state === 'idle') this.spin();
  }

  private async spin() {
    if (this.state !== 'idle') return;
    const bet = this.hud.bet;
    if (wallet.balance < bet) {
      this.hud.message.text = 'Not enough balance — reset it in the lobby';
      this.hud.stopAuto();
      return;
    }
    this.clearWins();
    this.state = 'spinning';
    this.slam.reset();
    this.hud.setSpinning(true);
    this.hud.setWin(0);
    this.hud.setBalance(wallet.balance - bet);
    this.hud.message.text = '';
    const turbo = this.hud.turbo;

    this.reels.forEach((r, i) => r.start(Math.floor(i / 3) * (turbo ? 0.02 : 0.06)));
    const [res] = await Promise.all([this.server.spin(bet), this.slam.wait(turbo ? 250 : 700)]);
    const landed: Promise<void>[] = [];
    for (let c = 0; c < 5; c++) {
      if (c > 0) await this.slam.wait(turbo ? 60 : 160);
      for (let r = 0; r < 3; r++) landed.push(this.reel(c, r).stop([res.grid[c][r]]));
    }
    await Promise.all(landed);
    this.hud.setSpinning(false);
    await this.present(res, bet);
  }

  private async present(res: HSResult & { balance: number }, bet: number) {
    const turbo = this.hud.turbo;
    if (res.lineWins.length) {
      const g = this.lineG;
      res.lineWins.forEach((w, i) => {
        const color = [0xffcc33, 0xff5a7a, 0x4da3ff, 0x4cd964, 0xff9f40][i % 5];
        const pts = LINES_20[w.line].map((row, col) => this.center(col, row));
        g.moveTo(pts[0].x, pts[0].y);
        pts.forEach((p) => g.lineTo(p.x, p.y));
        g.stroke({ width: 6, color, alpha: 0.85 });
      });
      this.stopPulse = pulse(res.lineWins.flatMap((w) => w.cells.map(([c, r]) => this.reel(c, r).getSprite(0)!)));
      this.hud.message.text = `LINE WIN ${fmt(res.lineWin)}`;
      await this.hud.countWin(res.lineWin, turbo ? 0.3 : 0.8);
    }

    if (res.feature) {
      this.state = 'feature';
      this.clearWins();
      const coins = res.feature.start.map((k) => this.reel(k.col, k.row).getSprite(0)!);
      const stop = pulse(coins);
      await wait(900);
      stop();
      await showBanner(this, 'HOLD & SPIN', 'Coins lock in place · 3 respins · every new coin resets to 3', { color: 0xffc93c });
      await this.runFeature(res.feature, bet, res.lineWin);
    }

    if (isBigWin(res.totalWin, bet)) {
      this.state = 'feature';
      await playBigWin(this, res.totalWin, bet);
    }
    this.hud.setWin(res.totalWin);
    this.hud.setBalance(res.balance);
    this.state = 'idle';
    if (this.hud.consumeAuto()) {
      await wait(turbo ? 300 : 700);
      this.spin();
    }
  }

  private async runFeature(f: HSFeature, bet: number, alreadyWon: number) {
    const turbo = this.hud.turbo;
    this.featureMode = true;
    this.hud.setBetLocked(true);
    this.hud.setSpinning(true, false);
    gsap.to(this.bg, { tint: 0xffb060, duration: 0.5 });

    const lockedIds = new Map<number, string>();
    f.start.forEach((k) => lockedIds.set(k.col * 3 + k.row, k.id));
    this.reels.forEach((r, i) => !lockedIds.has(i) && r.setSymbols(['BLANK']));
    this.drawLocks(lockedIds);

    let collected = [...lockedIds.values()].reduce((a, id) => a + coinValue(id, bet), 0);
    this.hud.message.text = `COLLECTED ${fmt(collected)}`;
    this.setRespins(3);
    await wait(500);

    for (const round of f.rounds) {
      const spinning = this.reels.map((_, i) => i).filter((i) => !lockedIds.has(i));
      spinning.forEach((i) => this.reels[i].start(Math.random() * 0.1));
      await wait(turbo ? 250 : 600);
      const landed = new Map(round.landed.map((k) => [k.col * 3 + k.row, k.id]));
      const stops: Promise<void>[] = [];
      for (const i of spinning) {
        const id = landed.get(i);
        const p = this.reels[i].stop([id ?? 'BLANK']);
        stops.push(p);
        if (id) {
          await p;
          lockedIds.set(i, id);
          this.drawLocks(lockedIds);
          this.coinPop(i);
          collected += coinValue(id, bet);
          this.hud.message.text = `COLLECTED ${fmt(collected)}`;
          this.setRespins(3);
          await wait(turbo ? 100 : 250);
        } else await wait(turbo ? 15 : 45);
      }
      await Promise.all(stops);
      this.setRespins(round.respinsLeft);
      await wait(turbo ? 150 : 400);
    }

    // collect sequence: count every coin into the win meter
    this.respinText.text = '';
    let total = alreadyWon;
    for (const [i, id] of [...lockedIds.entries()].sort((a, b) => a[0] - b[0])) {
      const value = coinValue(id, bet);
      total += value;
      const s = this.reels[i].getSprite(0)!;
      gsap.fromTo(s.scale, { x: 1.25, y: 1.25 }, { x: 1, y: 1, duration: 0.3 });
      this.coinPop(i);
      this.hud.countWin(total, 0.2);
      const jp = jackpotOf(id);
      if (jp) await showBanner(this, `${jp} JACKPOT`, fmt(value), { color: JP_COLORS[jp], hold: 2 });
      else await wait(turbo ? 70 : 180);
    }
    if (f.grand) {
      total += JACKPOTS.GRAND * bet;
      await showBanner(this, 'GRAND JACKPOT', `All 15 positions filled! +${fmt(JACKPOTS.GRAND * bet)}`, { color: JP_COLORS.GRAND, hold: 3 });
      this.hud.setWin(total);
    }
    this.hud.message.text = `HOLD & SPIN WIN ${fmt(f.total)}`;
    await wait(600);

    this.featureMode = false;
    this.lockG.clear();
    this.hud.setBetLocked(false);
    this.hud.setSpinning(false);
    gsap.to(this.bg, { tint: 0xffffff, duration: 0.5 });
  }

  private center(col: number, row: number) {
    return { x: col * (S + G) + S / 2, y: row * (S + G) + S / 2 };
  }

  private drawLocks(locked: Map<number, string>) {
    this.lockG.clear();
    locked.forEach((_, i) => {
      const p = this.center(Math.floor(i / 3), i % 3);
      this.lockG.roundRect(p.x - S / 2 + 2, p.y - S / 2 + 2, S - 4, S - 4, 16).stroke({ width: 5, color: 0xffc93c });
    });
  }

  private coinPop(i: number) {
    const p = this.center(Math.floor(i / 3), i % 3);
    this.fx.burst(this.grid.x + p.x, this.grid.y + p.y, 14, fxTextures(this.app.renderer).coin, { speed: 9, gravity: 0.35, life: 50, scale: 0.7 });
  }

  private setRespins(n: number) {
    this.respinText.text = `RESPINS\n${'●'.repeat(n)}${'○'.repeat(3 - n)}`;
    this.respinText.scale.set(1.3);
    gsap.to(this.respinText.scale, { x: 1, y: 1, duration: 0.3, ease: 'back.out(3)' });
  }

  private clearWins() {
    this.lineG.clear();
    this.stopPulse();
    this.stopPulse = () => {};
  }

  override dispose() {
    super.dispose();
    this.bank.destroy();
  }
}
