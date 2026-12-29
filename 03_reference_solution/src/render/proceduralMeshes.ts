import * as THREE from 'three';
import type { DepositType, StructureType } from '../core/types.js';
import { STRUCTURE_DEFS } from '../data/gameData.js';

export interface AnimatedStructureRig {
  group: THREE.Group;
  rotor?: THREE.Object3D;
  orbiter?: THREE.Object3D;
  pulseMesh?: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
  shieldRing?: THREE.Mesh;
  baseMaterials: THREE.MeshStandardMaterial[];
}

export interface CoreSanctuaryRig {
  group: THREE.Group;
  crystal: THREE.Mesh;
  ring: THREE.Mesh;
  domeMesh: THREE.Mesh;
  domeWire: THREE.Mesh;
  shieldAura: THREE.Mesh;
}

/**
 * Builds the faceted floating island rocky underside and drifting decorative mini-islets.
 */
export function createIslandUnderside(): THREE.Group {
  const group = new THREE.Group();

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x6b7075,
    roughness: 0.9,
    metalness: 0.06,
    flatShading: true,
  });

  const deepRockMat = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    roughness: 0.92,
    metalness: 0.08,
    flatShading: true,
  });

  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.2,
    flatShading: true,
  });

  // Main upper skirt beneath the 16x16 grid
  const upperSkirt = new THREE.Mesh(
    new THREE.BoxGeometry(16.1, 1.35, 16.1),
    rockMat,
  );
  upperSkirt.position.y = -0.92;
  upperSkirt.receiveShadow = true;
  group.add(upperSkirt);

  // Tapered mid rock hull
  const midCone = new THREE.Mesh(
    new THREE.CylinderGeometry(10.6, 5.4, 3.8, 8, 1),
    rockMat,
  );
  midCone.rotation.y = Math.PI / 8;
  midCone.position.y = -3.4;
  group.add(midCone);

  // Lower tapered pinnacle rock cone
  const lowerCone = new THREE.Mesh(
    new THREE.ConeGeometry(5.5, 5.2, 7),
    deepRockMat,
  );
  lowerCone.rotation.x = Math.PI;
  lowerCone.rotation.y = 0.35;
  lowerCone.position.y = -7.8;
  group.add(lowerCone);

  // Hanging sky-crystal spire at the bottom tip
  const spire = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.45, 0),
    crystalMat,
  );
  spire.scale.set(0.75, 1.9, 0.75);
  spire.position.y = -10.8;
  group.add(spire);

  // Secondary rocky buttresses around the underside rim
  const buttressCoords: [number, number, number][] = [
    [-6.2, -2.5, -5.8],
    [6.4, -2.7, -5.5],
    [-5.8, -2.6, 6.2],
    [6.1, -2.4, 5.9],
    [0.2, -3.1, -7.2],
    [-7.1, -2.8, 0.4],
    [7.0, -2.9, -0.3],
    [-0.4, -3.0, 7.1],
  ];
  for (let i = 0; i < buttressCoords.length; i++) {
    const [bx, by, bz] = buttressCoords[i];
    const b = new THREE.Mesh(
      new THREE.ConeGeometry(2.1 + (i % 3) * 0.45, 4.1 + (i % 2) * 1.1, 6),
      i % 2 === 0 ? rockMat : deepRockMat,
    );
    b.rotation.x = Math.PI;
    b.position.set(bx, by, bz);
    group.add(b);
  }

  // Drifting mini floating sky-islets around the perimeter
  const miniCoords: [number, number, number, number][] = [
    [-12.8, -1.6, -9.5, 1.35],
    [13.4, -2.2, -8.2, 1.15],
    [-13.5, -2.4, 8.8, 1.2],
    [12.6, -1.3, 10.4, 1.45],
  ];
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    roughness: 0.75,
    flatShading: true,
  });

  for (const [mx, my, mz, s] of miniCoords) {
    const islet = new THREE.Group();
    const rock = new THREE.Mesh(new THREE.ConeGeometry(1.5 * s, 2.8 * s, 6), deepRockMat);
    rock.rotation.x = Math.PI;
    rock.position.y = -1.4 * s;
    islet.add(rock);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55 * s, 1.45 * s, 0.45 * s, 6),
      grassMat,
    );
    cap.position.y = 0.2 * s;
    islet.add(cap);

    islet.position.set(mx, my, mz);
    group.add(islet);
  }

  return group;
}

/**
 * Builds the central 2x2 Eco-Core Sanctuary + dynamically scaling Eco-Dome hemisphere.
 */
export function createCoreSanctuary(): CoreSanctuaryRig {
  const group = new THREE.Group();
  group.position.set(0, 0.5, 0);

  const marbleMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.4,
    metalness: 0.15,
    flatShading: true,
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.35,
    metalness: 0.55,
    flatShading: true,
  });

  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x2dd4bf,
    emissive: 0x14b8a6,
    emissiveIntensity: 0.85,
    roughness: 0.18,
    metalness: 0.25,
    flatShading: true,
  });

  // Base 2x2 stepped sanctuary plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.36, 1.94), marbleMat);
  base.position.y = 0.18;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const upperPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.76, 0.92, 0.32, 8),
    goldMat,
  );
  upperPlinth.position.y = 0.52;
  upperPlinth.castShadow = true;
  group.add(upperPlinth);

  // 4 Sanctuary corner pylons
  const offsets: [number, number][] = [
    [-0.78, -0.78],
    [0.78, -0.78],
    [-0.78, 0.78],
    [0.78, 0.78],
  ];
  for (const [ox, oz] of offsets) {
    const pylon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.16, 1.1, 6),
      marbleMat,
    );
    pylon.position.set(ox, 0.72, oz);
    pylon.castShadow = true;
    group.add(pylon);

    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), crystalMat);
    cap.position.set(ox, 1.38, oz);
    group.add(cap);
  }

  // Floating central energy crystal
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.54, 0),
    crystalMat,
  );
  crystal.scale.set(0.85, 1.45, 0.85);
  crystal.position.y = 1.65;
  crystal.castShadow = true;
  group.add(crystal);

  // Orbiting gold resonance ring
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.78, 0.055, 8, 24),
    goldMat,
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.55;
  group.add(ring);

  // Core shield aura (visible when coreShielded === true)
  const shieldAura = new THREE.Mesh(
    new THREE.RingGeometry(1.18, 1.44, 32),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    }),
  );
  shieldAura.rotation.x = -Math.PI / 2;
  shieldAura.position.y = 0.06;
  shieldAura.visible = false;
  group.add(shieldAura);

  // Translucent Eco-Dome hemisphere scaling smoothly with domeProgress
  const domeGeo = new THREE.SphereGeometry(
    7.6,
    28,
    18,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.5,
  );
  const domeMat = new THREE.MeshPhysicalMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.04,
    roughness: 0.12,
    metalness: 0.05,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const domeMesh = new THREE.Mesh(domeGeo, domeMat);
  domeMesh.position.y = -0.15;
  domeMesh.scale.setScalar(0.18);
  domeMesh.visible = false;
  group.add(domeMesh);

  const domeWire = new THREE.Mesh(
    new THREE.SphereGeometry(7.62, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshBasicMaterial({
      color: 0x6ee7b7,
      wireframe: true,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    }),
  );
  domeWire.position.y = -0.15;
  domeWire.scale.setScalar(0.18);
  domeWire.visible = false;
  group.add(domeWire);

  return { group, crystal, ring, domeMesh, domeWire, shieldAura };
}

/**
 * Builds distinct low-poly resource node meshes for stone_outcrop & dew_spring.
 */
export function createDepositMesh(type: DepositType): THREE.Group {
  const group = new THREE.Group();

  if (type === 'stone_outcrop') {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.82,
      metalness: 0.12,
      flatShading: true,
    });
    const veinMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xd97706,
      emissiveIntensity: 0.32,
      roughness: 0.45,
      flatShading: true,
    });

    const mainRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), stoneMat);
    mainRock.scale.set(1.05, 0.85, 0.95);
    mainRock.position.set(0, 0.24, 0);
    mainRock.castShadow = true;
    group.add(mainRock);

    const sideRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.21, 0), stoneMat);
    sideRock.position.set(0.22, 0.14, 0.16);
    sideRock.castShadow = true;
    group.add(sideRock);

    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), veinMat);
    shard.scale.set(0.8, 1.4, 0.8);
    shard.position.set(-0.18, 0.26, -0.1);
    shard.rotation.z = 0.25;
    group.add(shard);
  } else {
    // dew_spring
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.65,
      flatShading: true,
    });
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.15,
      metalness: 0.1,
    });

    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.42, 0.1, 8),
      rimMat,
    );
    basin.position.y = 0.05;
    group.add(basin);

    const pool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.31, 0.31, 0.11, 8),
      waterMat,
    );
    pool.position.y = 0.065;
    group.add(pool);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.42, 6), waterMat);
    spire.position.set(0, 0.3, 0);
    group.add(spire);
  }

  return group;
}

/**
 * Builds distinct low-poly 3D structure meshes with attached HP bar & animation handles.
 */
export function createStructureRig(type: StructureType): AnimatedStructureRig {
  const group = new THREE.Group();
  const baseMaterials: THREE.MeshStandardMaterial[] = [];
  let rotor: THREE.Object3D | undefined;
  let orbiter: THREE.Object3D | undefined;
  let pulseMesh: THREE.Mesh | undefined;
  let shieldRing: THREE.Mesh | undefined;

  if (type === 'dew_tower') {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      roughness: 0.4,
      metalness: 0.2,
      flatShading: true,
    });
    const tankMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.84,
      roughness: 0.15,
      metalness: 0.1,
    });
    baseMaterials.push(bodyMat, tankMat);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.42, 0.22, 6),
      bodyMat,
    );
    pedestal.position.y = 0.11;
    pedestal.castShadow = true;
    group.add(pedestal);

    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.3, 0.65, 10),
      tankMat,
    );
    tank.position.y = 0.54;
    tank.castShadow = true;
    group.add(tank);
    pulseMesh = tank;

    const domeCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.29, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
      bodyMat,
    );
    domeCap.position.y = 0.86;
    group.add(domeCap);

    // Condensation fins
    for (let i = 0; i < 3; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.22), bodyMat);
      const ang = (i * Math.PI * 2) / 3;
      fin.position.set(Math.cos(ang) * 0.33, 0.65, Math.sin(ang) * 0.33);
      fin.rotation.y = -ang;
      group.add(fin);
    }
  } else if (type === 'wind_turbine') {
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.35,
      metalness: 0.25,
      flatShading: true,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0369a1,
      emissiveIntensity: 0.3,
      roughness: 0.35,
      flatShading: true,
    });
    baseMaterials.push(towerMat, accentMat);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.34, 0.24, 8),
      accentMat,
    );
    base.position.y = 0.12;
    base.castShadow = true;
    group.add(base);

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.14, 1.38, 8),
      towerMat,
    );
    mast.position.y = 0.88;
    mast.castShadow = true;
    group.add(mast);

    const nacelle = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.36), accentMat);
    nacelle.position.set(0, 1.56, 0);
    nacelle.castShadow = true;
    group.add(nacelle);

    const rotorGroup = new THREE.Group();
    rotorGroup.position.set(0, 1.56, 0.21);

    const hub = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 6), towerMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.z = 0.06;
    rotorGroup.add(hub);

    for (let i = 0; i < 3; i++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = (i * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.64, 0.025), towerMat);
      blade.position.y = 0.34;
      blade.castShadow = true;
      bladeWrap.add(blade);
      rotorGroup.add(bladeWrap);
    }

    group.add(rotorGroup);
    rotor = rotorGroup;
  } else if (type === 'windbreak_wall') {
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.55,
      metalness: 0.25,
      flatShading: true,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.7,
      roughness: 0.2,
    });
    baseMaterials.push(wallMat, trimMat);

    const bunker = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.72, 0.38), wallMat);
    bunker.position.y = 0.36;
    bunker.castShadow = true;
    bunker.receiveShadow = true;
    group.add(bunker);

    const baffle = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 0.14), wallMat);
    baffle.position.set(0, 0.82, 0.06);
    baffle.rotation.x = -0.35;
    baffle.castShadow = true;
    group.add(baffle);

    const emitter = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.09, 0.12), trimMat);
    emitter.position.set(0, 0.96, 0.02);
    group.add(emitter);

    // Subtle ground shield radius indicator (exact 3.0 tile radius)
    const radius = STRUCTURE_DEFS.windbreak_wall.shieldRadius;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.08, radius, 48),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    group.add(ring);
    shieldRing = ring;
  } else {
    // eco_purifier
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xecfdf5,
      roughness: 0.35,
      metalness: 0.2,
      flatShading: true,
    });
    const emeraldMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.8,
      roughness: 0.2,
      flatShading: true,
    });
    baseMaterials.push(bodyMat, emeraldMat);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.42, 0.3, 6),
      bodyMat,
    );
    base.position.y = 0.15;
    base.castShadow = true;
    group.add(base);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.15, 6), emeraldMat);
    spire.position.y = 0.86;
    spire.castShadow = true;
    group.add(spire);
    pulseMesh = spire;

    const orbGroup = new THREE.Group();
    orbGroup.position.y = 0.95;
    const ring1 = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.035, 6, 20),
      emeraldMat,
    );
    ring1.rotation.x = Math.PI / 3;
    orbGroup.add(ring1);
    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.035, 6, 20),
      bodyMat,
    );
    ring2.rotation.x = -Math.PI / 3;
    orbGroup.add(ring2);
    group.add(orbGroup);
    orbiter = orbGroup;
  }

  // Floating mini HP bar (shown when structure is damaged)
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.y = type === 'wind_turbine' ? 2.15 : 1.55;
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
    hpBarFill,
    hpBarGroup,
    shieldRing,
    baseMaterials,
  };
}

/**
 * Builds stylized low-poly drifting sky clouds around and below the floating island.
 */
export function createCloudCluster(): {
  group: THREE.Group;
  material: THREE.MeshStandardMaterial;
  clouds: { mesh: THREE.Group; baseAngle: number; radius: number; y: number; speed: number }[];
} {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.9,
    metalness: 0.0,
    flatShading: true,
    transparent: true,
    opacity: 0.88,
  });

  const configs: [number, number, number, number, number][] = [
    [0.2, 16.5, -2.6, 1.3, 0.03],
    [1.3, 18.2, 2.2, 1.15, 0.024],
    [2.4, 15.8, -4.1, 1.4, 0.028],
    [3.5, 19.0, 1.5, 1.25, 0.022],
    [4.6, 17.0, -3.2, 1.35, 0.026],
    [5.5, 16.2, 2.8, 1.05, 0.032],
    [0.8, 21.5, -5.5, 1.6, 0.018],
    [3.9, 22.0, -5.2, 1.55, 0.02],
  ];

  const clouds: {
    mesh: THREE.Group;
    baseAngle: number;
    radius: number;
    y: number;
    speed: number;
  }[] = [];

  for (const [angle, radius, y, scale, speed] of configs) {
    const c = new THREE.Group();
    const p1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 * scale, 0), material);
    const p2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05 * scale, 0), material);
    p2.position.set(1.25 * scale, -0.2 * scale, 0.25 * scale);
    const p3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95 * scale, 0), material);
    p3.position.set(-1.15 * scale, -0.25 * scale, -0.2 * scale);
    c.scale.set(1.2, 0.58, 0.95);
    c.add(p1, p2, p3);
    c.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    group.add(c);
    clouds.push({ mesh: c, baseAngle: angle, radius, y, speed });
  }

  return { group, material, clouds };
}
