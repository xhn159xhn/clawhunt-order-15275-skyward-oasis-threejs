import type {
  DepositNode,
  GridPoint,
  ResourceCost,
  StructureDefinition,
  StructureType,
} from '../core/types.js';

/**
 * Typed ESM mirror of island_map.json and structures.json so both Vite and
 * Node 22 ESM (dist-core/) import cleanly with zero JSON import-attribute warnings.
 */

export const GRID_SIZE = 16;
export const TILE_SIZE = 1.0;
export const CENTER_OFFSET = 7.5;
export const FIXED_DT = 1 / 60;
export const DEFAULT_SEED = 15275;

export const CORE_TILES: readonly GridPoint[] = [
  { tx: 7, tz: 7 },
  { tx: 8, tz: 7 },
  { tx: 7, tz: 8 },
  { tx: 8, tz: 8 },
] as const;

export const CORE_MAX_HP = 400;
export const CORE_BASE_POWER_SUPPLY = 2;
export const WATER_UPKEEP_CLEAR = 1.2;
export const WATER_UPKEEP_STORM = 2.4;

export const STARTING_RESOURCES: Readonly<ResourceCost> = {
  stone: 140,
  water: 100,
};

export const HARVEST_AMOUNT = 14;

export const REPAIR_COST: Readonly<ResourceCost> = {
  stone: 10,
  water: 5,
};
export const REPAIR_STRUCTURE_HEAL = 60;
export const REPAIR_CORE_HEAL = 80;

export const DEMOLISH_REFUND_RATE = 0.5;

export const TOTAL_CYCLES = 3;
export const CLEAR_DURATION_SEC = 20.0;
export const STORM_DURATION_SEC = 22.0;
export const STORM_DAMAGE_BY_CYCLE: readonly number[] = [8.0, 10.0, 12.0];
export const SHIELD_DAMAGE_MULTIPLIER = 0.4;
export const POWER_DEFICIT_EFFICIENCY = 0.5;
export const WATER_DEPLETION_DEFEAT_SEC = 6.0;

export const DEPOSITS: readonly DepositNode[] = [
  { type: 'stone_outcrop', tx: 4, tz: 4 },
  { type: 'stone_outcrop', tx: 11, tz: 4 },
  { type: 'stone_outcrop', tx: 4, tz: 11 },
  { type: 'stone_outcrop', tx: 11, tz: 11 },
  { type: 'stone_outcrop', tx: 2, tz: 7 },
  { type: 'stone_outcrop', tx: 13, tz: 8 },
  { type: 'dew_spring', tx: 5, tz: 7 },
  { type: 'dew_spring', tx: 10, tz: 8 },
  { type: 'dew_spring', tx: 7, tz: 4 },
  { type: 'dew_spring', tx: 8, tz: 11 },
  { type: 'dew_spring', tx: 3, tz: 9 },
  { type: 'dew_spring', tx: 12, tz: 6 },
] as const;

export const STRUCTURE_ORDER: readonly StructureType[] = [
  'dew_tower',
  'wind_turbine',
  'windbreak_wall',
  'eco_purifier',
] as const;

export const STRUCTURE_DEFS: Readonly<Record<StructureType, StructureDefinition>> = {
  dew_tower: {
    type: 'dew_tower',
    hotkey: '1',
    label: 'Dew Tower',
    labelZh: '集露水塔',
    cost: { stone: 25, water: 0 },
    maxHp: 110,
    powerSupplyClear: 0,
    powerSupplyStorm: 0,
    powerDemand: 2,
    waterPerSec: 3.6,
    waterPerSecSpringBoost: 4.8,
    shieldRadius: 0,
    domeProgressPerSec: 0,
  },
  wind_turbine: {
    type: 'wind_turbine',
    hotkey: '2',
    label: 'Wind Turbine',
    labelZh: '风力涡轮',
    cost: { stone: 30, water: 10 },
    maxHp: 100,
    powerSupplyClear: 5,
    powerSupplyStorm: 7,
    powerDemand: 0,
    waterPerSec: 0,
    waterPerSecSpringBoost: 0,
    shieldRadius: 0,
    domeProgressPerSec: 0,
  },
  windbreak_wall: {
    type: 'windbreak_wall',
    hotkey: '3',
    label: 'Windbreak Wall',
    labelZh: '护风屏障墙',
    cost: { stone: 20, water: 0 },
    maxHp: 220,
    powerSupplyClear: 0,
    powerSupplyStorm: 0,
    powerDemand: 0,
    waterPerSec: 0,
    waterPerSecSpringBoost: 0,
    shieldRadius: 3.0,
    domeProgressPerSec: 0,
  },
  eco_purifier: {
    type: 'eco_purifier',
    hotkey: '4',
    label: 'Eco Purifier',
    labelZh: '生态净化节点',
    cost: { stone: 45, water: 25 },
    maxHp: 140,
    powerSupplyClear: 0,
    powerSupplyStorm: 0,
    powerDemand: 3,
    waterPerSec: 0,
    waterPerSecSpringBoost: 0,
    shieldRadius: 0,
    domeProgressPerSec: 2.4,
  },
};

export function isInBounds(tx: number, tz: number): boolean {
  return (
    Number.isInteger(tx) &&
    Number.isInteger(tz) &&
    tx >= 0 &&
    tx < GRID_SIZE &&
    tz >= 0 &&
    tz < GRID_SIZE
  );
}

export function isCoreTile(tx: number, tz: number): boolean {
  return (tx === 7 || tx === 8) && (tz === 7 || tz === 8);
}

export function getTileElevation(tx: number, tz: number): number {
  if (tx <= 1 || tx >= 14 || tz <= 1 || tz >= 14) {
    return 0.0;
  }
  if (tx >= 5 && tx <= 10 && tz >= 5 && tz <= 10) {
    return 0.5;
  }
  return 0.25;
}

export function getDepositAt(tx: number, tz: number): DepositNode | null {
  for (const dep of DEPOSITS) {
    if (dep.tx === tx && dep.tz === tz) {
      return dep;
    }
  }
  return null;
}

export function isSpringBoostedTile(tx: number, tz: number): boolean {
  for (const dep of DEPOSITS) {
    if (dep.type !== 'dew_spring') continue;
    const manhattan = Math.abs(dep.tx - tx) + Math.abs(dep.tz - tz);
    if (manhattan <= 1) {
      return true;
    }
  }
  return false;
}

export function getStormDamagePerSec(cycle: number): number {
  const idx = Math.max(0, Math.min(STORM_DAMAGE_BY_CYCLE.length - 1, cycle - 1));
  return STORM_DAMAGE_BY_CYCLE[idx];
}

export function tileToWorldX(tx: number): number {
  return tx - CENTER_OFFSET;
}

export function tileToWorldZ(tz: number): number {
  return tz - CENTER_OFFSET;
}
