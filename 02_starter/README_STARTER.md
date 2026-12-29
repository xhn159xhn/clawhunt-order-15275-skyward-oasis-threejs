# Skyward Oasis: Cloudstead — Starter Scaffold (`02_starter`)

This directory provides a clean, runnable, offline-ready **Three.js v0.170 + TypeScript + Vite** starter scaffold for **《浮空绿洲：云屿工坊（Skyward Oasis: Cloudstead）》**.

## What Is Already Included

- **Canonical Data Tables**:
  - `src/data/island_map.json`: Exact 16×16 stepped floating island elevation tiers (`0.0`, `0.25`, `0.5`), central `2×2` Eco-Core Sanctuary (`(7,7), (8,7), (7,8), (8,8)`, `400 HP`), 12 deterministic resource deposits (`6 stone_outcrop`, `6 dew_spring`), and 3-cycle weather parameters.
  - `src/data/structures.json`: Exact stats for all 4 building types (`dew_tower`, `wind_turbine`, `windbreak_wall`, `eco_purifier`), demolish `50%` refund factor, and `{ stone: 10, water: 5 }` repair parameters.
- **Core Simulation Interface (`src/core/types.ts`, `src/core/oasisSim.ts`)**:
  - 60 Hz fixed-timestep loop constant (`FIXED_DT = 1 / 60`).
  - Strongly typed state & `GameStateSnapshot` definitions matching `01_spec/ORIGINAL_REQUIREMENTS.md`.
  - Stubbed methods annotated with `TODO(REQ-02)` through `TODO(REQ-12)`.
- **Runnable 3D WebGL2 Scene (`src/render/threeIslandScene.ts`, `src/main.ts`)**:
  - Renders the 16×16 stepped floating island, central `2×2` Eco-Core crystal sanctuary, all 12 seeded resource nodes, floating under-rock mass, and starter HUD instructions cleanly with zero external network calls.

## Commands

```bash
npm ci
npm run typecheck
npm run build
npm run dev
```

## Implementation Checklist

Follow `../01_spec/ORIGINAL_REQUIREMENTS.md` and `../01_spec/ISLAND_BALANCE_SPEC.md` to complete all `TODO(REQ-xx)` items:

1. `REQ-02`: Add Three.js `Raycaster` tile picking, valid/invalid hover highlight cursor, and deterministic `WASD` / `Q/E` / `Wheel` camera controller.
2. `REQ-03`: Implement manual harvest (`+14 stone` / `+14 water`) and passive `dew_tower` water generation (`+3.6/s` or `+4.8/s` near `dew_spring`).
3. `REQ-04`: Implement cost-checked placement for all 4 structures and `X` demolition with `50%` refund.
4. `REQ-05`: Implement live `powerSupply` vs `powerDemand` calculation and `-50%` deficit penalty.
5. `REQ-06` & `REQ-07`: Implement 3-cycle Clear Sky (`20s`) <-> Dust Storm (`22s`) lighting/particle transitions, abrasion wear (`8 / 10 / 12 HP/s`), and `windbreak_wall` radius `3.0` protection (`-60%` wear).
6. `REQ-08`: Implement field repair (`F`, `{ stone: 10, water: 5 }` -> `+60 HP` structure / `+80 HP` Core).
7. `REQ-09` .. `REQ-11`: Implement Eco-Dome victory (`domeProgress >= 100 && (cycle >= 3 || stormsSurvived >= 3)`), defeat (`coreHp <= 0 || waterDepletedSec >= 6.0`), and full restart (`R`).
8. `REQ-12`: Add procedural Web Audio synthesizer with safe mute toggle (`M`).
