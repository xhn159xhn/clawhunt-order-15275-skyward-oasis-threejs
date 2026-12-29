import * as THREE from 'three';
import type { OasisSim } from '../core/oasisSim.js';
import { DEFAULT_CAMERA } from '../core/oasisSim.js';
import type { CameraSnapshot, GridPoint, StructureInstance } from '../core/types.js';
import {
  DEPOSITS,
  GRID_SIZE,
  getTileElevation,
  isCoreTile,
  isInBounds,
  tileToWorldX,
  tileToWorldZ,
} from '../data/gameData.js';
import {
  type AnimatedStructureRig,
  type CoreSanctuaryRig,
  createCloudCluster,
  createCoreSanctuary,
  createDepositMesh,
  createIslandUnderside,
  createStructureRig,
} from './proceduralMeshes.js';

const CLEAR_SKY = new THREE.Color(0x2e9bc4);
const STORM_SKY = new THREE.Color(0x8c4a1c);

const CLEAR_FOG = new THREE.Color(0x6ec5de);
const STORM_FOG = new THREE.Color(0xc26a27);

const CLEAR_SUN = new THREE.Color(0xfff7e6);
const STORM_SUN = new THREE.Color(0xfb923c);

const CLEAR_HEMI_SKY = new THREE.Color(0xbae6fd);
const STORM_HEMI_SKY = new THREE.Color(0xf59e0b);

const CLEAR_HEMI_GND = new THREE.Color(0x285446);
const STORM_HEMI_GND = new THREE.Color(0x451a03);

const CLEAR_CLOUD = new THREE.Color(0xf8fafc);
const STORM_CLOUD = new THREE.Color(0xd99b66);

const COLOR_VALID = new THREE.Color(0x10b981);
const COLOR_INVALID = new THREE.Color(0xef4444);
const COLOR_HARVEST = new THREE.Color(0x38bdf8);
const COLOR_NEUTRAL = new THREE.Color(0x99f6e4);

/**
 * Three.js v0.170 WebGL2 3D viewport for the 16x16 stepped floating island.
 */
export class ThreeIslandScene {
  private readonly host: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  private readonly fog: THREE.Fog;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;

  private readonly tilePickMeshes: THREE.Mesh[] = [];
  private readonly structureRigs = new Map<number, AnimatedStructureRig>();
  private readonly structureRoot = new THREE.Group();
  private readonly depositMeshes = new Map<string, THREE.Group>();

  private readonly coreRig: CoreSanctuaryRig;
  private readonly hoverGroup: THREE.Group;
  private readonly hoverFillMat: THREE.MeshBasicMaterial;
  private readonly hoverRingMat: THREE.MeshBasicMaterial;
  private readonly selectGroup: THREE.Group;

  private readonly cloudData: ReturnType<typeof createCloudCluster>;
  private readonly dustPoints: THREE.Points;
  private readonly dustMat: THREE.PointsMaterial;
  private readonly dustPositions: Float32Array;
  private readonly dustSpeeds: Float32Array;
  private readonly dustCount = 460;

  private cameraState: CameraSnapshot = { ...DEFAULT_CAMERA };
  private visualStormBlend = 0;
  private elapsedTime = 0;

  constructor(host: HTMLElement) {
    this.host = host;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(
      Math.max(1, host.clientWidth || window.innerWidth),
      Math.max(1, host.clientHeight || window.innerHeight),
    );
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    host.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = CLEAR_SKY.clone();
    this.fog = new THREE.Fog(CLEAR_FOG.getHex(), 26, 74);
    this.scene.fog = this.fog;

    const aspect =
      Math.max(1, host.clientWidth || window.innerWidth) /
      Math.max(1, host.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.5, 160);

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(
      CLEAR_HEMI_SKY.getHex(),
      CLEAR_HEMI_GND.getHex(),
      1.15,
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(CLEAR_SUN.getHex(), 1.85);
    this.sunLight.position.set(14, 24, 12);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.left = -12;
    this.sunLight.shadow.camera.right = 12;
    this.sunLight.shadow.camera.top = 12;
    this.sunLight.shadow.camera.bottom = -12;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 55;
    this.scene.add(this.sunLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.45);
    rimLight.position.set(-14, 10, -14);
    this.scene.add(rimLight);

    // Build floating island rock hull
    this.scene.add(createIslandUnderside());

    // Build 16x16 stepped tile grid + dedicated raycast top planes
    this.buildTileGrid();

    // Build 12 deterministic resource deposits
    this.buildDeposits();

    // Build central 2x2 Eco-Core Sanctuary + Eco-Dome
    this.coreRig = createCoreSanctuary();
    this.scene.add(this.coreRig.group);

    // Container for placed structures
    this.scene.add(this.structureRoot);

    // Drifting sky clouds
    this.cloudData = createCloudCluster();
    this.scene.add(this.cloudData.group);

    // Dust-storm + pollen particle field
    this.dustPositions = new Float32Array(this.dustCount * 3);
    this.dustSpeeds = new Float32Array(this.dustCount);
    for (let i = 0; i < this.dustCount; i++) {
      this.dustPositions[i * 3 + 0] = (Math.random() - 0.5) * 28;
      this.dustPositions[i * 3 + 1] = Math.random() * 8.5 - 1.0;
      this.dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 28;
      this.dustSpeeds[i] = 0.75 + Math.random() * 0.9;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.dustPositions, 3),
    );
    this.dustMat = new THREE.PointsMaterial({
      color: 0xfde68a,
      size: 0.24,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.scene.add(this.dustPoints);

    // Hover tile indicator (green/red in build mode, cyan in harvest mode)
    this.hoverGroup = new THREE.Group();
    this.hoverFillMat = new THREE.MeshBasicMaterial({
      color: COLOR_VALID.getHex(),
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const hoverQuad = new THREE.Mesh(
      new THREE.PlaneGeometry(0.94, 0.94),
      this.hoverFillMat,
    );
    hoverQuad.rotation.x = -Math.PI / 2;
    this.hoverGroup.add(hoverQuad);

    this.hoverRingMat = new THREE.MeshBasicMaterial({
      color: COLOR_VALID.getHex(),
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const hoverFrame = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.5, 4),
      this.hoverRingMat,
    );
    hoverFrame.rotation.x = -Math.PI / 2;
    hoverFrame.rotation.z = Math.PI / 4;
    hoverFrame.position.y = 0.01;
    this.hoverGroup.add(hoverFrame);
    this.hoverGroup.visible = false;
    this.scene.add(this.hoverGroup);

    // Selected tile golden frame indicator
    this.selectGroup = new THREE.Group();
    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.53, 4),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    selRing.rotation.x = -Math.PI / 2;
    selRing.rotation.z = Math.PI / 4;
    this.selectGroup.add(selRing);
    this.selectGroup.visible = false;
    this.scene.add(this.selectGroup);

    this.updateCameraTransform();
  }

  public getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public getCameraState(): CameraSnapshot {
    return { ...this.cameraState };
  }

  public resetCamera(): CameraSnapshot {
    this.cameraState = { ...DEFAULT_CAMERA };
    this.updateCameraTransform();
    return this.getCameraState();
  }

  public panCamera(forwardDelta: number, rightDelta: number): CameraSnapshot {
    const sinY = Math.sin(this.cameraState.yaw);
    const cosY = Math.cos(this.cameraState.yaw);
    // Camera sits at (+sinY, +, +cosY) looking toward target; forward is (-sinY, -cosY)
    const fx = -sinY;
    const fz = -cosY;
    const rx = cosY;
    const rz = -sinY;

    this.cameraState.targetX = THREE.MathUtils.clamp(
      this.cameraState.targetX + fx * forwardDelta + rx * rightDelta,
      -7.5,
      7.5,
    );
    this.cameraState.targetZ = THREE.MathUtils.clamp(
      this.cameraState.targetZ + fz * forwardDelta + rz * rightDelta,
      -7.5,
      7.5,
    );
    this.updateCameraTransform();
    return this.getCameraState();
  }

  public orbitCamera(deltaYaw: number): CameraSnapshot {
    this.cameraState.yaw += deltaYaw;
    this.updateCameraTransform();
    return this.getCameraState();
  }

  public zoomCamera(deltaZoom: number): CameraSnapshot {
    this.cameraState.zoom = THREE.MathUtils.clamp(
      this.cameraState.zoom + deltaZoom,
      0.55,
      2.0,
    );
    this.updateCameraTransform();
    return this.getCameraState();
  }

  public handleResize(): void {
    const w = Math.max(1, this.host.clientWidth || window.innerWidth);
    const h = Math.max(1, this.host.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  /**
   * Raycasts viewport client coordinates onto exact 16x16 stepped tile top surfaces.
   */
  public pickTileFromClient(clientX: number, clientY: number): GridPoint | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.tilePickMeshes, false);
    if (hits.length === 0) return null;

    const { tx, tz } = hits[0].object.userData as GridPoint;
    if (!isInBounds(tx, tz)) return null;
    return { tx, tz };
  }

  /**
   * Projects exact 3D tile top center (tx - 7.5, elev, tz - 7.5) into CSS viewport (x, y).
   */
  public projectTileToScreen(
    tx: number,
    tz: number,
  ): { x: number; y: number } | null {
    if (!isInBounds(tx, tz)) return null;
    this.camera.updateMatrixWorld();
    const elev = getTileElevation(tx, tz);
    const worldPt = new THREE.Vector3(
      tileToWorldX(tx),
      elev,
      tileToWorldZ(tz),
    );
    worldPt.project(this.camera);

    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const x = rect.left + (worldPt.x * 0.5 + 0.5) * rect.width;
    const y = rect.top + (-worldPt.y * 0.5 + 0.5) * rect.height;
    return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
  }

  /**
   * Synchronizes 3D structure meshes, Eco-Dome, hover/selection highlights, and weather visuals.
   */
  public syncFromSim(sim: OasisSim, snapWeather = false): void {
    const snap = sim.getSnapshot();
    const activeStructures = sim.getStructures();

    if (snapWeather) {
      this.visualStormBlend = snap.stormIntensity;
    }

    // 1. Sync placed structures
    const liveIds = new Set<number>();
    const occupiedKeys = new Set<string>();

    for (const s of activeStructures) {
      liveIds.add(s.id);
      occupiedKeys.add(`${s.tx},${s.tz}`);

      let rig = this.structureRigs.get(s.id);
      if (!rig) {
        rig = createStructureRig(s.type);
        const wx = tileToWorldX(s.tx);
        const wz = tileToWorldZ(s.tz);
        const wy = getTileElevation(s.tx, s.tz);
        rig.group.position.set(wx, wy, wz);
        this.structureRoot.add(rig.group);
        this.structureRigs.set(s.id, rig);
      }

      this.updateStructureVisual(rig, s);
    }

    for (const [id, rig] of this.structureRigs.entries()) {
      if (!liveIds.has(id)) {
        this.structureRoot.remove(rig.group);
        this.structureRigs.delete(id);
      }
    }

    // Hide deposit mesh underneath a structure so geometry doesn't clip
    for (const [key, mesh] of this.depositMeshes.entries()) {
      mesh.visible = !occupiedKeys.has(key);
    }

    // 2. Sync Eco-Core shield aura & Eco-Dome growth
    this.coreRig.shieldAura.visible = snap.coreShielded;
    const domeFrac = THREE.MathUtils.clamp(snap.domeProgress / 100, 0, 1);
    const domeActive = domeFrac > 0.005;
    this.coreRig.domeMesh.visible = domeActive;
    this.coreRig.domeWire.visible = domeActive;
    if (domeActive) {
      const scale = 0.24 + domeFrac * 0.78;
      this.coreRig.domeMesh.scale.setScalar(scale);
      this.coreRig.domeWire.scale.setScalar(scale);
      const domeMat = this.coreRig.domeMesh.material as THREE.MeshPhysicalMaterial;
      domeMat.opacity = 0.08 + domeFrac * 0.24;
      domeMat.emissiveIntensity = 0.25 + domeFrac * 0.65;
      const wireMat = this.coreRig.domeWire.material as THREE.MeshBasicMaterial;
      wireMat.opacity = 0.1 + domeFrac * 0.24;
    }

    // Core crystal color shifts red/amber if coreHp drops low
    const coreMat = this.coreRig.crystal.material as THREE.MeshStandardMaterial;
    const coreRatio = snap.coreHp / Math.max(1, snap.coreMaxHp);
    if (coreRatio < 0.35) {
      coreMat.color.setHex(0xf87171);
      coreMat.emissive.setHex(0xdc2626);
    } else if (coreRatio < 0.65) {
      coreMat.color.setHex(0xfbbf24);
      coreMat.emissive.setHex(0xd97706);
    } else {
      coreMat.color.setHex(0x2dd4bf);
      coreMat.emissive.setHex(0x14b8a6);
    }

    // 3. Sync hover tile highlight
    if (snap.hoveredTile) {
      const { tx, tz } = snap.hoveredTile;
      const elev = getTileElevation(tx, tz);
      this.hoverGroup.position.set(tileToWorldX(tx), elev + 0.035, tileToWorldZ(tz));
      this.hoverGroup.visible = true;

      if (snap.selectedBuildType !== null) {
        const check = sim.canPlaceStructure(snap.selectedBuildType, tx, tz);
        const col = check.ok ? COLOR_VALID : COLOR_INVALID;
        this.hoverFillMat.color.copy(col);
        this.hoverRingMat.color.copy(col);
        this.hoverFillMat.opacity = 0.48;
      } else {
        const hasInteractive =
          sim.getStructureAt(tx, tz) !== null ||
          this.depositMeshes.has(`${tx},${tz}`) ||
          isCoreTile(tx, tz);
        const col = hasInteractive ? COLOR_HARVEST : COLOR_NEUTRAL;
        this.hoverFillMat.color.copy(col);
        this.hoverRingMat.color.copy(col);
        this.hoverFillMat.opacity = hasInteractive ? 0.38 : 0.2;
      }
    } else {
      this.hoverGroup.visible = false;
    }

    // 4. Sync selected tile ring
    if (snap.selectedTile) {
      const { tx, tz } = snap.selectedTile;
      const elev = getTileElevation(tx, tz);
      this.selectGroup.position.set(
        tileToWorldX(tx),
        elev + 0.045,
        tileToWorldZ(tz),
      );
      this.selectGroup.visible = true;
    } else {
      this.selectGroup.visible = false;
    }
  }

  /**
   * Advances animations, weather lighting transitions, and renders one WebGL2 frame.
   */
  public renderFrame(dtSec: number, sim: OasisSim): void {
    const dt = Math.min(0.1, Math.max(0, dtSec));
    this.elapsedTime += dt;

    const snap = sim.getSnapshot();
    const targetStorm = snap.stormIntensity;
    this.visualStormBlend = THREE.MathUtils.lerp(
      this.visualStormBlend,
      targetStorm,
      Math.min(1, dt * 6.0),
    );
    if (Math.abs(this.visualStormBlend - targetStorm) < 0.005) {
      this.visualStormBlend = targetStorm;
    }

    this.applyWeatherAtmosphere(this.visualStormBlend);
    this.animateEntities(dt, snap.weather === 'storm', snap.powerDeficit);

    this.renderer.render(this.scene, this.camera);
  }

  private updateCameraTransform(): void {
    const baseDist = 20.8 / this.cameraState.zoom;
    const pitchRad = THREE.MathUtils.degToRad(42);
    const horizDist = baseDist * Math.cos(pitchRad);
    const height = baseDist * Math.sin(pitchRad);

    const cx = this.cameraState.targetX + Math.sin(this.cameraState.yaw) * horizDist;
    const cz = this.cameraState.targetZ + Math.cos(this.cameraState.yaw) * horizDist;

    this.camera.position.set(cx, height, cz);
    this.camera.lookAt(this.cameraState.targetX, 0.35, this.cameraState.targetZ);
    this.camera.updateMatrixWorld();
  }

  private buildTileGrid(): void {
    const outerMats = [
      new THREE.MeshStandardMaterial({
        color: 0x8ea0ad,
        roughness: 0.85,
        flatShading: true,
      }),
      new THREE.MeshStandardMaterial({
        color: 0x7e92a1,
        roughness: 0.85,
        flatShading: true,
      }),
    ];
    const midMats = [
      new THREE.MeshStandardMaterial({
        color: 0x4db574,
        roughness: 0.78,
        flatShading: true,
      }),
      new THREE.MeshStandardMaterial({
        color: 0x41a668,
        roughness: 0.78,
        flatShading: true,
      }),
    ];
    const innerMats = [
      new THREE.MeshStandardMaterial({
        color: 0x34c27c,
        roughness: 0.72,
        flatShading: true,
      }),
      new THREE.MeshStandardMaterial({
        color: 0x2cb070,
        roughness: 0.72,
        flatShading: true,
      }),
    ];
    const coreTileMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.55,
      flatShading: true,
    });

    const pickMat = new THREE.MeshBasicMaterial({
      visible: false,
      side: THREE.DoubleSide,
    });
    const pickGeo = new THREE.PlaneGeometry(0.99, 0.99);

    for (let tz = 0; tz < GRID_SIZE; tz++) {
      for (let tx = 0; tx < GRID_SIZE; tx++) {
        const elev = getTileElevation(tx, tz);
        const wx = tileToWorldX(tx);
        const wz = tileToWorldZ(tz);
        const checker = (tx + tz) & 1;

        let mat: THREE.MeshStandardMaterial;
        if (isCoreTile(tx, tz)) {
          mat = coreTileMat;
        } else if (elev === 0.0) {
          mat = outerMats[checker];
        } else if (elev === 0.25) {
          mat = midMats[checker];
        } else {
          mat = innerMats[checker];
        }

        const tileHeight = 0.45 + elev;
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(0.96, tileHeight, 0.96),
          mat,
        );
        box.position.set(wx, elev - tileHeight / 2, wz);
        box.receiveShadow = true;
        this.scene.add(box);

        // Dedicated top-surface raycast quad at exact (wx, elev, wz)
        const pickPlane = new THREE.Mesh(pickGeo, pickMat);
        pickPlane.rotation.x = -Math.PI / 2;
        pickPlane.position.set(wx, elev, wz);
        pickPlane.userData = { tx, tz };
        this.scene.add(pickPlane);
        this.tilePickMeshes.push(pickPlane);
      }
    }
  }

  private buildDeposits(): void {
    for (const dep of DEPOSITS) {
      const mesh = createDepositMesh(dep.type);
      const elev = getTileElevation(dep.tx, dep.tz);
      mesh.position.set(tileToWorldX(dep.tx), elev, tileToWorldZ(dep.tz));
      this.scene.add(mesh);
      this.depositMeshes.set(`${dep.tx},${dep.tz}`, mesh);
    }
  }

  private updateStructureVisual(
    rig: AnimatedStructureRig,
    s: StructureInstance,
  ): void {
    const ratio = THREE.MathUtils.clamp(s.hp / Math.max(1, s.maxHp), 0, 1);
    const damaged = ratio < 0.995;
    rig.hpBarGroup.visible = damaged;
    if (damaged) {
      rig.hpBarFill.scale.x = Math.max(0.02, ratio);
      rig.hpBarFill.position.x = -(1 - Math.max(0.02, ratio)) * 0.35;
      const fillMat = rig.hpBarFill.material as THREE.MeshBasicMaterial;
      if (ratio > 0.6) {
        fillMat.color.setHex(0x22c55e);
      } else if (ratio > 0.3) {
        fillMat.color.setHex(0xf59e0b);
      } else {
        fillMat.color.setHex(0xef4444);
      }
      rig.hpBarGroup.quaternion.copy(this.camera.quaternion);
    }
  }

  private applyWeatherAtmosphere(blend: number): void {
    const bg = this.scene.background as THREE.Color;
    bg.copy(CLEAR_SKY).lerp(STORM_SKY, blend);

    this.fog.color.copy(CLEAR_FOG).lerp(STORM_FOG, blend);
    this.fog.near = THREE.MathUtils.lerp(26, 11, blend);
    this.fog.far = THREE.MathUtils.lerp(74, 40, blend);

    this.hemiLight.color.copy(CLEAR_HEMI_SKY).lerp(STORM_HEMI_SKY, blend);
    this.hemiLight.groundColor.copy(CLEAR_HEMI_GND).lerp(STORM_HEMI_GND, blend);
    this.hemiLight.intensity = THREE.MathUtils.lerp(1.15, 0.95, blend);

    this.sunLight.color.copy(CLEAR_SUN).lerp(STORM_SUN, blend);
    this.sunLight.intensity = THREE.MathUtils.lerp(1.85, 1.4, blend);

    this.cloudData.material.color.copy(CLEAR_CLOUD).lerp(STORM_CLOUD, blend);

    this.dustMat.color.setHex(blend > 0.35 ? 0xf59e0b : 0xe0f2fe);
    this.dustMat.opacity = THREE.MathUtils.lerp(0.18, 0.82, blend);
    this.dustMat.size = THREE.MathUtils.lerp(0.16, 0.34, blend);
  }

  private animateEntities(
    dt: number,
    isStorm: boolean,
    powerDeficit: boolean,
  ): void {
    // Central Eco-Core crystal bob & spin
    this.coreRig.crystal.rotation.y += dt * 0.9;
    this.coreRig.crystal.position.y = 1.65 + Math.sin(this.elapsedTime * 2.2) * 0.1;
    this.coreRig.ring.rotation.z += dt * 0.65;
    this.coreRig.domeWire.rotation.y += dt * 0.08;

    // Clouds drift
    const cloudSpeedMult = isStorm ? 4.5 : 1.0;
    for (const c of this.cloudData.clouds) {
      c.baseAngle += dt * c.speed * cloudSpeedMult;
      c.mesh.position.set(
        Math.cos(c.baseAngle) * c.radius,
        c.y + Math.sin(this.elapsedTime * 0.8 + c.radius) * 0.25,
        Math.sin(c.baseAngle) * c.radius,
      );
    }

    // Structures animation
    const turbineSpeed = isStorm ? 7.8 : 2.9;
    const effMult = powerDeficit ? 0.35 : 1.0;
    for (const rig of this.structureRigs.values()) {
      if (rig.rotor) {
        rig.rotor.rotation.z -= dt * turbineSpeed;
      }
      if (rig.orbiter) {
        rig.orbiter.rotation.y += dt * 1.8 * effMult;
        rig.orbiter.rotation.x += dt * 0.6 * effMult;
      }
      if (rig.shieldRing) {
        const mat = rig.shieldRing.material as THREE.MeshBasicMaterial;
        mat.opacity = isStorm
          ? 0.42 + Math.sin(this.elapsedTime * 5) * 0.12
          : 0.24;
      }
      if (rig.hpBarGroup.visible) {
        rig.hpBarGroup.quaternion.copy(this.camera.quaternion);
      }
    }

    // Dust particle stream
    const posAttr = this.dustPoints.geometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
    const windVel = THREE.MathUtils.lerp(0.8, 16.5, this.visualStormBlend);
    for (let i = 0; i < this.dustCount; i++) {
      const ix = i * 3;
      let x = this.dustPositions[ix] + windVel * this.dustSpeeds[i] * dt;
      let y =
        this.dustPositions[ix + 1] +
        Math.sin(this.elapsedTime * 2 + i) * 0.25 * dt;
      if (x > 14) {
        x = -14;
        y = Math.random() * 8.5 - 1.0;
      }
      this.dustPositions[ix] = x;
      this.dustPositions[ix + 1] = y;
    }
    posAttr.needsUpdate = true;
  }
}
