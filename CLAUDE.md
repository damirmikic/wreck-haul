# Scrap Hauler

## Stack
- Vite + TypeScript + top-down 2D HTML5 Canvas + procedural Web Audio API
- Controls: Desktop (`WASD`/Arrows + `Space`/`Shift` Nitro + mouse drag) + Mobile (floating multi-touch virtual joystick + `⚡ NITRO` button)
- Persistence: CrazyGames Data SDK v3 with safe `localStorage` fallback (`scrap_hauler_save`)

## Budget & Targets
- Total initial load: < 5 MB (currently ~100 KB / ~30 KB gzipped)
- Browser target: `['es2020', 'safari14', 'chrome87', 'firefox78']`
- Ads: Disabled for CrazyGames Basic Launch (`VITE_ENABLE_ADS=true` when monetizing)

## Commands
- `npm run dev` — local dev server
- `npm run build` — standard production build (`dist/`)
- `npm run build:crazygames` — CrazyGames SDK v3 build (`dist-crazygames/`)
- `npm run package:crazygames` — build + zip `scrap-hauler-crazygames.zip` for CrazyGames QA Tool
- `npm run preview` — test production build
- `node scripts/sim-pacing.mjs` — simulate economy pacing across Zones 1–4

## Architecture
- `src/config.ts` — single source of truth for storage keys, upgrade caps, economy & physics tuning
- `src/main.ts` — crash-safe fixed-timestep loop (`60 Hz` + 120/144 Hz interpolation), visibility & modal pause
- `src/state.ts` — versioned/validated saves, truck tiers, addons, Mega-Project, Prestige (`★`)
- `src/input.ts` — iframe-safe keyboard, multi-touch pointer joystick, Nitro boost
- `src/physics/` — `truck.ts`, `chain.ts` (magnet lock, deterministic sway, self-chain collision)
- `src/world/` — `zones.ts` (4 biomes, Golden Wrecks, crates, Highway boost), `pads.ts`, `drones.ts`, `bots.ts`, `art.ts`, `vfx.ts`, `renderer.ts`
- `src/ui/` — `title.ts`, `hud.ts`, `daily.ts`, `addons.ts`, `hazard.ts`, `victory.ts`
- `src/audio/sfx.ts` — procedural Web Audio SFX, background loop, mute & nitro buttons
- `src/sdk/portal.ts` — CrazyGames SDK v3 adapter (`loadingStart`/`Stop`, `gameplayStart`/`Stop`, `happytime`, `data`, `ad`)

## Rules
- One small feature per commit (`feat: ...` / `fix: ...`).
- Keep canvas viewport-locked (`100vw x 100dvh`, `touch-action: none`).
- Zero heavy runtime dependencies. Verify `dist-crazygames/` size after major changes.
