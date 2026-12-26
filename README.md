# Slot Games Portfolio — PixiJS v8 + TypeScript

**▶ Play it live: https://imshashank77.github.io/slot-games-portfolio/**

Four slot mechanics built on one shared slot engine, with **PixiJS v8**, **TypeScript**, **GSAP** and **Vite**.
All art is drawn in code, so there are no image assets to license.

| Game | Mechanic | Features | Simulated RTP |
|---|---|---|---|
| **Crystal Lines** | 5×3 video slot, 20 lines | Reel strips, wilds, scatter pays, anticipation, free spins ×3 with retrigger | ~96.4% |
| **Cosmic Clusters** | 7×7 cluster pays | Flood-fill cluster detection, cascades/tumbles, multiplier that grows each cascade | ~95.3% |
| **Coin Vault** | Hold & Spin | 6+ coins trigger, locked coins, respin counter reset, MINI/MINOR/MAJOR/GRAND jackpots, collect sequence | ~95.3% |
| **Fortune Wheel** | Bonus wheel | Weighted segments, server-chosen result, landing rotation calculated to hit it, pointer flap | 96.1% |

## Run it

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run sim        # 1,000,000-spin RTP simulation per game
npm run build      # production build in dist/ (static, deploy to GitHub Pages/Netlify)
```

**QA cheats.** Add `?cheat=feature` to the URL (e.g. `/?cheat=feature#holdspin`) to force each game's feature.
Classic also supports `?cheat=bigwin` and Coin Vault `?cheat=grand`. Cheats re-roll the *real* math until it
produces the outcome you asked for, so every forced result is still a legal outcome of the model.

## Architecture

```
src/
  core/                 shared slot engine
    Rng.ts              seedable RNG (mulberry32) → reproducible results & simulations
    paylines.ts         pure line evaluator (wild substitution, best-pay rule)
    Reel.ts             reel that always lands exactly on the server result
    ReelSet.ts          staggered start/stop, slam stop, anticipation tease
    Hud.ts              balance / bet / win meter / autoplay / turbo / Space-to-spin
    Celebrations.ts     Big/Mega/Epic win, banners, symbol win pulse
    Particles.ts        sprite particle system (coins, sparks)
    Scene.ts            base scene: layers, ticker + tween cleanup on exit
    symbols.ts          procedural symbol textures (replace with a spritesheet later)
    util.ts             wallet, latency, slam-stop helper, QA cheats
  games/<game>/
    math.ts             PURE math model — no Pixi, runs in Node for the simulator
    *Scene.ts           presentation + mock server
scripts/sim.ts          RTP / hit-rate / feature-frequency simulator
```

### Key decisions (good interview talking points)

- **The server decides every outcome.** Each game calls an async mock server, and the client only animates
  the response it gets back. The cascade server pre-computes the whole tumble chain and Hold & Spin
  pre-computes every respin round, which is how real-money games are certified.
- **The math is separate from the view.** `math.ts` files have no rendering dependencies. The same code runs
  in the browser and in the 1M-spin simulator used to tune RTP.
- **Reels land deterministically.** The reel scrolls one `pos` value. Sprites wrap from bottom to top, and on
  the last lap each wrap is given the server's final symbol. Deceleration uses `power2.out` with a duration of
  `2·distance/speed`, so speed is continuous with no visible jump. A bounce plays on landing.
- **Slam stop is built in.** Every wait between reels goes through `Slam.wait()`, so pressing STOP resolves
  them all at once.
- **Teardown is clean.** All delays use GSAP, so `gsap.globalTimeline.clear()` stops pending async flows when
  you leave a game, and nothing leaks into the next scene.
- **Responsive.** Scenes are designed at 1280×720 and letterbox-scaled to any window.
- **Code splitting.** Each game is a lazy `import()` loaded from the lobby.

## Ideas for next steps

- Swap procedural symbols for a TexturePacker spritesheet (`Assets.load`) and Spine animations
- Sound with Howler.js (reel stop ticks, win roll-up loop)
- Portrait layout for mobile
- Unit tests (Vitest) for `paylines.ts` and `findClusters`
- A real backend (Node/WebSocket) replacing the mock servers
