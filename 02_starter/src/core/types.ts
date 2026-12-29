export type StructureType =
  | 'dew_tower'
  | 'wind_turbine'
  | 'windbreak_wall'
  | 'eco_purifier';

export type DepositType = 'stone_outcrop' | 'dew_spring';

export type WeatherState = 'clear' | 'storm';

export type GamePhase = 'playing' | 'victory' | 'defeat';

export type DefeatReason = null | 'core_collapsed' | 'water_depleted';

export interface TileCoord {
  tx: number;
  tz: number;
}

export interface DepositSpec {
  type: DepositType;
  tx: number;
  tz: number;
}

export interface StructureCost {
  stone: number;
  water: number;
}

export interface StructureDefinition {
  id: StructureType;
  name: string;
  hotkey: string;
  cost: StructureCost;
  maxHp: number;
  powerSupply: number;
  stormPowerSupply: number;
  powerDemand: number;
  waterPerSec: number;
  springBonusWaterPerSec: number;
  domeChargePerSec: number;
  shieldRadius: number;
  shieldDamageReduction: number;
}

export interface StructureEntity {
  id: number;
  type: StructureType;
  tx: number;
  tz: number;
  hp: number;
  maxHp: number;
  shielded: boolean;
}

export interface CameraTelemetry {
  yaw: number;
  zoom: number;
  targetX: number;
  targetZ: number;
}

export interface HoveredTileTelemetry {
  tx: number;
  tz: number;
  valid: boolean;
}

export interface GameStateSnapshot {
  phase: GamePhase;
  defeatReason: DefeatReason;
  cycle: number;
  weather: WeatherState;
  weatherTimer: number;
  stormsSurvived: number;
  stormIntensity: number;
  muted: boolean;
  selectedBuildType: StructureType | null;
  hoveredTile: HoveredTileTelemetry | null;
  selectedTile: TileCoord | null;
  camera: CameraTelemetry;
  resources: {
    stone: number;
    water: number;
  };
  powerSupply: number;
  powerDemand: number;
  powerDeficit: boolean;
  coreHp: number;
  coreMaxHp: number;
  coreShielded: boolean;
  waterDepletedSec: number;
  domeProgress: number;
  structureCount: number;
  structuresByType: Record<StructureType, number>;
  shieldedStructureCount: number;
  damagedStructureCount: number;
  lastRejectionReason: string | null;
  tick: number;
  seed: number;
}
