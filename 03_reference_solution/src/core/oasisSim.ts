import {
  CLEAR_DURATION_SEC,
  CORE_BASE_POWER_SUPPLY,
  CORE_MAX_HP,
  CORE_TILES,
  DEFAULT_SEED,
  DEMOLISH_REFUND_RATE,
  FIXED_DT,
  HARVEST_AMOUNT,
  POWER_DEFICIT_EFFICIENCY,
  REPAIR_CORE_HEAL,
  REPAIR_COST,
  REPAIR_STRUCTURE_HEAL,
  SHIELD_DAMAGE_MULTIPLIER,
  STARTING_RESOURCES,
  STORM_DURATION_SEC,
  STRUCTURE_DEFS,
  TOTAL_CYCLES,
  WATER_DEPLETION_DEFEAT_SEC,
  WATER_UPKEEP_CLEAR,
  WATER_UPKEEP_STORM,
  getDepositAt,
  getStormDamagePerSec,
  isCoreTile,
  isInBounds,
  isSpringBoostedTile,
} from '../data/gameData.js';
import { Mulberry32 } from './prng.js';
import type {
  CameraSnapshot,
  DefeatReason,
  GamePhase,
  GameStateSnapshot,
  GridPoint,
  ResourceCost,
  SimEvent,
  StructureInstance,
  StructureType,
  WeatherState,
} from './types.js';

export const DEFAULT_CAMERA: Readonly<CameraSnapshot> = {
  yaw: Math.PI / 4,
  zoom: 1.0,
  targetX: 0,
  targetZ: 0,
};

const EPS = 1e-6;

/**
 * 100% zero-DOM deterministic 60Hz simulation engine for Skyward Oasis: Cloudstead.
 */
export class OasisSim {
  private seed: number;
  private prng: Mulberry32;
  private tick = 0;

  private phase: GamePhase = 'playing';
  private defeatReason: DefeatReason = null;

  private cycle = 1;
  private weather: WeatherState = 'clear';
  private weatherTimer = CLEAR_DURATION_SEC;
  private stormsSurvived = 0;
  private stormIntensity = 0;

  private muted = false;
  private selectedBuildType: StructureType | null = null;
  private hoveredTile: GridPoint | null = null;
  private selectedTile: GridPoint | null = null;

  private camera: CameraSnapshot = { ...DEFAULT_CAMERA };

  private resources: ResourceCost = { ...STARTING_RESOURCES };
  private powerSupply = CORE_BASE_POWER_SUPPLY;
  private powerDemand = 0;
  private powerDeficit = false;

  private coreHp = CORE_MAX_HP;
  private readonly coreMaxHp = CORE_MAX_HP;
  private coreShielded = false;

  private waterDepletedSec = 0;
  private domeProgress = 0;

  private nextStructureId = 1;
  private structures: StructureInstance[] = [];

  private lastRejectionReason: string | null = null;
  private events: SimEvent[] = [];

  constructor(seed: number = DEFAULT_SEED) {
    this.seed = seed >>> 0;
    this.prng = new Mulberry32(this.seed);
    this.recomputeNetwork();
  }

  public getPrng(): Mulberry32 {
    return this.prng;
  }

  public setSeed(seed: number): void {
    this.seed = seed >>> 0;
    this.prng = new Mulberry32(this.seed);
  }

  public reset(seed?: number): void {
    if (seed !== undefined) {
      this.seed = seed >>> 0;
    }
    this.prng = new Mulberry32(this.seed);
    this.tick = 0;

    this.phase = 'playing';
    this.defeatReason = null;

    this.cycle = 1;
    this.weather = 'clear';
    this.weatherTimer = CLEAR_DURATION_SEC;
    this.stormsSurvived = 0;
    this.stormIntensity = 0;

    this.selectedBuildType = null;
    this.hoveredTile = null;
    this.selectedTile = null;
    this.camera = { ...DEFAULT_CAMERA };

    this.resources = { ...STARTING_RESOURCES };
    this.coreHp = CORE_MAX_HP;
    this.waterDepletedSec = 0;
    this.domeProgress = 0;

    this.nextStructureId = 1;
    this.structures = [];
    this.lastRejectionReason = null;

    this.recomputeNetwork();
    this.events.push({ kind: 'reset' });
  }

  public getStructures(): readonly StructureInstance[] {
    return this.structures;
  }

  public getStructureAt(tx: number, tz: number): StructureInstance | null {
    for (const s of this.structures) {
      if (s.tx === tx && s.tz === tz) {
        return s;
      }
    }
    return null;
  }

  public drainEvents(): SimEvent[] {
    if (this.events.length === 0) return [];
    const copy = this.events;
    this.events = [];
    return copy;
  }

  public setCameraState(camera: CameraSnapshot): void {
    this.camera = {
      yaw: camera.yaw,
      zoom: camera.zoom,
      targetX: camera.targetX,
      targetZ: camera.targetZ,
    };
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public selectBuildType(type: StructureType | null): void {
    this.selectedBuildType = type;
    this.lastRejectionReason = null;
  }

  public selectTile(tx: number, tz: number): void {
    if (!isInBounds(tx, tz)) {
      this.selectedTile = null;
      return;
    }
    this.selectedTile = { tx, tz };
  }

  public setHoveredTile(pt: GridPoint | null): void {
    if (pt === null || !isInBounds(pt.tx, pt.tz)) {
      this.hoveredTile = null;
      return;
    }
    this.hoveredTile = { tx: pt.tx, tz: pt.tz };
  }

  public canPlaceStructure(
    type: StructureType,
    tx: number,
    tz: number,
  ): { ok: boolean; reason: string | null } {
    if (this.phase !== 'playing') {
      return { ok: false, reason: 'game_over' };
    }
    if (!isInBounds(tx, tz)) {
      return { ok: false, reason: 'out_of_bounds' };
    }
    if (isCoreTile(tx, tz)) {
      return { ok: false, reason: 'core_tile' };
    }
    if (this.getStructureAt(tx, tz) !== null) {
      return { ok: false, reason: 'tile_occupied' };
    }
    const def = STRUCTURE_DEFS[type];
    if (
      this.resources.stone + EPS < def.cost.stone ||
      this.resources.water + EPS < def.cost.water
    ) {
      return { ok: false, reason: 'insufficient_resources' };
    }
    return { ok: true, reason: null };
  }

  public harvestTile(tx: number, tz: number): boolean {
    if (this.phase !== 'playing') {
      this.lastRejectionReason = 'game_over';
      this.events.push({ kind: 'reject', tx, tz, detail: 'game_over' });
      return false;
    }
    if (!isInBounds(tx, tz)) {
      this.lastRejectionReason = 'out_of_bounds';
      this.events.push({ kind: 'reject', tx, tz, detail: 'out_of_bounds' });
      return false;
    }

    this.selectedTile = { tx, tz };

    if (this.getStructureAt(tx, tz) !== null) {
      this.lastRejectionReason = null;
      return false;
    }

    const dep = getDepositAt(tx, tz);
    if (!dep) {
      this.lastRejectionReason = 'no_deposit';
      return false;
    }

    if (dep.type === 'stone_outcrop') {
      this.resources.stone += HARVEST_AMOUNT;
      this.lastRejectionReason = null;
      this.events.push({ kind: 'harvest', tx, tz, detail: 'stone' });
      return true;
    }

    if (dep.type === 'dew_spring') {
      this.resources.water += HARVEST_AMOUNT;
      this.waterDepletedSec = 0;
      this.lastRejectionReason = null;
      this.events.push({ kind: 'harvest', tx, tz, detail: 'water' });
      return true;
    }

    return false;
  }

  public placeStructure(type: StructureType, tx: number, tz: number): boolean {
    const check = this.canPlaceStructure(type, tx, tz);
    if (!check.ok) {
      this.lastRejectionReason = check.reason;
      this.events.push({
        kind: 'reject',
        tx,
        tz,
        detail: check.reason ?? 'invalid',
      });
      return false;
    }

    const def = STRUCTURE_DEFS[type];
    this.resources.stone = Math.max(0, this.resources.stone - def.cost.stone);
    this.resources.water = Math.max(0, this.resources.water - def.cost.water);

    const instance: StructureInstance = {
      id: this.nextStructureId++,
      type,
      tx,
      tz,
      hp: def.maxHp,
      maxHp: def.maxHp,
      shielded: false,
      springBoosted: type === 'dew_tower' ? isSpringBoostedTile(tx, tz) : false,
    };

    this.structures.push(instance);
    this.selectedTile = { tx, tz };
    this.lastRejectionReason = null;

    this.recomputeNetwork();
    this.events.push({ kind: 'place', tx, tz, detail: type });
    return true;
  }

  public demolishStructure(tx: number, tz: number): boolean {
    if (this.phase !== 'playing') {
      this.lastRejectionReason = 'game_over';
      this.events.push({ kind: 'reject', tx, tz, detail: 'game_over' });
      return false;
    }
    const idx = this.structures.findIndex((s) => s.tx === tx && s.tz === tz);
    if (idx === -1) {
      this.lastRejectionReason = 'no_structure';
      this.events.push({ kind: 'reject', tx, tz, detail: 'no_structure' });
      return false;
    }

    const removed = this.structures[idx];
    const def = STRUCTURE_DEFS[removed.type];
    const stoneRefund = Math.floor(def.cost.stone * DEMOLISH_REFUND_RATE);
    const waterRefund = Math.floor(def.cost.water * DEMOLISH_REFUND_RATE);

    this.resources.stone += stoneRefund;
    this.resources.water += waterRefund;
    if (waterRefund > 0) {
      this.waterDepletedSec = 0;
    }

    this.structures.splice(idx, 1);
    this.lastRejectionReason = null;

    this.recomputeNetwork();
    this.events.push({ kind: 'demolish', tx, tz, detail: removed.type });
    return true;
  }

  public demolishSelected(): boolean {
    if (!this.selectedTile) {
      this.lastRejectionReason = 'no_structure';
      this.events.push({ kind: 'reject', detail: 'no_structure' });
      return false;
    }
    return this.demolishStructure(this.selectedTile.tx, this.selectedTile.tz);
  }

  public repairSelectedOrCore(): boolean {
    if (this.phase !== 'playing') {
      this.lastRejectionReason = 'game_over';
      this.events.push({ kind: 'reject', detail: 'game_over' });
      return false;
    }

    const selectedStruct = this.selectedTile
      ? this.getStructureAt(this.selectedTile.tx, this.selectedTile.tz)
      : null;

    const repairStructure =
      selectedStruct !== null && selectedStruct.hp < selectedStruct.maxHp - EPS;
    const repairCore = !repairStructure && this.coreHp < this.coreMaxHp - EPS;

    if (!repairStructure && !repairCore) {
      this.lastRejectionReason = 'nothing_to_repair';
      this.events.push({ kind: 'reject', detail: 'nothing_to_repair' });
      return false;
    }

    if (
      this.resources.stone + EPS < REPAIR_COST.stone ||
      this.resources.water + EPS < REPAIR_COST.water
    ) {
      this.lastRejectionReason = 'insufficient_resources';
      this.events.push({ kind: 'reject', detail: 'insufficient_resources' });
      return false;
    }

    this.resources.stone = Math.max(0, this.resources.stone - REPAIR_COST.stone);
    this.resources.water = Math.max(0, this.resources.water - REPAIR_COST.water);
    this.lastRejectionReason = null;

    if (repairStructure && selectedStruct) {
      selectedStruct.hp = Math.min(
        selectedStruct.maxHp,
        selectedStruct.hp + REPAIR_STRUCTURE_HEAL,
      );
      this.events.push({
        kind: 'repair',
        tx: selectedStruct.tx,
        tz: selectedStruct.tz,
        detail: 'structure',
      });
      return true;
    }

    this.coreHp = Math.min(this.coreMaxHp, this.coreHp + REPAIR_CORE_HEAL);
    this.events.push({ kind: 'repair', tx: 7, tz: 7, detail: 'core' });
    return true;
  }

  public handleTileClick(tx: number, tz: number): boolean {
    if (!isInBounds(tx, tz)) return false;
    if (this.selectedBuildType !== null) {
      return this.placeStructure(this.selectedBuildType, tx, tz);
    }
    this.selectTile(tx, tz);
    if (this.getStructureAt(tx, tz) === null && getDepositAt(tx, tz) !== null) {
      return this.harvestTile(tx, tz);
    }
    this.lastRejectionReason = null;
    return true;
  }

  public triggerFastForwardToStorm(cycleNum?: number): void {
    if (this.phase !== 'playing') return;
    if (cycleNum !== undefined && Number.isFinite(cycleNum)) {
      const clamped = Math.max(1, Math.min(TOTAL_CYCLES, Math.floor(cycleNum)));
      this.cycle = clamped;
      if (this.stormsSurvived < clamped - 1) {
        this.stormsSurvived = clamped - 1;
      }
    }
    this.weather = 'storm';
    this.weatherTimer = STORM_DURATION_SEC;
    this.stormIntensity = 1.0;
    this.recomputeNetwork();
    this.events.push({ kind: 'weather_storm', detail: `cycle_${this.cycle}` });
  }

  public triggerFastForwardToClear(cycleNum?: number): void {
    if (this.phase !== 'playing') return;
    if (cycleNum !== undefined && Number.isFinite(cycleNum)) {
      const clamped = Math.max(1, Math.min(TOTAL_CYCLES, Math.floor(cycleNum)));
      this.cycle = clamped;
      if (this.stormsSurvived < clamped - 1) {
        this.stormsSurvived = clamped - 1;
      }
    } else if (this.weather === 'storm') {
      this.stormsSurvived += 1;
      if (this.cycle < TOTAL_CYCLES) {
        this.cycle += 1;
      }
    }
    this.weather = 'clear';
    this.weatherTimer = CLEAR_DURATION_SEC;
    this.stormIntensity = 0.0;
    this.recomputeNetwork();
    this.events.push({ kind: 'weather_clear', detail: `cycle_${this.cycle}` });
    this.checkVictory();
  }

  public step(dtSec: number): void {
    if (dtSec <= 0 || this.phase !== 'playing') return;
    let remaining = dtSec;
    while (remaining > 1e-9 && this.phase === 'playing') {
      const sub = remaining > FIXED_DT + 1e-9 ? FIXED_DT : remaining;
      this.stepSingle(sub);
      remaining -= sub;
    }
  }

  public stepTicks(n: number): void {
    const count = Math.max(0, Math.floor(n));
    for (let i = 0; i < count; i++) {
      if (this.phase !== 'playing') break;
      this.stepSingle(FIXED_DT);
    }
  }

  private stepSingle(dt: number): void {
    if (this.phase !== 'playing') return;
    this.tick += 1;

    this.recomputeNetwork();
    const efficiency = this.powerDeficit ? POWER_DEFICIT_EFFICIENCY : 1.0;

    // 1. Water generation & upkeep
    let waterGenPerSec = 0;
    let domeRatePerSec = 0;
    for (const s of this.structures) {
      const def = STRUCTURE_DEFS[s.type];
      if (s.type === 'dew_tower') {
        const base = s.springBoosted ? def.waterPerSecSpringBoost : def.waterPerSec;
        waterGenPerSec += base * efficiency;
      } else if (s.type === 'eco_purifier') {
        domeRatePerSec += def.domeProgressPerSec * efficiency;
      }
    }

    const upkeepPerSec =
      this.weather === 'storm' ? WATER_UPKEEP_STORM : WATER_UPKEEP_CLEAR;
    const nextWater = this.resources.water + (waterGenPerSec - upkeepPerSec) * dt;

    if (nextWater <= EPS) {
      this.resources.water = 0;
      this.waterDepletedSec += dt;
    } else {
      this.resources.water = nextWater;
      this.waterDepletedSec = 0;
    }

    // 2. Eco-Dome progress
    if (domeRatePerSec > 0) {
      this.domeProgress = Math.min(100, this.domeProgress + domeRatePerSec * dt);
      if (this.domeProgress >= 100 - EPS) {
        this.domeProgress = 100;
      }
    }

    // 3. Dust Storm abrasion damage
    if (this.weather === 'storm') {
      const baseDmgPerSec = getStormDamagePerSec(this.cycle);
      let anyCollapsed = false;
      const surviving: StructureInstance[] = [];

      for (const s of this.structures) {
        const mult = s.shielded ? SHIELD_DAMAGE_MULTIPLIER : 1.0;
        s.hp = Math.max(0, s.hp - baseDmgPerSec * mult * dt);
        if (s.hp <= EPS) {
          anyCollapsed = true;
          this.events.push({
            kind: 'structure_collapsed',
            tx: s.tx,
            tz: s.tz,
            detail: s.type,
          });
        } else {
          surviving.push(s);
        }
      }

      if (anyCollapsed) {
        this.structures = surviving;
        this.recomputeNetwork();
      }

      const coreMult = this.coreShielded ? SHIELD_DAMAGE_MULTIPLIER : 1.0;
      this.coreHp = Math.max(0, this.coreHp - baseDmgPerSec * coreMult * dt);
      if (this.coreHp <= EPS) {
        this.coreHp = 0;
      }
    }

    // 4. Defeat checks
    if (this.coreHp <= 0) {
      this.phase = 'defeat';
      this.defeatReason = 'core_collapsed';
      this.events.push({ kind: 'defeat', detail: 'core_collapsed' });
      return;
    }

    if (this.waterDepletedSec >= WATER_DEPLETION_DEFEAT_SEC - EPS) {
      this.phase = 'defeat';
      this.defeatReason = 'water_depleted';
      this.events.push({ kind: 'defeat', detail: 'water_depleted' });
      return;
    }

    // 5. Weather timer & 3-cycle transitions
    this.weatherTimer -= dt;
    if (this.weatherTimer <= EPS) {
      if (this.weather === 'clear') {
        this.weather = 'storm';
        this.weatherTimer = STORM_DURATION_SEC;
        this.stormIntensity = 1.0;
        this.recomputeNetwork();
        this.events.push({ kind: 'weather_storm', detail: `cycle_${this.cycle}` });
      } else {
        this.stormsSurvived += 1;
        if (this.checkVictory()) {
          return;
        }
        this.weather = 'clear';
        this.weatherTimer = CLEAR_DURATION_SEC;
        this.stormIntensity = 0.0;
        if (this.cycle < TOTAL_CYCLES) {
          this.cycle += 1;
        }
        this.recomputeNetwork();
        this.events.push({ kind: 'weather_clear', detail: `cycle_${this.cycle}` });
      }
    }

    // 6. Victory check
    this.checkVictory();
  }

  private checkVictory(): boolean {
    if (
      this.phase === 'playing' &&
      this.domeProgress >= 100 - EPS &&
      (this.cycle >= TOTAL_CYCLES || this.stormsSurvived >= TOTAL_CYCLES)
    ) {
      this.domeProgress = 100;
      this.phase = 'victory';
      this.events.push({ kind: 'victory' });
      return true;
    }
    return false;
  }

  private recomputeNetwork(): void {
    let supply = CORE_BASE_POWER_SUPPLY;
    let demand = 0;
    const walls: StructureInstance[] = [];

    for (const s of this.structures) {
      const def = STRUCTURE_DEFS[s.type];
      supply +=
        this.weather === 'storm' ? def.powerSupplyStorm : def.powerSupplyClear;
      demand += def.powerDemand;
      if (s.type === 'windbreak_wall' && s.hp > EPS) {
        walls.push(s);
      }
    }

    this.powerSupply = supply;
    this.powerDemand = demand;
    this.powerDeficit = supply < demand;

    const wallRadius = STRUCTURE_DEFS.windbreak_wall.shieldRadius;

    for (const s of this.structures) {
      let isShielded = false;
      for (const w of walls) {
        if (w.id === s.id) continue;
        const dist = Math.hypot(s.tx - w.tx, s.tz - w.tz);
        if (dist <= wallRadius + EPS) {
          isShielded = true;
          break;
        }
      }
      s.shielded = isShielded;
    }

    let coreProtected = false;
    for (const w of walls) {
      for (const ct of CORE_TILES) {
        const dist = Math.hypot(ct.tx - w.tx, ct.tz - w.tz);
        if (dist <= wallRadius + EPS) {
          coreProtected = true;
          break;
        }
      }
      if (coreProtected) break;
    }
    this.coreShielded = coreProtected;
  }

  public getSnapshot(): GameStateSnapshot {
    const structuresByType: Record<StructureType, number> = {
      dew_tower: 0,
      wind_turbine: 0,
      windbreak_wall: 0,
      eco_purifier: 0,
    };

    let shieldedCount = 0;
    let damagedCount = 0;

    for (const s of this.structures) {
      structuresByType[s.type] += 1;
      if (s.shielded) shieldedCount += 1;
      if (s.hp < s.maxHp - EPS) damagedCount += 1;
    }

    return {
      phase: this.phase,
      defeatReason: this.defeatReason,
      cycle: this.cycle,
      weather: this.weather,
      weatherTimer: Number(this.weatherTimer.toFixed(3)),
      stormsSurvived: this.stormsSurvived,
      stormIntensity: this.stormIntensity,
      muted: this.muted,
      selectedBuildType: this.selectedBuildType,
      hoveredTile: this.hoveredTile
        ? {
            tx: this.hoveredTile.tx,
            tz: this.hoveredTile.tz,
            valid:
              this.selectedBuildType !== null
                ? this.canPlaceStructure(
                    this.selectedBuildType,
                    this.hoveredTile.tx,
                    this.hoveredTile.tz,
                  ).ok
                : this.getStructureAt(this.hoveredTile.tx, this.hoveredTile.tz) !== null ||
                  getDepositAt(this.hoveredTile.tx, this.hoveredTile.tz) !== null ||
                  isCoreTile(this.hoveredTile.tx, this.hoveredTile.tz),
          }
        : null,
      selectedTile: this.selectedTile ? { ...this.selectedTile } : null,
      camera: { ...this.camera },
      resources: {
        stone: Number(this.resources.stone.toFixed(3)),
        water: Number(this.resources.water.toFixed(3)),
      },
      powerSupply: this.powerSupply,
      powerDemand: this.powerDemand,
      powerDeficit: this.powerDeficit,
      coreHp: Number(this.coreHp.toFixed(3)),
      coreMaxHp: this.coreMaxHp,
      coreShielded: this.coreShielded,
      waterDepletedSec: Number(this.waterDepletedSec.toFixed(3)),
      domeProgress: Number(this.domeProgress.toFixed(3)),
      structureCount: this.structures.length,
      structuresByType,
      shieldedStructureCount: shieldedCount,
      damagedStructureCount: damagedCount,
      lastRejectionReason: this.lastRejectionReason,
      tick: this.tick,
      seed: this.seed,
    };
  }
}
