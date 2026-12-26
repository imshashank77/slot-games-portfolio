import { Container, Graphics, Text, type DestroyOptions } from 'pixi.js';
import gsap from 'gsap';
import { Button } from './Button';
import { fmt } from './util';

export interface HudConfig {
  bets: number[];
  defaultBetIndex?: number;
  onSpin: () => void;
  onAutoStart?: () => void;
  onBetChange?: (bet: number) => void;
}

const BTN_COLOR = 0x2a3157;

function label(s: string, x: number, y: number) {
  const t = new Text({ text: s, style: { fontFamily: 'Arial', fontSize: 13, fontWeight: 'bold', fill: 0x8a90ad, letterSpacing: 2 } });
  t.anchor.set(0.5);
  t.position.set(x, y);
  return t;
}

function value(x: number, y: number, size: number, color: number) {
  const t = new Text({ text: '', style: { fontFamily: 'Arial', fontSize: size, fontWeight: 'bold', fill: color } });
  t.anchor.set(0.5);
  t.position.set(x, y);
  return t;
}

/** Bottom bar shared by every game: balance, bet, win meter, autoplay, turbo, spin (+ Space key). */
export class Hud extends Container {
  turbo = false;
  readonly message: Text;
  readonly spinBtn: Button;
  private auto = 0;
  private betIndex: number;
  private betLocked = false;
  private spinning = false;
  private balanceText = value(120, 680, 28, 0xffffff);
  private betText = value(360, 680, 28, 0xffffff);
  private winText = value(640, 680, 34, 0xffcc33);
  private autoBtn: Button;
  private turboBtn: Button;
  private minus: Button;
  private plus: Button;
  private winObj = { v: 0 };
  private winTween?: gsap.core.Tween;

  private onKey = (e: KeyboardEvent) => {
    if (e.code !== 'Space') return;
    e.preventDefault();
    if (this.spinBtn.enabled) this.cfg.onSpin();
  };

  constructor(private cfg: HudConfig) {
    super();
    this.betIndex = cfg.defaultBetIndex ?? 0;

    const bar = new Graphics()
      .rect(0, 620, 1280, 100).fill({ color: 0x04060d, alpha: 0.92 })
      .rect(0, 620, 1280, 2).fill({ color: 0xffcc33, alpha: 0.35 });

    this.minus = new Button('−', { width: 44, height: 44, fontSize: 26 }, () => this.changeBet(-1));
    this.minus.position.set(285, 680);
    this.plus = new Button('+', { width: 44, height: 44, fontSize: 26 }, () => this.changeBet(1));
    this.plus.position.set(435, 680);

    this.message = new Text({ text: '', style: { fontFamily: 'Arial', fontSize: 20, fontWeight: 'bold', fill: 0xffffff, align: 'center' } });
    this.message.anchor.set(0.5);
    this.message.position.set(640, 602);

    this.autoBtn = new Button('AUTO', { width: 96, height: 46, fontSize: 16 }, () => this.toggleAuto());
    this.autoBtn.position.set(920, 670);
    this.turboBtn = new Button('TURBO', { width: 96, height: 46, fontSize: 16 }, () => this.toggleTurbo());
    this.turboBtn.position.set(1030, 670);
    this.spinBtn = new Button('SPIN', { width: 104, height: 104, circle: true, color: 0x1fa85a, fontSize: 22 }, () => cfg.onSpin());
    this.spinBtn.position.set(1178, 664);

    this.addChild(
      bar, label('BALANCE', 120, 645), this.balanceText, label('BET', 360, 645), this.betText, this.minus, this.plus,
      label('WIN', 640, 645), this.winText, this.message, this.autoBtn, this.turboBtn, this.spinBtn,
    );
    this.betText.text = fmt(this.bet);
    this.setWin(0);
    this.refresh();
    window.addEventListener('keydown', this.onKey);
  }

  get bet() {
    return this.cfg.bets[this.betIndex];
  }

  setBalance(v: number) {
    this.balanceText.text = fmt(v);
  }

  setWin(v: number) {
    this.winTween?.kill();
    this.winObj.v = v;
    this.winText.text = fmt(v);
  }

  /** Rolling win counter. */
  countWin(to: number, duration = 0.8): Promise<void> {
    this.winTween?.kill();
    return new Promise((resolve) => {
      this.winTween = gsap.to(this.winObj, {
        v: to, duration, ease: 'power1.out',
        onUpdate: () => { this.winText.text = fmt(this.winObj.v); },
        onComplete: () => resolve(),
      });
    });
  }

  setSpinning(on: boolean, stoppable = true) {
    this.spinning = on;
    this.spinBtn.setLabel(on ? 'STOP' : 'SPIN');
    this.spinBtn.enabled = !on || stoppable;
    this.refresh();
  }

  setBetLocked(on: boolean) {
    this.betLocked = on;
    this.refresh();
  }

  /** Returns true (and counts down) if autoplay should fire another spin. */
  consumeAuto(): boolean {
    if (this.auto <= 0) return false;
    this.auto--;
    if (this.auto === 0) this.stopAuto();
    else this.autoBtn.setLabel(`■ ${this.auto}`);
    return true;
  }

  stopAuto() {
    this.auto = 0;
    this.autoBtn.setLabel('AUTO');
    this.autoBtn.setColor(BTN_COLOR);
  }

  private toggleAuto() {
    if (this.auto > 0) return this.stopAuto();
    this.auto = 50;
    this.autoBtn.setLabel('■ 50');
    this.autoBtn.setColor(0xb3324b);
    this.cfg.onAutoStart?.();
  }

  private toggleTurbo() {
    this.turbo = !this.turbo;
    this.turboBtn.setColor(this.turbo ? 0xc98a00 : BTN_COLOR);
  }

  private changeBet(d: number) {
    this.betIndex = Math.max(0, Math.min(this.cfg.bets.length - 1, this.betIndex + d));
    this.betText.text = fmt(this.bet);
    this.cfg.onBetChange?.(this.bet);
    this.refresh();
  }

  private refresh() {
    const can = !this.spinning && !this.betLocked;
    this.minus.enabled = can && this.betIndex > 0;
    this.plus.enabled = can && this.betIndex < this.cfg.bets.length - 1;
  }

  override destroy(options?: DestroyOptions) {
    window.removeEventListener('keydown', this.onKey);
    super.destroy(options);
  }
}
