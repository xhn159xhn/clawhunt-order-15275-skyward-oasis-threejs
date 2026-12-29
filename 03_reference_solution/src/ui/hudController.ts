import type { OasisSim } from '../core/oasisSim.js';
import type { StructureType } from '../core/types.js';
import {
  REPAIR_COST,
  STRUCTURE_DEFS,
  STRUCTURE_ORDER,
  TOTAL_CYCLES,
  getDepositAt,
  isCoreTile,
} from '../data/gameData.js';

export interface HudCallbacks {
  onSelectBuildType: (type: StructureType | null) => void;
  onRepair: () => void;
  onDemolish: () => void;
  onToggleMute: () => void;
  onRestart: () => void;
}

/**
 * Glassmorphic tactical HTML/CSS HUD overlay with visible progress bars,
 * build dock, tile inspector, and Victory/Defeat modal.
 */
export class HudController {
  private readonly root: HTMLElement;
  private readonly callbacks: HudCallbacks;

  private readonly elStone: HTMLElement;
  private readonly elWater: HTMLElement;
  private readonly elWaterCard: HTMLElement;
  private readonly elPower: HTMLElement;
  private readonly elPowerBadge: HTMLElement;

  private readonly elCoreText: HTMLElement;
  private readonly elCoreBar: HTMLElement;
  private readonly elCoreShield: HTMLElement;

  private readonly elDomeText: HTMLElement;
  private readonly elDomeBar: HTMLElement;

  private readonly elCycle: HTMLElement;
  private readonly elWeatherBadge: HTMLElement;
  private readonly elWeatherTimer: HTMLElement;
  private readonly elStorms: HTMLElement;

  private readonly elInspector: HTMLElement;
  private readonly elMuteBtn: HTMLButtonElement;
  private readonly elHarvestBtn: HTMLButtonElement;
  private readonly buildButtons = new Map<StructureType, HTMLButtonElement>();

  private readonly elModal: HTMLElement;
  private readonly elModalTitle: HTMLElement;
  private readonly elModalSub: HTMLElement;
  private readonly elModalStats: HTMLElement;

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    this.root = root;
    this.callbacks = callbacks;

    this.root.innerHTML = this.renderMarkup();

    this.elStone = this.mustGet('#val-stone');
    this.elWater = this.mustGet('#val-water');
    this.elWaterCard = this.mustGet('#card-water');
    this.elPower = this.mustGet('#val-power');
    this.elPowerBadge = this.mustGet('#badge-power');

    this.elCoreText = this.mustGet('#val-core-hp');
    this.elCoreBar = this.mustGet('#bar-core-hp');
    this.elCoreShield = this.mustGet('#badge-core-shield');

    this.elDomeText = this.mustGet('#val-dome');
    this.elDomeBar = this.mustGet('#bar-dome');

    this.elCycle = this.mustGet('#val-cycle');
    this.elWeatherBadge = this.mustGet('#badge-weather');
    this.elWeatherTimer = this.mustGet('#val-weather-timer');
    this.elStorms = this.mustGet('#val-storms');

    this.elInspector = this.mustGet('#tile-inspector');
    this.elMuteBtn = this.mustGet('#btn-mute') as HTMLButtonElement;
    this.elHarvestBtn = this.mustGet('#btn-harvest') as HTMLButtonElement;

    for (const type of STRUCTURE_ORDER) {
      const btn = this.mustGet(`#btn-${type}`) as HTMLButtonElement;
      this.buildButtons.set(type, btn);
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.callbacks.onSelectBuildType(type);
      });
    }

    this.elHarvestBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.callbacks.onSelectBuildType(null);
    });

    this.mustGet('#btn-repair').addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.callbacks.onRepair();
    });

    this.mustGet('#btn-demolish').addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.callbacks.onDemolish();
    });

    this.elMuteBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.callbacks.onToggleMute();
    });

    this.mustGet('#btn-restart').addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.callbacks.onRestart();
    });

    this.mustGet('#btn-modal-restart').addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.callbacks.onRestart();
    });

    this.elModal = this.mustGet('#end-modal');
    this.elModalTitle = this.mustGet('#modal-title');
    this.elModalSub = this.mustGet('#modal-sub');
    this.elModalStats = this.mustGet('#modal-stats');
  }

  public getButtonPos(id: string): { x: number; y: number } | null {
    const clean = id.replace(/^#/, '');
    const candidates = [
      clean,
      `btn-${clean}`,
      clean.replace(/^btn-/, ''),
    ];

    for (const key of candidates) {
      const byId = this.root.querySelector<HTMLElement>(`#${CSS.escape(key)}`);
      if (byId && byId.offsetParent !== null) {
        return this.centerOf(byId);
      }
      const byTestId = this.root.querySelector<HTMLElement>(
        `[data-testid="${CSS.escape(key)}"]`,
      );
      if (byTestId && byTestId.offsetParent !== null) {
        return this.centerOf(byTestId);
      }
    }
    return null;
  }

  public update(sim: OasisSim): void {
    const snap = sim.getSnapshot();

    // Resources
    this.elStone.textContent = `${Math.floor(snap.resources.stone)}`;
    this.elWater.textContent = `${snap.resources.water.toFixed(1)}`;
    this.elWaterCard.classList.toggle('is-alert', snap.waterDepletedSec > 0);

    this.elPower.textContent = `${snap.powerSupply} / ${snap.powerDemand}`;
    this.elPowerBadge.textContent = snap.powerDeficit ? 'DEFICIT -50%' : 'STABLE';
    this.elPowerBadge.classList.toggle('is-danger', snap.powerDeficit);
    this.elPowerBadge.classList.toggle('is-ok', !snap.powerDeficit);

    // Core HP bar
    const corePct = Math.max(
      0,
      Math.min(100, (snap.coreHp / Math.max(1, snap.coreMaxHp)) * 100),
    );
    this.elCoreText.textContent = `${Math.ceil(snap.coreHp)} / ${snap.coreMaxHp}`;
    this.elCoreBar.style.width = `${corePct.toFixed(1)}%`;
    this.elCoreBar.setAttribute('aria-valuenow', `${Math.round(corePct)}`);
    this.elCoreBar.classList.toggle('is-warn', corePct < 60 && corePct >= 30);
    this.elCoreBar.classList.toggle('is-danger', corePct < 30);
    this.elCoreShield.style.display = snap.coreShielded ? 'inline-flex' : 'none';

    // Eco-Dome progress bar
    const domePct = Math.max(0, Math.min(100, snap.domeProgress));
    this.elDomeText.textContent = `${domePct.toFixed(1)}%`;
    this.elDomeBar.style.width = `${domePct.toFixed(1)}%`;
    this.elDomeBar.setAttribute('aria-valuenow', `${Math.round(domePct)}`);

    // Weather & Cycle
    this.elCycle.textContent = `Cycle ${snap.cycle}/${TOTAL_CYCLES}`;
    this.elStorms.textContent = `Storms ${snap.stormsSurvived}/${TOTAL_CYCLES}`;
    this.elWeatherTimer.textContent = `${snap.weatherTimer.toFixed(1)}s`;

    const isStorm = snap.weather === 'storm';
    this.elWeatherBadge.textContent = isStorm ? 'DUST STORM' : 'CLEAR SKY';
    this.elWeatherBadge.classList.toggle('is-storm', isStorm);
    this.elWeatherBadge.classList.toggle('is-clear', !isStorm);

    // Active build / harvest mode buttons
    this.elHarvestBtn.classList.toggle(
      'is-active',
      snap.selectedBuildType === null,
    );
    for (const type of STRUCTURE_ORDER) {
      const btn = this.buildButtons.get(type);
      if (!btn) continue;
      const def = STRUCTURE_DEFS[type];
      const affordable =
        snap.resources.stone >= def.cost.stone &&
        snap.resources.water >= def.cost.water;
      btn.classList.toggle('is-active', snap.selectedBuildType === type);
      btn.classList.toggle('is-unaffordable', !affordable);
    }

    // Audio mute toggle state
    this.elMuteBtn.classList.toggle('is-muted', snap.muted);
    this.elMuteBtn.querySelector('.btn-title')!.textContent = snap.muted
      ? 'Muted'
      : 'Audio On';

    // Compact inspector readout
    this.updateInspector(sim);

    // End-of-game modal
    const showEnd = snap.phase !== 'playing';
    this.elModal.classList.toggle('is-visible', showEnd);
    if (showEnd) {
      if (snap.phase === 'victory') {
        this.elModalTitle.textContent = 'ECO-DOME STABILIZED — VICTORY';
        this.elModalTitle.className = 'modal-title is-victory';
        this.elModalSub.textContent =
          'Cloudstead endured the dust cycles and sealed the skyward sanctuary.';
      } else {
        this.elModalTitle.textContent = 'OUTPOST LOST — DEFEAT';
        this.elModalTitle.className = 'modal-title is-defeat';
        this.elModalSub.textContent =
          snap.defeatReason === 'water_depleted'
            ? 'Water reserves remained depleted for 6 continuous seconds.'
            : 'Central Eco-Core integrity fell to 0 under storm abrasion.';
      }
      this.elModalStats.textContent = `Cycle ${snap.cycle}/${TOTAL_CYCLES} · Storms Survived: ${snap.stormsSurvived} · Eco-Dome: ${domePct.toFixed(0)}% · Core HP: ${Math.ceil(snap.coreHp)}/${snap.coreMaxHp}`;
    }
  }

  private updateInspector(sim: OasisSim): void {
    const snap = sim.getSnapshot();
    const parts: string[] = [];

    if (snap.selectedBuildType) {
      const def = STRUCTURE_DEFS[snap.selectedBuildType];
      parts.push(
        `Build: ${def.label} (${def.cost.stone}S${def.cost.water > 0 ? ` ${def.cost.water}W` : ''})`,
      );
    } else {
      parts.push('Mode: Harvest / Select');
    }

    const focus = snap.selectedTile ?? snap.hoveredTile;
    if (focus) {
      const struct = sim.getStructureAt(focus.tx, focus.tz);
      const dep = getDepositAt(focus.tx, focus.tz);
      if (struct) {
        const def = STRUCTURE_DEFS[struct.type];
        parts.push(
          `Tile (${focus.tx},${focus.tz}): ${def.label} ${Math.ceil(struct.hp)}/${struct.maxHp} HP${struct.shielded ? ' [Shielded -60%]' : ''}`,
        );
      } else if (isCoreTile(focus.tx, focus.tz)) {
        parts.push(
          `Eco-Core (${focus.tx},${focus.tz}): ${Math.ceil(snap.coreHp)}/${snap.coreMaxHp} HP${snap.coreShielded ? ' [Shielded -60%]' : ''}`,
        );
      } else if (dep) {
        parts.push(
          `Node (${focus.tx},${focus.tz}): ${dep.type === 'stone_outcrop' ? 'Stone Outcrop (+14 Stone)' : 'Dew Spring (+14 Water)'}`,
        );
      } else {
        parts.push(`Tile (${focus.tx},${focus.tz}): Open Terrace`);
      }
    }

    if (snap.lastRejectionReason) {
      parts.push(`Notice: ${snap.lastRejectionReason.replace(/_/g, ' ')}`);
    }

    this.elInspector.textContent = parts.join('  |  ');
  }

  private centerOf(el: HTMLElement): { x: number; y: number } {
    const r = el.getBoundingClientRect();
    return {
      x: Math.round((r.left + r.width / 2) * 100) / 100,
      y: Math.round((r.top + r.height / 2) * 100) / 100,
    };
  }

  private mustGet(selector: string): HTMLElement {
    const el = this.root.querySelector<HTMLElement>(selector);
    if (!el) {
      throw new Error(`HUD element missing: ${selector}`);
    }
    return el;
  }

  private renderMarkup(): string {
    const buildButtonsHtml = STRUCTURE_ORDER.map((type) => {
      const def = STRUCTURE_DEFS[type];
      const costText =
        def.cost.water > 0
          ? `${def.cost.stone}S · ${def.cost.water}W`
          : `${def.cost.stone}S`;
      let meta = '';
      if (type === 'dew_tower') meta = '+3.6W/s · -2P';
      if (type === 'wind_turbine') meta = '+5/+7P';
      if (type === 'windbreak_wall') meta = 'R3 -60% Dmg';
      if (type === 'eco_purifier') meta = '+2.4% Dome · -3P';

      return `
        <button id="btn-${type}" data-testid="btn-${type}" class="dock-btn" type="button">
          <span class="btn-key">${def.hotkey}</span>
          <span class="btn-title">${def.label}</span>
          <span class="btn-sub">${costText} · ${meta}</span>
        </button>
      `;
    }).join('');

    return `
      <header class="hud-top" aria-label="Status HUD">
        <div class="hud-cluster hud-brand">
          <div class="brand-title">SKYWARD OASIS</div>
          <div class="brand-sub">云屿工坊 · Cloudstead</div>
        </div>

        <div class="hud-cluster hud-resources">
          <div class="stat-pill">
            <span class="stat-label">STONE</span>
            <span id="val-stone" class="stat-val stone">140</span>
          </div>
          <div id="card-water" class="stat-pill">
            <span class="stat-label">WATER</span>
            <span id="val-water" class="stat-val water">100.0</span>
          </div>
          <div class="stat-pill">
            <span class="stat-label">POWER</span>
            <span id="val-power" class="stat-val power">2 / 0</span>
            <span id="badge-power" class="mini-badge is-ok">STABLE</span>
          </div>
        </div>

        <div class="hud-cluster hud-bars">
          <div class="bar-group">
            <div class="bar-header">
              <span>ECO-CORE HP <span id="badge-core-shield" class="mini-badge is-shield" style="display:none">SHIELDED</span></span>
              <span id="val-core-hp" class="mono">400 / 400</span>
            </div>
            <div class="progress-track">
              <div id="bar-core-hp" class="progress-fill core-fill" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100" style="width:100%"></div>
            </div>
          </div>

          <div class="bar-group">
            <div class="bar-header">
              <span>ECO-DOME</span>
              <span id="val-dome" class="mono">0.0%</span>
            </div>
            <div class="progress-track">
              <div id="bar-dome" class="progress-fill dome-fill" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" style="width:0%"></div>
            </div>
          </div>
        </div>

        <div class="hud-cluster hud-weather">
          <div class="weather-row">
            <span id="val-cycle" class="cycle-text">Cycle 1/${TOTAL_CYCLES}</span>
            <span id="badge-weather" class="weather-badge is-clear">CLEAR SKY</span>
          </div>
          <div class="weather-row sub-row">
            <span id="val-storms">Storms 0/${TOTAL_CYCLES}</span>
            <span id="val-weather-timer" class="mono">20.0s</span>
          </div>
        </div>
      </header>

      <footer class="hud-bottom" aria-label="Build and Action Controls">
        <div id="tile-inspector" class="inspector-bar">Mode: Harvest / Select</div>
        <div class="dock-row">
          <button id="btn-harvest" data-testid="btn-harvest" class="dock-btn is-active" type="button">
            <span class="btn-key">Esc</span>
            <span class="btn-title">Harvest</span>
            <span class="btn-sub">Click Nodes +14</span>
          </button>
          ${buildButtonsHtml}
          <div class="dock-sep"></div>
          <button id="btn-repair" data-testid="btn-repair" class="dock-btn action-btn" type="button">
            <span class="btn-key">F</span>
            <span class="btn-title">Repair</span>
            <span class="btn-sub">${REPAIR_COST.stone}S · ${REPAIR_COST.water}W</span>
          </button>
          <button id="btn-demolish" data-testid="btn-demolish" class="dock-btn action-btn" type="button">
            <span class="btn-key">X</span>
            <span class="btn-title">Demolish</span>
            <span class="btn-sub">50% Refund</span>
          </button>
          <button id="btn-mute" data-testid="btn-mute" class="dock-btn utility-btn" type="button">
            <span class="btn-key">M</span>
            <span class="btn-title">Audio On</span>
            <span class="btn-sub">Synth SFX</span>
          </button>
          <button id="btn-restart" data-testid="btn-restart" class="dock-btn utility-btn" type="button">
            <span class="btn-key">R</span>
            <span class="btn-title">Restart</span>
            <span class="btn-sub">Reset Cycle 1</span>
          </button>
        </div>
      </footer>

      <div id="end-modal" class="end-modal" role="dialog" aria-modal="true">
        <div class="modal-card">
          <h2 id="modal-title" class="modal-title">ECO-DOME STABILIZED</h2>
          <p id="modal-sub" class="modal-sub"></p>
          <div id="modal-stats" class="modal-stats"></div>
          <button id="btn-modal-restart" data-testid="btn-modal-restart" class="modal-btn" type="button">
            Play Again [R]
          </button>
        </div>
      </div>
    `;
  }
}
