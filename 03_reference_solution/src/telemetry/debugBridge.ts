import type { GameStateSnapshot } from '../core/types.js';

export interface GameDebugApi {
  setSeed: (n: number) => void;
  stepTicks: (n: number) => void;
  projectTileToScreen: (tx: number, tz: number) => { x: number; y: number } | null;
  getButtonPos: (id: string) => { x: number; y: number } | null;
  triggerFastForwardToStorm: (cycleNum?: number) => void;
  triggerFastForwardToClear: (cycleNum?: number) => void;
  reset: (seed?: number) => void;
}

declare global {
  interface Window {
    __GAME_STATE__?: Readonly<GameStateSnapshot>;
    __GAME_API__?: Readonly<GameDebugApi>;
  }
}

/**
 * Publishes deeply frozen read-only telemetry snapshot to window.__GAME_STATE__.
 */
export function publishGameState(snapshot: GameStateSnapshot): void {
  const frozen: GameStateSnapshot = Object.freeze({
    ...snapshot,
    hoveredTile: snapshot.hoveredTile
      ? Object.freeze({ ...snapshot.hoveredTile })
      : null,
    selectedTile: snapshot.selectedTile
      ? Object.freeze({ ...snapshot.selectedTile })
      : null,
    camera: Object.freeze({ ...snapshot.camera }),
    resources: Object.freeze({ ...snapshot.resources }),
    structuresByType: Object.freeze({ ...snapshot.structuresByType }),
  });
  window.__GAME_STATE__ = frozen;
}

/**
 * Installs frozen deterministic sync & projection API on window.__GAME_API__.
 */
export function installGameApi(api: GameDebugApi): void {
  window.__GAME_API__ = Object.freeze({ ...api });
}
