# 浮空绿洲：云屿工坊（Skyward Oasis: Cloudstead）

**Skyward Oasis: Cloudstead（浮空绿洲：云屿工坊）** is a 3D floating-island eco-engineering, resource management, and weather-defense strategy game built with **TypeScript**, **Three.js v0.170 (WebGL2)**, **Vite v6**, and a decoupled 60 Hz fixed-timestep deterministic simulation core.

You command an elevated 16×16 stepped floating island centered around a `2×2` **Central Eco-Core Sanctuary（生态中枢核心）**. Harvest floating stone (`stone` 浮石) and dew springs (`water` 净水), balance wind-generated electrical power (`power` 风电), construct Dew Towers, Wind Turbines, Windbreak Walls, and Eco Purifiers, endure 3 escalating **Clear Sky <-> Dust Storm** cycles, and charge the **Eco-Dome（生态穹顶）** to `100%` without letting the Eco-Core collapse or water reserves stay depleted.

## Directory Map

```text
<repo-root>/
├── .gitignore                                # Excludes node_modules, dist, dist-core, logs, .env
├── .nvmrc                                    # Node.js 22 pin
├── LICENSE                                   # MIT License
├── PROVENANCE_AND_LICENSE.md                 # AI training/eval grant, zero-PII & OSS license table
├── UNIQUENESS_DECLARATION.md                 # Originality declaration for ClawHunt Order #15275
├── ENVIRONMENT.md                            # Clean Linux + Node 22 + SwiftShader WebGL2 setup guide
├── README.md                                 # Project overview, directory map, quick-start, REQ matrix
├── 01_spec/
│   ├── ORIGINAL_REQUIREMENTS.md              # Canonical REQ-01..REQ-12 requirements & telemetry spec
│   └── ISLAND_BALANCE_SPEC.md                # Exact 16x16 map, economy, structures & 3-cycle storm math
├── 02_starter/                               # Runnable Three.js v0.170 starter scaffold (with TODOs)
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── index.html                            # Inline SVG data-URI favicon, zero external CDNs
│   ├── README_STARTER.md
│   └── src/
│       ├── data/
│       │   ├── island_map.json               # 16x16 stepped elevation, 2x2 core, 12 seeded deposits
│       │   └── structures.json               # 4 structure costs, HP, power, radius, repair/refund params
│       ├── core/
│       │   ├── types.ts                      # Canonical state, telemetry, grid & structure types
│       │   └── oasisSim.ts                   # 60 Hz FIXED_DT simulation stub with TODO(REQ-xx) hooks
│       ├── render/
│       │   └── threeIslandScene.ts           # Runnable WebGL2 16x16 island + core + 12 deposits skeleton
│       └── main.ts                           # Starter bootstrap, HUD guidance, render loop
├── 03_reference_solution/                    # Complete, verified Three.js WebGL2 reference implementation
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.json
│   ├── tsconfig.core.json                    # Compiles headless simulation core to dist-core/
│   ├── vite.config.ts
│   ├── index.html
│   └── src/
│       ├── styles.css                        # Glassmorphic HUD, progress bars & modal styling
│       ├── data/
│       │   ├── island_map.json
│       │   ├── structures.json
│       │   └── gameData.ts                   # Typed ESM mirror for Vite & headless dist-core/
│       ├── core/
│       │   ├── types.ts
│       │   ├── prng.ts
│       │   └── oasisSim.ts
│       ├── audio/
│       │   └── synthAudio.ts                 # Procedural Web Audio synthesizer with safe mute toggle
│       ├── render/
│       │   ├── proceduralMeshes.ts           # Low-poly island, core dome, deposits, structures & clouds
│       │   └── threeIslandScene.ts           # Full 3D scene, raycasting, camera controls & storm FX
│       ├── ui/
│       │   └── hudController.ts              # Interactive HUD, progress bars & victory/defeat overlay
│       ├── telemetry/
│       │   └── debugBridge.ts                # Frozen window.__GAME_STATE__ & window.__GAME_API__ bridge
│       └── main.ts                           # 60 Hz simulation loop, controls & module bootstrap
└── 04_verification/                          # Automated core + CDP WebGL2 verification & evidence
    ├── test_core.mjs                         # Deterministic 60 Hz core simulation test suite
    ├── test_e2e.mjs                          # Headless Chromium SwiftShader WebGL2 E2E CDP suite
    ├── core_report.json                      # Core test execution report
    ├── e2e_report.json                       # E2E WebGL2 test execution report
    ├── agent_playtest_plan.md                # Structured playtest checklist covering REQ-01..REQ-12
    ├── rubric.json                           # Binary Yes/No scoring rubric mapped to REQ-01..REQ-12 (G01..G12)
    ├── dev_log.md                            # Engineering and verification log
    └── artifacts/
        └── *.png                             # Captured 1280x720 WebGL2 verification screenshots
```

## Quick-Start Commands

### 1. Run the Starter Scaffold (`02_starter`)

```bash
cd <repo-root>/02_starter
npm ci
npm run typecheck
npm run build
npm run dev
```

### 2. Run the Reference Solution (`03_reference_solution`)

```bash
cd <repo-root>/03_reference_solution
npm ci
npm run typecheck
npm run build:core
npm run build
npm run dev
```

### 3. Run Verification Tests (`04_verification`)

```bash
cd <repo-root>
node 04_verification/test_core.mjs
node 04_verification/test_e2e.mjs
```

## Controls Summary

| Input | Action |
| :--- | :--- |
| `1` / `2` / `3` / `4` | Select structure blueprint: `1=dew_tower`, `2=wind_turbine`, `3=windbreak_wall`, `4=eco_purifier` |
| `Escape` | Switch to Harvest / Inspect mode (click `stone_outcrop` or `dew_spring` for `+14` resource) |
| Left Click | Place selected structure on valid tile, harvest resource node, or select existing structure |
| `X` (or HUD Demolish) | Demolish selected structure for `50%` `stone` and `water` refund |
| `F` (or HUD Repair) | Spend `{ stone: 10, water: 5 }` to repair selected structure (`+60 HP`) or Eco-Core (`+80 HP`) |
| `W` `A` `S` `D` | Pan camera smoothly across the 16×16 floating island |
| `Q` / `E` | Orbit camera yaw counter-clockwise / clockwise |
| Mouse Wheel | Zoom camera in / out |
| `M` (or HUD Mute) | Toggle procedural Web Audio mute state |
| `R` (or HUD Restart) | Reset island state cleanly to Cycle 1 defaults |

## Requirements Traceability (`REQ-01` .. `REQ-12`)

| ID | Summary |
| :--- | :--- |
| `REQ-01` | Three.js v0.170 WebGL2 3D floating island renders non-blank (`stdLum >= 12.0`) at `1280×720` with zero console/page/network/external errors under SwiftShader WebGL2. |
| `REQ-02` | 3D Raycaster tile hover displays valid/invalid placement highlight (green/red) and camera responds deterministically to `WASD` pan, `Q/E` orbit yaw, and wheel zoom. |
| `REQ-03` | Clicking `stone_outcrop` / `dew_spring` in harvest mode (`Escape`) increments `stone` / `water` by `+14`, and `dew_tower` passively generates water (`+3.6/s`, or `+4.8/s` on/adjacent to `dew_spring`). |
| `REQ-04` | All 4 structures (`dew_tower`, `wind_turbine`, `windbreak_wall`, `eco_purifier`) support cost-validated placement and `X` demolition with `50%` resource refund and tile release. |
| `REQ-05` | Power deficit (`powerSupply < powerDemand`) applies exact `-50%` (`0.5×`) output penalty to `dew_tower` and `eco_purifier`; adding a `wind_turbine` restores `1.0×` efficiency. |
| `REQ-06` | 3-cycle Clear Sky (`20s`) <-> Dust Storm (`22s`) shifts scene lighting & particles measurably and applies storm durability abrasion (`8 / 10 / 12 HP/s`) to unshielded structures and Core. |
| `REQ-07` | `windbreak_wall` shields all structures and the Central Eco-Core within radius `3.0` tiles, reducing Dust Storm durability wear by exact `60%` (`× 0.40` damage taken). |
| `REQ-08` | Repair (`F` or HUD Repair) deducts `{ stone: 10, water: 5 }` and restores `+60 HP` to the selected damaged structure (or `+80 HP` to the damaged Eco-Core), clamped to `maxHp`. |
| `REQ-09` | Charging the Eco-Dome to `domeProgress >= 100` on Cycle 3 (`cycle >= 3` or `stormsSurvived >= 3`) transitions `phase` to `'victory'`. |
| `REQ-10` | `coreHp <= 0` (`defeatReason = 'core_collapsed'`) or `waterDepletedSec >= 6.0` (`defeatReason = 'water_depleted'`) transitions `phase` to `'defeat'`. |
| `REQ-11` | Restart (`R` or HUD Restart) cleanly resets all state to Cycle 1 defaults (`coreHp=400`, `domeProgress=0`, `structureCount=0`, `resources={stone:140, water:100}`). |
| `REQ-12` | Procedural Web Audio synthesizer supports mute toggle (`M` or HUD Mute), flipping `muted` cleanly with zero audio exceptions in headless Chromium. |
