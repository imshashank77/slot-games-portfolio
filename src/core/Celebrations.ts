import { Container, Graphics, Sprite, Text } from 'pixi.js';
import gsap from 'gsap';
import type { Scene } from './Scene';
import { Particles, fxTextures } from './Particles';
import { fmt } from './util';

const TIERS = [
  { x: 10, name: 'BIG WIN', color: 0xffcc33 },
  { x: 25, name: 'MEGA WIN', color: 0xff6bd6 },
  { x: 50, name: 'EPIC WIN', color: 0x5ee7ff },
];

export const isBigWin = (win: number, bet: number) => win >= bet * TIERS[0].x;

function dimLayer(alpha: number) {
  const dim = new Graphics().rect(0, 0, 1280, 720).fill({ color: 0x000000, alpha });
  dim.eventMode = 'static';
  dim.cursor = 'pointer';
  return dim;
}

/**
 * Big / Mega / Epic win: escalating title, rolling counter, coin fountain.
 * Click once to skip the count, click again to close.
 */
export async function playBigWin(scene: Scene, win: number, bet: number): Promise<void> {
  const ratio = win / bet;
  const top = TIERS.filter((t) => ratio >= t.x).length - 1;
  if (top < 0) return;

  const c = new Container();
  scene.overlay.addChild(c);
  const dim = dimLayer(0.72);
  const rays = new Graphics();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    rays.poly([0, 0, Math.cos(a - 0.08) * 900, Math.sin(a - 0.08) * 900, Math.cos(a + 0.08) * 900, Math.sin(a + 0.08) * 900])
      .fill({ color: 0xffcc33, alpha: 0.08 });
  }
  rays.position.set(640, 330);
  const coins = new Particles(scene.app.ticker);
  const title = new Text({
    text: '',
    style: { fontFamily: 'Arial Black, Arial', fontWeight: '900', fontSize: 110, fill: 0xffcc33,
      stroke: { color: 0x000000, width: 10 }, dropShadow: { color: 0x000000, blur: 10, distance: 8, alpha: 0.7, angle: Math.PI / 2 } },
  });
  title.anchor.set(0.5);
  title.position.set(640, 280);
  const amount = new Text({ text: '0.00', style: { fontFamily: 'Arial Black, Arial', fontWeight: '900', fontSize: 72, fill: 0xffffff, stroke: { color: 0x000000, width: 8 } } });
  amount.anchor.set(0.5);
  amount.position.set(640, 410);
  c.addChild(dim, rays, coins, title, amount);

  let tier = -1;
  const setTier = (i: number) => {
    tier = i;
    title.text = TIERS[i].name;
    title.style.fill = TIERS[i].color;
    title.scale.set(1.7);
    gsap.to(title.scale, { x: 1, y: 1, duration: 0.5, ease: 'back.out(3)' });
  };
  setTier(0);

  c.alpha = 0;
  gsap.to(c, { alpha: 1, duration: 0.3 });
  gsap.to(rays, { rotation: Math.PI * 2, duration: 14, repeat: -1, ease: 'none' });
  const tex = fxTextures(scene.app.renderer).coin;
  const fountain = gsap.to({}, {
    duration: 60,
    onUpdate: () => coins.burst(640, 730, 2, tex, { speed: 19, angle: -Math.PI / 2, spread: 0.9, gravity: 0.4, life: 110 }),
  });

  const obj = { v: 0 };
  const count = gsap.to(obj, {
    v: win, duration: 2.5 + top * 1.5, ease: 'power1.inOut',
    onUpdate: () => {
      amount.text = fmt(obj.v);
      while (tier < top && obj.v / bet >= TIERS[tier + 1].x) setTier(tier + 1);
    },
  });

  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    count.then(() => gsap.delayedCall(1.6, finish));
    dim.on('pointertap', () => (count.isActive() ? count.progress(1) : finish()));
  });
  fountain.kill();
  await gsap.to(c, { alpha: 0, duration: 0.35 });
  c.destroy({ children: true });
}

/** Full-screen announcement (feature trigger, jackpot, summary). Click or wait to continue. */
export async function showBanner(scene: Scene, title: string, sub: string, opts: { color?: number; hold?: number } = {}) {
  const c = new Container();
  scene.overlay.addChild(c);
  const dim = dimLayer(0.62);
  const t = new Text({
    text: title,
    style: { fontFamily: 'Arial Black, Arial', fontWeight: '900', fontSize: 84, fill: opts.color ?? 0xffcc33,
      stroke: { color: 0x000000, width: 8 }, align: 'center' },
  });
  t.anchor.set(0.5);
  t.position.set(640, 300);
  const s = new Text({ text: sub, style: { fontFamily: 'Arial', fontSize: 32, fontWeight: 'bold', fill: 0xffffff, align: 'center' } });
  s.anchor.set(0.5);
  s.position.set(640, 395);
  const hint = new Text({ text: 'click to continue', style: { fontFamily: 'Arial', fontSize: 16, fill: 0xffffff } });
  hint.anchor.set(0.5);
  hint.position.set(640, 460);
  hint.alpha = 0.5;
  c.addChild(dim, t, s, hint);

  c.alpha = 0;
  gsap.to(c, { alpha: 1, duration: 0.25 });
  t.scale.set(0.3);
  gsap.to(t.scale, { x: 1, y: 1, duration: 0.6, ease: 'back.out(2)' });
  scene.fx.burst(640, 300, 40, fxTextures(scene.app.renderer).spark, { speed: 12, gravity: 0.1, tint: opts.color ?? 0xffcc33, life: 70 });

  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    dim.on('pointertap', finish);
    gsap.delayedCall(opts.hold ?? 2.6, finish);
  });
  await gsap.to(c, { alpha: 0, duration: 0.25 });
  c.destroy({ children: true });
}

/** Looping "this symbol won" pulse; returns a stop function. */
export function pulse(sprites: Sprite[]) {
  const unique = [...new Set(sprites)];
  unique.forEach((s) => gsap.to(s.scale, { x: 1.1, y: 1.1, duration: 0.32, yoyo: true, repeat: -1, ease: 'sine.inOut' }));
  return () => unique.forEach((s) => { gsap.killTweensOf(s.scale); if (!s.destroyed) s.scale.set(1); });
}
