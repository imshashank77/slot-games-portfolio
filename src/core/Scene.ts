import { Application, Container, Graphics, Text, Ticker } from 'pixi.js';
import gsap from 'gsap';
import { Button } from './Button';
import { Particles } from './Particles';

export const W = 1280;
export const H = 720;

/**
 * Base class for every game. Layers (bottom -> top):
 *   bg · game · ui · fx · overlay
 * The whole scene is authored at 1280x720 and scaled to fit the window by main.ts.
 */
export abstract class Scene extends Container {
  readonly bg = new Graphics();
  readonly game = new Container();
  readonly ui = new Container();
  readonly fx: Particles;
  readonly overlay = new Container();
  private tickFns: ((t: Ticker) => void)[] = [];

  constructor(readonly app: Application, title: string, bgColor: number) {
    super();
    this.bg.rect(0, 0, W, H).fill(bgColor);
    const deco = new Graphics();
    [[150, 160, 220], [1150, 220, 260], [640, 700, 320], [1100, 640, 160], [200, 600, 180]].forEach(([x, y, r]) =>
      deco.circle(x, y, r).fill({ color: 0xffffff, alpha: 0.025 }));
    this.fx = new Particles(app.ticker);
    this.addChild(this.bg, deco, this.game, this.ui, this.fx, this.overlay);

    const t = new Text({
      text: title.toUpperCase(),
      style: { fontFamily: 'Arial Black, Arial', fontWeight: '900', fontSize: 30, fill: 0xffcc33, letterSpacing: 3,
        dropShadow: { color: 0x000000, blur: 6, distance: 0, alpha: 0.8, angle: 0 } },
    });
    t.anchor.set(0.5);
    t.position.set(W / 2, 36);
    const back = new Button('◀ LOBBY', { width: 120, height: 38, fontSize: 15 }, () => { location.hash = ''; });
    back.position.set(80, 36);
    this.ui.addChild(t, back);
  }

  protected onTick(fn: (t: Ticker) => void) {
    this.app.ticker.add(fn);
    this.tickFns.push(fn);
  }

  abstract start(): void;

  /** Tear down: stop tickers, kill every tween/delayedCall (which also halts pending async flows), destroy display tree. */
  dispose() {
    this.tickFns.forEach((f) => this.app.ticker.remove(f));
    gsap.globalTimeline.clear();
    this.destroy({ children: true });
  }
}
