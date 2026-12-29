import './styles.css';
import { SynthAudio } from './audio/synthAudio.js';
import { OasisSim } from './core/oasisSim.js';
import { DEFAULT_SEED, FIXED_DT } from './data/gameData.js';
import { ThreeIslandScene } from './render/threeIslandScene.js';
import { installGameApi, publishGameState } from './telemetry/debugBridge.js';
import { HudController } from './ui/hudController.js';

function bootstrap(): void {
  const canvasHost = document.getElementById('canvas-host');
  const hudRoot = document.getElementById('hud-root');
  if (!canvasHost || !hudRoot) {
    throw new Error('Missing #canvas-host or #hud-root mount elements');
  }

  const sim = new OasisSim(DEFAULT_SEED);
  const scene = new ThreeIslandScene(canvasHost);
  const audio = new SynthAudio();

  const syncAll = (snapWeather = false, renderNow = false): void => {
    sim.setCameraState(scene.getCameraState());
    const events = sim.drainEvents();
    audio.handleEvents(events);
    scene.syncFromSim(sim, snapWeather);
    hud.update(sim);
    publishGameState(sim.getSnapshot());
    if (renderNow) {
      scene.renderFrame(0, sim);
    }
  };

  const doRestart = (seed?: number): void => {
    sim.reset(seed);
    scene.resetCamera();
    syncAll(true, true);
  };

  const hud = new HudController(hudRoot, {
    onSelectBuildType: (type) => {
      audio.unlock();
      sim.selectBuildType(type);
      syncAll(false, true);
    },
    onRepair: () => {
      audio.unlock();
      sim.repairSelectedOrCore();
      syncAll(false, true);
    },
    onDemolish: () => {
      audio.unlock();
      sim.demolishSelected();
      syncAll(false, true);
    },
    onToggleMute: () => {
      const nextMuted = sim.toggleMute();
      audio.setMuted(nextMuted);
      syncAll(false, false);
    },
    onRestart: () => {
      audio.unlock();
      doRestart();
    },
  });

  // Pointer hover & click via Three.js Raycaster on canvas
  const canvas = scene.getDomElement();

  canvas.addEventListener('mousemove', (ev) => {
    const picked = scene.pickTileFromClient(ev.clientX, ev.clientY);
    sim.setHoveredTile(picked);
    scene.syncFromSim(sim, false);
    hud.update(sim);
    publishGameState(sim.getSnapshot());
  });

  canvas.addEventListener('mouseleave', () => {
    sim.setHoveredTile(null);
    scene.syncFromSim(sim, false);
    hud.update(sim);
    publishGameState(sim.getSnapshot());
  });

  canvas.addEventListener('mousedown', (ev) => {
    if (ev.button !== 0) return;
    audio.unlock();
    const picked = scene.pickTileFromClient(ev.clientX, ev.clientY);
    sim.setHoveredTile(picked);
    if (picked) {
      sim.handleTileClick(picked.tx, picked.tz);
    }
    syncAll(false, true);
  });

  // Wheel zoom
  canvas.addEventListener(
    'wheel',
    (ev) => {
      ev.preventDefault();
      const step = ev.deltaY < 0 ? 0.1 : -0.1;
      scene.zoomCamera(step);
      sim.setCameraState(scene.getCameraState());
      publishGameState(sim.getSnapshot());
      scene.renderFrame(0, sim);
    },
    { passive: false },
  );

  // Keyboard controls (WASD pan, Q/E orbit, 1-4 build, Esc harvest, F repair, X demolish, M mute, R restart)
  const heldKeys = new Set<string>();

  window.addEventListener('keydown', (ev) => {
    const key = ev.key.toLowerCase();
    audio.unlock();

    if (key === '1') {
      sim.selectBuildType('dew_tower');
      syncAll(false, true);
      return;
    }
    if (key === '2') {
      sim.selectBuildType('wind_turbine');
      syncAll(false, true);
      return;
    }
    if (key === '3') {
      sim.selectBuildType('windbreak_wall');
      syncAll(false, true);
      return;
    }
    if (key === '4') {
      sim.selectBuildType('eco_purifier');
      syncAll(false, true);
      return;
    }
    if (key === 'escape') {
      sim.selectBuildType(null);
      syncAll(false, true);
      return;
    }
    if (key === 'f') {
      sim.repairSelectedOrCore();
      syncAll(false, true);
      return;
    }
    if (key === 'x') {
      sim.demolishSelected();
      syncAll(false, true);
      return;
    }
    if (key === 'm') {
      const nextMuted = sim.toggleMute();
      audio.setMuted(nextMuted);
      syncAll(false, false);
      return;
    }
    if (key === 'r') {
      doRestart();
      return;
    }

    // Camera movement keys: apply immediate deterministic impulse + track held state
    if (
      key === 'w' ||
      key === 'a' ||
      key === 's' ||
      key === 'd' ||
      key === 'q' ||
      key === 'e'
    ) {
      if (!heldKeys.has(key)) {
        if (key === 'w') scene.panCamera(0.35, 0);
        if (key === 's') scene.panCamera(-0.35, 0);
        if (key === 'a') scene.panCamera(0, -0.35);
        if (key === 'd') scene.panCamera(0, 0.35);
        if (key === 'q') scene.orbitCamera(-0.12);
        if (key === 'e') scene.orbitCamera(0.12);
        sim.setCameraState(scene.getCameraState());
        publishGameState(sim.getSnapshot());
        scene.renderFrame(0, sim);
      }
      heldKeys.add(key);
    }
  });

  window.addEventListener('keyup', (ev) => {
    heldKeys.delete(ev.key.toLowerCase());
  });

  window.addEventListener('blur', () => {
    heldKeys.clear();
  });

  window.addEventListener('resize', () => {
    scene.handleResize();
    scene.renderFrame(0, sim);
  });

  // Expose deterministic CDP & debug bridge
  installGameApi({
    setSeed: (n: number) => {
      sim.setSeed(n);
      syncAll(false, false);
    },
    stepTicks: (n: number) => {
      sim.stepTicks(n);
      syncAll(true, true);
    },
    projectTileToScreen: (tx: number, tz: number) =>
      scene.projectTileToScreen(tx, tz),
    getButtonPos: (id: string) => hud.getButtonPos(id),
    triggerFastForwardToStorm: (cycleNum?: number) => {
      sim.triggerFastForwardToStorm(cycleNum);
      syncAll(true, true);
    },
    triggerFastForwardToClear: (cycleNum?: number) => {
      sim.triggerFastForwardToClear(cycleNum);
      syncAll(true, true);
    },
    reset: (seed?: number) => {
      doRestart(seed);
    },
  });

  // Initial synchronous render & telemetry publish
  syncAll(true, true);

  // Fixed-60Hz simulation loop + continuous smooth 3D animation & held-key camera motion
  let lastTime = performance.now();
  let accumulator = 0;

  const frameLoop = (now: number): void => {
    const rawDt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    // Continuous smooth camera motion for held WASD / Q / E keys
    let camMoved = false;
    const panSpeed = 6.5 * rawDt;
    const orbitSpeed = 1.65 * rawDt;
    if (heldKeys.has('w')) {
      scene.panCamera(panSpeed, 0);
      camMoved = true;
    }
    if (heldKeys.has('s')) {
      scene.panCamera(-panSpeed, 0);
      camMoved = true;
    }
    if (heldKeys.has('a')) {
      scene.panCamera(0, -panSpeed);
      camMoved = true;
    }
    if (heldKeys.has('d')) {
      scene.panCamera(0, panSpeed);
      camMoved = true;
    }
    if (heldKeys.has('q')) {
      scene.orbitCamera(-orbitSpeed);
      camMoved = true;
    }
    if (heldKeys.has('e')) {
      scene.orbitCamera(orbitSpeed);
      camMoved = true;
    }
    if (camMoved) {
      sim.setCameraState(scene.getCameraState());
    }

    accumulator += rawDt;
    let stepsRun = 0;
    while (accumulator >= FIXED_DT && stepsRun < 6) {
      sim.stepTicks(1);
      accumulator -= FIXED_DT;
      stepsRun += 1;
    }

    const events = sim.drainEvents();
    if (events.length > 0) {
      audio.handleEvents(events);
    }

    scene.syncFromSim(sim, false);
    scene.renderFrame(rawDt, sim);
    hud.update(sim);
    publishGameState(sim.getSnapshot());

    requestAnimationFrame(frameLoop);
  };

  requestAnimationFrame(frameLoop);
}

bootstrap();
