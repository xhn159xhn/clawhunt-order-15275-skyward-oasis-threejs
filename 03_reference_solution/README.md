# Skyward Oasis: Cloudstead (浮空绿洲：云屿工坊) — Reference Solution

100% offline 3D floating-island survival & base-building web game built with **Three.js v0.170**, **TypeScript 5.7**, and **Vite 6**.

## Quick Start

```bash
npm ci
npm run typecheck
npm run build
npm run build:core
npm run dev
```

## Core Architecture

- `src/data/` — Canonical 16×16 island layout (`island_map.json`), structure catalog (`structures.json`), and typed ESM data module (`gameData.ts`).
- `src/core/` — 100% zero-DOM deterministic 60Hz simulation engine (`oasisSim.ts`, `prng.ts`, `types.ts`) compiled cleanly to Node 22 ESM via `npm run build:core`.
- `src/render/` — Procedural low-poly 3D floating island, Eco-Core Sanctuary, scaling Eco-Dome hemisphere, resource deposits, 4 animated structure models, Raycaster tile picking, and Clear Sky <-> Dust Storm atmospheric transitions (`proceduralMeshes.ts`, `threeIslandScene.ts`).
- `src/audio/` — Offline Web Audio API procedural sound synthesizer (`synthAudio.ts`).
- `src/ui/` — Glassmorphic tactical HUD with Core HP & Eco-Dome progress bars, build/action dock, inspector bar, and Victory/Defeat modal (`hudController.ts`).
- `src/telemetry/` — Read-only frozen `window.__GAME_STATE__` snapshot and `window.__GAME_API__` bridge (`debugBridge.ts`).

## Controls

| Input | Action |
|---|---|
| `1` – `4` | Select structure (`1` Dew Tower, `2` Wind Turbine, `3` Windbreak Wall, `4` Eco Purifier) |
| `Esc` | Harvest / Select mode |
| Left Click | Place structure / Harvest deposit (`+14`) / Select tile |
| `F` | Repair selected structure (`+60 HP`) or Eco-Core (`+80 HP`) for 10 Stone, 5 Water |
| `X` | Demolish selected structure (50% Stone/Water refund) |
| `WASD` | Pan camera |
| `Q` / `E` | Orbit camera yaw |
| Mouse Wheel | Zoom camera |
| `M` | Toggle Web Audio mute |
| `R` | Restart to Cycle 1 |
