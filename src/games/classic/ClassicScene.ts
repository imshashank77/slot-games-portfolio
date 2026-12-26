import { Application, Graphics, Text } from 'pixi.js';
import gsap from 'gsap';
import { Scene } from '../../core/Scene';
import { SymbolBank, type SymbolDef } from '../../core/symbols';
import { ReelSet } from '../../core/ReelSet';
import { Hud } from '../../core/Hud';
import { fmt, wait, wallet } from '../../core/util';
import { isBigWin, playBigWin, pulse, showBanner } from '../../core/Celebrations';
import { LINES_20, type LineWin } from '../../core/paylines';
import { FS_MULTIPLIER, SCATTER, STRIPS } from './math';
import { ClassicServer, type ClassicResponse } from './server';

const S = 150;
const GAP = 8;
const LINE_COLORS = [0xffcc33, 0xff5a7a, 0x4da3ff, 0x4cd964, 0xb36bff, 0xff9f40, 0x5ee7ff, 0xff6bd6, 0xc6ff4d, 0xffffff];

const SYMBOLS: SymbolDef[] = [
  { id: 'J', shape: 'text', color: 0x4da3ff, label: 'J' },
  { id: 'Q', shape: 'text', color: 0x4cd964, label: 'Q' },
  { id: 'K', shape: 'text', color: 0xff9f40, label: 'K' },
  { id: 'A', shape: 'text', color: 0xff5a7a, label: 'A' },
  { id: 'EMERALD', shape: 'gem', color: 0x2ee59d },
  { id: 'SAPPHIRE', shape: 'gem', color: 0x3d7bff },
  { id: 'AMETHYST', shape: 'gem', color: 0xb36bff },
  { id: 'RUBY', shape: 'gem', color: 0xff3b5c },
  { id: 'WILD', shape: 'hex', color: 0xffcc33, label: 'WILD', labelSize: 34 },
  { id: 'SCATTER', shape: 'star', color: 0xff6bd6, label: 'FREE', labelSize: 26 },
];

/** How many scatters already landed before each reel → first reel to tease. */
function anticipation(grid: string[][]) {
  let n = 0;
  for (let c = 0; c < grid.length; c++) {
    if (n >= 2) return c;
    n += grid[c].filter((s) => s === SCATTER).length;
  }
  return -1;
}

export default class ClassicScene extends Scene {
  private bank: SymbolBank;
  private reels: ReelSet;
  private hud: Hud;
  private server = new ClassicServer();
  private lineG = new Graphics();
  private fsText: Text;
  private state: 'idle' | 'spinning' | 'feature' = 'idle';
  private fsLeft = 0;
  private cycle?: gsap.core.Timeline;
  private stopPulse = () => {};

  constructor(app: Application) {
    super(app, 'Crystal Lines', 0x0f1533);
    this.bank = new SymbolBank(app.renderer, SYMBOLS, S);
    this.reels = new ReelSet(this.bank, 5, 3, S, GAP, (c) => STRIPS[c][Math.floor(Math.random() * STRIPS[c].length)]);
    const w = 5 * S + 4 * GAP;
    const h = 3 * S;
    this.reels.position.set((1280 - w) / 2, 110);

    const frame = new Graphics()
      .roundRect(this.reels.x - 18, this.reels.y - 18, w + 36, h + 36, 26)
      .fill(0x080b1c)
      .stroke({ width: 4, color: 0xffcc33, alpha: 0.7 });
    for (let c = 0; c < 5; c++) frame.rect(this.reels.x + c * (S + GAP), this.reels.y, S, h).fill({ color: 0xffffff, alpha: 0.03 });
    this.reels.addChild(this.lineG);
    this.game.addChild(frame, this.reels);

    this.fsText = new Text({ text: '', style: { fontFamily: 'Arial Black, Arial', fontWeight: '900', fontSize: 22, fill: 0xff6bd6 } });
    this.fsText.anchor.set(0.5);
    this.fsText.position.set(640, 74);

    this.hud = new Hud({
      bets: [0.2, 0.5, 1, 2, 5, 10],
      defaultBetIndex: 2,
      onSpin: () => this.onSpinPressed(),
      onAutoStart: () => this.state === 'idle' && this.spin(),
    });
    this.ui.addChild(this.hud, this.fsText);
    this.onTick((t) => this.reels.update(t.deltaTime));
    this.reels.setGrid(STRIPS.map((s) => [0, 1, 2].map((r) => s[r])));
  }

  start() {
    this.hud.setBalance(wallet.balance);
    this.hud.message.text = '20 lines · WILD substitutes · 3+ FREE scatters = Free Spins ×3';
  }

  private onSpinPressed() {
    if (this.state === 'spinning') this.reels.slam.trigger();
    else if (this.state === 'idle' && this.fsLeft === 0) this.spin();
  }

  private async spin() {
    if (this.state !== 'idle') return;
    const free = this.fsLeft > 0;
    const bet = this.hud.bet;
    if (!free && wallet.balance < bet) {
      this.hud.message.text = 'Not enough balance — reset it in the lobby';
      this.hud.stopAuto();
      return;
    }
    this.clearWins();
    this.state = 'spinning';
    this.hud.setSpinning(true);
    this.hud.setWin(0);
    if (!free) {
      this.hud.setBalance(wallet.balance - bet);
      this.hud.message.text = '';
    }
    const turbo = this.hud.turbo;

    this.reels.start(turbo);
    const [res] = await Promise.all([this.server.spin(bet), this.reels.minSpin(turbo ? 250 : 700)]);
    await this.reels.stop(res.grid, { turbo, anticipateFrom: anticipation(res.grid) });
    this.hud.setSpinning(false);
    this.fsLeft = res.fsLeft;
    if (res.free) this.updateFsText(res);
    await this.present(res);
  }

  private async present(res: ClassicResponse) {
    const turbo = this.hud.turbo;
    const sprites = (cells: [number, number][]) => cells.map(([c, r]) => this.reels.getSprite(c, r)!).filter(Boolean);

    if (res.scatter.count >= 3) {
      this.stopPulse = pulse(sprites(res.scatter.cells));
      await wait(900);
    }
    if (res.lineWins.length) {
      res.lineWins.forEach((w) => this.drawLine(w));
      this.stopPulse();
      this.stopPulse = pulse(sprites([...res.lineWins.flatMap((w) => w.cells), ...res.scatter.cells.slice(0, res.scatter.count >= 3 ? 5 : 0)]));
    }

    if (res.totalWin > 0) {
      this.hud.message.text = `WIN ${fmt(res.totalWin)}${res.free ? `  (wins ×${FS_MULTIPLIER})` : ''}`;
      if (isBigWin(res.totalWin, res.bet)) {
        this.state = 'feature';
        await playBigWin(this, res.totalWin, res.bet);
        this.hud.setWin(res.totalWin);
      } else {
        await this.hud.countWin(res.totalWin, turbo ? 0.3 : 0.9);
      }
    }
    this.hud.setBalance(res.balance);

    if (res.fsAwarded) {
      this.state = 'feature';
      await showBanner(this, res.free ? `+${res.fsAwarded} FREE SPINS` : 'FREE SPINS',
        res.free ? 'Retriggered!' : `${res.fsAwarded} free spins · all wins ×${FS_MULTIPLIER}`, { color: 0xff6bd6 });
      if (!res.free) this.setFsMode(true);
      this.updateFsText(res);
    }
    if (res.free && res.fsLeft === 0) {
      this.state = 'feature';
      await showBanner(this, 'FEATURE WIN', `Free spins paid ${fmt(res.fsWin)}`);
      this.setFsMode(false);
    }

    this.startLineCycle(res.lineWins);
    this.state = 'idle';
    if (this.fsLeft > 0) {
      await wait(turbo ? 400 : 900);
      this.spin();
    } else if (this.hud.consumeAuto()) {
      await wait(turbo ? 300 : 700);
      this.spin();
    }
  }

  private drawLine(w: LineWin) {
    const color = LINE_COLORS[w.line % LINE_COLORS.length];
    const pts = LINES_20[w.line].map((row, col) => this.reels.cellCenter(col, row));
    const g = this.lineG;
    g.moveTo(pts[0].x - S / 2, pts[0].y);
    pts.forEach((p) => g.lineTo(p.x, p.y));
    g.lineTo(pts[4].x + S / 2, pts[4].y);
    g.stroke({ width: 6, color, alpha: 0.9 });
    w.cells.forEach(([c, r]) => {
      const p = this.reels.cellCenter(c, r);
      g.roundRect(p.x - S / 2 + 6, p.y - S / 2 + 6, S - 12, S - 12, 14).stroke({ width: 4, color });
    });
  }

  /** After the summary, cycle through each winning line with its payout. */
  private startLineCycle(wins: LineWin[]) {
    if (!wins.length) return;
    const tl = gsap.timeline({ repeat: -1, delay: 1.5 });
    wins.forEach((w) =>
      tl.call(() => {
        this.lineG.clear();
        this.drawLine(w);
        this.hud.message.text = `LINE ${w.line + 1}  ·  ${w.count} × ${w.sym}  =  ${fmt(w.win)}`;
      }).to({}, { duration: 1.2 }));
    this.cycle = tl;
  }

  private clearWins() {
    this.cycle?.kill();
    this.lineG.clear();
    this.stopPulse();
    this.stopPulse = () => {};
  }

  private setFsMode(on: boolean) {
    gsap.to(this.bg, { tint: on ? 0xd070ff : 0xffffff, duration: 0.6 });
    this.hud.setBetLocked(on);
    if (!on) this.fsText.text = '';
  }

  private updateFsText(res: ClassicResponse) {
    this.fsText.text = `FREE SPINS  ${res.fsTotal - res.fsLeft} / ${res.fsTotal}   ·   WINS ×${FS_MULTIPLIER}   ·   ${fmt(res.fsWin)}`;
  }

  override dispose() {
    super.dispose();
    this.bank.destroy();
  }
}
