import * as THREE from 'three';
import type { OasisSim } from '../core/oasisSim.js';
import { DEFAULT_CAMERA } from '../core/oasisSim.js';
import type { CameraSnapshot, GridPoint, StructureInstance } from '../core/types.js';
import {
  DEPOSITS,
  GRID_SIZE,
  getDepositAt,
  getTileElevation,
  isCoreTile,
  isInBounds,
  tileToWorldX,
  tileToWorldZ,
} from '../data/gameData.js';
import {
  type AnimatedStructureRig,
  type CloudClusterRig,
  type CoreSanctuaryRig,
  type IslandTexturePack,
  type IslandUndersideRig,
  type SkyDomeRig,
  createCloudCluster,
  createCoreSanctuary,
  createDepositMesh,
  createIslandTexturePack,
  createIslandUnderside,
  createSkyDome,
  createStructureRig,
  createTileDecoration,
} from './proceduralMeshes.js';

const CLEAR_SKY_FALLBACK = new THREE.Color(0x3694cc);
const STORM_SKY_FALLBACK = new THREE.Color(0x8e4219);

const CLEAR_FOG = new THREE.Color(0x8ad2ea);
const STORM_FOG = new THREE.Color(0xc97438);

const CLEAR_SUN = new THREE.Color(0xfff5dc);
const STORM_SUN = new THREE.Color(0xffaa4c);

const CLEAR_RIM = new THREE.Color(0x8cd9ff);
const STORM_RIM = new THREE.Color(0xf97316);

const CLEAR_HEMI_SKY = new THREE.Color(0xdcf4ff);
const STORM_HEMI_SKY = new THREE.Color(0xfdba74);

const CLEAR_HEMI_GND = new THREE.Color(0x376952);
const STORM_HEMI_GND = new THREE.Color(0x4a2410);

const CLEAR_CLOUD_TOP = new THREE.Color(0xfffdf8);
const STORM_CLOUD_TOP = new THREE.Color(0xe6a163);
const CLEAR_CLOUD_EMISSIVE = new THREE.Color(0x28435e);
const STORM_CLOUD_EMISSIVE = new THREE.Color(0x52210d);

const CLEAR_SEA_CLOUD = new THREE.Color(0xe6f4fb);
const STORM_SEA_CLOUD = new THREE.Color(0xc97642);

const CLEAR_SPIRE = new THREE.Color(0x6ea6c7);
const STORM_SPIRE = new THREE.Color(0x9a512a);
const CLEAR_SPIRE_CAP = new THREE.Color(0x7bc2a4);
const STORM_SPIRE_CAP = new THREE.Color(0xb06834);

const CLEAR_DUST_COL = new THREE.Color(0xfffbeb);
const STORM_DUST_COL = new THREE.Color(0xfbbf68);

const COLOR_VALID = new THREE.Color(0x10b981);
const COLOR_INVALID = new THREE.Color(0xef4444);
const COLOR_HARVEST = new THREE.Color(0x38bdf8);
const COLOR_NEUTRAL = new THREE.Color(0x99f6e4);

interface WindStreakItem {
  mesh: THREE.Mesh;
  speed: number;
  baseY: number;
  phase: number;
}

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

  private readonly textures: IslandTexturePack;
  private readonly skyDome: SkyDomeRig;
  private readonly undersideRig: IslandUndersideRig;
  private readonly fog: THREE.Fog;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;

  private readonly tilePickMeshes: THREE.Mesh[] = [];
  private readonly tileDecorations = new Map<string, THREE.Group>();
  private readonly structureRigs = new Map<number, AnimatedStructureRig>();
  private readonly structureRoot = new THREE.Group();
  private readonly depositMeshes = new Map<string, THREE.Group>();

  private readonly coreRig: CoreSanctuaryRig;
  private readonly hoverGroup: THREE.Group;
  private readonly hoverFillMat: THREE.MeshBasicMaterial;
  private readonly hoverRingMat: THREE.MeshBasicMaterial;
  private readonly selectGroup: THREE.Group;

  private readonly cloudData: CloudClusterRig;
  private readonly dustPoints: THREE.Points;
  private readonly dustMat: THREE.PointsMaterial;
  private readonly dustPositions: Float32Array;
  private readonly dustSpeeds: Float32Array;
  private readonly dustCount = 360;

  private readonly windStreaks: WindStreakItem[] = [];
  private readonly windStreakMat: THREE.MeshBasicMaterial;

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
    this.renderer.toneMappingExposure = 1.1;
    host.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = CLEAR_SKY_FALLBACK.clone();
    this.fog = new THREE.Fog(CLEAR_FOG.getHex(), 32, 92);
    this.scene.fog = this.fog;

    const aspect =
      Math.max(1, host.clientWidth || window.innerWidth) /
      Math.max(1, host.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.5, 220);

    // Generate all 100% offline procedural CanvasTextures
    this.textures = createIslandTexturePack();

    // Procedural atmospheric Sky Dome (inverted sphere with Clear <-> Storm gradient & Sun Halo)
    this.skyDome = createSkyDome();
    this.scene.add(this.skyDome.mesh);

    // Balanced 3-point + hemisphere sunlit atmospheric lighting
    this.hemiLight = new THREE.HemisphereLight(
      CLEAR_HEMI_SKY.getHex(),
      CLEAR_HEMI_GND.getHex(),
      1.15,
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(CLEAR_SUN.getHex(), 2.0);
    this.sunLight.position.set(15, 25, 11);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.left = -11.5;
    this.sunLight.shadow.camera.right = 11.5;
    this.sunLight.shadow.camera.top = 11.5;
    this.sunLight.shadow.camera.bottom = -11.5;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 56;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(CLEAR_RIM.getHex(), 0.62);
    this.rimLight.position.set(-14, 12, -16);
    this.scene.add(this.rimLight);

    // Sculpted floating island rock cliff, Aether crystal veins, animated waterfalls & distant spires
    this.undersideRig = createIslandUnderside(this.textures);
    this.scene.add(this.undersideRig.group);

    // Build 16x16 painterly textured stepped tile grid + exact raycast top planes
    this.buildTileGrid();

    // Populate non-blocking stylized micro-decorations on empty grass tiles
    this.buildTileDecorations();

    // Build 12 deterministic sculpted resource deposits
    this.buildDeposits();

    // Build central 2x2 Eco-Core Sanctuary + custom Fresnel/Hex Eco-Dome
    this.coreRig = createCoreSanctuary();
    this.scene.add(this.coreRig.group);

    // Container for placed structures
    this.scene.add(this.structureRoot);

    // Multi-layered Ghibli sky clouds & deep drifting cloud sea
    this.cloudData = createCloudCluster();
    this.scene.add(this.cloudData.group);

    // Soft radial-sprite atmospheric dust clouds / sunlit pollen motes (NO square confetti!)
    this.dustPositions = new Float32Array(this.dustCount * 3);
    this.dustSpeeds = new Float32Array(this.dustCount);
    for (let i = 0; i < this.dustCount; i++) {
      this.dustPositions[i * 3 + 0] = (Math.random() - 0.5) * 32;
      this.dustPositions[i * 3 + 1] = Math.random() * 9.5 - 1.2;
      this.dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 32;
      this.dustSpeeds[i] = 0.65 + Math.random() * 1.05;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    this.dustMat = new THREE.PointsMaterial({
      map: this.textures.softParticleMap,
      color: CLEAR_DUST_COL.getHex(),
      size: 0.34,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.dustPoints.renderOrder = 6;
    this.scene.add(this.dustPoints);

    // Sleek elongated wind-streak ribbons sweeping across the island during Dust Storm
    this.windStreakMat = new THREE.MeshBasicMaterial({
      map: this.textures.windStreakMap,
      color: 0xfde2b0,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const streakGeo = new THREE.PlaneGeometry(2.8, 0.16);
    for (let i = 0; i < 30; i++) {
      const mesh = new THREE.Mesh(streakGeo, this.windStreakMat);
      const bx = (Math.random() - 0.5) * 26;
      const by = 0.6 + Math.random() * 6.5;
      const bz = (Math.random() - 0.5) * 24;
      mesh.position.set(bx, by, bz);
      mesh.rotation.y = -Math.PI / 4;
      mesh.rotation.x = -0.35;
      mesh.renderOrder = 7;
      this.scene.add(mesh);
      this.windStreaks.push({
        mesh,
        speed: 14 + Math.random() * 10,
        baseY: by,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Hover tile indicator (green/red in build mode, cyan in harvest mode)
    this.hoverGroup = new THREE.Group();
    this.hoverFillMat = new THREE.MeshBasicMaterial({
      color: COLOR_VALID.getHex(),
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const hoverQuad = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.94), this.hoverFillMat);
    hoverQuad.rotation.x = -Math.PI / 2;
    this.hoverGroup.add(hoverQuad);

    this.hoverRingMat = new THREE.MeshBasicMaterial({
      color: COLOR_VALID.getHex(),
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const hoverFrame = new THREE.Mesh(new THREE.RingGeometry(0.43, 0.5, 4), this.hoverRingMat);
    hoverFrame.rotation.x = -Math.PI / 2;
    hoverFrame.rotation.z = Math.PI / 4;
    hoverFrame.position.y = 0.012;
    this.hoverGroup.add(hoverFrame);
    this.hoverGroup.visible = false;
    this.scene.add(this.hoverGroup);

    // Selected tile golden frame indicator
    this.selectGroup = new THREE.Group();
    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(0.44, 0.52, 4),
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
    this.cameraState.zoom = THREE.MathUtils.clamp(this.cameraState.zoom + deltaZoom, 0.55, 2.0);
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
  public projectTileToScreen(tx: number, tz: number): { x: number; y: number } | null {
    if (!isInBounds(tx, tz)) return null;
    this.camera.updateMatrixWorld();
    const elev = getTileElevation(tx, tz);
    const worldPt = new THREE.Vector3(tileToWorldX(tx), elev, tileToWorldZ(tz));
    worldPt.project(this.camera);

    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const x = rect.left + (worldPt.x * 0.5 + 0.5) * rect.width;
    const y = rect.top + (-worldPt.y * 0.5 + 0.5) * rect.height;
    return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
  }

  /**
   * Synchronizes 3D structure meshes, micro-decorations, Eco-Dome, hover/selection highlights, and weather visuals.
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
        rig = createStructureRig(s.type, this.textures);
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

    // Hide deposit mesh & non-blocking micro-decorations underneath a placed structure
    for (const [key, mesh] of this.depositMeshes.entries()) {
      mesh.visible = !occupiedKeys.has(key);
    }
    for (const [key, deco] of this.tileDecorations.entries()) {
      deco.visible = !occupiedKeys.has(key);
    }

    // 2. Sync Eco-Core shield aura & custom Fresnel/Hex Eco-Dome growth
    this.coreRig.shieldAura.visible = snap.coreShielded;
    const domeFrac = THREE.MathUtils.clamp(snap.domeProgress / 100, 0, 1);
    const domeActive = domeFrac > 0.005;
    this.coreRig.domeMesh.visible = domeActive;
    this.coreRig.domeWire.visible = domeActive;
    this.coreRig.domeBaseRing.visible = domeActive;
    if (domeActive) {
      const scale = 0.24 + domeFrac * 0.78;
      this.coreRig.domeMesh.scale.setScalar(scale);
      this.coreRig.domeWire.scale.setScalar(scale);
      this.coreRig.domeBaseRing.scale.setScalar(scale);
      this.coreRig.domeShaderMat.uniforms.uProgress.value = domeFrac;

      const wireMat = this.coreRig.domeWire.material as THREE.MeshBasicMaterial;
      wireMat.opacity = 0.03 + domeFrac * 0.08;
      const baseMat = this.coreRig.domeBaseRing.material as THREE.MeshBasicMaterial;
      baseMat.opacity = 0.24 + domeFrac * 0.42;
    }

    // Core crystal & sanctuary point light color shifts amber/coral if coreHp drops low
    const coreMat = this.coreRig.crystal.material as THREE.MeshStandardMaterial;
    const coreRatio = snap.coreHp / Math.max(1, snap.coreMaxHp);
    if (coreRatio < 0.35) {
      coreMat.color.setHex(0xf87171);
      coreMat.emissive.setHex(0xdc2626);
      this.coreRig.coreLight.color.setHex(0xf87171);
    } else if (coreRatio < 0.65) {
      coreMat.color.setHex(0xfbbf24);
      coreMat.emissive.setHex(0xd97706);
      this.coreRig.coreLight.color.setHex(0xfbbf24);
    } else {
      coreMat.color.setHex(0x2dd4bf);
      coreMat.emissive.setHex(0x14b8a6);
      this.coreRig.coreLight.color.setHex(0x5eead4);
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
        this.hoverFillMat.opacity = 0.44;
      } else {
        const hasInteractive =
          sim.getStructureAt(tx, tz) !== null ||
          this.depositMeshes.has(`${tx},${tz}`) ||
          isCoreTile(tx, tz);
        const col = hasInteractive ? COLOR_HARVEST : COLOR_NEUTRAL;
        this.hoverFillMat.color.copy(col);
        this.hoverRingMat.color.copy(col);
        this.hoverFillMat.opacity = hasInteractive ? 0.35 : 0.18;
      }
    } else {
      this.hoverGroup.visible = false;
    }

    // 4. Sync selected tile ring
    if (snap.selectedTile) {
      const { tx, tz } = snap.selectedTile;
      const elev = getTileElevation(tx, tz);
      this.selectGroup.position.set(tileToWorldX(tx), elev + 0.045, tileToWorldZ(tz));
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

    // Keep Sky Dome infinitely centered around camera
    this.skyDome.mesh.position.copy(this.camera.position);
  }

  private buildTileGrid(): void {
    // 3 continuous sculpted terrace plinths for crisp Monument-Valley-style stepped vertical walls
    const midSideTex = this.textures.terraceSideMap.clone();
    midSideTex.needsUpdate = true;
    midSideTex.repeat.set(12, 1);

    const innerSideTex = this.textures.terraceSideMap.clone();
    innerSideTex.needsUpdate = true;
    innerSideTex.repeat.set(6, 1);

    const stoneSideMat = new THREE.MeshStandardMaterial({
      color: 0xaeb6bc,
      roughness: 0.84,
      metalness: 0.05,
    });
    const midSideMat = new THREE.MeshStandardMaterial({
      map: midSideTex,
      roughness: 0.86,
      metalness: 0.03,
    });
    const innerSideMat = new THREE.MeshStandardMaterial({
      map: innerSideTex,
      roughness: 0.84,
      metalness: 0.03,
    });

    const outerBase = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.448, 16.0), stoneSideMat);
    outerBase.position.y = -0.226;
    outerBase.receiveShadow = true;
    this.scene.add(outerBase);

    const midBase = new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.248, 12.0), midSideMat);
    midBase.position.y = 0.124;
    midBase.receiveShadow = true;
    this.scene.add(midBase);

    const innerBase = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.248, 6.0), innerSideMat);
    innerBase.position.y = 0.374;
    innerBase.receiveShadow = true;
    this.scene.add(innerBase);

    // Instanced painterly textured top tiles (7 InstancedMesh draw calls total for all 256 tiles!)
    const outerTopMats = this.textures.stoneRimMaps.map(
      (map) =>
        new THREE.MeshStandardMaterial({
          map,
          bumpMap: this.textures.stoneBumpMap,
          bumpScale: 0.042,
          roughnessMap: this.textures.stoneRoughnessMap,
          roughness: 0.88,
          metalness: 0.04,
        }),
    );

    const midTopMats = this.textures.grassMidMaps.map(
      (map) =>
        new THREE.MeshStandardMaterial({
          map,
          bumpMap: this.textures.grassBumpMap,
          bumpScale: 0.03,
          roughnessMap: this.textures.grassRoughnessMap,
          roughness: 0.86,
          metalness: 0.02,
        }),
    );

    const innerTopMats = this.textures.grassInnerMaps.map(
      (map) =>
        new THREE.MeshStandardMaterial({
          map,
          bumpMap: this.textures.grassBumpMap,
          bumpScale: 0.028,
          roughnessMap: this.textures.grassRoughnessMap,
          roughness: 0.82,
          metalness: 0.02,
        }),
    );

    const coreTopMat = new THREE.MeshStandardMaterial({
      map: this.textures.corePlazaMap,
      roughness: 0.44,
      metalness: 0.12,
    });

    interface Bucket {
      mat: THREE.MeshStandardMaterial;
      transforms: { x: number; y: number; z: number; rotY: number }[];
    }
    const buckets: Bucket[] = [
      { mat: outerTopMats[0], transforms: [] },
      { mat: outerTopMats[1], transforms: [] },
      { mat: midTopMats[0], transforms: [] },
      { mat: midTopMats[1], transforms: [] },
      { mat: innerTopMats[0], transforms: [] },
      { mat: innerTopMats[1], transforms: [] },
      { mat: coreTopMat, transforms: [] },
    ];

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
        const vIdx = (tx * 7 + tz * 13) & 1;
        const rotSteps = isCoreTile(tx, tz) ? 0 : ((tx * 3 + tz * 5) & 3);
        const rotY = rotSteps * (Math.PI / 2);

        let bucketIdx = 6;
        if (isCoreTile(tx, tz)) {
          bucketIdx = 6;
        } else if (elev === 0.0) {
          bucketIdx = vIdx;
        } else if (elev === 0.25) {
          bucketIdx = 2 + vIdx;
        } else {
          bucketIdx = 4 + vIdx;
        }
        buckets[bucketIdx].transforms.push({ x: wx, y: elev + 0.002, z: wz, rotY });

        // Dedicated top-surface raycast quad at exact (wx, elev, wz) — kept off scene graph for zero render overhead
        const pickPlane = new THREE.Mesh(pickGeo, pickMat);
        pickPlane.rotation.x = -Math.PI / 2;
        pickPlane.position.set(wx, elev, wz);
        pickPlane.userData = { tx, tz };
        pickPlane.updateMatrixWorld(true);
        this.tilePickMeshes.push(pickPlane);
      }
    }

    const tileTopGeo = new THREE.PlaneGeometry(0.996, 0.996);
    tileTopGeo.rotateX(-Math.PI / 2);
    const dummy = new THREE.Object3D();

    for (const bucket of buckets) {
      if (bucket.transforms.length === 0) continue;
      const inst = new THREE.InstancedMesh(tileTopGeo, bucket.mat, bucket.transforms.length);
      inst.receiveShadow = true;
      for (let i = 0; i < bucket.transforms.length; i++) {
        const t = bucket.transforms[i];
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      this.scene.add(inst);
    }
  }

  private buildTileDecorations(): void {
    for (let tz = 0; tz < GRID_SIZE; tz++) {
      for (let tx = 0; tx < GRID_SIZE; tx++) {
        const elev = getTileElevation(tx, tz);
        if (elev <= 0) continue;
        if (isCoreTile(tx, tz)) continue;
        if (getDepositAt(tx, tz) !== null) continue;

        const hash = ((tx * 73856093) ^ (tz * 19349663) ^ 15275) >>> 0;
        const frac = (hash % 1000) / 1000;
        const isMid = elev === 0.25;
        const threshold = isMid ? 0.38 : 0.16;
        if (frac >= threshold) continue;

        const deco = createTileDecoration(hash, isMid);
        deco.position.set(tileToWorldX(tx), elev, tileToWorldZ(tz));
        this.scene.add(deco);
        this.tileDecorations.set(`${tx},${tz}`, deco);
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

  private updateStructureVisual(rig: AnimatedStructureRig, s: StructureInstance): void {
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
    bg.copy(CLEAR_SKY_FALLBACK).lerp(STORM_SKY_FALLBACK, blend);

    this.skyDome.material.uniforms.uStormBlend.value = blend;
    this.skyDome.material.uniforms.uTime.value = this.elapsedTime;

    this.fog.color.copy(CLEAR_FOG).lerp(STORM_FOG, blend);
    this.fog.near = THREE.MathUtils.lerp(34, 18, blend);
    this.fog.far = THREE.MathUtils.lerp(95, 62, blend);

    this.hemiLight.color.copy(CLEAR_HEMI_SKY).lerp(STORM_HEMI_SKY, blend);
    this.hemiLight.groundColor.copy(CLEAR_HEMI_GND).lerp(STORM_HEMI_GND, blend);
    this.hemiLight.intensity = THREE.MathUtils.lerp(1.18, 0.94, blend);

    this.sunLight.color.copy(CLEAR_SUN).lerp(STORM_SUN, blend);
    this.sunLight.intensity = THREE.MathUtils.lerp(2.05, 1.65, blend);

    this.rimLight.color.copy(CLEAR_RIM).lerp(STORM_RIM, blend);
    this.rimLight.intensity = THREE.MathUtils.lerp(0.62, 0.88, blend);

    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.12, 1.04, blend);

    // Cloud banks & distant floating sky spires tint smoothly with atmospheric perspective
    this.cloudData.topMaterial.color.copy(CLEAR_CLOUD_TOP).lerp(STORM_CLOUD_TOP, blend);
    this.cloudData.topMaterial.emissive.copy(CLEAR_CLOUD_EMISSIVE).lerp(STORM_CLOUD_EMISSIVE, blend);
    this.cloudData.lowerSeaMaterial.color.copy(CLEAR_SEA_CLOUD).lerp(STORM_SEA_CLOUD, blend);

    this.undersideRig.distantSpiresMat.color.copy(CLEAR_SPIRE).lerp(STORM_SPIRE, blend);
    this.undersideRig.distantCapsMat.color.copy(CLEAR_SPIRE_CAP).lerp(STORM_SPIRE_CAP, blend);

    // Soft circular dust clouds & wind streaks
    this.dustMat.color.copy(CLEAR_DUST_COL).lerp(STORM_DUST_COL, blend);
    this.dustMat.opacity = THREE.MathUtils.lerp(0.32, 0.62, blend);
    this.dustMat.size = THREE.MathUtils.lerp(0.32, 1.08, blend);

    this.windStreakMat.opacity = Math.max(0, (blend - 0.15) / 0.85) * 0.46;
  }

  private animateEntities(dt: number, isStorm: boolean, powerDeficit: boolean): void {
    const t = this.elapsedTime;

    // 1. Central Eco-Core crystal bob & spin, dual counter-rotating astrolabe rings & floating motes
    const bobY = 1.88 + Math.sin(t * 2.1) * 0.11;
    this.coreRig.crystal.rotation.y += dt * 0.85;
    this.coreRig.crystal.position.y = bobY;
    this.coreRig.crystalOuter.rotation.y -= dt * 0.45;
    this.coreRig.crystalOuter.position.y = bobY;

    this.coreRig.ring.rotation.z += dt * 0.62;
    this.coreRig.ringInner.rotation.z -= dt * 0.88;
    this.coreRig.ringInner.rotation.y += dt * 0.35;
    this.coreRig.coreLight.intensity = 2.4 + Math.sin(t * 3.1) * 0.38;

    for (const m of this.coreRig.motes) {
      m.angle += dt * m.speed * 0.7;
      const yCycle = ((t * m.speed * 0.45 + m.baseY) % 1.65) + 0.85;
      m.mesh.position.set(Math.cos(m.angle) * m.radius, yCycle, Math.sin(m.angle) * m.radius);
      m.mesh.rotation.y += dt * 1.4;
    }

    // Eco-Dome custom shader pulse + delicate meridian rotation
    this.coreRig.domeShaderMat.uniforms.uTime.value = t;
    this.coreRig.domeWire.rotation.y += dt * 0.05;

    // 2. Underside Aether crystal vein pulse, animated waterfalls & floating mini-islets
    this.undersideRig.crystalMat.emissiveIntensity = 0.75 + Math.sin(t * 2.2) * 0.25;

    for (const wf of this.undersideRig.waterfalls) {
      if (wf.material.map) {
        wf.material.map.offset.y += dt * 1.15;
      }
      if (wf.veilMaterial.map) {
        wf.veilMaterial.map.offset.y += dt * 1.55;
      }
      for (const puff of wf.mistPuffs) {
        const cycle = (t * puff.speed + puff.phase) % 1;
        puff.sprite.position.set(
          puff.basePos.x + Math.sin(t * 1.3 + puff.phase) * 0.16,
          puff.basePos.y + cycle * 1.45,
          puff.basePos.z + cycle * 0.32,
        );
        const s = 0.9 + cycle * 0.95;
        puff.sprite.scale.set(s, s, 1);
        const sm = puff.sprite.material as THREE.SpriteMaterial;
        sm.opacity = Math.sin(cycle * Math.PI) * 0.48;
      }
    }

    for (const islet of this.undersideRig.miniIslets) {
      islet.group.position.y = islet.baseY + Math.sin(t * 0.9 + islet.phase) * 0.26;
    }

    // 3. Clouds drift (both mid-perimeter & deep cloud sea)
    const cloudSpeedMult = isStorm ? 4.2 : 1.0;
    for (const c of this.cloudData.clouds) {
      c.baseAngle += dt * c.speed * cloudSpeedMult;
      c.mesh.position.set(
        Math.cos(c.baseAngle) * c.radius,
        c.y + Math.sin(t * 0.75 + c.radius) * c.bobAmp,
        Math.sin(c.baseAngle) * c.radius,
      );
      c.mesh.rotation.y = -c.baseAngle;
    }

    // 4. Structures animation
    const turbineSpeed = isStorm ? 8.2 : 2.8;
    const effMult = powerDeficit ? 0.35 : 1.0;
    for (const rig of this.structureRigs.values()) {
      if (rig.rotor) {
        rig.rotor.rotation.z -= dt * turbineSpeed;
      }
      if (rig.orbiter) {
        rig.orbiter.rotation.y += dt * 1.7 * effMult;
        rig.orbiter.rotation.x += dt * 0.55 * effMult;
      }
      if (rig.rippleRing) {
        const cyc = (t * 0.7 * effMult) % 1;
        const s = 0.55 + cyc * 1.35;
        rig.rippleRing.scale.setScalar(s);
        const rMat = rig.rippleRing.material as THREE.MeshBasicMaterial;
        rMat.opacity = (1 - cyc) * 0.75;
      }
      if (rig.mistGroup) {
        rig.mistGroup.rotation.y += dt * 0.9 * effMult;
        rig.mistGroup.position.y = Math.sin(t * 2.4) * 0.05;
      }
      if (rig.beamMesh) {
        const bMat = rig.beamMesh.material as THREE.MeshBasicMaterial;
        bMat.opacity = (0.14 + Math.sin(t * 3.0) * 0.07) * (powerDeficit ? 0.4 : 1.0);
      }
      if (rig.shieldRing) {
        const mat = rig.shieldRing.material as THREE.MeshBasicMaterial;
        mat.opacity = isStorm ? 0.54 + Math.sin(t * 4.5) * 0.14 : 0.34;
      }
      if (rig.hpBarGroup.visible) {
        rig.hpBarGroup.quaternion.copy(this.camera.quaternion);
      }
    }

    // 5. Soft dust-cloud / pollen particle field
    const posAttr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const windVel = THREE.MathUtils.lerp(0.65, 16.0, this.visualStormBlend);
    for (let i = 0; i < this.dustCount; i++) {
      const ix = i * 3;
      let x = this.dustPositions[ix] + windVel * this.dustSpeeds[i] * dt;
      let y = this.dustPositions[ix + 1] + Math.sin(t * 1.8 + i) * 0.28 * dt;
      let z = this.dustPositions[ix + 2] + windVel * 0.22 * this.dustSpeeds[i] * dt;
      if (x > 16) {
        x = -16;
        y = Math.random() * 9.5 - 1.2;
        z = (Math.random() - 0.5) * 32;
      }
      if (z > 16) z = -16;
      this.dustPositions[ix] = x;
      this.dustPositions[ix + 1] = y;
      this.dustPositions[ix + 2] = z;
    }
    posAttr.needsUpdate = true;

    // 6. Sleek wind-streak ribbons sweeping across the island during Dust Storm
    if (this.visualStormBlend > 0.12) {
      for (const s of this.windStreaks) {
        s.mesh.visible = true;
        s.mesh.position.x += s.speed * dt;
        s.mesh.position.y = s.baseY + Math.sin(t * 3.0 + s.phase) * 0.22;
        if (s.mesh.position.x > 15) {
          s.mesh.position.x = -15;
          s.mesh.position.z = (Math.random() - 0.5) * 22;
        }
      }
    } else {
      for (const s of this.windStreaks) {
        s.mesh.visible = false;
      }
    }
  }
}
