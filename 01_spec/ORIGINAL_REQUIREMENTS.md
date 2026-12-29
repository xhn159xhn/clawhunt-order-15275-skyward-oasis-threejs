# Original Requirements Specification — Skyward Oasis: Cloudstead（浮空绿洲：云屿工坊）

- **Order ID**: ClawHunt Order #15275
- **Title**: 浮空绿洲：云屿工坊（Skyward Oasis: Cloudstead）
- **Engine & Toolchain**: TypeScript `^5.7.0`, Three.js `^0.170.0` (WebGL2), Vite `^6.0.0`, Node.js `22` (`.nvmrc`)
- **Architecture**: Decoupled 60 Hz fixed-timestep headless simulation (`FIXED_DT = 1 / 60`) + Three.js WebGL2 3D renderer + interactive HUD + procedural Web Audio synthesizer. Zero external CDNs, zero login/cloud dependencies.

---

## 1. Core Gameplay Vision

The player manages a `16×16` stepped floating island anchored by a central `2×2` **Eco-Core Sanctuary（生态中枢核心）**. Starting with limited floating stone (`stone`) and purified water (`water`), the player manually harvests seeded outcrops and springs, builds an interdependent network of water collection, wind power, storm windbreaks, and eco-purifiers, endures 3 escalating Clear Sky <-> Dust Storm cycles, and stabilizes the island's **Eco-Dome（生态穹顶）** to `100%`.

---

## 2. Functional Requirements (`REQ-01` .. `REQ-12`)

### `REQ-01` — WebGL2 3D Floating Island Rendering & Clean Boot
- Renders the `16×16` stepped floating island, central `2×2` Eco-Core Sanctuary, 12 seeded resource nodes, sky dome/backdrop, and HUD inside a `1280×720` WebGL2 viewport using Three.js `v0.170`.
- Must render a non-blank, high-contrast 3D scene (`stdLum >= 12.0`) under headless Chromium with ANGLE SwiftShader WebGL2.
- Zero `console.error`, zero uncaught `pageerror`, zero failed network requests (including inline SVG data-URI favicon to avoid `/favicon.ico` 404), and zero external CDN calls.

### `REQ-02` — 3D Raycaster Tile Hover & Deterministic Camera Controls
- Moving the pointer over the 3D island casts a Three.js `Raycaster` onto the stepped `16×16` grid, updating `hoveredTile` and displaying a visual tile cursor highlighted **green** when valid for placement/interaction or **red** when blocked/out-of-bounds/unaffordable.
- Camera responds deterministically to:
  - `W` / `A` / `S` / `D`: pan camera target (`targetX`, `targetZ`) along the island plane.
  - `Q` / `E`: orbit camera yaw (`yaw`) counter-clockwise / clockwise.
  - Mouse Wheel: zoom camera distance (`zoom`) within clamped bounds.

### `REQ-03` — Manual Node Harvesting & Passive Dew Generation
- Switching to harvest/inspect mode (`Escape`) and clicking any of the 6 `stone_outcrop` tiles increments `resources.stone` by `+14`.
- Clicking any of the 6 `dew_spring` tiles increments `resources.water` by `+14`.
- Placing a `dew_tower` passively generates `+3.6 water/s` (`+4.8 water/s` when placed on or orthogonally adjacent to a `dew_spring`), offsetting the Eco-Core's water upkeep (`1.2 water/s` in Clear Sky, `2.4 water/s` in Dust Storm).

### `REQ-04` — 4-Structure Placement & 50% Refund Demolition
- Supports selecting (`1`–`4` keys or HUD buttons) and placing all 4 building types on valid unoccupied non-core tiles:
  1. `dew_tower`（集露水塔, key `1`）: cost `{ stone: 25, water: 0 }`
  2. `wind_turbine`（风力涡轮, key `2`）: cost `{ stone: 30, water: 10 }`
  3. `windbreak_wall`（护风屏障墙, key `3`）: cost `{ stone: 20, water: 0 }`
  4. `eco_purifier`（生态净化节点, key `4`）: cost `{ stone: 45, water: 25 }`
- Placement immediately deducts cost, marks the tile occupied, and recomputes `powerSupply`, `powerDemand`, `powerDeficit`, and `shielded` status. Invalid placements set `lastRejectionReason` without modifying resources.
- Selecting a built structure and pressing `X` (or HUD Demolish) removes the structure, frees the tile, refunds exact `50%` of its stone and water costs (`Math.floor(cost * 0.5)`), and recomputes power and shield coverage.

### `REQ-05` — Power Grid Balance & `-50%` Power Deficit Penalty
- Central Eco-Core provides `+2` base passive `powerSupply`.
- `wind_turbine` adds `+5` `powerSupply` during Clear Sky (`+7` during Dust Storm high wind).
- `dew_tower` requires `2` `powerDemand`; `eco_purifier` requires `3` `powerDemand`.
- Whenever `powerSupply < powerDemand`, `powerDeficit` becomes `true`, imposing an exact `-50%` (`0.5×`) output efficiency multiplier on every `dew_tower` and `eco_purifier`.
- Constructing a `wind_turbine` so that `powerSupply >= powerDemand` clears `powerDeficit` (`false`) and immediately restores `1.0×` output efficiency.

### `REQ-06` — 3-Cycle Clear Sky <-> Dust Storm Weather & Abrasion System
- Runs 3 weather cycles (`cycle = 1..3`), each consisting of **Clear Sky (`clear`, `20s`)** followed by **Dust Storm (`storm`, `22s`)**.
- Clear Sky features bright turquoise sky, warm sunlight, `stormIntensity = 0`, zero storm wear, and `1.2 water/s` base upkeep.
- Dust Storm transitions to amber dust atmosphere, dusty orange directional light, intensified wind/sand particles (`stormIntensity = 1.0`, producing a measurable visual change on the canvas), `2.4 water/s` base upkeep, and storm durability abrasion on all unshielded structures and the unshielded Eco-Core:
  - Cycle 1: `8.0 HP/s`
  - Cycle 2: `10.0 HP/s`
  - Cycle 3: `12.0 HP/s`
- Any structure whose HP reaches `0` collapses and is removed from the grid, freeing its tile and updating power/shield totals.

### `REQ-07` — Windbreak Wall Radius `3.0` Protection (`-60%` Wear)
- Every intact `windbreak_wall` creates a windbreak shelter zone of radius `3.0` tiles covering all structures and the Central Eco-Core within distance `<= 3.0`.
- Protected structures (`shielded: true`) and the protected Eco-Core (`coreShielded: true`) take exact **`60%` less storm abrasion damage** (`× 0.40` damage multiplier: `3.2 / 4.0 / 4.8 HP/s` across Cycles 1 / 2 / 3).

### `REQ-08` — Structure & Core Field Repair
- Pressing `F` (or clicking the HUD Repair button) deducts `{ stone: 10, water: 5 }` and restores durability:
  - If a damaged structure is selected (`hp < maxHp`): restores `+60 HP` (clamped to `maxHp`).
  - If no structure is selected (or the Core is selected) and `coreHp < coreMaxHp`: restores `+80 HP` to the Central Eco-Core (clamped to `coreMaxHp`).
- Rejects repair with an informative `lastRejectionReason` if resources are insufficient or the target is already at full durability.

### `REQ-09` — Eco-Dome Restoration Victory Condition
- Each operational `eco_purifier` charges `domeProgress` at `+2.4%/s` (`+1.2%/s` during `powerDeficit === true`), clamped to `100`.
- When `domeProgress >= 100` AND (`cycle >= 3` OR `stormsSurvived >= 3`), `phase` transitions to `'victory'` and displays the Victory summary overlay.

### `REQ-10` — Structural Collapse & Water Depletion Defeat Conditions
- If `coreHp <= 0`, `phase` transitions immediately to `'defeat'` with `defeatReason = 'core_collapsed'`.
- If `resources.water <= 0` continuously, `waterDepletedSec` accumulates; once `waterDepletedSec >= 6.0`, `phase` transitions to `'defeat'` with `defeatReason = 'water_depleted'`. Restoring `resources.water > 0` resets `waterDepletedSec` to `0`.

### `REQ-11` — Clean Full-State Restart
- Pressing `R` (or clicking the HUD Restart button) resets the entire simulation and visual scene cleanly back to Cycle 1 defaults:
  - `phase = 'playing'`, `defeatReason = null`
  - `cycle = 1`, `weather = 'clear'`, `weatherTimer = 20`, `stormsSurvived = 0`, `stormIntensity = 0`
  - `coreHp = 400`, `coreMaxHp = 400`, `domeProgress = 0`, `waterDepletedSec = 0`
  - `resources = { stone: 140, water: 100 }`
  - `structureCount = 0` (all built structures removed), camera and deterministic PRNG seed restored cleanly.

### `REQ-12` — Procedural Web Audio Synthesizer & Safe Mute Toggle
- Uses Web Audio API procedural synthesis (oscillators/noise envelopes) for placement, harvesting, repair, demolition, weather transitions, and victory/defeat cues—with zero external audio files.
- Pressing `M` (or clicking the HUD Mute button) cleanly flips `muted` (`true <-> false`) with zero audio exceptions in headless Chromium or restricted autoplay contexts.

---

## 3. Read-Only Telemetry & Verification Bridge

To support deterministic verification without coupling tests to private internals, the runtime exposes:

### `window.__GAME_STATE__` (Read-Only Frozen Snapshot, updated every frame)
```ts
{
  phase: 'playing' | 'victory' | 'defeat',
  defeatReason: null | 'core_collapsed' | 'water_depleted',
  cycle: number,
  weather: 'clear' | 'storm',
  weatherTimer: number,
  stormsSurvived: number,
  stormIntensity: number,
  muted: boolean,
  selectedBuildType: 'dew_tower' | 'wind_turbine' | 'windbreak_wall' | 'eco_purifier' | null,
  hoveredTile: { tx: number; tz: number; valid: boolean } | null,
  selectedTile: { tx: number; tz: number } | null,
  camera: { yaw: number; zoom: number; targetX: number; targetZ: number },
  resources: { stone: number; water: number },
  powerSupply: number,
  powerDemand: number,
  powerDeficit: boolean,
  coreHp: number,
  coreMaxHp: number,
  coreShielded: boolean,
  waterDepletedSec: number,
  domeProgress: number,
  structureCount: number,
  structuresByType: {
    dew_tower: number,
    wind_turbine: number,
    windbreak_wall: number,
    eco_purifier: number
  },
  shieldedStructureCount: number,
  damagedStructureCount: number,
  lastRejectionReason: string | null,
  tick: number,
  seed: number
}
```

### `window.__GAME_API__` (Deterministic Synchronization & Projection Bridge)
- `setSeed(n: number): void`
- `stepTicks(n: number): void`
- `projectTileToScreen(tx: number, tz: number): { x: number; y: number } | null`
- `getButtonPos(id: string): { x: number; y: number } | null`
- `triggerFastForwardToStorm(cycleNum?: number): void`
- `triggerFastForwardToClear(cycleNum?: number): void`
- `reset(seed?: number): void`
