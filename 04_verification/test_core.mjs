#!/usr/bin/env node
/**
 * Skyward Oasis: Cloudstead — Zero-Dependency 60Hz Deterministic Core Simulation Suite (T01..T09).
 * Loads compiled ESM modules directly from ../03_reference_solution/dist-core/.
 * Writes ./core_report.json and exits 0 iff 9/9 PASS.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const corePath = path.resolve(__dirname, '../03_reference_solution/dist-core/core/oasisSim.js');
if (!fs.existsSync(corePath)) {
  console.error(`Missing compiled core module: ${corePath}`);
  console.error('Run: (cd 03_reference_solution && npm run build:core)');
  process.exit(1);
}

const { OasisSim } = await import(corePath);

const results = [];

function runTest(id, reqId, title, fn) {
  const t0 = Date.now();
  try {
    const metrics = fn() || {};
    results.push({ id, req_id: reqId, title, passed: true, duration_ms: Date.now() - t0, metrics });
    console.log(`[PASS] ${id} (${reqId}): ${title}`);
  } catch (err) {
    results.push({
      id,
      req_id: reqId,
      title,
      passed: false,
      duration_ms: Date.now() - t0,
      error: err instanceof Error ? err.message : String(err),
    });
    console.error(`[FAIL] ${id} (${reqId}): ${title} -> ${err instanceof Error ? err.message : err}`);
  }
}

// T01 -> REQ-03: Manual harvest (+14 stone/water) & passive dew_tower (+4.8/s near spring, net +3.6/s after core 1.2/s upkeep)
runTest('T01', 'REQ-03', 'Manual +14 harvest on stone_outcrop/dew_spring and passive dew_tower water generation', () => {
  const sim = new OasisSim(15275);
  const s0 = sim.getSnapshot();
  assert.equal(s0.resources.stone, 140);
  assert.equal(s0.resources.water, 100);

  // stone_outcrop at (4,4), dew_spring at (5,7)
  assert.equal(sim.harvestTile(4, 4), true);
  assert.equal(sim.harvestTile(5, 7), true);
  const s1 = sim.getSnapshot();
  assert.equal(s1.resources.stone, 154);
  assert.equal(s1.resources.water, 114);

  // Place dew_tower adjacent to dew_spring (5,7) at (6,7) -> uses 2 power (base supply = 2, no deficit!)
  assert.equal(sim.placeStructure('dew_tower', 6, 7), true);
  const w0 = sim.getSnapshot().resources.water;
  sim.stepTicks(300); // 5s: +4.8/s dew_tower - 1.2/s core upkeep = +3.6/s -> +18.0 water
  const wGain = sim.getSnapshot().resources.water - w0;
  assert.ok(Math.abs(wGain - 18.0) < 0.15, `expected ~+18.0 net water in 5s, got ${wGain}`);
  return { manualStoneGain: 14, manualWaterGain: 14, netWaterGain5s: Number(wGain.toFixed(2)) };
});

// T02 -> REQ-04: All 4 structures placement, cost deduction, tile occupancy & 50% demolish refund
runTest('T02', 'REQ-04', 'All 4 structures placement, occupancy validation, and 50% demolish refund', () => {
  const sim = new OasisSim(15275);
  for (let i = 0; i < 6; i++) {
    sim.harvestTile(4, 4);
    sim.harvestTile(5, 7);
  }
  assert.equal(sim.placeStructure('dew_tower', 6, 7), true);
  assert.equal(sim.placeStructure('wind_turbine', 6, 6), true);
  assert.equal(sim.placeStructure('windbreak_wall', 6, 8), true);
  assert.equal(sim.placeStructure('eco_purifier', 9, 7), true);

  // Cannot place on occupied tile or central core (7,7)
  assert.equal(sim.placeStructure('windbreak_wall', 6, 8), false);
  assert.equal(sim.placeStructure('windbreak_wall', 7, 7), false);

  const snap = sim.getSnapshot();
  assert.equal(snap.structureCount, 4);
  assert.equal(snap.structuresByType.dew_tower, 1);
  assert.equal(snap.structuresByType.wind_turbine, 1);
  assert.equal(snap.structuresByType.windbreak_wall, 1);
  assert.equal(snap.structuresByType.eco_purifier, 1);

  // Demolish eco_purifier (cost 45 stone, 25 water -> 50% refund = 22 stone, 12 water)
  const before = sim.getSnapshot().resources;
  assert.equal(sim.demolishStructure(9, 7), true);
  assert.equal(sim.getStructureAt(9, 7), null);
  const after = sim.getSnapshot().resources;
  assert.equal(after.stone - before.stone, 22);
  assert.equal(after.water - before.water, 12);
  return { placedTypes: 4, demolishRefundStone: 22, demolishRefundWater: 12 };
});

// T03 -> REQ-05: Power deficit (-50% efficiency on dew_tower & eco_purifier) and restoration via wind_turbine
runTest('T03', 'REQ-05', 'Power deficit enforces exact -50% efficiency and wind_turbine restores 100%', () => {
  const sim = new OasisSim(15275);
  // Base supply = 2; placing eco_purifier (demand 3) creates powerDeficit = true (2 < 3)!
  assert.equal(sim.placeStructure('eco_purifier', 9, 7), true);
  const sDef = sim.getSnapshot();
  assert.equal(sDef.powerSupply, 2);
  assert.equal(sDef.powerDemand, 3);
  assert.equal(sDef.powerDeficit, true);

  const d0 = sDef.domeProgress;
  sim.stepTicks(300); // 5s at 0.5x of 2.4%/s = +6.0%
  const deficitGain = sim.getSnapshot().domeProgress - d0;
  assert.ok(Math.abs(deficitGain - 6.0) < 0.1, `expected +6.0% dome gain under deficit, got ${deficitGain}`);

  // Add wind_turbine (+5 power -> supply 7 >= demand 3 -> powerDeficit = false)
  assert.equal(sim.placeStructure('wind_turbine', 6, 6), true);
  const sFull = sim.getSnapshot();
  assert.equal(sFull.powerDeficit, false);
  const d1 = sFull.domeProgress;
  sim.stepTicks(300); // 5s at 1.0x of 2.4%/s = +12.0%
  const fullGain = sim.getSnapshot().domeProgress - d1;
  assert.ok(Math.abs(fullGain - 12.0) < 0.1, `expected +12.0% dome gain when powered, got ${fullGain}`);
  return { deficitGain5s: Number(deficitGain.toFixed(2)), fullGain5s: Number(fullGain.toFixed(2)) };
});

// T04 -> REQ-06: 3-cycle Clear Sky <-> Dust Storm transitions and unshielded storm wear
runTest('T04', 'REQ-06', '3-cycle Clear Sky <-> Dust Storm weather transitions and storm durability wear', () => {
  const sim = new OasisSim(15275);
  assert.equal(sim.getSnapshot().weather, 'clear');
  assert.equal(sim.getSnapshot().cycle, 1);

  // Place an unshielded wind_turbine far from walls at (2,2)
  assert.equal(sim.placeStructure('wind_turbine', 2, 2), true);
  const hpClear0 = sim.getStructureAt(2, 2).hp;
  sim.stepTicks(180); // 3s clear sky -> 0 wear
  assert.equal(sim.getStructureAt(2, 2).hp, hpClear0);

  // Trigger Storm Cycle 1 -> 8 HP/s wear on unshielded turbine & core
  sim.triggerFastForwardToStorm(1);
  assert.equal(sim.getSnapshot().weather, 'storm');
  assert.equal(sim.getSnapshot().stormIntensity, 1.0);
  const corePre = sim.getSnapshot().coreHp;
  sim.stepTicks(180); // 3s storm -> -24 HP
  const turbDmg = hpClear0 - sim.getStructureAt(2, 2).hp;
  const coreDmg = corePre - sim.getSnapshot().coreHp;
  assert.ok(Math.abs(turbDmg - 24) < 0.2, `expected ~24 storm dmg in 3s, got ${turbDmg}`);
  assert.ok(Math.abs(coreDmg - 24) < 0.2, `expected ~24 core storm dmg in 3s, got ${coreDmg}`);
  return { clearWear3s: 0, stormWear3s: Number(turbDmg.toFixed(2)), coreStormWear3s: Number(coreDmg.toFixed(2)) };
});

// T05 -> REQ-07: windbreak_wall reduces Dust Storm wear by exact 60% (0.40x) within radius 3.0
runTest('T05', 'REQ-07', 'Windbreak Wall shields structures & Core within radius 3.0 by exact 60% (-60% wear)', () => {
  const sim = new OasisSim(15275);
  // Shielded turbine at (6,6) near windbreak_wall at (6,7) (dist 1.0 <= 3.0); also shields Core!
  // Unshielded turbine at (13,13) (dist > 3.0)
  assert.equal(sim.placeStructure('wind_turbine', 6, 6), true);
  assert.equal(sim.placeStructure('wind_turbine', 13, 13), true);
  assert.equal(sim.placeStructure('windbreak_wall', 6, 7), true);

  const sPre = sim.getSnapshot();
  assert.equal(sPre.coreShielded, true);
  assert.equal(sim.getStructureAt(6, 6).shielded, true);
  assert.equal(sim.getStructureAt(13, 13).shielded, false);

  sim.triggerFastForwardToStorm(1);
  const sHp0 = sim.getStructureAt(6, 6).hp;
  const uHp0 = sim.getStructureAt(13, 13).hp;
  const cHp0 = sim.getSnapshot().coreHp;
  sim.stepTicks(300); // 5s Cycle 1 storm: unshielded = 40 HP, shielded = 16 HP (0.40x)
  const shieldedLoss = sHp0 - sim.getStructureAt(6, 6).hp;
  const unshieldedLoss = uHp0 - sim.getStructureAt(13, 13).hp;
  const coreLoss = cHp0 - sim.getSnapshot().coreHp;
  const reductionRatio = 1 - shieldedLoss / unshieldedLoss;
  assert.ok(Math.abs(reductionRatio - 0.6) < 0.02, `expected 60% damage reduction, got ${(reductionRatio * 100).toFixed(1)}%`);
  assert.ok(Math.abs(coreLoss - 16) < 0.2, `expected shielded core loss ~16, got ${coreLoss}`);
  return {
    unshieldedLoss5s: Number(unshieldedLoss.toFixed(2)),
    shieldedLoss5s: Number(shieldedLoss.toFixed(2)),
    reductionPct: Number((reductionRatio * 100).toFixed(1)),
  };
});

// T06 -> REQ-08: Repair deducts {10 stone, 5 water} and restores +60 structure HP / +80 core HP
runTest('T06', 'REQ-08', 'Repair deducts {10 stone, 5 water} and restores +60 structure HP and +80 core HP', () => {
  const sim = new OasisSim(15275);
  assert.equal(sim.placeStructure('wind_turbine', 2, 2), true);
  sim.triggerFastForwardToStorm(1);
  sim.stepTicks(300); // 5s -> -40 HP on turbine (60/100) and -40 HP on core (360/400)
  sim.triggerFastForwardToClear(2);

  // 1) Repair selected structure (+60 HP, clamped to maxHp=100)
  sim.selectTile(2, 2);
  const stBefore = sim.getSnapshot().resources;
  const hpBefore = sim.getStructureAt(2, 2).hp;
  assert.equal(sim.repairSelectedOrCore(), true);
  const hpAfter = sim.getStructureAt(2, 2).hp;
  assert.equal(hpAfter, 100);
  assert.equal(stBefore.stone - sim.getSnapshot().resources.stone, 10);
  assert.ok(Math.abs(stBefore.water - sim.getSnapshot().resources.water - 5) < 0.01);

  // 2) Deselect structure (select core tile 7,7) and repair Core (+80 HP, clamped to 400)
  sim.selectTile(7, 7);
  const corePre = sim.getSnapshot().coreHp;
  assert.ok(corePre < 400);
  assert.equal(sim.repairSelectedOrCore(), true);
  assert.equal(sim.getSnapshot().coreHp, 400);
  return { structureHpBefore: Number(hpBefore.toFixed(1)), structureHpAfter: hpAfter, coreHpBefore: Number(corePre.toFixed(1)), coreHpAfter: 400 };
});

// T07 -> REQ-09: Reaching domeProgress >= 100 on Cycle 3 triggers victory
runTest('T07', 'REQ-09', 'Eco-Dome reaching 100% on Cycle 3 transitions phase to victory', () => {
  const sim = new OasisSim(15275);
  for (let i = 0; i < 15; i++) {
    sim.harvestTile(4, 4);
    sim.harvestTile(5, 7);
  }
  assert.equal(sim.placeStructure('wind_turbine', 6, 6), true);
  assert.equal(sim.placeStructure('wind_turbine', 9, 6), true);
  assert.equal(sim.placeStructure('dew_tower', 6, 7), true);
  assert.equal(sim.placeStructure('windbreak_wall', 6, 8), true);
  assert.equal(sim.placeStructure('eco_purifier', 9, 7), true);
  assert.equal(sim.placeStructure('eco_purifier', 9, 8), true);

  sim.triggerFastForwardToClear(3);
  for (let s = 0; s < 35 && sim.getSnapshot().phase === 'playing'; s++) {
    sim.stepTicks(60);
  }
  const snap = sim.getSnapshot();
  assert.equal(snap.phase, 'victory', `expected victory, got ${snap.phase} (dome=${snap.domeProgress}, cycle=${snap.cycle})`);
  assert.equal(snap.domeProgress, 100);
  return { phase: snap.phase, cycle: snap.cycle, domeProgress: snap.domeProgress, coreHp: Number(snap.coreHp.toFixed(1)) };
});

// T08 -> REQ-10: Both core_collapsed (coreHp <= 0) and water_depleted (6s at 0 water) trigger defeat
runTest('T08', 'REQ-10', 'Both core collapse (coreHp=0) and 6s water depletion trigger defeat state', () => {
  // Case A: core collapse under Cycle 3 storm (12 HP/s)
  const simA = new OasisSim(15275);
  simA.harvestTile(5, 7);
  simA.harvestTile(5, 7);
  simA.harvestTile(5, 7);
  simA.triggerFastForwardToStorm(3);
  for (let s = 0; s < 60 && simA.getSnapshot().phase === 'playing'; s++) {
    simA.stepTicks(60);
    if (simA.getSnapshot().weather === 'clear') simA.triggerFastForwardToStorm(3);
  }
  const snapA = simA.getSnapshot();
  assert.equal(snapA.phase, 'defeat');
  assert.equal(snapA.defeatReason, 'core_collapsed');
  assert.equal(snapA.coreHp, 0);

  // Case B: water depletion (run clear sky with no dew_tower until 100 water drains + 6s)
  const simB = new OasisSim(15275);
  for (let s = 0; s < 120 && simB.getSnapshot().phase === 'playing'; s++) {
    simB.stepTicks(60);
    if (simB.getSnapshot().weather === 'storm') simB.triggerFastForwardToClear(1);
  }
  const snapB = simB.getSnapshot();
  assert.equal(snapB.phase, 'defeat');
  assert.equal(snapB.defeatReason, 'water_depleted');
  assert.ok(snapB.waterDepletedSec >= 6.0);
  return { caseA: snapA.defeatReason, caseB: snapB.defeatReason, waterDepletedSec: Number(snapB.waterDepletedSec.toFixed(2)) };
});

// T09 -> REQ-11: Reset cleanly restores Cycle 1 starting defaults
runTest('T09', 'REQ-11', 'Reset cleanly restores Cycle 1 defaults and clears all structures', () => {
  const sim = new OasisSim(15275);
  sim.harvestTile(4, 4);
  sim.placeStructure('wind_turbine', 6, 6);
  sim.triggerFastForwardToStorm(2);
  sim.stepTicks(180);

  sim.reset(15275);
  const snap = sim.getSnapshot();
  assert.equal(snap.phase, 'playing');
  assert.equal(snap.cycle, 1);
  assert.equal(snap.weather, 'clear');
  assert.equal(snap.coreHp, 400);
  assert.equal(snap.domeProgress, 0);
  assert.equal(snap.structureCount, 0);
  assert.deepEqual(snap.resources, { stone: 140, water: 100 });
  return { phase: snap.phase, cycle: snap.cycle, coreHp: snap.coreHp, resources: snap.resources };
});

const passedCount = results.filter((r) => r.passed).length;
const report = {
  suite: 'Skyward Oasis: Cloudstead Core Simulation (60Hz Deterministic)',
  order_id: '15275',
  node_version: process.version,
  timestamp: new Date().toISOString(),
  passed: passedCount,
  total: results.length,
  all_passed: passedCount === results.length,
  results,
};

const outPath = path.join(__dirname, 'core_report.json');
fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf-8');
console.log(`\nCore Simulation Result: ${passedCount}/${results.length} PASSED -> ${outPath}`);
process.exit(report.all_passed ? 0 : 1);
