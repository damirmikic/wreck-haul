# Scrap Hauler

## Stack
- Vite + TypeScript + top-down 2D HTML5 Canvas + Web Audio API
- Controls: Desktop (WASD/Arrows + mouse drag) + Mobile (floating virtual joystick)
- Persistence: localStorage (CrazyGames Data SDK stubbed in `src/sdk/portal.ts`)

## Budget & Targets
- Total initial load: < 5 MB (Poki < 8 MB, CrazyGames <= 20 MB mobile)
- Load time: ~1–2s on desktop/mobile; < 10s on 4GB Chromebook
- Ads: Disabled for Basic Launch; hooks stubbed in `src/sdk/portal.ts`

## Commands
- `npm run dev` — local dev server
- `npm run build` — production build (`dist/`)
- `npm run preview` — test production build

## Architecture
- `src/main.ts` — fixed-timestep loop
- `src/state.ts` — state, upgrade formulas, localStorage save/load
- `src/input.ts` — keyboard, pointer drag, virtual joystick
- `src/physics/` — `truck.ts`, `chain.ts` (magnet lock + swaying chain)
- `src/world/` — `zones.ts`, `pads.ts`, `renderer.ts`
- `src/ui/` — `hud.ts`, `daily.ts`
- `src/audio/sfx.ts` — procedural/compressed SFX + loop
- `src/sdk/portal.ts` — CrazyGames/Poki adapter stub

## Rules
- One small feature per commit (`feat: ...`).
- Keep canvas viewport-locked (`100vw x 100vh`, `touch-action: none`).
- Zero heavy runtime dependencies. Verify `dist/` size after major changes.
