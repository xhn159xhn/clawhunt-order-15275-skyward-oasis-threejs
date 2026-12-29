export type StructureType =
  | 'dew_tower'
  | 'wind_turbine'
  | 'windbreak_wall'
  | 'eco_purifier';

export type DepositType = 'stone_outcrop' | 'dew_spring';

export type WeatherState = 'clear' | 'storm';

export type GamePhase = 'playing' | 'victory' | 'defeat';

export type DefeatReason = 'core_collapsed' | 'water_depleted' | null;

export interface GridPoint {
  tx: number;
  tz: number;
}

export interface ResourceCost {
  stone: number;
  water: number;
}

export interface DepositNode {
  type: DepositType;
  tx: number;
  tz: number;
}

export interface StructureDefinition {
  type: StructureType;
  hotkey: string;
  label: string;
  labelZh: string;
  cost: ResourceCost;
  maxHp: number;
  powerSupplyClear: number;
  powerSupplyStorm: number;
  powerDemand: number;
  waterPerSec: number;
  waterPerSecSpringBoost: number;
  shieldRadius: number;
  domeProgressPerSec: number;
}

export interface StructureInstance {
  id: number;
  type: StructureType;
  tx: number;
  tz: number;
  hp: number;
  maxHp: number;
  shielded: boolean;
  springBoosted: boolean;
}

export interface CameraSnapshot {
  yaw: number;
  zoom: number;
  targetX: number;
  targetZ: number;
}

export interface HoveredTileSnapshot extends GridPoint {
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
  hoveredTile: HoveredTileSnapshot | null;
  selectedTile: GridPoint | null;
  camera: CameraSnapshot;
  resources: ResourceCost;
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

export interface SimEvent {
  kind:
    | 'harvest'
    | 'place'
    | 'demolish'
    | 'repair'
    | 'weather_storm'
    | 'weather_clear'
    | 'structure_collapsed'
    | 'victory'
    | 'defeat'
    | 'reject'
    | 'reset';
  tx?: number;
  tz?: number;
  detail?: string;
}
