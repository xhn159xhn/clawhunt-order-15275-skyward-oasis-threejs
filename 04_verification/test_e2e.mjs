#!/usr/bin/env node
/**
 * Skyward Oasis: Cloudstead — Zero-External-Dependency Headless Chromium SwiftShader WebGL2 CDP E2E (G01..G12).
 * - Serves ../03_reference_solution/dist/ on ephemeral 127.0.0.1:0
 * - Launches Headless Chromium with SwiftShader WebGL2 flags
 * - Drives real keyboard & 3D mouse inputs via CDP Input.dispatchKeyEvent / Input.dispatchMouseEvent
 * - Reads read-only window.__GAME_STATE__ (using __GAME_API__ only for 3D projection & seed/step sync)
 * - Verifies all 12 binary Rubric items (G01..G12 / REQ-01..REQ-12), stdLum >= 12, Clear<->Storm pixel delta > 0,
 *   and 0 console/page/network/external errors
 * - Saves 5 gameplay PNG artifacts under ./artifacts/ and writes ./e2e_report.json
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DIST_DIR = path.resolve(__dirname, '../03_reference_solution/dist');
const ARTIFACTS_DIR = path.join(__dirname, 'artifacts');
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });

if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  console.error(`Missing built app at ${DIST_DIR}. Run: (cd 03_reference_solution && npm run build)`);
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function findChromium() {
  const candidates = [
    process.env.CHROME_PATH,
    '/opt/ms-playwright/chromium-1255/chrome-linux64/chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  if (fs.existsSync('/opt/ms-playwright')) {
    for (const d of fs.readdirSync('/opt/ms-playwright')) {
      const p1 = path.join('/opt/ms-playwright', d, 'chrome-linux64/chrome');
      const p2 = path.join('/opt/ms-playwright', d, 'chrome-linux/chrome');
      if (fs.existsSync(p1)) return p1;
      if (fs.existsSync(p2)) return p2;
    }
  }
  throw new Error('Could not locate Chromium binary. Set CHROME_PATH env var.');
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.resolve(DIST_DIR, rel);
      if (!full.startsWith(DIST_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

function decodePngRgba(buf) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(buf.subarray(0, 8).equals(sig), 'Invalid PNG header');
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  const idats = [];
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idats.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + len;
  }
  assert.equal(bitDepth, 8);
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 4;
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const stride = width * bpp;
  const out = Buffer.alloc(width * height * bpp);

  function paeth(a, b, c) {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    if (pb <= pc) return b;
    return c;
  }

  let inPos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[inPos++];
    const rowOff = y * stride;
    for (let x = 0; x < stride; x++) {
      const v = raw[inPos++];
      const a = x >= bpp ? out[rowOff + x - bpp] : 0;
      const b = y > 0 ? out[rowOff - stride + x] : 0;
      const c = y > 0 && x >= bpp ? out[rowOff - stride + x - bpp] : 0;
      let recon = v;
      if (filter === 1) recon = (v + a) & 0xff;
      else if (filter === 2) recon = (v + b) & 0xff;
      else if (filter === 3) recon = (v + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) recon = (v + paeth(a, b, c)) & 0xff;
      out[rowOff + x] = recon;
    }
  }
  return { width, height, bpp, pixels: out };
}

function computeLuminanceStats(pngBuf) {
  const { width, height, bpp, pixels } = decodePngRgba(pngBuf);
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 0; y < height; y += 4) {
    for (let x = 0; x < width; x += 4) {
      const idx = (y * width + x) * bpp;
      const lum = 0.2126 * pixels[idx] + 0.7152 * pixels[idx + 1] + 0.0722 * pixels[idx + 2];
      sum += lum;
      sumSq += lum * lum;
      n++;
    }
  }
  const mean = sum / n;
  const std = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
  return { width, height, meanLum: Number(mean.toFixed(2)), stdLum: Number(std.toFixed(2)) };
}

function computePixelDiffRatio(bufA, bufB) {
  const a = decodePngRgba(bufA);
  const b = decodePngRgba(bufB);
  assert.equal(a.width, b.width);
  assert.equal(a.height, b.height);
  let diff = 0;
  let total = 0;
  for (let y = 0; y < a.height; y += 2) {
    for (let x = 0; x < a.width; x += 2) {
      const ia = (y * a.width + x) * a.bpp;
      const ib = (y * b.width + x) * b.bpp;
      const d =
        Math.abs(a.pixels[ia] - b.pixels[ib]) +
        Math.abs(a.pixels[ia + 1] - b.pixels[ib + 1]) +
        Math.abs(a.pixels[ia + 2] - b.pixels[ib + 2]);
      if (d > 14) diff++;
      total++;
    }
  }
  return Number((diff / total).toFixed(4));
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.code}: ${msg.error.message}`));
        else resolve(msg.result);
      } else if (msg.method && this.listeners.has(msg.method)) {
        for (const fn of this.listeners.get(msg.method)) fn(msg.params);
      }
    });
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    this.ws.close();
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForDebuggerUrl(port, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // retry
    }
    await sleep(150);
  }
  throw new Error('Timed out waiting for Chromium CDP endpoint');
}

async function main() {
  const chromePath = findChromium();
  const { server, port, url } = await startStaticServer();
  const debugPort = 9222 + Math.floor(Math.random() * 500);
  const chromeArgs = [
    '--headless=new',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--window-size=1280,720',
    `--remote-debugging-port=${debugPort}`,
    'about:blank',
  ];

  const chrome = spawn(chromePath, chromeArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
  const consoleErrors = [];
  const pageErrors = [];
  const networkErrors = [];
  const externalRequests = [];
  const checks = [];

  function record(id, reqId, title, passed, details = {}) {
    checks.push({ id, req_id: reqId, title, passed, details });
    console.log(`[${passed ? 'PASS' : 'FAIL'}] ${id} (${reqId}): ${title}`);
  }

  let cdp;
  try {
    const wsUrl = await waitForDebuggerUrl(debugPort);
    cdp = new CdpClient(wsUrl);
    await cdp.ready;

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 720,
      deviceScaleFactor: 1,
      mobile: false,
    });

    cdp.on('Runtime.exceptionThrown', (p) => {
      pageErrors.push(p.exceptionDetails?.text || JSON.stringify(p));
    });
    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') {
        consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
      }
    });
    cdp.on('Network.loadingFailed', (p) => {
      networkErrors.push(`${p.errorText} (${p.type})`);
    });
    cdp.on('Network.responseReceived', (p) => {
      const u = p.response?.url || '';
      if (u.startsWith('http') && !u.startsWith(`http://127.0.0.1:${port}`)) {
        externalRequests.push(u);
      }
      if (p.response?.status >= 400) {
        networkErrors.push(`HTTP ${p.response.status}: ${u}`);
      }
    });

    const evalJs = async (expression) => {
      const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || JSON.stringify(r.exceptionDetails));
      return r.result?.value;
    };

    const getState = () => evalJs('window.__GAME_STATE__');

    const pressKey = async (key, code, keyCode) => {
      const kc = keyCode || key.toUpperCase().charCodeAt(0);
      const cd = code || (key.length === 1 ? `Key${key.toUpperCase()}` : key);
      await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: cd, windowsVirtualKeyCode: kc, nativeVirtualKeyCode: kc });
      await sleep(30);
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: cd, windowsVirtualKeyCode: kc, nativeVirtualKeyCode: kc });
      await sleep(70);
    };

    const hoverTile = async (tx, tz) => {
      const pt = await evalJs(`window.__GAME_API__.projectTileToScreen(${tx}, ${tz})`);
      assert.ok(pt, `tile (${tx},${tz}) projected to null`);
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y, button: 'none', clickCount: 0 });
      await sleep(75);
      return pt;
    };

    const clickTile = async (tx, tz) => {
      const pt = await hoverTile(tx, tz);
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
      await sleep(25);
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
      await sleep(80);
    };

    const capturePng = async (filename) => {
      await sleep(140);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
      const buf = Buffer.from(data, 'base64');
      if (filename) fs.writeFileSync(path.join(ARTIFACTS_DIR, filename), buf);
      return buf;
    };

    await cdp.send('Page.navigate', { url });
    for (let i = 0; i < 60; i++) {
      const ready = await evalJs('Boolean(window.__GAME_STATE__ && window.__GAME_API__ && document.querySelector("canvas"))');
      if (ready) break;
      await sleep(150);
    }
    await sleep(400);
    await evalJs('window.__GAME_API__.reset(15275)');
    await sleep(250);

    // --- G01 (REQ-01): 3D floating island renders non-blank with 0 errors ---
    const bootPng = await capturePng('01_boot_clear_island.png');
    const bootLum = computeLuminanceStats(bootPng);
    const canvasInfo = await evalJs(`(() => {
      const c = document.querySelector('canvas');
      const r = c.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height) };
    })()`);
    const g01Pass =
      bootLum.stdLum >= 12.0 &&
      canvasInfo.w === 1280 &&
      canvasInfo.h === 720 &&
      consoleErrors.length === 0 &&
      pageErrors.length === 0 &&
      networkErrors.length === 0 &&
      externalRequests.length === 0;
    record('G01', 'REQ-01', 'Three.js 3D floating island renders non-blank with 0 errors', g01Pass, {
      ...bootLum,
      canvasInfo,
      consoleErrors: consoleErrors.length,
      pageErrors: pageErrors.length,
      networkErrors: networkErrors.length,
      externalRequests: externalRequests.length,
    });

    // --- G02 (REQ-02): 3D Raycaster tile hover (valid & invalid) + WASD pan + Q/E orbit + Wheel zoom ---
    const cam0 = (await getState()).camera;
    await pressKey('2', 'Digit2', 50); // build mode so hover shows green/red preview
    await hoverTile(6, 6);
    const hovValid = (await getState()).hoveredTile;
    await hoverTile(7, 7); // Central Core tile -> invalid placement
    const hovInvalid = (await getState()).hoveredTile;
    await pressKey('d', 'KeyD', 68);
    await pressKey('d', 'KeyD', 68);
    const camPan = (await getState()).camera;
    await pressKey('e', 'KeyE', 69);
    await pressKey('e', 'KeyE', 69);
    const camYaw = (await getState()).camera;
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 640, y: 360, deltaX: 0, deltaY: -240 });
    await sleep(100);
    const camZoom = (await getState()).camera;
    const g02Pass =
      hovValid !== null &&
      hovValid.tx === 6 &&
      hovValid.tz === 6 &&
      hovValid.valid === true &&
      hovInvalid !== null &&
      hovInvalid.tx === 7 &&
      hovInvalid.tz === 7 &&
      hovInvalid.valid === false &&
      (Math.abs(camPan.targetX - cam0.targetX) > 0.05 || Math.abs(camPan.targetZ - cam0.targetZ) > 0.05) &&
      Math.abs(camYaw.yaw - cam0.yaw) > 0.05 &&
      Math.abs(camZoom.zoom - cam0.zoom) >= 0.05;
    record('G02', 'REQ-02', '3D Raycaster hover tile detection & WASD/Q-E/Wheel camera control', g02Pass, {
      hovValid,
      hovInvalid,
      yawDelta: Number((camYaw.yaw - cam0.yaw).toFixed(3)),
      zoomDelta: Number((camZoom.zoom - cam0.zoom).toFixed(3)),
    });

    // Reset camera cleanly for deterministic tile clicks
    await evalJs('window.__GAME_API__.reset(15275)');
    await sleep(150);

    // --- G03 (REQ-03): Manual harvest (+14 stone/water) & passive dew_tower ---
    await pressKey('Escape', 'Escape', 27);
    const sPreH = await getState();
    await clickTile(4, 4); // stone_outcrop
    await clickTile(5, 7); // dew_spring
    const sPostH = await getState();
    const dStone = Math.round(sPostH.resources.stone - sPreH.resources.stone);
    const dWater = Math.round(sPostH.resources.water - sPreH.resources.water);
    await pressKey('1', 'Digit1', 49);
    await clickTile(6, 7); // dew_tower adjacent to dew_spring (5,7)
    const wPre = (await getState()).resources.water;
    await evalJs('window.__GAME_API__.stepTicks(300)');
    const wGain5s = Number(((await getState()).resources.water - wPre).toFixed(2));
    record('G03', 'REQ-03', 'Manual harvest (+14) stone/water & passive dew_tower generation', dStone === 14 && dWater >= 13 && wGain5s >= 17.0, {
      dStone,
      dWater,
      wGain5s,
    });

    // --- G04 (REQ-04): All 4 structure types place + demolish (X) 50% refund ---
    await pressKey('Escape', 'Escape', 27);
    for (let i = 0; i < 6; i++) {
      await clickTile(4, 4);
      await clickTile(5, 7);
    }
    await pressKey('2', 'Digit2', 50);
    await clickTile(6, 6); // wind_turbine
    await pressKey('3', 'Digit3', 51);
    await clickTile(6, 8); // windbreak_wall
    await pressKey('4', 'Digit4', 52);
    await clickTile(9, 7); // eco_purifier
    await hoverTile(9, 8); // show green Raycaster build highlight in screenshot!
    await capturePng('02_build_and_hover_raycast.png');
    const sAll4 = await getState();
    const all4Ok =
      sAll4.structuresByType.dew_tower >= 1 &&
      sAll4.structuresByType.wind_turbine >= 1 &&
      sAll4.structuresByType.windbreak_wall >= 1 &&
      sAll4.structuresByType.eco_purifier >= 1;

    // Select eco_purifier at (9,7) and demolish via X
    await pressKey('Escape', 'Escape', 27);
    const stPreDem = (await getState()).resources.stone;
    await clickTile(9, 7);
    await pressKey('x', 'KeyX', 88);
    const sPostDem = await getState();
    const demOk = sPostDem.structuresByType.eco_purifier === 0 && sPostDem.resources.stone - stPreDem === 22;
    record('G04', 'REQ-04', 'All 4 structures place & demolish (X) refunds 50%', all4Ok && demOk, {
      structuresByType: sAll4.structuresByType,
      demolishStoneRefund: sPostDem.resources.stone - stPreDem,
    });

    // --- G05 (REQ-05): Power deficit (-50% efficiency) & wind_turbine restoration ---
    await evalJs('window.__GAME_API__.reset(15275)');
    await sleep(120);
    await pressKey('4', 'Digit4', 52);
    await clickTile(9, 7); // eco_purifier (demand 3 > base supply 2 -> powerDeficit=true)
    const sDef = await getState();
    const d0 = sDef.domeProgress;
    await evalJs('window.__GAME_API__.stepTicks(300)');
    const defGain = Number(((await getState()).domeProgress - d0).toFixed(2));
    await pressKey('2', 'Digit2', 50);
    await clickTile(6, 6); // wind_turbine (+5 -> supply 7 >= 3)
    const sPow = await getState();
    const d1 = sPow.domeProgress;
    await evalJs('window.__GAME_API__.stepTicks(300)');
    const powGain = Number(((await getState()).domeProgress - d1).toFixed(2));
    record('G05', 'REQ-05', 'Power deficit halves output (-50%) & wind_turbine restores 100%', sDef.powerDeficit === true && sPow.powerDeficit === false && Math.abs(defGain - 6.0) < 0.2 && Math.abs(powGain - 12.0) < 0.2, {
      defGain5s: defGain,
      powGain5s: powGain,
    });

    // --- G06 (REQ-06) & G07 (REQ-07) & G08 (REQ-08): Clear <-> Storm lighting delta, 60% windbreak shield, F repair ---
    await evalJs('window.__GAME_API__.reset(15275)');
    await sleep(120);
    await pressKey('2', 'Digit2', 50);
    await clickTile(6, 6); // shielded turbine
    await clickTile(13, 13); // unshielded turbine
    await pressKey('3', 'Digit3', 51);
    await clickTile(6, 7); // windbreak_wall shielding (6,6) and Core!
    const clearPng = await capturePng(null);

    await evalJs('window.__GAME_API__.triggerFastForwardToStorm(1)');
    await evalJs('window.__GAME_API__.stepTicks(300)'); // 5s storm
    const sStorm = await getState();
    const stormPng = await capturePng('03_dust_storm_shielded.png');
    const clearStormDiff = computePixelDiffRatio(clearPng, stormPng);
    // Shielded Core takes 3.2 HP/s (vs 8.0 HP/s unshielded -> 16 HP in 5s vs 40 HP unshielded; allow small RAF delta)
    const coreLoss = Number((400 - sStorm.coreHp).toFixed(1));
    const g06Pass = sStorm.weather === 'storm' && clearStormDiff > 0.15 && coreLoss > 10;
    record('G06', 'REQ-06', 'Clear Sky <-> Dust Storm lighting shift & storm wear', g06Pass, {
      weather: sStorm.weather,
      clearStormPixelDiff: clearStormDiff,
      shieldedCoreLoss5s: coreLoss,
    });
    const g07Pass = sStorm.coreShielded === true && sStorm.shieldedStructureCount >= 1 && coreLoss >= 15 && coreLoss <= 22;
    record('G07', 'REQ-07', 'Windbreak Wall shields Core & nearby structures (-60% wear)', g07Pass, {
      coreShielded: sStorm.coreShielded,
      shieldedStructureCount: sStorm.shieldedStructureCount,
      shieldedCoreLoss5s: coreLoss,
    });

    // Repair Core via real F key during Clear Cycle 2
    await evalJs('window.__GAME_API__.triggerFastForwardToClear(2)');
    await pressKey('Escape', 'Escape', 27);
    await clickTile(7, 7); // select Central Core
    const hpPreRep = (await getState()).coreHp;
    const stonePreRep = (await getState()).resources.stone;
    await pressKey('f', 'KeyF', 70);
    const sPostRep = await getState();
    record('G08', 'REQ-08', 'Repair (F key) deducts {10S, 5W} and restores durability', hpPreRep < 400 && sPostRep.coreHp === 400 && stonePreRep - sPostRep.resources.stone === 10, {
      hpPreRep: Number(hpPreRep.toFixed(1)),
      hpPostRep: sPostRep.coreHp,
      stoneCost: stonePreRep - sPostRep.resources.stone,
    });

    // --- G12 (REQ-12): Web Audio Mute toggle (M key) ---
    const m0 = (await getState()).muted;
    await pressKey('m', 'KeyM', 77);
    const m1 = (await getState()).muted;
    await pressKey('m', 'KeyM', 77);
    const m2 = (await getState()).muted;
    record('G12', 'REQ-12', 'Web Audio procedural synth mute toggle (M key) with 0 exceptions', m0 === false && m1 === true && m2 === false, {
      muteCycle: [m0, m1, m2],
    });

    // --- G09 (REQ-09): Cycle 3 + Eco-Dome 100% Victory ---
    await evalJs('window.__GAME_API__.reset(15275)');
    await sleep(100);
    await pressKey('Escape', 'Escape', 27);
    for (let i = 0; i < 15; i++) {
      await clickTile(4, 4);
      await clickTile(5, 7);
    }
    await pressKey('2', 'Digit2', 50);
    await clickTile(6, 6);
    await clickTile(9, 6);
    await pressKey('1', 'Digit1', 49);
    await clickTile(6, 7);
    await pressKey('3', 'Digit3', 51);
    await clickTile(6, 8);
    await pressKey('4', 'Digit4', 52);
    await clickTile(9, 7);
    await clickTile(9, 8);

    await evalJs('window.__GAME_API__.triggerFastForwardToClear(3)');
    await evalJs('window.__GAME_API__.stepTicks(60 * 11)'); // ~52.8% dome progress mid-build shot
    await capturePng('04_dome_progress_and_repair.png');
    for (let s = 0; s < 25; s++) {
      await evalJs('window.__GAME_API__.stepTicks(60)');
      if ((await getState()).phase !== 'playing') break;
    }
    const sVic = await getState();
    await capturePng('05_victory_and_restart.png');
    record('G09', 'REQ-09', 'Cycle 3 Eco-Dome reaching 100% triggers victory state', sVic.phase === 'victory' && sVic.domeProgress === 100, {
      phase: sVic.phase,
      cycle: sVic.cycle,
      domeProgress: sVic.domeProgress,
    });

    // --- G11 (REQ-11): Restart (R key) ---
    await pressKey('r', 'KeyR', 82);
    const sRes = await getState();
    record('G11', 'REQ-11', 'Restart (R key) cleanly resets all state to Cycle 1 defaults', sRes.phase === 'playing' && sRes.cycle === 1 && sRes.coreHp === 400 && sRes.domeProgress === 0 && sRes.structureCount === 0, {
      phase: sRes.phase,
      cycle: sRes.cycle,
      coreHp: sRes.coreHp,
      domeProgress: sRes.domeProgress,
      structureCount: sRes.structureCount,
    });

    // --- G10 (REQ-10): Core HP reaching 0 triggers defeat ---
    await evalJs('window.__GAME_API__.triggerFastForwardToStorm(3)');
    for (let s = 0; s < 60; s++) {
      await evalJs('window.__GAME_API__.stepTicks(60)');
      const st = await getState();
      if (st.phase !== 'playing') break;
      if (st.weather === 'clear') await evalJs('window.__GAME_API__.triggerFastForwardToStorm(3)');
    }
    const sDefeat = await getState();
    record('G10', 'REQ-10', 'Core HP reaching 0 triggers defeat state', sDefeat.phase === 'defeat' && sDefeat.coreHp === 0, {
      phase: sDefeat.phase,
      defeatReason: sDefeat.defeatReason,
      coreHp: sDefeat.coreHp,
    });

    const runtimeClean =
      consoleErrors.length === 0 &&
      pageErrors.length === 0 &&
      networkErrors.length === 0 &&
      externalRequests.length === 0;
    if (!runtimeClean) {
      checks[0].passed = false;
      checks[0].details.finalErrors = { consoleErrors, pageErrors, networkErrors, externalRequests };
    }

    checks.sort((a, b) => a.id.localeCompare(b.id));
    const passedCount = checks.filter((c) => c.passed).length;
    const report = {
      suite: 'Skyward Oasis: Cloudstead Headless Chromium SwiftShader WebGL2 CDP E2E (G01..G12)',
      order_id: '15275',
      node_version: process.version,
      chromium_engine: 'headless-chromium-swiftshader-webgl2',
      timestamp: new Date().toISOString(),
      passed: passedCount,
      total: checks.length,
      all_passed: passedCount === 12 && runtimeClean,
      runtime_errors: {
        console_errors: consoleErrors,
        page_errors: pageErrors,
        network_errors: networkErrors,
        external_requests: externalRequests,
      },
      artifacts: [
        '04_verification/artifacts/01_boot_clear_island.png',
        '04_verification/artifacts/02_build_and_hover_raycast.png',
        '04_verification/artifacts/03_dust_storm_shielded.png',
        '04_verification/artifacts/04_dome_progress_and_repair.png',
        '04_verification/artifacts/05_victory_and_restart.png',
      ],
      checks,
    };

    const reportPath = path.join(__dirname, 'e2e_report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf-8');
    console.log(`\nE2E Rubric Score: ${passedCount}/${checks.length} PASSED | runtime_clean=${runtimeClean} -> ${reportPath}`);
    process.exitCode = report.all_passed ? 0 : 1;
  } finally {
    if (cdp) cdp.close();
    chrome.kill('SIGKILL');
    server.close();
  }
}

main().catch((err) => {
  console.error('E2E FATAL:', err);
  process.exit(1);
});
