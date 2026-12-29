# Island Balance Specification — Skyward Oasis: Cloudstead（浮空绿洲：云屿工坊）

This specification defines every canonical numeric constant used by `02_starter`, `03_reference_solution`, and `04_verification`. All simulation arithmetic runs at a fixed timestep of `FIXED_DT = 1 / 60` seconds (`60 Hz`).

---

## 1. 16×16 Stepped Floating Island Geometry

- **Grid Dimensions**: `16` columns (`tx = 0..15`) × `16` rows (`tz = 0..15`), tile size `1.0` world unit.
- **World Coordinate Mapping**: Tile `(tx, tz)` center is located at:
  - `worldX = tx - 7.5`
  - `worldY = elevation(tx, tz)`
  - `worldZ = tz - 7.5`

### Elevation Tiers

| Tier | Tile Coordinate Condition | Elevation `y` | Description |
| :--- | :--- | :---: | :--- |
| Outer Ring | `tx <= 1 \|\| tx >= 14 \|\| tz <= 1 \|\| tz >= 14` | `0.00` | Windward rim terrace |
| Mid Terrace | All tiles not in Outer Ring and not in Inner Sanctuary | `0.25` | Main engineering terrace |
| Inner Sanctuary | `tx >= 5 && tx <= 10 && tz >= 5 && tz <= 10` | `0.50` | Elevated central plateau |

### Central Eco-Core Sanctuary（生态中枢核心）

- **Footprint**: Immutable `2×2` block occupying tiles `(7, 7)`, `(8, 7)`, `(7, 8)`, `(8, 8)` (all at elevation `y = 0.50`).
- **Durability**: `coreHp = 400`, `coreMaxHp = 400`.
- **Passive Power Output**: `+2` base `powerSupply`.
- **Passive Water Upkeep**:
  - Clear Sky (`clear`): `-1.2 water/s`
  - Dust Storm (`storm`): `-2.4 water/s`

---

## 2. Deterministic Resource Deposits (12 Seeded Nodes)

Manual harvesting in Harvest Mode (`Escape` + click deposit tile) grants **`+14`** of the corresponding resource (`stone` or `water`). Deposits are persistent deterministic nodes defined in `src/data/island_map.json`.

| Deposit Type | Resource | Manual Harvest | Count | Exact Tile Coordinates `(tx, tz)` |
| :--- | :--- | :---: | :---: | :--- |
| `stone_outcrop`（浮石矿脉） | `stone` | `+14 stone` | 6 | `(4, 4)`, `(11, 4)`, `(4, 11)`, `(11, 11)`, `(2, 7)`, `(13, 8)` |
| `dew_spring`（凝露泉眼） | `water` | `+14 water` | 6 | `(5, 7)`, `(10, 8)`, `(7, 4)`, `(8, 11)`, `(3, 9)`, `(12, 6)` |

---

## 3. Starting Economy & Resource Rules

| Parameter | Value | Notes |
| :--- | :---: | :--- |
| Starting `stone` | `140` | Floating stone for construction & repair |
| Starting `water` | `100` | Purified water for construction, upkeep & repair |
| Initial `powerSupply` | `2` | Supplied passively by Central Eco-Core |
| Initial `powerDemand` | `0` | Increases when `dew_tower` or `eco_purifier` is built |
| `powerDeficit` condition | `powerSupply < powerDemand` | Applies `× 0.50` (`-50%`) multiplier to `dew_tower` & `eco_purifier` |
| Water Floor | `0` | Clamped at `>= 0`; while `water <= 0`, `waterDepletedSec` increments |
| Water Depletion Defeat Threshold | `6.0 s` | Continuous seconds at `water <= 0` triggers `'defeat'` (`water_depleted`) |

---

## 4. Structure Specifications (`src/data/structures.json`)

| Type ID | Display Name | Hotkey | Cost (`stone` / `water`) | `maxHp` | Power Supply | Power Demand | Primary Output / Effect | Power Deficit Effect |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- | :--- |
| `dew_tower` | 集露水塔 | `1` | `25` / `0` | `110` | `0` | `2` | `+3.6 water/s` (`+4.8 water/s` on or orthogonally adjacent to `dew_spring`) | `-50%` (`+1.8` / `+2.4 water/s`) |
| `wind_turbine` | 风力涡轮 | `2` | `30` / `10` | `100` | `+5` (`+7` in `storm`) | `0` | Supplies electrical power; boosted during Dust Storm high winds | Unaffected |
| `windbreak_wall` | 护风屏障墙 | `3` | `20` / `0` | `220` | `0` | `0` | Shields structures & Core within radius `3.0` tiles (`-60%` storm wear, `× 0.40` taken) | Unaffected |
| `eco_purifier` | 生态净化节点 | `4` | `45` / `25` | `140` | `0` | `3` | Charges Eco-Dome at `+2.4%/s` | `-50%` (`+1.2%/s`) |

### Structure Operations

| Operation | Hotkey / Trigger | Cost / Refund | Effect |
| :--- | :--- | :--- | :--- |
| **Place** | `1`–`4` + Click valid tile | Deducts `{ stone, water }` | Occupies tile, recomputes `powerSupply`, `powerDemand`, `powerDeficit`, and `shielded` coverage immediately |
| **Demolish** | Select structure + `X` | Refunds `Math.floor(cost * 0.5)` (`50%`) of `stone` and `water` | Removes structure, frees tile, recomputes power & shield coverage |
| **Repair (Structure)** | Select damaged structure + `F` | Costs `{ stone: 10, water: 5 }` | Restores `+60 HP` (clamped to `maxHp`) |
| **Repair (Eco-Core)** | No structure selected (or Core targeted) + `F` | Costs `{ stone: 10, water: 5 }` | Restores `+80 HP` to Central Eco-Core (clamped to `coreMaxHp = 400`) |

### Demolish Refund Table (`50%`)

| Structure Type | Build Cost (`stone` / `water`) | Demolish Refund (`stone` / `water`) |
| :--- | :---: | :---: |
| `dew_tower` | `25` / `0` | `12` / `0` |
| `wind_turbine` | `30` / `10` | `15` / `5` |
| `windbreak_wall` | `20` / `0` | `10` / `0` |
| `eco_purifier` | `45` / `25` | `22` / `12` |

### Windbreak Coverage Rule
- Distance from a `windbreak_wall` at `(wx, wz)` to a structure at `(tx, tz)`: Euclidean distance `Math.hypot(tx - wx, tz - wz) <= 3.0` (equivalently checked against any of the 4 Core tiles `(7,7), (8,7), (7,8), (8,8)` for `coreShielded`).
- An intact `windbreak_wall` at `(wx, wz)` shields all other structures at `(tx, tz)` where `Math.hypot(tx - wx, tz - wz) <= 3.0` (`shielded: true`), and shields the Central Eco-Core (`coreShielded: true`) whenever any of the 4 Core tiles `(7,7), (8,7), (7,8), (8,8)` lies within distance `<= 3.0`. A standalone `windbreak_wall` does not self-shield unless another intact `windbreak_wall` is within radius `3.0`. Every shielded target receives exact `60%` reduced Dust Storm abrasion (`× 0.40` damage taken).

---

## 5. 3-Cycle Clear Sky <-> Dust Storm Weather Schedule

| Cycle | Clear Sky Duration | Dust Storm Duration | Clear Upkeep | Storm Upkeep | Unshielded Storm Wear | Shielded Storm Wear (`× 0.40`) |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Cycle `1` | `20.0 s` | `22.0 s` | `-1.2 water/s` | `-2.4 water/s` | `8.0 HP/s` | `3.2 HP/s` |
| Cycle `2` | `20.0 s` | `22.0 s` | `-1.2 water/s` | `-2.4 water/s` | `10.0 HP/s` | `4.0 HP/s` |
| Cycle `3` | `20.0 s` | `22.0 s` | `-1.2 water/s` | `-2.4 water/s` | `12.0 HP/s` | `4.8 HP/s` |

- At the end of each Dust Storm (`weatherTimer <= 0` while `weather === 'storm'`), `stormsSurvived` increments by `1`, `weather` transitions back to `'clear'`, `weatherTimer` resets to `20.0`, and `cycle` advances (`1 -> 2 -> 3`, capped/continuing cleanly after Cycle 3 if `domeProgress < 100`).
- During Clear Sky (`weather === 'clear'`), `stormIntensity = 0.0` and storm abrasion damage is `0`.
- During Dust Storm (`weather === 'storm'`), `stormIntensity = 1.0`, every `wind_turbine` boosts power output from `+5` to `+7`, and every structure reaching `hp <= 0` collapses and is removed.

---

## 6. Victory, Defeat & Reset Conditions

| Outcome | Trigger Condition | State Transition |
| :--- | :--- | :--- |
| **Victory** | `domeProgress >= 100 && (cycle >= 3 \|\| stormsSurvived >= 3)` | `phase = 'victory'`, `domeProgress` clamped at `100` |
| **Defeat (Core Collapsed)** | `coreHp <= 0` | `phase = 'defeat'`, `defeatReason = 'core_collapsed'`, `coreHp` clamped at `0` |
| **Defeat (Water Depleted)** | `waterDepletedSec >= 6.0` | `phase = 'defeat'`, `defeatReason = 'water_depleted'` |
| **Restart (`R` / HUD)** | User invokes Reset | `phase = 'playing'`, `defeatReason = null`, `cycle = 1`, `weather = 'clear'`, `weatherTimer = 20`, `stormsSurvived = 0`, `coreHp = 400`, `domeProgress = 0`, `waterDepletedSec = 0`, `resources = { stone: 140, water: 100 }`, all structures cleared |
