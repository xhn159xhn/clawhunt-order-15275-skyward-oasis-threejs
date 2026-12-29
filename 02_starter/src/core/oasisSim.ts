import islandMapData from '../data/island_map.json';
import structuresData from '../data/structures.json';
import type {
  CameraTelemetry,
  DefeatReason,
  DepositSpec,
  GamePhase,
  GameStateSnapshot,
  HoveredTileTelemetry,
  StructureDefinition,
  StructureEntity,
  StructureType,
  TileCoord,
  WeatherState,
} from './types';

export const FIXED_DT = 1 / 60;

export const GRID_WIDTH = islandMapData.gridWidth;
export const GRID_HEIGHT = islandMapData.gridHeight;
export const CENTER_OFFSET = islandMapData.centerOffset;

export const STRUCTURE_CATALOG: Record<StructureType, StructureDefinition> =
  structuresData.structures as Record<StructureType, StructureDefinition>;

export const DEPOSITS: readonly DepositSpec[] = islandMapData.deposits as DepositSpec[];

export function getTileElevation(tx: number, tz: number): number {
  const { outerRingY, midTerraceY, innerSanctuaryY, innerSanctuaryBounds } =
    islandMapData.elevationTiers;
  if (tx <= 1 || tx >= GRID_WIDTH - 2 || tz <= 1 || tz >= GRID_HEIGHT - 2) {
    return outerRingY;
  }
  if (
    tx >= innerSanctuaryBounds.minX &&
    tx <= innerSanctuaryBounds.maxX &&
    tz >= innerSanctuaryBounds.minZ &&
    tz <= innerSanctuaryBounds.maxZ
  ) {
    return innerSanctuaryY;
  }
  return midTerraceY;
}

export function isCoreTile(tx: number, tz: number): boolean {
  return islandMapData.core.tiles.some((tile) => tile.tx === tx && tile.tz === tz);
}

export function getDepositAt(tx: number, tz: number): DepositSpec | undefined {
  return DEPOSITS.find((d) => d.tx === tx && d.tz === tz);
}

/**
 * Starter simulation skeleton for Skyward Oasis: Cloudstead.
 * Implement each TODO(REQ-xx) according to 01_spec/ORIGINAL_REQUIREMENTS.md
 * and 01_spec/ISLAND_BALANCE_SPEC.md.
 */
export class OasisSimulation {
  private phase: GamePhase = 'playing';
  private defeatReason: DefeatReason = null;
  private cycle = 1;
  private weather: WeatherState = 'clear';
  private weatherTimer = islandMapData.weather.clearDurationSec;
  private stormsSurvived = 0;
  private stormIntensity = 0;
  private muted = false;

  private selectedBuildType: StructureType | null = null;
  private hoveredTile: HoveredTileTelemetry | null = null;
  private selectedTile: TileCoord | null = null;

  private resources = {
    stone: islandMapData.startingResources.stone,
    water: islandMapData.startingResources.water,
  };

  private powerSupply = islandMapData.core.basePowerSupply;
  private powerDemand = 0;
  private coreHp = islandMapData.core.maxHp;
  private readonly coreMaxHp = islandMapData.core.maxHp;
  private coreShielded = false;
  private waterDepletedSec = 0;
  private domeProgress = 0;

  private readonly structures = new Map<string, StructureEntity>();
  private lastRejectionReason: string | null = null;
  private tick = 0;
  private seed: number;

  constructor(seed = 15275) {
    this.seed = seed;
  }

  public step(dt = FIXED_DT): void {
    if (this.phase !== 'playing') {
      return;
    }
    this.tick += 1;

    // TODO(REQ-03): Compute passive water generation from dew_tower (+3.6/s or +4.8/s near dew_spring)
    // and subtract core upkeep (1.2/s clear, 2.4/s storm).
    // TODO(REQ-05): Apply -50% (0.5x) penalty to dew_tower & eco_purifier whenever powerSupply < powerDemand.
    // TODO(REQ-06): Advance Clear Sky (20s) <-> Dust Storm (22s) 3-cycle timer and apply 8/10/12 HP/s storm wear.
    // TODO(REQ-07): Reduce storm wear by 60% (x0.40) for structures & Core within radius 3.0 of any windbreak_wall.
    // TODO(REQ-09): Charge domeProgress (+2.4%/s per eco_purifier, halved in power deficit) and check Victory.
    // TODO(REQ-10): Track continuous waterDepletedSec >= 6.0 and coreHp <= 0 for Defeat.
    void dt;
  }

  public harvestAt(tx: number, tz: number): boolean {
    // TODO(REQ-03): If tile (tx, tz) has stone_outcrop or dew_spring, increment resource by +14.
    void tx;
    void tz;
    this.lastRejectionReason = 'TODO(REQ-03): harvestAt not implemented in starter';
    return false;
  }

  public placeStructure(type: StructureType, tx: number, tz: number): boolean {
    // TODO(REQ-04): Validate bounds, non-core, unoccupied tile, and {stone, water} cost,
    // then deduct cost, place structure, and recompute power & windbreak shield coverage.
    void type;
    void tx;
    void tz;
    this.lastRejectionReason = 'TODO(REQ-04): placeStructure not implemented in starter';
    return false;
  }

  public demolishAt(tx: number, tz: number): boolean {
    // TODO(REQ-04): Remove structure at (tx, tz), refund 50% (Math.floor(cost * 0.5)) of stone & water,
    // and recompute power & windbreak shield coverage.
    void tx;
    void tz;
    this.lastRejectionReason = 'TODO(REQ-04): demolishAt not implemented in starter';
    return false;
  }

  public repairSelectedOrCore(): boolean {
    // TODO(REQ-08): Deduct { stone: 10, water: 5 } and restore +60 HP to selected damaged structure
    // or +80 HP to damaged Central Eco-Core (clamped to maxHp).
    this.lastRejectionReason = 'TODO(REQ-08): repairSelectedOrCore not implemented in starter';
    return false;
  }

  public toggleMute(): boolean {
    // TODO(REQ-12): Wire mute state to procedural Web Audio synthesizer.
    this.muted = !this.muted;
    return this.muted;
  }

  public reset(seed = this.seed): void {
    // TODO(REQ-11): Reset all simulation fields, structures, weather cycle, and PRNG state cleanly.
    this.seed = seed;
    this.phase = 'playing';
    this.defeatReason = null;
    this.cycle = 1;
    this.weather = 'clear';
    this.weatherTimer = islandMapData.weather.clearDurationSec;
    this.stormsSurvived = 0;
    this.stormIntensity = 0;
    this.selectedBuildType = null;
    this.hoveredTile = null;
    this.selectedTile = null;
    this.resources = {
      stone: islandMapData.startingResources.stone,
      water: islandMapData.startingResources.water,
    };
    this.powerSupply = islandMapData.core.basePowerSupply;
    this.powerDemand = 0;
    this.coreHp = this.coreMaxHp;
    this.coreShielded = false;
    this.waterDepletedSec = 0;
    this.domeProgress = 0;
    this.structures.clear();
    this.lastRejectionReason = null;
    this.tick = 0;
  }

  public setHoveredTile(hovered: HoveredTileTelemetry | null): void {
    this.hoveredTile = hovered;
  }

  public getSnapshot(camera: CameraTelemetry): GameStateSnapshot {
    const structuresByType: Record<StructureType, number> = {
      dew_tower: 0,
      wind_turbine: 0,
      windbreak_wall: 0,
      eco_purifier: 0,
    };
    let shieldedStructureCount = 0;
    let damagedStructureCount = 0;

    for (const entity of this.structures.values()) {
      structuresByType[entity.type] += 1;
      if (entity.shielded) shieldedStructureCount += 1;
      if (entity.hp < entity.maxHp) damagedStructureCount += 1;
    }

    return Object.freeze({
      phase: this.phase,
      defeatReason: this.defeatReason,
      cycle: this.cycle,
      weather: this.weather,
      weatherTimer: Number(this.weatherTimer.toFixed(2)),
      stormsSurvived: this.stormsSurvived,
      stormIntensity: this.stormIntensity,
      muted: this.muted,
      selectedBuildType: this.selectedBuildType,
      hoveredTile: this.hoveredTile ? { ...this.hoveredTile } : null,
      selectedTile: this.selectedTile ? { ...this.selectedTile } : null,
      camera: { ...camera },
      resources: {
        stone: Math.floor(this.resources.stone),
        water: Number(this.resources.water.toFixed(2)),
      },
      powerSupply: this.powerSupply,
      powerDemand: this.powerDemand,
      powerDeficit: this.powerSupply < this.powerDemand,
      coreHp: Number(this.coreHp.toFixed(2)),
      coreMaxHp: this.coreMaxHp,
      coreShielded: this.coreShielded,
      waterDepletedSec: Number(this.waterDepletedSec.toFixed(2)),
      domeProgress: Number(this.domeProgress.toFixed(2)),
      structureCount: this.structures.size,
      structuresByType,
      shieldedStructureCount,
      damagedStructureCount,
      lastRejectionReason: this.lastRejectionReason,
      tick: this.tick,
      seed: this.seed,
    });
  }
}
