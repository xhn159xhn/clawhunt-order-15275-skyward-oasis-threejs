import * as THREE from 'three';
import {
  CENTER_OFFSET,
  DEPOSITS,
  GRID_HEIGHT,
  GRID_WIDTH,
  getTileElevation,
  isCoreTile,
} from '../core/oasisSim';
import type { CameraTelemetry } from '../core/types';

export class ThreeIslandScene {
  private readonly host: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly coreCrystal: THREE.Mesh;
  private readonly haloRing: THREE.Mesh;

  private readonly cameraState: CameraTelemetry = {
    yaw: Math.PI * 0.25,
    zoom: 22,
    targetX: 0,
    targetZ: 0,
  };

  constructor(host: HTMLElement) {
    this.host = host;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(host.clientWidth || 1280, host.clientHeight || 720);
    this.renderer.shadowMap.enabled = true;
    host.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7dd3fc);
    this.scene.fog = new THREE.FogExp2(0x93c5fd, 0.014);

    const aspect = (host.clientWidth || 1280) / (host.clientHeight || 720);
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 200);
    this.updateCameraTransform();

    this.setupLighting();
    this.buildFloatingIslandBase();
    const { crystal, ring } = this.buildCentralEcoCore();
    this.coreCrystal = crystal;
    this.haloRing = ring;
    this.buildResourceDeposits();

    window.addEventListener('resize', this.handleResize);
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x78350f, 0.85);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7ed, 1.35);
    sun.position.set(16, 26, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    this.scene.add(sun);
  }

  private buildFloatingIslandBase(): void {
    const islandGroup = new THREE.Group();

    const outerMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.85 });
    const midMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.8 });
    const innerMat = new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.72 });
    const coreMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.55 });

    const tileGeo = new THREE.BoxGeometry(0.96, 0.45, 0.96);

    for (let tx = 0; tx < GRID_WIDTH; tx += 1) {
      for (let tz = 0; tz < GRID_HEIGHT; tz += 1) {
        const y = getTileElevation(tx, tz);
        let mat = midMat;
        if (isCoreTile(tx, tz)) {
          mat = coreMat;
        } else if (y === 0) {
          mat = outerMat;
        } else if (y >= 0.5) {
          mat = innerMat;
        }

        const tileMesh = new THREE.Mesh(tileGeo, mat);
        tileMesh.position.set(tx - CENTER_OFFSET, y - 0.225, tz - CENTER_OFFSET);
        tileMesh.receiveShadow = true;
        tileMesh.userData = { tx, tz };
        islandGroup.add(tileMesh);
      }
    }

    // Tapered floating island underside bedrock
    const undersideGeo = new THREE.ConeGeometry(10.8, 6.2, 8);
    const undersideMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      roughness: 0.95,
      flatShading: true,
    });
    const underside = new THREE.Mesh(undersideGeo, undersideMat);
    underside.rotation.x = Math.PI;
    underside.rotation.y = Math.PI / 8;
    underside.position.set(0, -3.55, 0);
    islandGroup.add(underside);

    this.scene.add(islandGroup);
  }

  private buildCentralEcoCore(): { crystal: THREE.Mesh; ring: THREE.Mesh } {
    const baseGeo = new THREE.CylinderGeometry(1.15, 1.35, 0.65, 8);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.35,
      roughness: 0.45,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.set(0, 0.82, 0);
    base.castShadow = true;
    this.scene.add(base);

    const crystalGeo = new THREE.OctahedronGeometry(0.72, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.1,
    });
    const crystal = new THREE.Mesh(crystalGeo, crystalMat);
    crystal.position.set(0, 2.05, 0);
    crystal.castShadow = true;
    this.scene.add(crystal);

    const ringGeo = new THREE.TorusGeometry(1.25, 0.06, 12, 36);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xca8a04,
      emissiveIntensity: 0.45,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 1.6, 0);
    this.scene.add(ring);

    return { crystal, ring };
  }

  private buildResourceDeposits(): void {
    const stoneGeo = new THREE.DodecahedronGeometry(0.36, 0);
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.9,
      flatShading: true,
    });

    const springGeo = new THREE.CylinderGeometry(0.38, 0.42, 0.14, 16);
    const springMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.4,
      roughness: 0.15,
    });

    for (const deposit of DEPOSITS) {
      const y = getTileElevation(deposit.tx, deposit.tz);
      const wx = deposit.tx - CENTER_OFFSET;
      const wz = deposit.tz - CENTER_OFFSET;

      if (deposit.type === 'stone_outcrop') {
        const rock = new THREE.Mesh(stoneGeo, stoneMat);
        rock.position.set(wx, y + 0.28, wz);
        rock.castShadow = true;
        this.scene.add(rock);
      } else {
        const pool = new THREE.Mesh(springGeo, springMat);
        pool.position.set(wx, y + 0.07, wz);
        this.scene.add(pool);
      }
    }
  }

  private updateCameraTransform(): void {
    const { yaw, zoom, targetX, targetZ } = this.cameraState;
    const pitch = 0.72;
    const horiz = Math.cos(pitch) * zoom;
    const vert = Math.sin(pitch) * zoom;
    this.camera.position.set(
      targetX + Math.sin(yaw) * horiz,
      vert,
      targetZ + Math.cos(yaw) * horiz,
    );
    this.camera.lookAt(targetX, 0.4, targetZ);
  }

  private readonly handleResize = (): void => {
    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public getCameraState(): CameraTelemetry {
    return { ...this.cameraState };
  }

  public renderFrame(elapsedSec: number): void {
    // TODO(REQ-02): Connect WASD pan, Q/E yaw orbit, Wheel zoom, and Raycaster hover highlights.
    // TODO(REQ-06): Animate sky color, directional light, and dust storm particles from weather state.
    this.coreCrystal.rotation.y = elapsedSec * 0.8;
    this.coreCrystal.position.y = 2.05 + Math.sin(elapsedSec * 2.0) * 0.12;
    this.haloRing.rotation.z = elapsedSec * 0.6;
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
  }
}
