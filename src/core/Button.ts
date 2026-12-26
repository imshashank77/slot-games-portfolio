import { Container, Graphics, Text } from 'pixi.js';
import gsap from 'gsap';

export interface ButtonOptions {
  width: number;
  height: number;
  color?: number;
  radius?: number;
  fontSize?: number;
  circle?: boolean;
}

export class Button extends Container {
  private bg = new Graphics();
  private text: Text;
  private _enabled = true;

  constructor(label: string, private o: ButtonOptions, private onTap: () => void) {
    super();
    this.text = new Text({
      text: label,
      style: { fontFamily: 'Arial', fontWeight: 'bold', fontSize: o.fontSize ?? 18, fill: 0xffffff },
    });
    this.text.anchor.set(0.5);
    this.setColor(o.color ?? 0x2a3157);
    this.addChild(this.bg, this.text);

    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.on('pointerover', () => this._enabled && gsap.to(this.scale, { x: 1.06, y: 1.06, duration: 0.12 }));
    this.on('pointerout', () => gsap.to(this.scale, { x: 1, y: 1, duration: 0.12 }));
    this.on('pointerdown', () => this._enabled && this.scale.set(0.94));
    this.on('pointerup', () => this.scale.set(1.06));
    this.on('pointertap', () => this._enabled && this.onTap());
  }

  get enabled() {
    return this._enabled;
  }

  set enabled(v: boolean) {
    this._enabled = v;
    this.alpha = v ? 1 : 0.4;
    this.cursor = v ? 'pointer' : 'default';
  }

  setLabel(s: string) {
    this.text.text = s;
  }

  setColor(color: number) {
    const { width: w, height: h, radius = 12, circle } = this.o;
    this.bg.clear();
    if (circle) this.bg.circle(0, 0, w / 2).fill(color).stroke({ width: 4, color: 0xffffff, alpha: 0.35 });
    else this.bg.roundRect(-w / 2, -h / 2, w, h, radius).fill(color).stroke({ width: 2, color: 0xffffff, alpha: 0.25 });
  }
}
