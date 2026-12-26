import { Application, Container } from 'pixi.js';
import { W, H, type Scene } from './core/Scene';
import { wallet } from './core/util';

type SceneModule = { default: new (app: Application) => Scene };

/** Each game is lazy-loaded (code splitting) — the lobby stays light. */
const GAMES: Record<string, () => Promise<SceneModule>> = {
  classic: () => import('./games/classic/ClassicScene'),
  cascade: () => import('./games/cascade/CascadeScene'),
  holdspin: () => import('./games/holdspin/HoldSpinScene'),
  wheel: () => import('./games/wheel/WheelScene'),
};

async function boot() {
  const app = new Application();
  await app.init({
    resizeTo: window,
    background: '#070914',
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
  });
  const holder = document.getElementById('game')!;
  holder.appendChild(app.canvas);

  // Letterbox-scale the 1280x720 design resolution to any window size.
  const root = new Container();
  app.stage.addChild(root);
  const fit = () => {
    const s = Math.min(app.screen.width / W, app.screen.height / H);
    root.scale.set(s);
    root.position.set((app.screen.width - W * s) / 2, (app.screen.height - H * s) / 2);
  };
  app.renderer.on('resize', fit);
  fit();

  const hub = document.getElementById('hub')!;
  const balanceEl = document.getElementById('hub-balance')!;
  const showBalance = () => (balanceEl.textContent = wallet.balance.toFixed(2));
  document.getElementById('reset')!.addEventListener('click', () => {
    wallet.balance = 1000;
    showBalance();
  });

  let current: Scene | null = null;
  let token = 0;

  async function route() {
    const my = ++token;
    current?.dispose();
    current = null;
    const load = GAMES[location.hash.slice(1)];
    if (!load) {
      hub.hidden = false;
      holder.hidden = true;
      showBalance();
      return;
    }
    hub.hidden = true;
    holder.hidden = false;
    const mod = await load();
    if (my !== token) return; // user navigated away while loading
    current = new mod.default(app);
    root.addChild(current);
    current.start();
  }

  window.addEventListener('hashchange', route);
  route();
}

boot();
