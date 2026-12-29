import * as THREE from 'three';
import type { DepositType, StructureType } from '../core/types.js';
import { STRUCTURE_DEFS } from '../data/gameData.js';

export interface IslandTexturePack {
  grassInnerMaps: THREE.CanvasTexture[];
  grassMidMaps: THREE.CanvasTexture[];
  grassBumpMap: THREE.CanvasTexture;
  grassRoughnessMap: THREE.CanvasTexture;
  stoneRimMaps: THREE.CanvasTexture[];
  stoneBumpMap: THREE.CanvasTexture;
  stoneRoughnessMap: THREE.CanvasTexture;
  terraceSideMap: THREE.CanvasTexture;
  corePlazaMap: THREE.CanvasTexture;
  cliffRockMap: THREE.CanvasTexture;
  cliffBumpMap: THREE.CanvasTexture;
  waterfallMap: THREE.CanvasTexture;
  softParticleMap: THREE.CanvasTexture;
  windStreakMap: THREE.CanvasTexture;
  shieldRingMap: THREE.CanvasTexture;
}

export interface SkyDomeRig {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  sunDir: THREE.Vector3;
}

export interface WaterfallAnimItem {
  group: THREE.Group;
  material: THREE.MeshStandardMaterial;
  veilMaterial: THREE.MeshBasicMaterial;
  mistPuffs: { sprite: THREE.Sprite; basePos: THREE.Vector3; phase: number; speed: number }[];
}

export interface IslandUndersideRig {
  group: THREE.Group;
  waterfalls: WaterfallAnimItem[];
  crystalMat: THREE.MeshStandardMaterial;
  miniIslets: { group: THREE.Group; baseY: number; phase: number }[];
  distantSpiresMat: THREE.MeshStandardMaterial;
  distantCapsMat: THREE.MeshStandardMaterial;
}

export interface AnimatedStructureRig {
  group: THREE.Group;
  rotor?: THREE.Object3D;
  orbiter?: THREE.Object3D;
  pulseMesh?: THREE.Mesh;
  rippleRing?: THREE.Mesh;
  mistGroup?: THREE.Group;
  beamMesh?: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
  shieldRing?: THREE.Mesh;
  baseMaterials: THREE.MeshStandardMaterial[];
}

export interface CoreSanctuaryRig {
  group: THREE.Group;
  crystal: THREE.Mesh;
  crystalOuter: THREE.Mesh;
  ring: THREE.Mesh;
  ringInner: THREE.Mesh;
  coreLight: THREE.PointLight;
  motes: { mesh: THREE.Mesh; angle: number; radius: number; baseY: number; speed: number }[];
  domeMesh: THREE.Mesh;
  domeShaderMat: THREE.ShaderMaterial;
  domeWire: THREE.Mesh;
  domeBaseRing: THREE.Mesh;
  shieldAura: THREE.Mesh;
}

export interface CloudClusterRig {
  group: THREE.Group;
  topMaterial: THREE.MeshStandardMaterial;
  lowerSeaMaterial: THREE.MeshStandardMaterial;
  clouds: {
    mesh: THREE.Group;
    baseAngle: number;
    radius: number;
    y: number;
    speed: number;
    bobAmp: number;
  }[];
}

// ---------------------------------------------------------------------------
// Deterministic Seeded PRNG & 2D Painterly Noise Helpers (100% Offline)
// ---------------------------------------------------------------------------

function makePrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise2D(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = smoothstep(x - xi);
  const yf = smoothstep(y - yi);

  const x0 = ((xi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((yi % period) + period) % period;
  const y1 = (y0 + 1) % period;

  const v00 = hash2(x0, y0, seed);
  const v10 = hash2(x1, y0, seed);
  const v01 = hash2(x0, y1, seed);
  const v11 = hash2(x1, y1, seed);

  const nx0 = v00 + (v10 - v00) * xf;
  const nx1 = v01 + (v11 - v01) * xf;
  return nx0 + (nx1 - nx0) * yf;
}

function fbm2D(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise2D(u * freq, v * freq, freq, seed + o * 97);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable for procedural textures');
  }
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeat = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// High-Resolution Procedural CanvasTexture Suite (512x512 Painterly Maps)
// ---------------------------------------------------------------------------

function generateGrassTileTexture(
  variant: number,
  palette: { base: [number, number, number]; light: [number, number, number]; deep: [number, number, number] },
): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = createCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const seed = 4100 + variant * 313;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const nBroad = fbm2D(u, v, 4, 3, seed);
      const nFine = valueNoise2D(u * 18, v * 18, 18, seed + 51);

      const mixA = Math.min(1, Math.max(0, (nBroad - 0.24) / 0.56));
      const r0 = palette.deep[0] + (palette.base[0] - palette.deep[0]) * mixA;
      const g0 = palette.deep[1] + (palette.base[1] - palette.deep[1]) * mixA;
      const b0 = palette.deep[2] + (palette.base[2] - palette.deep[2]) * mixA;

      const hi = Math.max(0, (nFine - 0.48) * 1.15);
      let r = r0 + (palette.light[0] - r0) * hi;
      let g = g0 + (palette.light[1] - g0) * hi;
      let b = b0 + (palette.light[2] - b0) * hi;

      // Very gentle warm sunlit bevel at edges (readable tactical grid without dark lines)
      const edgePx = 12;
      const dLeft = x / edgePx;
      const dTop = y / edgePx;
      const dRight = (size - 1 - x) / edgePx;
      const dBot = (size - 1 - y) / edgePx;
      if (dLeft < 1 || dTop < 1) {
        const f = 1 - Math.min(dLeft, dTop);
        r += 11 * f;
        g += 14 * f;
        b += 8 * f;
      } else if (dRight < 1 || dBot < 1) {
        const f = 1 - Math.min(dRight, dBot);
        r -= 9 * f;
        g -= 12 * f;
        b -= 7 * f;
      }

      const idx = (y * size + x) * 4;
      data[idx] = Math.min(255, Math.max(0, Math.round(r)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Hand-painted grass blades, soft meadow tufts & sunlit wildflowers
  const rng = makePrng(seed + 777);
  ctx.lineCap = 'round';
  for (let i = 0; i < 230; i++) {
    const gx = 18 + rng() * (size - 36);
    const gy = 18 + rng() * (size - 36);
    const len = 8 + rng() * 14;
    const tilt = (rng() - 0.5) * 9;
    ctx.strokeStyle =
      rng() > 0.44
        ? `rgba(186, 242, 152, ${(0.2 + rng() * 0.22).toFixed(2)})`
        : `rgba(38, 118, 72, ${(0.14 + rng() * 0.18).toFixed(2)})`;
    ctx.lineWidth = 1.6 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.quadraticCurveTo(gx + tilt * 0.5, gy - len * 0.6, gx + tilt, gy - len);
    ctx.stroke();
  }

  const flowerColors = ['#fef08a', '#fffbeb', '#bae6fd', '#fde68a', '#fbcfe8'];
  const flowerCount = 8 + (variant % 2) * 5;
  for (let i = 0; i < flowerCount; i++) {
    const fx = 34 + rng() * (size - 68);
    const fy = 34 + rng() * (size - 68);
    const col = flowerColors[Math.floor(rng() * flowerColors.length)];
    const rad = 2.4 + rng() * 2.4;
    ctx.fillStyle = 'rgba(28, 92, 54, 0.34)';
    ctx.beginPath();
    ctx.arc(fx + 1.5, fy + 2, rad * 1.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(fx, fy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(canvas, true, false);
}

function generateGrassBumpAndRoughness(): {
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const size = 256;
  const [bCan, bCtx] = createCanvas(size, size);
  const [rCan, rCtx] = createCanvas(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = fbm2D(u, v, 12, 3, 8821);
      const bv = Math.round(92 + n * 135);
      const rv = Math.round(178 + (1 - n) * 62);
      const idx = (y * size + x) * 4;
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  return {
    bump: finalizeTexture(bCan, false, false),
    roughness: finalizeTexture(rCan, false, false),
  };
}

function generateStoneRimTexture(variant: number): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = createCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const seed = 6200 + variant * 409;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const nBroad = fbm2D(u, v, 5, 3, seed);
      const nGrain = valueNoise2D(u * 22, v * 22, 22, seed + 88);

      // Warm sunlit travertine / carved pale limestone
      let r = 194 + (nBroad - 0.5) * 30 + (nGrain - 0.5) * 18;
      let g = 196 + (nBroad - 0.5) * 28 + (nGrain - 0.5) * 16;
      let b = 188 + (nBroad - 0.5) * 24 + (nGrain - 0.5) * 14;

      const bevel = 18;
      const dL = x / bevel;
      const dT = y / bevel;
      const dR = (size - 1 - x) / bevel;
      const dB = (size - 1 - y) / bevel;
      if (dL < 1 || dT < 1) {
        const f = 1 - Math.min(dL, dT);
        r += 22 * f;
        g += 20 * f;
        b += 16 * f;
      } else if (dR < 1 || dB < 1) {
        const f = 1 - Math.min(dR, dB);
        r -= 24 * f;
        g -= 22 * f;
        b -= 19 * f;
      }

      const idx = (y * size + x) * 4;
      data[idx] = Math.min(255, Math.max(0, Math.round(r)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Carved inner ashlar masonry joint
  const rng = makePrng(seed + 19);
  ctx.strokeStyle = 'rgba(104, 110, 114, 0.32)';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, size - 48, size - 48);

  ctx.strokeStyle = 'rgba(255, 252, 244, 0.44)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(26, size - 26);
  ctx.lineTo(26, 26);
  ctx.lineTo(size - 26, 26);
  ctx.stroke();

  // Subtle hairline cracks
  ctx.strokeStyle = 'rgba(92, 98, 104, 0.3)';
  ctx.lineWidth = 2;
  for (let c = 0; c < 3; c++) {
    let cx = 64 + rng() * (size - 128);
    let cy = 64 + rng() * (size - 128);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rng() - 0.5) * 40;
      cy += (rng() - 0.5) * 40;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // Subtle botanical moss tucked into carved corners
  const mossCorner = variant % 4;
  const mx = mossCorner === 0 || mossCorner === 2 ? 44 : size - 44;
  const my = mossCorner < 2 ? 44 : size - 44;
  for (let m = 0; m < 15; m++) {
    const ox = (rng() - 0.5) * 56;
    const oy = (rng() - 0.5) * 56;
    const rad = 5 + rng() * 11;
    ctx.fillStyle = m % 2 === 0 ? 'rgba(90, 166, 102, 0.34)' : 'rgba(130, 198, 114, 0.28)';
    ctx.beginPath();
    ctx.arc(mx + ox, my + oy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(canvas, true, false);
}

function generateStoneBumpAndRoughness(): {
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const size = 256;
  const [bCan, bCtx] = createCanvas(size, size);
  const [rCan, rCtx] = createCanvas(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = fbm2D(u, v, 8, 3, 9123);
      const edge = Math.min(x, y, size - 1 - x, size - 1 - y);
      const bevelDip = edge < 10 ? (edge / 10) * 65 : 65;
      const bv = Math.min(255, Math.round(70 + n * 120 + bevelDip));
      const rv = Math.min(255, Math.round(150 + (1 - n) * 85));
      const idx = (y * size + x) * 4;
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  return {
    bump: finalizeTexture(bCan, false, false),
    roughness: finalizeTexture(rCan, false, false),
  };
}

function generateTerraceSideTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size, size);
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#55b06d');
  grad.addColorStop(0.18, '#81a074');
  grad.addColorStop(0.32, '#c1b299');
  grad.addColorStop(0.72, '#9a8e7e');
  grad.addColorStop(1, '#756f6a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const rng = makePrng(3031);
  // Carved stepped stone courses
  for (let row = 0; row < 3; row++) {
    const y = 70 + row * 62;
    ctx.strokeStyle = 'rgba(65, 60, 56, 0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(248, 242, 230, 0.26)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y + 3);
    ctx.lineTo(size, y + 3);
    ctx.stroke();
  }
  // Vertical masonry joints
  for (let col = 0; col < 4; col++) {
    const x = 32 + col * 64;
    ctx.strokeStyle = 'rgba(65, 60, 56, 0.2)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, 70);
    ctx.lineTo(x, 132);
    ctx.stroke();
  }
  // Overhanging lush emerald grass fringe
  for (let i = 0; i < 40; i++) {
    const x = rng() * size;
    const w = 8 + rng() * 16;
    const h = 16 + rng() * 26;
    ctx.fillStyle = i % 2 === 0 ? '#57b970' : '#409e5e';
    ctx.beginPath();
    ctx.ellipse(x, h * 0.35, w * 0.5, h * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(canvas, true, true);
}

function generateCorePlazaTexture(): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = createCanvas(size, size);
  const grad = ctx.createRadialGradient(256, 256, 24, 256, 256, 360);
  grad.addColorStop(0, '#fafaf8');
  grad.addColorStop(0.65, '#e8eff4');
  grad.addColorStop(1, '#d2dde6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(217, 160, 62, 0.72)';
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, size - 40, size - 40);

  ctx.strokeStyle = 'rgba(45, 212, 191, 0.52)';
  ctx.lineWidth = 5;
  ctx.strokeRect(46, 46, size - 92, size - 92);

  ctx.strokeStyle = 'rgba(217, 160, 62, 0.4)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 256, 170, 0, Math.PI * 2);
  ctx.stroke();

  return finalizeTexture(canvas, true, false);
}

function generateCliffRockTextures(): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const [cCan, cCtx] = createCanvas(size, size);
  const [bCan, bCtx] = createCanvas(size, size);
  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = fbm2D(u, v, 4, 2, 7301) * 0.2;
      const strata = Math.sin((v + warp) * Math.PI * 11) * 0.5 + 0.5;
      const crag = fbm2D(u, v, 9, 3, 7399);

      // Warm sunlit sandstone-granite & slate cliff stratification
      const depthFade = 1 - v * 0.28;
      const warmMix = strata * 0.56 + crag * 0.44;
      const r = (108 + warmMix * 74) * depthFade;
      const g = (102 + warmMix * 62) * depthFade;
      const b = (98 + warmMix * 48) * depthFade;

      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.min(255, Math.max(0, Math.round(r)));
      cImg.data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      cImg.data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      cImg.data[idx + 3] = 255;

      const bv = Math.min(255, Math.max(0, Math.round(52 + strata * 110 + crag * 88)));
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Subtle glowing turquoise Aether veins etched into the cliff strata
  const rng = makePrng(7555);
  for (let i = 0; i < 7; i++) {
    let vx = 40 + rng() * (size - 80);
    let vy = 90 + rng() * (size - 160);
    cCtx.strokeStyle = 'rgba(56, 232, 240, 0.54)';
    cCtx.lineWidth = 4.5;
    cCtx.beginPath();
    cCtx.moveTo(vx, vy);
    for (let k = 0; k < 5; k++) {
      vx += (rng() - 0.5) * 46;
      vy += 12 + rng() * 34;
      cCtx.lineTo(vx, vy);
    }
    cCtx.stroke();
  }

  return {
    map: finalizeTexture(cCan, true, true),
    bump: finalizeTexture(bCan, false, true),
  };
}

function generateWaterfallTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 512);
  ctx.clearRect(0, 0, 256, 512);

  const bg = ctx.createLinearGradient(0, 0, 256, 0);
  bg.addColorStop(0, 'rgba(125, 211, 252, 0.08)');
  bg.addColorStop(0.16, 'rgba(56, 189, 248, 0.78)');
  bg.addColorStop(0.5, 'rgba(204, 245, 255, 0.94)');
  bg.addColorStop(0.84, 'rgba(56, 189, 248, 0.78)');
  bg.addColorStop(1, 'rgba(125, 211, 252, 0.08)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 512);

  const rng = makePrng(9901);
  for (let i = 0; i < 68; i++) {
    const x = 20 + rng() * 216;
    const y = rng() * 512;
    const w = 4 + rng() * 12;
    const h = 54 + rng() * 140;
    const alpha = 0.32 + rng() * 0.52;
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(245, 254, 255, ${alpha.toFixed(2)})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - w * 0.5, y, w, h);
    if (y + h > 512) {
      ctx.fillRect(x - w * 0.5, y - 512, w, h);
    }
  }

  return finalizeTexture(canvas, true, true);
}

function generateSoftParticleTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = createCanvas(size, size);
  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.28, 'rgba(255, 252, 245, 0.78)');
  grad.addColorStop(0.62, 'rgba(255, 248, 235, 0.25)');
  grad.addColorStop(1, 'rgba(255, 248, 235, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return finalizeTexture(canvas, true, false);
}

function generateWindStreakTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128, 32);
  ctx.clearRect(0, 0, 128, 32);
  const grad = ctx.createLinearGradient(0, 16, 128, 16);
  grad.addColorStop(0, 'rgba(255, 238, 200, 0.0)');
  grad.addColorStop(0.25, 'rgba(255, 232, 185, 0.55)');
  grad.addColorStop(0.7, 'rgba(255, 245, 220, 0.85)');
  grad.addColorStop(1, 'rgba(255, 238, 200, 0.0)');
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.ellipse(64, 16, 60, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(canvas, true, false);
}

function generateShieldRingTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size, size);
  ctx.clearRect(0, 0, size, size);
  const cx = 128;
  const cy = 128;

  const radGrad = ctx.createRadialGradient(cx, cy, 42, cx, cy, 124);
  radGrad.addColorStop(0, 'rgba(56, 189, 248, 0.0)');
  radGrad.addColorStop(0.78, 'rgba(56, 189, 248, 0.05)');
  radGrad.addColorStop(0.94, 'rgba(125, 211, 252, 0.28)');
  radGrad.addColorStop(0.975, 'rgba(186, 230, 253, 0.84)');
  radGrad.addColorStop(1, 'rgba(56, 189, 248, 0.0)');
  ctx.fillStyle = radGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 124, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(224, 242, 254, 0.88)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.stroke();

  return finalizeTexture(canvas, true, false);
}

export function createIslandTexturePack(): IslandTexturePack {
  const innerPalette = {
    base: [86, 194, 116] as [number, number, number],
    light: [152, 224, 136] as [number, number, number],
    deep: [50, 150, 90] as [number, number, number],
  };
  const midPalette = {
    base: [96, 180, 110] as [number, number, number],
    light: [154, 212, 130] as [number, number, number],
    deep: [60, 136, 84] as [number, number, number],
  };

  // 2 rich painterly variants per tier (paired with per-instance 90-deg rotations for 8 organic looks!)
  const grassInnerMaps = [0, 1].map((v) => generateGrassTileTexture(v, innerPalette));
  const grassMidMaps = [4, 5].map((v) => generateGrassTileTexture(v, midPalette));
  const { bump: grassBumpMap, roughness: grassRoughnessMap } = generateGrassBumpAndRoughness();

  const stoneRimMaps = [0, 1].map((v) => generateStoneRimTexture(v));
  const { bump: stoneBumpMap, roughness: stoneRoughnessMap } = generateStoneBumpAndRoughness();

  const terraceSideMap = generateTerraceSideTexture();
  const corePlazaMap = generateCorePlazaTexture();
  const { map: cliffRockMap, bump: cliffBumpMap } = generateCliffRockTextures();
  const waterfallMap = generateWaterfallTexture();
  const softParticleMap = generateSoftParticleTexture();
  const windStreakMap = generateWindStreakTexture();
  const shieldRingMap = generateShieldRingTexture();

  return {
    grassInnerMaps,
    grassMidMaps,
    grassBumpMap,
    grassRoughnessMap,
    stoneRimMaps,
    stoneBumpMap,
    stoneRoughnessMap,
    terraceSideMap,
    corePlazaMap,
    cliffRockMap,
    cliffBumpMap,
    waterfallMap,
    softParticleMap,
    windStreakMap,
    shieldRingMap,
  };
}

// ---------------------------------------------------------------------------
// Ultra-Fast Procedural Atmospheric Sky Dome (Rich Gradient + Crisp Sun Halo)
// ---------------------------------------------------------------------------

export function createSkyDome(): SkyDomeRig {
  // Upper-right sunlit sky pocket clearly framed beside the hero island
  const sunDir = new THREE.Vector3(-0.22, -0.35, -0.91).normalize();

  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uStormBlend: { value: 0.0 },
      uTime: { value: 0.0 },
      uSunDir: { value: sunDir.clone() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uStormBlend;
      uniform float uTime;
      uniform vec3 uSunDir;
      varying vec3 vWorldPos;

      void main() {
        vec3 dir = normalize(vWorldPos - cameraPosition);
        // Camera pitch 42 deg: viewport spans dir.y ~ -0.90 (bottom) to -0.26 (top)
        float tElev = clamp((dir.y + 0.90) / 0.66, 0.0, 1.0);

        // Clear Sky: rich Ghibli cobalt chasm -> vivid cerulean -> luminous azure -> warm pastel mist
        vec3 clearAbyss = vec3(0.08, 0.27, 0.49);
        vec3 clearMid = vec3(0.16, 0.52, 0.80);
        vec3 clearUpper = vec3(0.36, 0.74, 0.94);
        vec3 clearHorizon = vec3(0.84, 0.93, 0.96);

        vec3 clearCol = mix(clearAbyss, clearMid, smoothstep(0.0, 0.44, tElev));
        clearCol = mix(clearCol, clearUpper, smoothstep(0.38, 0.80, tElev));
        clearCol = mix(clearCol, clearHorizon, smoothstep(0.76, 1.0, tElev));

        // Dust Storm: dramatic dark copper-plum abyss -> rich terracotta -> glowing molten amber horizon
        vec3 stormAbyss = vec3(0.18, 0.08, 0.07);
        vec3 stormMid = vec3(0.49, 0.20, 0.09);
        vec3 stormUpper = vec3(0.79, 0.39, 0.14);
        vec3 stormHorizon = vec3(0.96, 0.68, 0.32);

        vec3 stormCol = mix(stormAbyss, stormMid, smoothstep(0.0, 0.44, tElev));
        stormCol = mix(stormCol, stormUpper, smoothstep(0.38, 0.80, tElev));
        stormCol = mix(stormCol, stormHorizon, smoothstep(0.76, 1.0, tElev));

        vec3 skyCol = mix(clearCol, stormCol, uStormBlend);

        // Ultra-fast smooth analytical cirrus & storm cloud streaks (zero heavy loops for SwiftShader!)
        float azim = atan(dir.z, dir.x);
        float drift = uTime * mix(0.018, 0.11, uStormBlend);
        float w1 = sin(azim * 4.0 + drift + dir.y * 11.0) * 0.5 + 0.5;
        float w2 = sin(azim * 7.5 - drift * 1.4 + dir.y * 18.0 + w1 * 1.6) * 0.5 + 0.5;
        float band = smoothstep(0.48, 0.92, w1 * 0.6 + w2 * 0.4) * smoothstep(0.12, 0.65, tElev);

        vec3 clearBandCol = vec3(0.86, 0.95, 1.0);
        vec3 stormBandCol = vec3(0.95, 0.58, 0.24);
        skyCol = mix(skyCol, mix(clearBandCol, stormBandCol, uStormBlend), band * mix(0.24, 0.34, uStormBlend));

        // Soft glowing lower cloud-sea atmospheric haze far below the island
        float seaGlow = smoothstep(0.35, 0.0, tElev) * (0.45 + 0.55 * sin(azim * 3.0 - drift * 0.5) * 0.5 + 0.25);
        vec3 clearSea = vec3(0.54, 0.82, 0.95);
        vec3 stormSea = vec3(0.64, 0.31, 0.14);
        skyCol = mix(skyCol, mix(clearSea, stormSea, uStormBlend), seaGlow * 0.26);

        // Defined Warm Sun Disc + Multi-Layer Soft Halo (no blown-out white wash!)
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float sunDisc = smoothstep(0.9968, 0.9988, sunDot);
        float innerHalo = pow(sunDot, 42.0);
        float outerGlow = pow(sunDot, 8.0);

        vec3 clearSunCore = vec3(1.0, 0.98, 0.88);
        vec3 clearSunGlow = vec3(1.0, 0.89, 0.66);
        vec3 stormSunCore = vec3(1.0, 0.84, 0.46);
        vec3 stormSunGlow = vec3(0.98, 0.48, 0.14);

        vec3 sunCoreCol = mix(clearSunCore, stormSunCore, uStormBlend);
        vec3 sunGlowCol = mix(clearSunGlow, stormSunGlow, uStormBlend);

        skyCol += sunGlowCol * outerGlow * mix(0.22, 0.34, uStormBlend);
        skyCol += sunCoreCol * innerHalo * mix(0.46, 0.42, uStormBlend);
        skyCol = mix(skyCol, sunCoreCol, sunDisc * mix(0.94, 0.72, uStormBlend));

        gl_FragColor = vec4(skyCol, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(132, 36, 24), material);
  mesh.renderOrder = -10;
  return { mesh, material, sunDir };
}

// ---------------------------------------------------------------------------
// Stylized Non-Blocking Micro-Decorations (Lush Ghibli Trees, Shrubs, Pebbles)
// ---------------------------------------------------------------------------

export function createTileDecoration(seed: number, lushOuter = false): THREE.Group {
  const rng = makePrng(seed);
  const group = new THREE.Group();
  const roll = rng();

  if (roll < 0.56) {
    // Stylized Ghibli low-poly cypress / layered meadow tree
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x7c5338,
      roughness: 0.9,
      flatShading: true,
    });
    const foliageA = new THREE.MeshStandardMaterial({
      color: roll < 0.28 ? 0x2a8656 : 0x3b9b5c,
      roughness: 0.78,
      flatShading: true,
    });
    const foliageB = new THREE.MeshStandardMaterial({
      color: roll < 0.28 ? 0x52bd74 : 0x72cf78,
      roughness: 0.72,
      flatShading: true,
    });

    const baseScale = lushOuter ? 0.95 : 0.72;
    const scale = baseScale + rng() * 0.34;
    const ox = (rng() - 0.5) * 0.26;
    const oz = (rng() - 0.5) * 0.26;
    const tree = new THREE.Group();
    tree.position.set(ox, 0, oz);
    tree.scale.setScalar(scale);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.056, 0.24, 6), trunkMat);
    trunk.position.y = 0.12;
    trunk.castShadow = true;
    tree.add(trunk);

    if (roll < 0.28) {
      // Sculpted tiered alpine cypress
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.34, 7), foliageA);
      c1.position.y = 0.32;
      c1.castShadow = true;
      tree.add(c1);

      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.135, 0.28, 7), foliageB);
      c2.position.y = 0.51;
      c2.castShadow = true;
      tree.add(c2);
    } else {
      // Fluffy sunlit Ghibli oak/meadow canopy
      const puff1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.185, 0), foliageA);
      puff1.position.set(0, 0.35, 0);
      puff1.scale.set(1.08, 0.92, 1.08);
      puff1.castShadow = true;
      tree.add(puff1);

      const puff2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), foliageB);
      puff2.position.set(0.075, 0.45, -0.04);
      puff2.castShadow = true;
      tree.add(puff2);
    }

    group.add(tree);
  } else if (roll < 0.84) {
    // Flowering botanical shrub + tiny warm blossoms
    const bushMat = new THREE.MeshStandardMaterial({
      color: 0x43a866,
      roughness: 0.8,
      flatShading: true,
    });
    const blossomCols = [0xfef08a, 0xfbcfe8, 0xfffbeb, 0xbae6fd];
    const blossomMat = new THREE.MeshStandardMaterial({
      color: blossomCols[Math.floor(rng() * blossomCols.length)],
      emissive: 0x332200,
      emissiveIntensity: 0.14,
      roughness: 0.6,
    });

    const ox = (rng() - 0.5) * 0.32;
    const oz = (rng() - 0.5) * 0.32;
    const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), bushMat);
    b1.scale.set(1.18, 0.72, 1.0);
    b1.position.set(ox, 0.075, oz);
    b1.castShadow = true;
    group.add(b1);

    const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), bushMat);
    b2.scale.set(1.0, 0.7, 1.0);
    b2.position.set(ox + 0.095, 0.055, oz + 0.06);
    group.add(b2);

    for (let f = 0; f < 3; f++) {
      const fl = new THREE.Mesh(new THREE.OctahedronGeometry(0.03, 0), blossomMat);
      fl.position.set(
        ox + (rng() - 0.5) * 0.16,
        0.13 + rng() * 0.03,
        oz + (rng() - 0.5) * 0.16,
      );
      group.add(fl);
    }
  } else {
    // Weathered mossy garden pebbles
    const pebbleMat = new THREE.MeshStandardMaterial({
      color: 0xaab4be,
      roughness: 0.86,
      flatShading: true,
    });
    const ox = (rng() - 0.5) * 0.34;
    const oz = (rng() - 0.5) * 0.34;
    const p1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.078, 0), pebbleMat);
    p1.scale.set(1.2, 0.58, 0.9);
    p1.position.set(ox, 0.036, oz);
    group.add(p1);

    const p2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.05, 0), pebbleMat);
    p2.scale.set(1.1, 0.55, 1.0);
    p2.position.set(ox + 0.09, 0.025, oz - 0.05);
    group.add(p2);
  }

  return group;
}

// ---------------------------------------------------------------------------
// Sculpted Floating Island Rock Cliff, Aether Veins, Waterfalls & Distant Spires
// ---------------------------------------------------------------------------

function createSculptedCliffBody(
  rockMat: THREE.MeshStandardMaterial,
  deepRockMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const hull = new THREE.Group();

  // Organic displaced stratified tapered cliff hull strictly below y = -0.68 (ZERO clipping!)
  const geo = new THREE.CylinderGeometry(10.0, 1.4, 9.2, 16, 6, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const rng = makePrng(15275);
  const ringJitter = Array.from({ length: 16 }, () => 0.88 + rng() * 0.22);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.1) {
      const ang = Math.atan2(z, x);
      const seg = ((Math.round(((ang + Math.PI) / (Math.PI * 2)) * 16) % 16) + 16) % 16;
      const yNorm = (y + 4.6) / 9.2;
      const squareBias = 1 / Math.max(Math.abs(Math.cos(ang)), Math.abs(Math.sin(ang)), 0.72);
      const shapeFactor = THREE.MathUtils.lerp(
        ringJitter[seg],
        Math.min(1.06, squareBias * 0.74),
        yNorm * 0.75,
      );
      const shelfWave = 1 + Math.sin(y * 1.4 + ang * 2.0) * 0.08 * (1 - yNorm * 0.65);
      pos.setX(i, x * shapeFactor * shelfWave);
      pos.setZ(i, z * shapeFactor * shelfWave);
    }
  }
  geo.computeVertexNormals();

  // Top of mainCliff is at -5.3 + 4.6 = -0.70 (safely below outer tile bottom -0.45)
  const mainCliff = new THREE.Mesh(geo, rockMat);
  mainCliff.position.y = -5.3;
  mainCliff.receiveShadow = true;
  hull.add(mainCliff);

  // Carved pale limestone cornice molding hugging neatly beneath the outer 16x16 rim
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xc2c9cc,
    roughness: 0.74,
    metalness: 0.05,
    flatShading: true,
  });
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(16.16, 0.36, 16.16), trimMat);
  cornice.position.y = -0.62;
  cornice.receiveShadow = true;
  hull.add(cornice);

  // Craggy layered rock buttresses — every top strictly <= -0.75 (zero pokethrough!)
  const buttressCoords: [number, number, number, number][] = [
    [-6.0, -5.6, 2.2, 4.4],
    [6.1, -5.4, 2.1, 4.8],
    [-5.8, 5.9, 2.2, 4.6],
    [5.9, 5.8, 2.3, 4.5],
    [0.3, -6.9, 2.1, 5.0],
    [-6.8, 0.5, 2.0, 4.6],
    [6.8, -0.4, 2.1, 4.8],
    [-0.3, 6.9, 2.2, 4.8],
    [3.8, 6.5, 1.7, 3.9],
    [6.5, 3.6, 1.7, 4.0],
  ];
  for (let i = 0; i < buttressCoords.length; i++) {
    const [bx, bz, rad, h] = buttressCoords[i];
    const spur = new THREE.Mesh(
      new THREE.ConeGeometry(rad, h, 7),
      i % 2 === 0 ? rockMat : deepRockMat,
    );
    spur.rotation.x = Math.PI;
    spur.rotation.y = i * 0.7;
    // Top of inverted cone sits at y = -0.78
    spur.position.set(bx, -0.78 - h * 0.5, bz);
    hull.add(spur);
  }

  return hull;
}

function createWaterfallAssembly(
  textures: IslandTexturePack,
  edgePos: THREE.Vector3,
  rotY: number,
): WaterfallAnimItem {
  const wfGroup = new THREE.Group();
  wfGroup.position.copy(edgePos);
  wfGroup.rotation.y = rotY;

  const spoutMat = new THREE.MeshStandardMaterial({
    color: 0xd8dfe3,
    roughness: 0.62,
    flatShading: true,
  });

  // Carved stone aqueduct lip + side cheeks jutting cleanly from the rim edge
  const lip = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.22, 0.58), spoutMat);
  lip.position.set(0, -0.05, 0.14);
  wfGroup.add(lip);

  for (const side of [-0.66, 0.66]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.62), spoutMat);
    cheek.position.set(side, 0.05, 0.14);
    wfGroup.add(cheek);
  }

  // Shallow shimmering feed pool tucked neatly onto the aqueduct lip
  const crestMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.58,
    transparent: true,
    opacity: 0.9,
    roughness: 0.12,
  });
  const feedWater = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.08, 0.52), crestMat);
  feedWater.position.set(0, 0.04, 0.1);
  wfGroup.add(feedWater);

  const crest = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.16, 10), crestMat);
  crest.rotation.z = Math.PI / 2;
  crest.position.set(0, 0.02, 0.36);
  wfGroup.add(crest);

  // Primary translucent cascading water sheet with graceful parabolic fall
  const wfTex = textures.waterfallMap.clone();
  wfTex.needsUpdate = true;
  wfTex.repeat.set(1.1, 2.2);

  const ribbonGeo = new THREE.PlaneGeometry(1.22, 9.2, 4, 16);
  const rPos = ribbonGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < rPos.count; i++) {
    const y = rPos.getY(i);
    const fallFrac = (4.6 - y) / 9.2;
    const arcZ = Math.sin(Math.min(1, fallFrac * 1.45) * Math.PI * 0.5) * 0.62 + fallFrac * 0.35;
    rPos.setZ(i, arcZ);
  }
  ribbonGeo.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    map: wfTex,
    color: 0xc2f3ff,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.86,
    roughness: 0.15,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ribbon = new THREE.Mesh(ribbonGeo, material);
  ribbon.position.set(0, -4.56, 0.38);
  wfGroup.add(ribbon);

  // Airy frothy mist-spray outer veil
  const veilTex = textures.waterfallMap.clone();
  veilTex.needsUpdate = true;
  veilTex.repeat.set(1.3, 1.8);
  const veilMaterial = new THREE.MeshBasicMaterial({
    map: veilTex,
    color: 0xecfeff,
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const outerVeil = new THREE.Mesh(ribbonGeo, veilMaterial);
  outerVeil.position.set(0, -4.6, 0.5);
  outerVeil.scale.set(1.14, 0.96, 1.0);
  wfGroup.add(outerVeil);

  // Billowing rising mist puff sprites along the cascade
  const mistPuffs: { sprite: THREE.Sprite; basePos: THREE.Vector3; phase: number; speed: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const sm = new THREE.SpriteMaterial({
      map: textures.softParticleMap,
      color: 0xf0fdff,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(sm);
    const bx = ((i % 3) - 1) * 0.42;
    const by = -1.2 - i * 1.15;
    const bz = 0.95 + (i % 2) * 0.28;
    sp.position.set(bx, by, bz);
    const s = 1.3 + (i % 3) * 0.4;
    sp.scale.set(s, s, 1);
    wfGroup.add(sp);
    mistPuffs.push({
      sprite: sp,
      basePos: new THREE.Vector3(bx, by, bz),
      phase: i * 1.1,
      speed: 0.65 + (i % 3) * 0.22,
    });
  }

  return {
    group: wfGroup,
    material,
    veilMaterial,
    mistPuffs,
  };
}

export function createIslandUnderside(textures: IslandTexturePack): IslandUndersideRig {
  const group = new THREE.Group();

  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.cliffRockMap,
    bumpMap: textures.cliffBumpMap,
    bumpScale: 0.16,
    color: 0xe0d6cc,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });

  const deepRockMat = new THREE.MeshStandardMaterial({
    map: textures.cliffRockMap,
    bumpMap: textures.cliffBumpMap,
    bumpScale: 0.14,
    color: 0xb2a9a2,
    roughness: 0.9,
    metalness: 0.06,
    flatShading: true,
  });

  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x5eead4,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.95,
    roughness: 0.16,
    metalness: 0.18,
    flatShading: true,
  });

  // Main sculpted stratified cliff underside
  group.add(createSculptedCliffBody(rockMat, deepRockMat));

  // Hanging Aether crystal spire at bottom tip + embedded glowing cliff crystal clusters
  const bottomSpire = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), crystalMat);
  bottomSpire.scale.set(0.72, 2.05, 0.72);
  bottomSpire.position.y = -10.75;
  group.add(bottomSpire);

  const veinCoords: [number, number, number, number, number][] = [
    [6.9, -2.0, 5.1, 0.7, 0.55],
    [4.4, -3.2, 7.0, 0.65, -0.4],
    [-4.8, -2.3, 6.8, 0.68, 0.45],
    [7.2, -2.2, 1.4, 0.62, 0.65],
    [1.6, -4.1, 6.0, 0.58, -0.5],
    [-6.6, -2.6, -2.2, 0.6, 0.4],
    [5.8, -2.8, -4.8, 0.6, -0.45],
  ];
  for (const [vx, vy, vz, s, tilt] of veinCoords) {
    const cluster = new THREE.Group();
    const c1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.42 * s, 0), crystalMat);
    c1.scale.set(0.55, 1.75, 0.55);
    c1.rotation.z = tilt;
    cluster.add(c1);

    const c2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.28 * s, 0), crystalMat);
    c2.scale.set(0.55, 1.4, 0.55);
    c2.position.set(0.25 * s, -0.15 * s, 0.16 * s);
    c2.rotation.z = -tilt * 0.8;
    cluster.add(c2);

    cluster.position.set(vx, vy, vz);
    group.add(cluster);
  }

  // Hanging ivy strands draping from front-facing rim edges
  const vineMat = new THREE.MeshStandardMaterial({
    color: 0x3ea863,
    roughness: 0.82,
    flatShading: true,
  });
  const vinePositions: [number, number, number, number][] = [
    [-6.2, -1.15, 8.12, 1.6],
    [-5.4, -1.35, 8.12, 2.0],
    [2.6, -1.2, 8.12, 1.8],
    [5.6, -1.05, 8.12, 1.5],
    [8.12, -1.2, 4.9, 1.9],
    [8.12, -1.05, 1.8, 1.5],
    [8.12, -1.25, -5.8, 2.1],
  ];
  for (const [x, y, z, len] of vinePositions) {
    const vine = new THREE.Mesh(new THREE.ConeGeometry(0.11, len, 5), vineMat);
    vine.rotation.x = Math.PI;
    vine.position.set(x, y, z);
    group.add(vine);
  }

  // 2 Animated Translucent Waterfalls clearly framed on front-left and front-right rim edges!
  const waterfalls: WaterfallAnimItem[] = [];
  const wf1 = createWaterfallAssembly(textures, new THREE.Vector3(-3.6, -0.02, 8.04), 0);
  group.add(wf1.group);
  waterfalls.push(wf1);

  const wf2 = createWaterfallAssembly(textures, new THREE.Vector3(8.04, -0.02, -3.6), Math.PI / 2);
  group.add(wf2.group);
  waterfalls.push(wf2);

  // Upgraded floating mini sky-islets with warm rock undersides, textured grass caps & miniature groves
  const miniCoords: [number, number, number, number][] = [
    [-13.0, -1.2, -8.8, 1.25],
    [13.4, -1.9, -7.8, 1.1],
    [-13.4, -2.0, 8.6, 1.18],
    [12.6, -1.2, 10.4, 1.32],
  ];
  const miniGrassMat = new THREE.MeshStandardMaterial({
    map: textures.grassInnerMaps[0],
    color: 0xe2f9e6,
    roughness: 0.78,
  });
  const miniIslets: { group: THREE.Group; baseY: number; phase: number }[] = [];

  for (let i = 0; i < miniCoords.length; i++) {
    const [mx, my, mz, s] = miniCoords[i];
    const islet = new THREE.Group();

    const rock = new THREE.Mesh(new THREE.ConeGeometry(1.48 * s, 3.0 * s, 7), rockMat);
    rock.rotation.x = Math.PI;
    rock.position.y = -1.5 * s;
    islet.add(rock);

    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.32 * s, 0), crystalMat);
    tip.scale.set(0.7, 1.6, 0.7);
    tip.position.y = -3.15 * s;
    islet.add(tip);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(1.52 * s, 1.42 * s, 0.42 * s, 7),
      miniGrassMat,
    );
    cap.position.y = 0.2 * s;
    islet.add(cap);

    const t1 = createTileDecoration(901 + i * 37, true);
    t1.position.set(-0.34 * s, 0.4 * s, -0.18 * s);
    t1.scale.setScalar(1.3 * s);
    islet.add(t1);

    const t2 = createTileDecoration(905 + i * 53, true);
    t2.position.set(0.42 * s, 0.4 * s, 0.28 * s);
    t2.scale.setScalar(1.0 * s);
    islet.add(t2);

    islet.position.set(mx, my, mz);
    group.add(islet);
    miniIslets.push({ group: islet, baseY: my, phase: i * 1.55 });
  }

  // Distant poetic silhouetted floating sky-archipelagos (far out in atmospheric haze for subtle parallax depth!)
  const distantSpiresMat = new THREE.MeshStandardMaterial({
    color: 0x629fc2,
    roughness: 0.96,
    metalness: 0.0,
    flatShading: true,
    transparent: true,
    opacity: 0.56,
  });
  const distantCapsMat = new THREE.MeshStandardMaterial({
    color: 0x76bfa8,
    roughness: 0.92,
    metalness: 0.0,
    flatShading: true,
    transparent: true,
    opacity: 0.56,
  });

  // Placed far away (radius 44..62) as graceful slender Ghibli floating rock needles & layered plateaus
  const spireSpecs: [number, number, number, number, number][] = [
    [-40, -11.5, -14, 2.8, 12.5],
    [-34, -9.5, -34, 3.2, 14.5],
    [-16, -11.0, -44, 2.6, 11.5],
    [8, -12.5, -45, 2.4, 10.5],
    [-32, -16.5, 16, 2.5, 9.8],
    [26, -15.0, -34, 2.7, 11.0],
  ];
  for (let i = 0; i < spireSpecs.length; i++) {
    const [sx, sy, sz, rad, h] = spireSpecs[i];
    const spireGrp = new THREE.Group();

    const mainNeedle = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), distantSpiresMat);
    mainNeedle.rotation.x = Math.PI;
    mainNeedle.position.y = -h * 0.5;
    spireGrp.add(mainNeedle);

    // Side companion rock spire for organic Ghibli archipelago silhouette
    const sideNeedle = new THREE.Mesh(
      new THREE.ConeGeometry(rad * 0.55, h * 0.65, 6),
      distantSpiresMat,
    );
    sideNeedle.rotation.x = Math.PI;
    sideNeedle.position.set(rad * 1.15, -h * 0.35 - 0.6, rad * 0.45);
    spireGrp.add(sideNeedle);

    const plateau = new THREE.Mesh(
      new THREE.CylinderGeometry(rad * 1.05, rad * 0.92, 0.72, 7),
      distantCapsMat,
    );
    plateau.position.y = 0.25;
    spireGrp.add(plateau);

    // Soft rounded hill crown instead of harsh pointy cone
    const hill = new THREE.Mesh(
      new THREE.DodecahedronGeometry(rad * 0.56, 0),
      distantCapsMat,
    );
    hill.scale.set(1.2, 0.52, 1.0);
    hill.position.set(0, 0.72, 0);
    spireGrp.add(hill);

    spireGrp.position.set(sx, sy, sz);
    group.add(spireGrp);
  }

  return {
    group,
    waterfalls,
    crystalMat,
    miniIslets,
    distantSpiresMat,
    distantCapsMat,
  };
}

// ---------------------------------------------------------------------------
// Central 2x2 Eco-Core Sanctuary + Custom Fresnel/Hex Shader Eco-Dome
// ---------------------------------------------------------------------------

export function createCoreSanctuary(): CoreSanctuaryRig {
  const group = new THREE.Group();
  group.position.set(0, 0.5, 0);

  const marbleMat = new THREE.MeshStandardMaterial({
    color: 0xf4f1ea,
    roughness: 0.36,
    metalness: 0.08,
    flatShading: true,
  });

  const warmStoneMat = new THREE.MeshStandardMaterial({
    color: 0xd9d2c5,
    roughness: 0.55,
    metalness: 0.05,
    flatShading: true,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xe6ad46,
    roughness: 0.28,
    metalness: 0.72,
    flatShading: true,
  });

  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x2dd4bf,
    emissive: 0x14b8a6,
    emissiveIntensity: 1.05,
    roughness: 0.14,
    metalness: 0.2,
    flatShading: true,
  });

  const crystalShellMat = new THREE.MeshStandardMaterial({
    color: 0xa5f3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.42,
    transparent: true,
    opacity: 0.34,
    roughness: 0.1,
    metalness: 0.12,
    flatShading: true,
    depthWrite: false,
  });

  const conduitMat = new THREE.MeshStandardMaterial({
    color: 0x5eead4,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });

  // Stepped tiered white-marble & brushed-brass temple plinth
  const lowerStep = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.22, 1.96), warmStoneMat);
  lowerStep.position.y = 0.11;
  lowerStep.castShadow = true;
  lowerStep.receiveShadow = true;
  group.add(lowerStep);

  const midStep = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.2, 1.72), marbleMat);
  midStep.position.y = 0.32;
  midStep.castShadow = true;
  midStep.receiveShadow = true;
  group.add(midStep);

  const brassDeck = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.94, 0.16, 8), brassMat);
  brassDeck.position.y = 0.5;
  brassDeck.castShadow = true;
  group.add(brassDeck);

  const sanctuaryAltar = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.72, 0.26, 8), marbleMat);
  sanctuaryAltar.position.y = 0.71;
  sanctuaryAltar.castShadow = true;
  group.add(sanctuaryAltar);

  const altarGlow = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.04, 8, 24), conduitMat);
  altarGlow.rotation.x = Math.PI / 2;
  altarGlow.position.y = 0.85;
  group.add(altarGlow);

  // 4 Sculpted corner obelisk pylons + glowing aqua energy conduits
  const offsets: [number, number][] = [
    [-0.78, -0.78],
    [0.78, -0.78],
    [-0.78, 0.78],
    [0.78, 0.78],
  ];
  for (const [ox, oz] of offsets) {
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.32), warmStoneMat);
    pedestal.position.set(ox, 0.34, oz);
    pedestal.castShadow = true;
    group.add(pedestal);

    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.135, 0.96, 6), marbleMat);
    pylon.position.set(ox, 0.92, oz);
    pylon.castShadow = true;
    group.add(pylon);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 12), brassMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(ox, 1.32, oz);
    group.add(collar);

    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.145, 0), crystalMat);
    cap.scale.set(0.78, 1.35, 0.78);
    cap.position.set(ox, 1.54, oz);
    group.add(cap);

    const conduit = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.04, 0.88), conduitMat);
    conduit.position.set(ox * 0.52, 0.43, oz * 0.52);
    conduit.rotation.y = Math.atan2(ox, oz);
    group.add(conduit);
  }

  // Levitating faceted Aether crystal core + outer translucent crystalline shell
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), crystalMat);
  crystal.scale.set(0.84, 1.58, 0.84);
  crystal.position.y = 1.88;
  crystal.castShadow = true;
  group.add(crystal);

  const crystalOuter = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), crystalShellMat);
  crystalOuter.scale.set(0.92, 1.62, 0.92);
  crystalOuter.position.y = 1.88;
  group.add(crystalOuter);

  const coreLight = new THREE.PointLight(0x5eead4, 2.5, 8.5, 1.6);
  coreLight.position.set(0, 1.85, 0);
  group.add(coreLight);

  // Counter-rotating golden astrolabe rings with jewel nodes
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.042, 8, 28), brassMat);
  ring.rotation.x = Math.PI / 2.25;
  ring.position.y = 1.86;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), conduitMat);
    node.position.set(Math.cos(a) * 0.88, Math.sin(a) * 0.88, 0);
    ring.add(node);
  }
  group.add(ring);

  const ringInner = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.032, 8, 24), brassMat);
  ringInner.rotation.x = -Math.PI / 3;
  ringInner.rotation.y = Math.PI / 5;
  ringInner.position.y = 1.86;
  group.add(ringInner);

  // Floating golden-aqua sanctuary motes
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xa7f3d0,
    transparent: true,
    opacity: 0.86,
  });
  const motes: { mesh: THREE.Mesh; angle: number; radius: number; baseY: number; speed: number }[] = [];
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), moteMat);
    const angle = (i / 10) * Math.PI * 2;
    const radius = 0.55 + (i % 3) * 0.24;
    const baseY = 1.05 + (i % 5) * 0.34;
    m.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
    group.add(m);
    motes.push({ mesh: m, angle, radius, baseY, speed: 0.65 + (i % 4) * 0.22 });
  }

  // Core shield aura (visible when coreShielded === true)
  const shieldAura = new THREE.Mesh(
    new THREE.RingGeometry(1.16, 1.48, 36),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  shieldAura.rotation.x = -Math.PI / 2;
  shieldAura.position.y = 0.06;
  shieldAura.visible = false;
  group.add(shieldAura);

  // Custom GLSL Fresnel + Hexagonal Geodesic Lattice Eco-Dome Hemisphere
  const domeGeo = new THREE.SphereGeometry(7.6, 40, 22, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const domeShaderMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColorInner: { value: new THREE.Color(0x34d399) },
      uColorRim: { value: new THREE.Color(0x67e8f9) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uColorInner;
      uniform vec3 uColorRim;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      float hexEdge(vec2 p) {
        p *= 1.15;
        vec2 r = vec2(1.0, 1.7320508);
        vec2 h = r * 0.5;
        vec2 a = mod(p, r) - h;
        vec2 b = mod(p - h, r) - h;
        vec2 gv = dot(a, a) < dot(b, b) ? a : b;
        float d = max(abs(gv.x), dot(abs(gv), normalize(r)));
        return smoothstep(0.455, 0.495, d);
      }

      void main() {
        vec3 N = normalize(vNormalW);
        if (!gl_FrontFacing) N = -N;
        float ndotv = abs(dot(N, normalize(vViewDir)));
        float fresnel = pow(1.0 - ndotv, 2.35);

        vec3 dir = normalize(vLocalPos);
        float theta = atan(dir.z, dir.x);
        float phi = acos(clamp(dir.y, 0.0, 1.0));
        vec2 hexUv = vec2(theta * 5.2 + uTime * 0.08, phi * 7.8);
        float lattice = hexEdge(hexUv);

        float wave = 0.5 + 0.5 * sin(dir.y * 12.0 - uTime * 2.4);
        float pulse = smoothstep(0.76, 1.0, wave) * 0.35;
        float baseBand = smoothstep(0.16, 0.0, dir.y);

        vec3 col = mix(uColorInner, uColorRim, fresnel * 0.8 + lattice * 0.35 + baseBand * 0.4);
        col += vec3(0.42, 0.98, 0.92) * (lattice * 0.38 + pulse + baseBand * 0.55);

        float alpha = (0.04 + fresnel * 0.46 + lattice * 0.15 + baseBand * 0.36 + pulse * 0.16);
        alpha *= (0.42 + uProgress * 0.58);

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.82));
      }
    `,
  });

  const domeMesh = new THREE.Mesh(domeGeo, domeShaderMat);
  domeMesh.position.y = -0.15;
  domeMesh.scale.setScalar(0.18);
  domeMesh.visible = false;
  domeMesh.renderOrder = 4;
  group.add(domeMesh);

  const domeWire = new THREE.Mesh(
    new THREE.SphereGeometry(7.62, 16, 9, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshBasicMaterial({
      color: 0x99f6e4,
      wireframe: true,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
    }),
  );
  domeWire.position.y = -0.15;
  domeWire.scale.setScalar(0.18);
  domeWire.visible = false;
  domeWire.renderOrder = 5;
  group.add(domeWire);

  const domeBaseRing = new THREE.Mesh(
    new THREE.RingGeometry(7.42, 7.66, 56),
    new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  domeBaseRing.rotation.x = -Math.PI / 2;
  domeBaseRing.position.y = -0.12;
  domeBaseRing.scale.setScalar(0.18);
  domeBaseRing.visible = false;
  group.add(domeBaseRing);

  return {
    group,
    crystal,
    crystalOuter,
    ring,
    ringInner,
    coreLight,
    motes,
    domeMesh,
    domeShaderMat,
    domeWire,
    domeBaseRing,
    shieldAura,
  };
}

// ---------------------------------------------------------------------------
// Sculpted Resource Deposits (Basalt+Quartz Outcrop & Stepped Turquoise Oasis Pool)
// ---------------------------------------------------------------------------

export function createDepositMesh(type: DepositType): THREE.Group {
  const group = new THREE.Group();

  if (type === 'stone_outcrop') {
    const basaltMat = new THREE.MeshStandardMaterial({
      color: 0x6f7b87,
      roughness: 0.84,
      metalness: 0.1,
      flatShading: true,
    });
    const graniteMat = new THREE.MeshStandardMaterial({
      color: 0x9aa7b4,
      roughness: 0.78,
      metalness: 0.08,
      flatShading: true,
    });
    const quartzMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xd97706,
      emissiveIntensity: 0.42,
      roughness: 0.2,
      metalness: 0.22,
      flatShading: true,
    });
    const mossMat = new THREE.MeshStandardMaterial({
      color: 0x4ca86a,
      roughness: 0.85,
      flatShading: true,
    });

    const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.45, 0.08, 8), mossMat);
    mound.position.y = 0.04;
    group.add(mound);

    const mainRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.31, 0), basaltMat);
    mainRock.scale.set(1.12, 0.92, 0.94);
    mainRock.position.set(-0.04, 0.24, 0.02);
    mainRock.rotation.y = 0.4;
    mainRock.castShadow = true;
    mainRock.receiveShadow = true;
    group.add(mainRock);

    const rock2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), graniteMat);
    rock2.scale.set(1.05, 0.78, 1.15);
    rock2.position.set(0.22, 0.15, 0.14);
    rock2.rotation.set(0.2, 0.8, 0.1);
    rock2.castShadow = true;
    group.add(rock2);

    const rock3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), graniteMat);
    rock3.position.set(-0.22, 0.12, -0.18);
    rock3.castShadow = true;
    group.add(rock3);

    const shardSpecs: [number, number, number, number, number, number][] = [
      [-0.14, 0.34, -0.06, 0.12, 0.42, 0.22],
      [0.09, 0.31, -0.16, 0.09, 0.34, -0.28],
      [0.18, 0.24, 0.04, 0.075, 0.26, -0.4],
    ];
    for (const [x, y, z, r, h, rz] of shardSpecs) {
      const prism = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), quartzMat);
      prism.position.set(x, y, z);
      prism.rotation.z = rz;
      prism.rotation.x = rz * 0.4;
      prism.castShadow = true;
      group.add(prism);
    }
  } else {
    const limestoneMat = new THREE.MeshStandardMaterial({
      color: 0xd5dcd8,
      roughness: 0.72,
      flatShading: true,
    });
    const deepPoolMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.52,
      roughness: 0.12,
      metalness: 0.12,
    });
    const surfaceWaterMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.58,
      transparent: true,
      opacity: 0.84,
      roughness: 0.08,
    });
    const reedMat = new THREE.MeshStandardMaterial({
      color: 0x2e8b57,
      roughness: 0.78,
    });
    const lotusMat = new THREE.MeshStandardMaterial({
      color: 0xfbcfe8,
      emissive: 0xf472b6,
      emissiveIntensity: 0.28,
      roughness: 0.4,
    });

    const outerBasin = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.1, 10), limestoneMat);
    outerBasin.position.y = 0.05;
    outerBasin.receiveShadow = true;
    group.add(outerBasin);

    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.2;
      const stone = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.085 + (i % 2) * 0.025, 0),
        limestoneMat,
      );
      stone.scale.set(1.2, 0.65, 0.95);
      stone.position.set(Math.cos(a) * 0.37, 0.1, Math.sin(a) * 0.37);
      stone.rotation.y = a;
      group.add(stone);
    }

    const deepPool = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.09, 12), deepPoolMat);
    deepPool.position.y = 0.065;
    group.add(deepPool);

    const surface = new THREE.Mesh(new THREE.CircleGeometry(0.32, 14), surfaceWaterMat);
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = 0.115;
    group.add(surface);

    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.18, 18),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      }),
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.y = 0.122;
    group.add(ripple);

    const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), surfaceWaterMat);
    drop.scale.set(0.8, 1.45, 0.8);
    drop.position.set(0, 0.24, 0);
    group.add(drop);

    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.015, 8), reedMat);
    pad.position.set(0.14, 0.125, 0.1);
    group.add(pad);
    const lotus = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), lotusMat);
    lotus.scale.set(1.2, 0.7, 1.2);
    lotus.position.set(0.14, 0.15, 0.1);
    group.add(lotus);

    for (let r = 0; r < 3; r++) {
      const reed = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.018, 0.28 + r * 0.07, 5),
        reedMat,
      );
      reed.position.set(-0.26 + r * 0.07, 0.18 + r * 0.03, -0.22 + r * 0.04);
      reed.rotation.z = (r - 1) * 0.14;
      group.add(reed);
    }
  }

  return group;
}

// ---------------------------------------------------------------------------
// Artisan 3D Structures (Dew Tower, Wind Turbine, Windbreak Wall, Eco Purifier)
// ---------------------------------------------------------------------------

export function createStructureRig(
  type: StructureType,
  textures?: IslandTexturePack,
): AnimatedStructureRig {
  const group = new THREE.Group();
  const baseMaterials: THREE.MeshStandardMaterial[] = [];
  let rotor: THREE.Object3D | undefined;
  let orbiter: THREE.Object3D | undefined;
  let pulseMesh: THREE.Mesh | undefined;
  let rippleRing: THREE.Mesh | undefined;
  let mistGroup: THREE.Group | undefined;
  let beamMesh: THREE.Mesh | undefined;
  let shieldRing: THREE.Mesh | undefined;

  if (type === 'dew_tower') {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xebe8e0,
      roughness: 0.55,
      metalness: 0.06,
      flatShading: true,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0xc98a4b,
      roughness: 0.34,
      metalness: 0.65,
      flatShading: true,
    });
    const sailMat = new THREE.MeshStandardMaterial({
      color: 0xbaf0ff,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.84,
      roughness: 0.25,
      side: THREE.DoubleSide,
    });
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.62,
      transparent: true,
      opacity: 0.88,
      roughness: 0.1,
      metalness: 0.08,
    });
    baseMaterials.push(stoneMat, bronzeMat, waterMat);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 0.22, 10), stoneMat);
    base.position.y = 0.11;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const trimRing = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.028, 6, 16), bronzeMat);
    trimRing.rotation.x = Math.PI / 2;
    trimRing.position.y = 0.22;
    group.add(trimRing);

    const cistern = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.29, 0.52, 12), waterMat);
    cistern.position.y = 0.48;
    cistern.castShadow = true;
    group.add(cistern);
    pulseMesh = cistern;

    const basinRim = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.045, 8, 16), stoneMat);
    basinRim.rotation.x = Math.PI / 2;
    basinRim.position.y = 0.76;
    group.add(basinRim);

    const basinPool = new THREE.Mesh(new THREE.CircleGeometry(0.28, 14), waterMat);
    basinPool.rotation.x = -Math.PI / 2;
    basinPool.position.y = 0.77;
    group.add(basinPool);

    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.1, 0.135, 18),
      new THREE.MeshBasicMaterial({
        color: 0xe0f9ff,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.y = 0.785;
    group.add(ripple);
    rippleRing = ripple;

    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const finGrp = new THREE.Group();
      finGrp.rotation.y = ang;

      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.92, 0.06), bronzeMat);
      rib.position.set(0.31, 0.68, 0);
      rib.rotation.z = 0.16;
      rib.castShadow = true;
      finGrp.add(rib);

      const sail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.66, 0.24), sailMat);
      sail.position.set(0.34, 0.78, 0);
      sail.rotation.z = 0.18;
      finGrp.add(sail);
      group.add(finGrp);
    }

    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.024, 6, 14), bronzeMat);
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 1.12;
    group.add(crown);

    const beads = new THREE.Group();
    const beadMat = new THREE.MeshBasicMaterial({
      color: 0xdff8ff,
      transparent: true,
      opacity: 0.75,
    });
    for (let i = 0; i < 5; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), beadMat);
      const a = (i / 5) * Math.PI * 2;
      b.position.set(Math.cos(a) * 0.14, 0.85 + i * 0.12, Math.sin(a) * 0.14);
      beads.add(b);
    }
    group.add(beads);
    mistGroup = beads;
  } else if (type === 'wind_turbine') {
    const padMat = new THREE.MeshStandardMaterial({
      color: 0xbec7ce,
      roughness: 0.74,
      metalness: 0.12,
      flatShading: true,
    });
    const ivoryMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.28,
      metalness: 0.18,
    });
    const slateMat = new THREE.MeshStandardMaterial({
      color: 0x2c4b68,
      roughness: 0.38,
      metalness: 0.42,
      flatShading: true,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xdca54a,
      roughness: 0.32,
      metalness: 0.65,
    });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.15,
      roughness: 0.15,
    });
    baseMaterials.push(padMat, ivoryMat, slateMat, beaconMat);

    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.14, 8), padMat);
    pad.position.y = 0.07;
    pad.castShadow = true;
    pad.receiveShadow = true;
    group.add(pad);

    const anchorBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.22, 8), slateMat);
    anchorBase.position.y = 0.24;
    anchorBase.castShadow = true;
    group.add(anchorBase);

    const baseGlow = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 6, 14), beaconMat);
    baseGlow.rotation.x = Math.PI / 2;
    baseGlow.position.y = 0.16;
    group.add(baseGlow);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.13, 1.44, 10), ivoryMat);
    mast.position.y = 1.02;
    mast.castShadow = true;
    group.add(mast);

    for (const cy of [0.68, 1.18]) {
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(cy > 1 ? 0.085 : 0.11, 0.018, 6, 12),
        brassMat,
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.y = cy;
      group.add(collar);
    }

    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.125, 0.44, 10), slateMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(0, 1.72, -0.02);
    nacelle.castShadow = true;
    group.add(nacelle);

    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.2, 0.16), ivoryMat);
    tailFin.position.set(0, 1.82, -0.2);
    tailFin.rotation.x = -0.25;
    group.add(tailFin);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), beaconMat);
    beacon.position.set(0, 1.85, 0.03);
    group.add(beacon);
    pulseMesh = beacon;

    const rotorGroup = new THREE.Group();
    rotorGroup.position.set(0, 1.72, 0.22);

    const hub = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.22, 10), ivoryMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.z = 0.07;
    rotorGroup.add(hub);

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.025, 0.04);
    bladeShape.quadraticCurveTo(-0.068, 0.26, -0.018, 0.72);
    bladeShape.quadraticCurveTo(0.012, 0.76, 0.026, 0.71);
    bladeShape.quadraticCurveTo(0.052, 0.28, 0.032, 0.04);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.018,
      bevelEnabled: false,
    });
    bladeGeo.translate(0, 0, -0.009);

    for (let i = 0; i < 3; i++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = (i * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(bladeGeo, ivoryMat);
      blade.rotation.y = 0.18;
      blade.castShadow = true;
      bladeWrap.add(blade);
      rotorGroup.add(bladeWrap);
    }

    group.add(rotorGroup);
    rotor = rotorGroup;
  } else if (type === 'windbreak_wall') {
    const stoneBaseMat = new THREE.MeshStandardMaterial({
      color: 0x9aa4ad,
      roughness: 0.78,
      flatShading: true,
    });
    const timberMat = new THREE.MeshStandardMaterial({
      color: 0xc2783a,
      roughness: 0.62,
      metalness: 0.1,
      flatShading: true,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.36,
      metalness: 0.62,
      flatShading: true,
    });
    const energyMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.05,
      roughness: 0.16,
    });
    baseMaterials.push(stoneBaseMat, timberMat, steelMat, energyMat);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.44), stoneBaseMat);
    base.position.y = 0.09;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    for (let s = 0; s < 4; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.13, 0.18), timberMat);
      slat.position.set(0, 0.28 + s * 0.16, -0.02 + Math.sin(s * 0.55) * 0.06);
      slat.rotation.x = -0.28 - s * 0.06;
      slat.castShadow = true;
      slat.receiveShadow = true;
      group.add(slat);
    }

    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.26), steelMat);
    hood.position.set(0, 0.92, 0.06);
    hood.rotation.x = -0.45;
    hood.castShadow = true;
    group.add(hood);

    for (const px of [-0.41, 0.41]) {
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.94, 6), steelMat);
      pylon.position.set(px, 0.54, 0);
      pylon.castShadow = true;
      group.add(pylon);

      const emitterTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.078, 0), energyMat);
      emitterTip.scale.set(0.85, 1.35, 0.85);
      emitterTip.position.set(px, 1.08, 0);
      group.add(emitterTip);
    }

    const energyBar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.82, 8), energyMat);
    energyBar.rotation.z = Math.PI / 2;
    energyBar.position.set(0, 1.06, 0);
    group.add(energyBar);
    pulseMesh = energyBar;

    const radius = STRUCTURE_DEFS.windbreak_wall.shieldRadius;
    const ringMat = new THREE.MeshBasicMaterial({
      map: textures?.shieldRingMap,
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.035;
    group.add(ring);
    shieldRing = ring;
  } else {
    // eco_purifier: Domed glass geodesic botanical conservatory + upward Dome light beam
    const marbleMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f0,
      roughness: 0.42,
      metalness: 0.08,
      flatShading: true,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xdca54a,
      roughness: 0.3,
      metalness: 0.72,
      flatShading: true,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xa7f3d0,
      emissive: 0x10b981,
      emissiveIntensity: 0.3,
      transparent: true,
      opacity: 0.42,
      roughness: 0.1,
      metalness: 0.12,
      depthWrite: false,
    });
    const bioCoreMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.15,
      roughness: 0.18,
      flatShading: true,
    });
    baseMaterials.push(marbleMat, brassMat, bioCoreMat);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 0.24, 8), marbleMat);
    base.position.y = 0.12;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const brassTrim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.028, 6, 16), brassMat);
    brassTrim.rotation.x = Math.PI / 2;
    brassTrim.position.y = 0.24;
    group.add(brassTrim);

    const bioCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), bioCoreMat);
    bioCore.scale.set(0.95, 1.35, 0.95);
    bioCore.position.y = 0.52;
    group.add(bioCore);
    pulseMesh = bioCore;

    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      roughness: 0.72,
      flatShading: true,
    });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08, 0), leafMat);
      leaf.position.set(Math.cos(a) * 0.22, 0.31, Math.sin(a) * 0.22);
      group.add(leaf);
    }

    const glassDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.55),
      glassMat,
    );
    glassDome.position.y = 0.24;
    group.add(glassDome);

    for (let r = 0; r < 4; r++) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(0.385, 0.018, 6, 16, Math.PI),
        brassMat,
      );
      arch.position.y = 0.24;
      arch.rotation.y = (r * Math.PI) / 4;
      group.add(arch);
    }

    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 6), brassMat);
    finial.position.y = 0.74;
    group.add(finial);

    const orbGroup = new THREE.Group();
    orbGroup.position.y = 0.96;
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.024, 6, 18), bioCoreMat);
    r1.rotation.x = Math.PI / 3;
    orbGroup.add(r1);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 6, 18), brassMat);
    r2.rotation.x = -Math.PI / 3;
    orbGroup.add(r2);
    group.add(orbGroup);
    orbiter = orbGroup;

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.14, 2.35, 10, 1, true),
      beamMat,
    );
    beam.position.y = 1.98;
    group.add(beam);
    beamMesh = beam;
  }

  // Floating mini HP bar (shown when structure is damaged)
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.y = type === 'wind_turbine' ? 2.22 : 1.56;
  hpBarGroup.visible = false;

  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 0.11),
    new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    }),
  );
  hpBarGroup.add(hpBg);

  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.7, 0.065),
    new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      side: THREE.DoubleSide,
    }),
  );
  hpBarFill.position.z = 0.01;
  hpBarGroup.add(hpBarFill);
  group.add(hpBarGroup);

  return {
    group,
    rotor,
    orbiter,
    pulseMesh,
    rippleRing,
    mistGroup,
    beamMesh,
    hpBarFill,
    hpBarGroup,
    shieldRing,
    baseMaterials,
  };
}

// ---------------------------------------------------------------------------
// Multi-Layered Studio Ghibli Cumulus Cloud Banks & Deep Cloud Sea
// ---------------------------------------------------------------------------

export function createCloudCluster(): CloudClusterRig {
  const group = new THREE.Group();
  const topMaterial = new THREE.MeshStandardMaterial({
    color: 0xfffdf8,
    emissive: 0x26415c,
    emissiveIntensity: 0.15,
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: 0.92,
  });

  const lowerSeaMaterial = new THREE.MeshStandardMaterial({
    color: 0xe6f4fb,
    emissive: 0x295073,
    emissiveIntensity: 0.18,
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    opacity: 0.62,
  });

  const upperConfigs: [number, number, number, number, number][] = [
    [0.22, 16.8, -2.2, 1.3, 0.024],
    [1.25, 18.6, 1.9, 1.15, 0.02],
    [2.35, 16.2, -3.4, 1.4, 0.022],
    [3.42, 19.5, 1.4, 1.3, 0.018],
    [4.48, 17.4, -2.6, 1.35, 0.021],
    [5.48, 16.8, 2.3, 1.1, 0.026],
    [3.88, 23.2, -0.8, 1.8, 0.014],
    [4.88, 24.5, -1.8, 1.7, 0.013],
  ];

  const lowerSeaConfigs: [number, number, number, number, number][] = [
    [0.5, 11.5, -12.8, 2.4, 0.011],
    [1.8, 15.2, -13.5, 2.7, 0.009],
    [3.1, 14.0, -12.2, 2.5, 0.01],
    [4.2, 16.5, -14.0, 2.9, 0.008],
    [5.4, 12.8, -13.2, 2.3, 0.012],
    [2.5, 24.0, -11.8, 3.1, 0.007],
  ];

  const clouds: CloudClusterRig['clouds'] = [];
  const sharedPuffGeo = new THREE.SphereGeometry(1, 9, 7);

  const buildCloud = (
    cfg: [number, number, number, number, number],
    mat: THREE.MeshStandardMaterial,
    flatness: number,
  ) => {
    const [angle, radius, y, scale, speed] = cfg;
    const c = new THREE.Group();
    const puffs: [number, number, number, number][] = [
      [0, 0.15, 0, 1.35],
      [1.15, -0.14, 0.22, 1.04],
      [-1.12, -0.18, -0.16, 0.98],
      [0.45, 0.45, -0.2, 0.88],
      [-0.48, 0.32, 0.28, 0.82],
      [1.92, -0.34, 0.05, 0.68],
      [-1.85, -0.36, -0.04, 0.66],
    ];
    for (const [px, py, pz, pr] of puffs) {
      const puff = new THREE.Mesh(sharedPuffGeo, mat);
      puff.scale.setScalar(pr * scale);
      puff.position.set(px * scale, py * scale, pz * scale);
      c.add(puff);
    }
    c.scale.set(1.22, flatness, 0.94);
    c.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    c.rotation.y = -angle;
    group.add(c);
    clouds.push({
      mesh: c,
      baseAngle: angle,
      radius,
      y,
      speed,
      bobAmp: flatness > 0.5 ? 0.24 : 0.14,
    });
  };

  for (const cfg of upperConfigs) buildCloud(cfg, topMaterial, 0.56);
  for (const cfg of lowerSeaConfigs) buildCloud(cfg, lowerSeaMaterial, 0.34);

  return { group, topMaterial, lowerSeaMaterial, clouds };
}
