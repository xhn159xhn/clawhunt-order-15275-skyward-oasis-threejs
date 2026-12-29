import { FIXED_DT, OasisSimulation } from './core/oasisSim';
import { ThreeIslandScene } from './render/threeIslandScene';

const canvasHost = document.getElementById('canvas-host');
const statsRoot = document.getElementById('starter-stats');

if (!canvasHost || !statsRoot) {
  throw new Error('Starter DOM containers (#canvas-host, #starter-stats) were not found.');
}

const sim = new OasisSimulation(15275);
const scene = new ThreeIslandScene(canvasHost);

let accumulator = 0;
let lastTimeMs = performance.now();
let elapsedSec = 0;

function updateStarterHud(): void {
  const snap = sim.getSnapshot(scene.getCameraState());
  statsRoot!.innerHTML = `
    <div class="stat-chip">浮石 Stone: <strong>${snap.resources.stone}</strong></div>
    <div class="stat-chip">净水 Water: <strong>${snap.resources.water.toFixed(1)}</strong></div>
    <div class="stat-chip">风电 Power: <strong>${snap.powerSupply} / ${snap.powerDemand}</strong></div>
    <div class="stat-chip">核心 Core: <strong>${snap.coreHp} / ${snap.coreMaxHp}</strong></div>
    <div class="stat-chip">周期 Cycle: <strong>${snap.cycle} (${snap.weather})</strong></div>
    <div class="stat-chip">穹顶 Dome: <strong>${snap.domeProgress.toFixed(1)}%</strong></div>
  `;
}

function frame(nowMs: number): void {
  const dt = Math.min((nowMs - lastTimeMs) / 1000, 0.1);
  lastTimeMs = nowMs;
  elapsedSec += dt;
  accumulator += dt;

  while (accumulator >= FIXED_DT) {
    sim.step(FIXED_DT);
    accumulator -= FIXED_DT;
  }

  scene.renderFrame(elapsedSec);
  updateStarterHud();
  requestAnimationFrame(frame);
}

updateStarterHud();
requestAnimationFrame(frame);
