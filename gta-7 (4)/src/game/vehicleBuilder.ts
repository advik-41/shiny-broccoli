import * as THREE from 'three';
import { CAR_CATALOG, CarSpec, PanelKey, PanelState, TuningState } from './catalog';
import { ProceduralPBR } from './pbrTextures';
import { DetachPartKey } from './softBody';

export interface SuspensionAssembly {
  wheelIdx: number;
  upperArm: THREE.Mesh;
  lowerArm: THREE.Mesh;
  strut: THREE.Group;
  spring: THREE.Mesh;
  mountX: number;
  hubX: number;
  baseY: number;
}

export interface VehicleEngineMods {
  turbos: THREE.Object3D[];
  intercooler: THREE.Object3D;
  intakeUpgrade: THREE.Object3D;
  boostPipes: THREE.Object3D;
  nosBottle: THREE.Object3D;
}

export interface VehicleTuningVisuals {
  caiIntake: THREE.Object3D;
  superchargerBlower: THREE.Object3D;
  stockExhaust: THREE.Object3D;
  sportExhaust: THREE.Object3D;
  titaniumExhaust: THREE.Object3D;
  hoodExitExhaust: THREE.Object3D;
  streetLipAero: THREE.Object3D;
  gtCarbonAero: THREE.Object3D;
  timeAttackAero: THREE.Object3D;
  stockSpoiler?: THREE.Object3D;
  rollCage: THREE.Object3D;
  armorKit: THREE.Object3D;
  fmicUpgrade: THREE.Object3D;
  twinNosUpgrade: THREE.Object3D;
  summerTireRings: THREE.Object3D[];
  slickTireRings: THREE.Object3D[];
  offroadTireLugs: THREE.Object3D[];
  rotorMeshes: THREE.Mesh[];
  caliperMeshes: THREE.Mesh[];
  caliperMat: THREE.MeshStandardMaterial;
  rotorMat: THREE.MeshStandardMaterial;
  coilSpringMat?: THREE.MeshStandardMaterial;
  hoodSkinMeshes: THREE.Mesh[];
  hoodDefaultMat: THREE.Material;
  carbonMat: THREE.Material;
}

export interface VehicleRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  paintMat: THREE.MeshPhysicalMaterial;
  twoToneMat?: THREE.MeshPhysicalMaterial;
  rimMat: THREE.MeshPhysicalMaterial;
  brakeLightMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  headlightSpots: THREE.SpotLight[];
  headlightBeams: THREE.Mesh[];
  frontWheelPivots: THREE.Group[];
  wheelGroups: THREE.Group[];
  wheelSpinners: THREE.Group[];
  steeringWheelGroup: THREE.Group;
  rpmNeedle?: THREE.Object3D;
  speedNeedle?: THREE.Object3D;
  gaugeMaxSpeed?: number;
  shiftLeds?: THREE.Mesh[];
  evScreen?: {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    texture: THREE.CanvasTexture;
    lastUpdate: number;
  };
  popupHeadlightPivots?: THREE.Group[];
  suspensionAssemblies?: SuspensionAssembly[];
  engineMods?: VehicleEngineMods;
  tuningVisuals?: VehicleTuningVisuals;
  driverGroup: THREE.Group;
  cockpitEyeLocal: { x: number; y: number; z: number };
  detachableParts: Partial<Record<DetachPartKey, THREE.Object3D>>;
  policeLightRed?: THREE.Mesh;
  policeLightBlue?: THREE.Mesh;
  turretGroup?: THREE.Group;
  barrelPivot?: THREE.Group;
  muzzleLocal?: { x: number; y: number; z: number };
  panelPivots: Partial<
    Record<PanelKey, { group: THREE.Group; axis: 'x' | 'y' | 'z'; openAngle: number; current: number }>
  >;
  spec: CarSpec;
}

export interface EmergencyRig {
  kind: 'ambulance' | 'fire' | 'military_patrol';
  spec: CarSpec;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  frontWheelPivots: THREE.Group[];
  wheelSpinners: THREE.Group[];
  lightA: THREE.Mesh;
  lightB: THREE.Mesh;
  turretGroup?: THREE.Group;
  barrelPivot?: THREE.Group;
  muzzleLocal?: { x: number; y: number; z: number };
  halfW: number;
  halfL: number;
  height: number;
  wheelR: number;
}

export interface HumanoidRig {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
}

export type WalkerRig = HumanoidRig;

interface BodysideArch {
  z: number;
  y: number;
  r: number;
}

interface BodysideOptions {
  zStart: number;
  zEnd: number;
  stepsZ: number;
  sideSign: number;
  halfW: number;
  yBot: number;
  yBeltRear: number;
  yBeltFront: number;
  arches: BodysideArch[];
  tumblehome: number;
  barrel: number;
  flareOut: number;
  taperFront: number;
  taperRear: number;
  zBodyRear: number;
  zBodyFront: number;
}

interface SculptedPanelOptions {
  crownX?: number;
  crownZ?: number;
  taperFront?: number;
  taperRear?: number;
  dropFront?: number;
  dropRear?: number;
  segX?: number;
  segZ?: number;
}

interface DetailDims {
  yBot: number;
  yBeltF: number;
  yBeltR: number;
  roofH: number;
  roofMidZ: number;
  roofLen: number;
  roofRearZ: number;
  roofWidth: number;
  doorFrontZ: number;
  doorRearZ: number;
  frontAxleZ: number;
  rearAxleZ: number;
  wheelR: number;
  frontBumperH: number;
  isPickup: boolean;
  isSuv: boolean;
  isHyper: boolean;
}

const AutomotiveSurfaceBuilder = {
  createWheelWellLinerGeo(r: number, depth: number): THREE.BufferGeometry {
    // theta in [0, PI] places the arc on +X; rotateZ(PI/2) maps +X -> +Y (true upper arch over tire, never across front spokes!)
    const geo = new THREE.CylinderGeometry(r, r, depth, 22, 1, true, 0, Math.PI);
    geo.rotateZ(Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  },

  createLoftedBodysideGeo(opts: BodysideOptions): THREE.BufferGeometry {
    const {
      zStart,
      zEnd,
      stepsZ,
      sideSign,
      halfW,
      yBot,
      yBeltRear,
      yBeltFront,
      arches,
      tumblehome,
      barrel,
      flareOut,
      taperFront,
      taperRear,
      zBodyRear,
      zBodyFront,
    } = opts;

    const stepsY = 10;
    const positions: number[] = [];
    const indices: number[] = [];
    const spanZ = Math.max(0.1, zBodyFront - zBodyRear);

    for (let iz = 0; iz <= stepsZ; iz++) {
      const tz = iz / stepsZ;
      const z = zStart + (zEnd - zStart) * tz;
      const bodyFrac = Math.max(0, Math.min(1, (z - zBodyRear) / spanZ));
      const yBelt = yBeltRear + (yBeltFront - yBeltRear) * bodyFrac;

      let yMin = yBot;
      let archProx = 0;
      for (let a = 0; a < arches.length; a++) {
        const ar = arches[a];
        const dz = Math.abs(z - ar.z);
        if (dz < ar.r) {
          const archTop = ar.y + Math.sqrt(Math.max(0, ar.r * ar.r - dz * dz));
          yMin = Math.max(yMin, archTop);
        }
        const outerR = ar.r * 1.42;
        if (dz < outerR) {
          archProx = Math.max(archProx, Math.cos((dz / outerR) * Math.PI * 0.5));
        }
      }
      yMin = Math.min(yMin, yBelt - 0.05);

      const frontEnv = bodyFrac > 0.72 ? Math.pow((bodyFrac - 0.72) / 0.28, 1.6) * taperFront : 0;
      const rearEnv = bodyFrac < 0.25 ? Math.pow((0.25 - bodyFrac) / 0.25, 1.5) * taperRear : 0;

      for (let iy = 0; iy <= stepsY; iy++) {
        const ty = iy / stepsY;
        const y = yMin + (yBelt - yMin) * ty;
        const xBarrel = Math.sin(ty * Math.PI) * barrel;
        const xTumble = -ty * ty * tumblehome;
        const xFlare = archProx * flareOut * (1 - ty * 0.45);
        const xBase = halfW + xBarrel + xTumble + xFlare - frontEnv - rearEnv;
        positions.push(sideSign * xBase, y, z);
      }
    }

    const rowStride = stepsY + 1;
    for (let iz = 0; iz < stepsZ; iz++) {
      for (let iy = 0; iy < stepsY; iy++) {
        const a = iz * rowStride + iy;
        const b = a + 1;
        const c = (iz + 1) * rowStride + iy;
        const d = c + 1;
        if (sideSign > 0) {
          indices.push(a, b, c, b, d, c);
        } else {
          indices.push(a, c, b, b, c, d);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  },

  createWrapBumperGeometry(
    w: number,
    h: number,
    d: number,
    wrap: number,
    slant: number,
    segX = 16,
    segY = 5,
    taperX = 0
  ): THREE.BufferGeometry {
    const geo = new THREE.BoxGeometry(w, h, d, segX, segY, 2);
    const pos = geo.attributes.position;
    const hw = Math.max(0.05, w * 0.5);
    const hh = Math.max(0.05, h * 0.5);
    const hd = Math.max(0.02, d * 0.5);
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      const y = pos.getY(i);
      let z = pos.getZ(i);
      const nx = x / hw;
      const ny = y / hh;
      const nz = Math.max(0, z / hd);
      if (taperX > 0) {
        const shrink = nz * taperX;
        x *= Math.max(0.62, 1 - shrink);
      }
      z -= nx * nx * wrap;
      z -= Math.max(0, ny) * slant;
      pos.setX(i, x);
      pos.setZ(i, z);
    }
    geo.computeVertexNormals();
    return geo;
  },

  createFlushQuadGlass(
    pBL: [number, number, number],
    pBR: [number, number, number],
    pTR: [number, number, number],
    pTL: [number, number, number]
  ): THREE.BufferGeometry {
    const positions = new Float32Array([
      ...pBL,
      ...pBR,
      ...pTR,
      ...pBL,
      ...pTR,
      ...pTL,
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    return geo;
  },

  createPillarStrut(
    pTop: THREE.Vector3,
    pBot: THREE.Vector3,
    thickness: number,
    mat: THREE.Material,
    depthScale = 1.45
  ): THREE.Mesh {
    const dir = new THREE.Vector3().subVectors(pTop, pBot);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(pTop, pBot).multiplyScalar(0.5);
    const geo = new THREE.BoxGeometry(thickness, len, thickness * depthScale);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(mid);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.userData.isBodywork = true;
    return mesh;
  },

  createSculptedPanelGeo(
    w: number,
    h: number,
    d: number,
    opts: SculptedPanelOptions = {}
  ): THREE.BufferGeometry {
    const segX = opts.segX ?? 10;
    const segZ = opts.segZ ?? 8;
    const geo = new THREE.BoxGeometry(w, h, d, segX, 1, segZ);
    const pos = geo.attributes.position;
    const hw = Math.max(0.05, w * 0.5);
    const hd = Math.max(0.05, d * 0.5);
    const crownX = opts.crownX ?? 0;
    const crownZ = opts.crownZ ?? 0;
    const taperFront = opts.taperFront ?? 0;
    const taperRear = opts.taperRear ?? 0;
    const dropFront = opts.dropFront ?? 0;
    const dropRear = opts.dropRear ?? 0;

    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      const z = pos.getZ(i);
      const nx = x / hw;
      const nz = z / hd;

      const xScale =
        1 -
        (nz > 0 ? nz * nz * taperFront : nz * nz * taperRear);
      x *= Math.max(0.35, xScale);

      if (y > 0) {
        y += (1 - nx * nx) * crownX + (1 - nz * nz) * crownZ;
      }
      if (nz > 0) {
        y -= nz * nz * dropFront;
      } else {
        y -= nz * nz * dropRear;
      }
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    return geo;
  },

  createRoundedBoxGeo(w: number, h: number, d: number, radius = 0.04): THREE.BufferGeometry {
    const r = Math.min(radius, w * 0.25, h * 0.25, d * 0.25);
    const geo = new THREE.BoxGeometry(w, h, d, 4, 4, 4);
    if (r <= 0.002) return geo;
    const pos = geo.attributes.position;
    const hw = w * 0.5 - r;
    const hh = h * 0.5 - r;
    const hd = d * 0.5 - r;
    const tmp = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const cx = Math.max(-hw, Math.min(hw, vx));
      const cy = Math.max(-hh, Math.min(hh, vy));
      const cz = Math.max(-hd, Math.min(hd, vz));
      tmp.set(vx - cx, vy - cy, vz - cz);
      if (tmp.lengthSq() > 1e-6) {
        tmp.normalize().multiplyScalar(r);
        pos.setXYZ(i, cx + tmp.x, cy + tmp.y, cz + tmp.z);
      }
    }
    geo.computeVertexNormals();
    return geo;
  },

  createWeldedUnibodyGeometry(
    halfW: number,
    halfL: number,
    yBot: number,
    yBeltRear: number,
    yBeltFront: number,
    arches: BodysideArch[],
    tumblehome: number,
    barrel: number,
    flareOut: number,
    taperFront: number,
    taperRear: number,
    isHyper: boolean,
    isPickup: boolean,
    doorRearZ = -0.6,
    doorFrontZ = 0.6,
    trunkHingeZ = doorRearZ - 0.36
  ): THREE.BufferGeometry {
    // Closed multi-station welded monocoque tub:
    // - Across cabin [doorRearZ..doorFrontZ], both side walls and floor drop to low rocker sill height so open doors look straight inside with zero wall behind them.
    // - Across engine bay [doorFrontZ+0.08..zEnd-0.12] and non-pickup rear bay [zStart+0.12..trunkHingeZ-0.03], outer fenders rise to beltline while inner tray drops low so hood/trunk reveal deep open bays.
    const zStart = -halfL + 0.04;
    const zEnd = halfL - 0.04;
    const spanZ = Math.max(0.1, zEnd - zStart);
    const zBayRear = Math.max(zStart + 0.08, doorRearZ + 0.01);
    const zBayFront = Math.min(zEnd - 0.08, doorFrontZ - 0.01);
    const zEngRear = Math.min(zEnd - 0.22, doorFrontZ + 0.08);
    const zEngFront = Math.max(zEngRear + 0.16, zEnd - 0.12);
    const zTrunkRear = zStart + 0.12;
    const zTrunkFront = Math.max(zTrunkRear + 0.14, trunkHingeZ - 0.03);

    const zStationsRaw: number[] = [];
    const baseSteps = 26;
    for (let i = 0; i <= baseSteps; i++) {
      zStationsRaw.push(zStart + spanZ * (i / baseSteps));
    }
    zStationsRaw.push(
      zBayRear - 0.025,
      zBayRear + 0.01,
      zBayFront - 0.01,
      zBayFront + 0.025,
      zEngRear - 0.02,
      zEngRear + 0.015,
      zEngFront - 0.015,
      zEngFront + 0.02
    );
    if (!isPickup) {
      zStationsRaw.push(zTrunkRear - 0.02, zTrunkRear + 0.015, zTrunkFront - 0.015, zTrunkFront + 0.02);
    }
    zStationsRaw.sort((a, b) => a - b);
    const zStations: number[] = [];
    for (let i = 0; i < zStationsRaw.length; i++) {
      if (i === 0 || zStationsRaw[i] - zStations[zStations.length - 1] > 0.008) {
        zStations.push(zStationsRaw[i]);
      }
    }

    const ringPts = 16;
    const positions: number[] = [];
    const indices: number[] = [];

    const sampleSideX = (z: number, ty: number, frac: number, archProx: number): number => {
      const frontEnv = frac > 0.72 ? Math.pow((frac - 0.72) / 0.28, 1.55) * taperFront : 0;
      const rearEnv = frac < 0.25 ? Math.pow((0.25 - frac) / 0.25, 1.5) * taperRear : 0;
      const xBarrel = Math.sin(ty * Math.PI) * barrel;
      const xTumble = -ty * ty * tumblehome;
      const xFlare = archProx * flareOut * (1 - ty * 0.45);
      let doorRecess = 0;
      if (z > doorRearZ - 0.02 && z < doorFrontZ + 0.02) {
        const edgeDist = Math.min(z - (doorRearZ - 0.02), doorFrontZ + 0.02 - z);
        doorRecess = 0.072 * Math.min(1, Math.max(0, edgeDist / 0.06));
      }
      return Math.max(0.28, halfW - 0.045 - doorRecess + xBarrel + xTumble + xFlare - frontEnv - rearEnv);
    };

    for (let iz = 0; iz < zStations.length; iz++) {
      const z = zStations[iz];
      const tz = (z - zStart) / spanZ;
      const yBelt = yBeltRear + (yBeltFront - yBeltRear) * tz;

      let yArchMin = yBot + 0.04;
      let archProx = 0;
      for (let a = 0; a < arches.length; a++) {
        const ar = arches[a];
        const dz = Math.abs(z - ar.z);
        if (dz < ar.r * 0.96) {
          const archTop = ar.y + Math.sqrt(Math.max(0, ar.r * ar.r - dz * dz)) + 0.008;
          yArchMin = Math.max(yArchMin, archTop);
        }
        const outerR = ar.r * 1.4;
        if (dz < outerR) {
          archProx = Math.max(archProx, Math.cos((dz / outerR) * Math.PI * 0.5));
        }
      }
      yArchMin = Math.min(yArchMin, yBelt - 0.08);

      const x0 = sampleSideX(z, 0.0, tz, archProx);
      const x1 = sampleSideX(z, 0.28, tz, archProx);
      const x2 = sampleSideX(z, 0.58, tz, archProx);
      const x3 = sampleSideX(z, 0.92, tz, archProx);
      const xShoulder = Math.max(0.25, x3 - (isHyper ? 0.22 : 0.16));
      const xBridgeIn = Math.max(0.22, xShoulder - 0.055);
      const inCabinBay = z >= zBayRear && z <= zBayFront;
      const inEngineBay = z >= zEngRear && z <= zEngFront;
      const inRearBay = !isPickup && z >= zTrunkRear && z <= zTrunkFront;

      let ySide0 = yArchMin;
      let yMid1 = yArchMin + (yBelt - yArchMin) * 0.30;
      let yMid2 = yArchMin + (yBelt - yArchMin) * 0.65;
      let yShoulder = yBelt - (isPickup ? 0.03 : 0.045);
      let yBridge = yShoulder + 0.015;
      let xSide1 = x1;
      let xSide2 = x2;
      let xSide3 = x3;
      let xTopShoulder = xShoulder;
      let xInner = xBridgeIn;

      if (inCabinBay) {
        // Drop cabin aperture to low rocker sill so open doors see straight into seats/dash with zero wall behind them
        const sillCap = yBot + 0.135;
        ySide0 = Math.min(yArchMin, yBot + 0.055);
        yMid1 = Math.min(yMid1, yBot + 0.085);
        yMid2 = Math.min(yMid2, yBot + 0.115);
        yShoulder = Math.min(yShoulder, sillCap);
        yBridge = yBot + 0.12;
        xSide1 = x0 * 0.98;
        xSide2 = x0 * 0.94;
        xSide3 = x0 * 0.90;
        xTopShoulder = Math.max(0.26, xSide3 - 0.05);
        xInner = Math.max(0.22, xTopShoulder - 0.04);
      } else if (inEngineBay) {
        // Deep open front engine / frunk bay inside side fender aprons
        yBridge = yBot + 0.15;
        xInner = Math.max(0.28, xShoulder - 0.03);
      } else if (inRearBay) {
        // Deep open rear trunk / mid-engine bay inside rear quarter panels
        yBridge = yBot + 0.19;
        xInner = Math.max(0.28, xShoulder - 0.03);
      }

      const ring: Array<[number, number]> = [
        [0, yBot + 0.03],
        [x0 * 0.84, yBot + 0.03],
        [x0, ySide0],
        [xSide1, yMid1],
        [xSide2, yMid2],
        [xSide3, yShoulder],
        [xTopShoulder, inCabinBay ? yShoulder : yShoulder + 0.015],
        [xInner, yBridge],
        [-xInner, yBridge],
        [-xTopShoulder, inCabinBay ? yShoulder : yShoulder + 0.015],
        [-xSide3, yShoulder],
        [-xSide2, yMid2],
        [-xSide1, yMid1],
        [-x0, ySide0],
        [-x0 * 0.84, yBot + 0.03],
        [0, yBot + 0.03],
      ];

      for (let p = 0; p < ringPts; p++) {
        positions.push(ring[p][0], ring[p][1], z);
      }
    }

    for (let iz = 0; iz < zStations.length - 1; iz++) {
      for (let p = 0; p < ringPts - 1; p++) {
        const a = iz * ringPts + p;
        const b = a + 1;
        const c = (iz + 1) * ringPts + p;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  },
};

function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  isBodywork = true,
  castShadow = false
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  if (isBodywork) m.userData.isBodywork = true;
  parent.add(m);
  return m;
}

function addRounded(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  isBodywork = true,
  radius = 0.03
): THREE.Mesh {
  return addPart(parent, AutomotiveSurfaceBuilder.createRoundedBoxGeo(w, h, d, radius), mat, x, y, z, isBodywork);
}

function addSculpted(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  opts: SculptedPanelOptions,
  isBodywork = true
): THREE.Mesh {
  return addPart(parent, AutomotiveSurfaceBuilder.createSculptedPanelGeo(w, h, d, opts), mat, x, y, z, isBodywork);
}

interface WheelAssemblyResult {
  pivot: THREE.Group;
  spinner: THREE.Group;
  rotorMesh: THREE.Mesh;
  caliperMeshes: THREE.Mesh[];
  summerRing: THREE.Mesh;
  slickRing: THREE.Mesh;
  offroadLugs: THREE.Group;
}

function createWheelAssembly(
  wheelR: number,
  wheelW: number,
  rimMat: THREE.Material,
  tireMat: THREE.Material,
  rotorMat: THREE.Material,
  caliperMat: THREE.Material,
  isLeft: boolean,
  spokeCount: number
): WheelAssemblyResult {
  const pivot = new THREE.Group();
  const spinner = new THREE.Group();
  pivot.add(spinner);

  const sideSign = isLeft ? 1 : -1;

  // Hollow open-ended tire tread band + annular front/rear sidewalls (never covers wheel spokes!)
  const tireGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelW * 0.84, 28, 1, true);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  spinner.add(tire);

  const rimR = wheelR * 0.69;
  const sidewallMat = tireMat;
  [-1, 1].forEach((swSide) => {
    const swGeo = new THREE.RingGeometry(rimR * 0.96, wheelR, 28);
    swGeo.rotateY(swSide > 0 ? Math.PI / 2 : -Math.PI / 2);
    const swMesh = new THREE.Mesh(swGeo, sidewallMat);
    swMesh.position.x = swSide * (wheelW * 0.42);
    spinner.add(swMesh);
  });

  const sidewallGeo = new THREE.TorusGeometry(wheelR * 0.89, wheelW * 0.085, 8, 28);
  sidewallGeo.rotateY(Math.PI / 2);
  const sidewall = new THREE.Mesh(sidewallGeo, tireMat);
  sidewall.position.x = sideSign * (wheelW * 0.37);
  spinner.add(sidewall);

  // Tire compound visual accents (summer red band, semi-slick yellow motorsport ring, off-road knobby lugs)
  const summerRingGeo = new THREE.TorusGeometry(wheelR * 0.83, 0.008, 6, 26);
  summerRingGeo.rotateY(Math.PI / 2);
  const summerRing = new THREE.Mesh(
    summerRingGeo,
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 })
  );
  summerRing.position.x = sideSign * (wheelW * 0.428);
  summerRing.visible = false;
  spinner.add(summerRing);

  const slickRingGeo = new THREE.TorusGeometry(wheelR * 0.84, 0.015, 6, 26);
  slickRingGeo.rotateY(Math.PI / 2);
  const slickRing = new THREE.Mesh(
    slickRingGeo,
    new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4 })
  );
  slickRing.position.x = sideSign * (wheelW * 0.43);
  slickRing.visible = false;
  spinner.add(slickRing);

  const offroadLugs = new THREE.Group();
  const lugTreadMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.92 });
  for (let i = 0; i < 14; i++) {
    const la = (i / 14) * Math.PI * 2;
    const block = new THREE.Mesh(new THREE.BoxGeometry(wheelW * 0.86, 0.022, 0.048), lugTreadMat);
    block.position.set(0, Math.cos(la) * (wheelR + 0.004), Math.sin(la) * (wheelR + 0.004));
    block.rotation.x = -la;
    offroadLugs.add(block);
  }
  offroadLugs.visible = false;
  spinner.add(offroadLugs);

  // Dark inner barrel backing set deep behind rotor so colored spokes & calipers pop sharply
  const shadowDrumMat = new THREE.MeshStandardMaterial({ color: '#090b10', roughness: 0.78, metalness: 0.22 });
  const innerDrumGeo = new THREE.CylinderGeometry(rimR * 0.92, rimR * 0.92, wheelW * 0.56, 22);
  innerDrumGeo.rotateZ(Math.PI / 2);
  const innerDrum = new THREE.Mesh(innerDrumGeo, shadowDrumMat);
  innerDrum.position.x = -sideSign * (wheelW * 0.10);
  spinner.add(innerDrum);

  // Outer stepped alloy rim barrel (open ends, DoubleSide so inner rim barrel shines)
  const barrelGeo = new THREE.CylinderGeometry(rimR, rimR, wheelW * 0.86, 26, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, rimMat);
  spinner.add(barrel);

  // Deep-dish stepped outer rim lip
  const lipGeo = new THREE.TorusGeometry(rimR * 0.985, wheelR * 0.044, 10, 28);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, rimMat);
  lip.position.x = sideSign * (wheelW * 0.44);
  spinner.add(lip);

  const innerLipGeo = new THREE.TorusGeometry(rimR * 0.90, wheelR * 0.024, 8, 26);
  innerLipGeo.rotateY(Math.PI / 2);
  const innerLip = new THREE.Mesh(innerLipGeo, rimMat);
  innerLip.position.x = sideSign * (wheelW * 0.415);
  spinner.add(innerLip);

  // Sculpted concave center hub + center cap + 5 metallic lug nuts
  const hubGeo = new THREE.CylinderGeometry(rimR * 0.25, rimR * 0.29, wheelW * 0.24, 16);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, rimMat);
  hub.position.x = sideSign * (wheelW * 0.36);
  spinner.add(hub);

  const capGeo = new THREE.CylinderGeometry(rimR * 0.14, rimR * 0.14, 0.03, 14);
  capGeo.rotateZ(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, rimMat);
  cap.position.x = sideSign * (wheelW * 0.465);
  spinner.add(cap);

  const lugMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.92, roughness: 0.16 });
  for (let l = 0; l < 5; l++) {
    const la = (l / 5) * Math.PI * 2;
    const lug = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.032, rimR * 0.032, 0.032, 6), lugMat);
    lug.rotation.z = Math.PI / 2;
    lug.position.set(
      sideSign * (wheelW * 0.465),
      Math.cos(la) * rimR * 0.18,
      Math.sin(la) * rimR * 0.18
    );
    spinner.add(lug);
  }

  // Split-Y forged concave multi-spokes (clearly proud & unoccluded)
  const effectiveSpokes = Math.max(5, spokeCount);
  for (let s = 0; s < effectiveSpokes; s++) {
    const baseA = (s / effectiveSpokes) * Math.PI * 2;
    [-0.15, 0.15].forEach((offsetA) => {
      const a = baseA + offsetA * 0.45;
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(wheelW * 0.095, rimR * 0.78, rimR * 0.112),
        rimMat
      );
      spoke.position.set(
        sideSign * (wheelW * 0.415),
        Math.cos(a) * rimR * 0.54,
        Math.sin(a) * rimR * 0.54
      );
      spoke.rotation.x = baseA + offsetA;
      spoke.rotation.z = sideSign * Math.cos(a) * -0.09;
      spoke.rotation.y = sideSign * Math.sin(a) * 0.09;
      spinner.add(spoke);
    });
  }

  // Cross-drilled performance brake rotor visible through spokes
  const rotorGeo = new THREE.CylinderGeometry(rimR * 0.84, rimR * 0.84, 0.034, 24);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotorMesh = new THREE.Mesh(rotorGeo, rotorMat);
  rotorMesh.position.x = sideSign * (wheelW * 0.22);
  spinner.add(rotorMesh);

  // Sculpted 2-piece performance caliper (fixed on steering pivot)
  const calMain = new THREE.Mesh(new THREE.BoxGeometry(0.11, rimR * 0.48, rimR * 0.26), caliperMat);
  calMain.position.set(sideSign * (wheelW * 0.26), rimR * 0.24, -rimR * 0.56);
  const calTop = new THREE.Mesh(new THREE.BoxGeometry(0.09, rimR * 0.24, rimR * 0.18), caliperMat);
  calTop.position.set(sideSign * (wheelW * 0.26), rimR * 0.44, -rimR * 0.42);
  calTop.rotation.x = 0.45;
  pivot.add(calMain, calTop);

  return {
    pivot,
    spinner,
    rotorMesh,
    caliperMeshes: [calMain, calTop],
    summerRing,
    slickRing,
    offroadLugs,
  };
}

function buildTankVehicleRig(
  spec: CarSpec,
  paintHex: string,
  rimHex: string,
  pbr: ProceduralPBR,
  isPlayer: boolean,
  isSoftwareGl: boolean
): VehicleRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintHex || '#3f4a3c',
    metalness: 0.34,
    roughness: 0.58,
    clearcoat: isSoftwareGl ? 0 : 0.14,
    envMapIntensity: 0.35,
  });
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: rimHex || '#1e293b',
    metalness: 0.52,
    roughness: 0.36,
    clearcoat: 0.35,
  });
  const armorDarkMat = new THREE.MeshStandardMaterial({
    color: '#1f241e',
    roughness: 0.72,
    metalness: 0.38,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.72,
    roughness: 0.36,
  });
  const opticGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#0ea5e9',
    emissive: '#0284c7',
    emissiveIntensity: 0.45,
    metalness: 0.4,
    roughness: 0.12,
  });
  const treadMat = new THREE.MeshStandardMaterial({
    color: '#121518',
    map: pbr.getTireTread(),
    roughness: 0.88,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    metalness: 0.6,
    roughness: 0.45,
  });
  const caliperMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#fef9c3',
    emissive: '#fef9c3',
    emissiveIntensity: 2.0,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    emissive: '#ef4444',
    emissiveIntensity: 1.1,
  });

  // Heavy lower chassis & composite sloped armor hull (subdivided & soft-body deformable!)
  const hullGeo = new THREE.BoxGeometry(spec.halfW * 1.48, 0.76, spec.halfL * 1.88, 6, 3, 8);
  const hullMesh = addPart(bodyGroup, hullGeo, paintMat, 0, 0.82, -0.05, true, !isSoftwareGl);
  hullMesh.name = 'tank_hull';

  // Sloped upper & lower composite glacis armor
  const glacisGeo = AutomotiveSurfaceBuilder.createSculptedPanelGeo(spec.halfW * 1.44, 0.42, 1.42, {
    dropFront: 0.25,
    taperFront: 0.10,
    segX: 6,
    segZ: 5,
  });
  addPart(bodyGroup, glacisGeo, paintMat, 0, 1.13, spec.halfL * 0.64, true, !isSoftwareGl);

  const lowerGlacis = addPart(
    bodyGroup,
    new THREE.BoxGeometry(spec.halfW * 1.40, 0.34, 0.48, 4, 2, 2),
    armorDarkMat,
    0,
    0.58,
    spec.halfL * 0.90,
    true,
    false
  );
  lowerGlacis.rotation.x = 0.55;

  // Rear engine deck cooling louver grilles & exhaust shrouds
  addPart(bodyGroup, new THREE.BoxGeometry(spec.halfW * 1.24, 0.08, 1.18, 4, 1, 4), armorDarkMat, 0, 1.22, -spec.halfL * 0.56, true, false);
  for (let lv = 0; lv < 5; lv++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(spec.halfW * 1.08, 0.028, 0.08), steelMat);
    slat.position.set(0, 1.265, -spec.halfL * 0.32 - lv * 0.20);
    slat.userData.isBodywork = true;
    bodyGroup.add(slat);
  }
  [-0.58, 0.58].forEach((tx) => {
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 14), steelMat);
    shackle.position.set(tx, 0.72, spec.halfL * 0.98);
    bodyGroup.add(shackle);
  });

  // Side armored track sponsons, ERA reactive armor blocks & armored skirts
  [-1, 1].forEach((side) => {
    const sponson = addPart(
      bodyGroup,
      new THREE.BoxGeometry(0.48, 0.46, spec.halfL * 1.92, 2, 2, 8),
      paintMat,
      side * (spec.halfW - 0.24),
      0.98,
      -0.02,
      true,
      !isSoftwareGl
    );
    sponson.castShadow = !isSoftwareGl;

    const skirt = addPart(
      bodyGroup,
      new THREE.BoxGeometry(0.10, 0.56, spec.halfL * 1.84, 2, 2, 8),
      armorDarkMat,
      side * (spec.halfW - 0.04),
      0.66,
      -0.02,
      true,
      false
    );
    skirt.name = side > 0 ? 'skirt_l' : 'skirt_r';

    // Individual heavy ERA reactive armor tiles along forward side skirts
    for (let eb = 0; eb < 6; eb++) {
      const tile = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.44), paintMat);
      tile.position.set(side * (spec.halfW + 0.025), 0.74, 1.95 - eb * 0.54);
      tile.userData.isBodywork = true;
      bodyGroup.add(tile);
    }

    // Front & rear armored track mudguards
    const mudF = addPart(bodyGroup, new THREE.BoxGeometry(0.52, 0.14, 0.48, 2, 1, 2), armorDarkMat, side * (spec.halfW - 0.24), 1.06, spec.halfL * 0.92, true, false);
    mudF.rotation.x = 0.28;
    const mudR = addPart(bodyGroup, new THREE.BoxGeometry(0.52, 0.14, 0.44, 2, 1, 2), armorDarkMat, side * (spec.halfW - 0.24), 1.04, -spec.halfL * 0.92, true, false);
    mudR.rotation.x = -0.22;

    // Continuous wrapped track belt + front drive sprockets & rear idler wheels
    const trackUpper = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, spec.halfL * 1.76), treadMat);
    trackUpper.position.set(side * (spec.halfW - 0.25), 0.78, -0.02);
    const trackLower = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, spec.halfL * 1.48), treadMat);
    trackLower.position.set(side * (spec.halfW - 0.25), 0.07, -0.02);
    const trackFrontAngled = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.76), treadMat);
    trackFrontAngled.position.set(side * (spec.halfW - 0.25), 0.42, 2.34);
    trackFrontAngled.rotation.x = -0.82;
    const trackRearAngled = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.76), treadMat);
    trackRearAngled.position.set(side * (spec.halfW - 0.25), 0.42, -2.36);
    trackRearAngled.rotation.x = 0.82;
    [2.56, -2.56].forEach((sz) => {
      const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.42, 16), steelMat);
      sprocket.rotation.z = Math.PI / 2;
      sprocket.position.set(side * (spec.halfW - 0.25), 0.68, sz);
      bodyGroup.add(sprocket);
    });
    bodyGroup.add(trackUpper, trackLower, trackFrontAngled, trackRearAngled);

    // Armored LED headlamps inside protective brush guards & rear blackout brake pods
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), headlightMat);
    hl.position.set(side * (spec.halfW * 0.62), 1.06, spec.halfL * 0.94);
    const hlGuard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.12), steelMat);
    hlGuard.position.set(side * (spec.halfW * 0.62), 1.06, spec.halfL * 0.92);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), brakeLightMat);
    tl.position.set(side * (spec.halfW * 0.64), 1.04, -spec.halfL * 0.96);
    bodyGroup.add(hlGuard, hl, tl);
  });

  // Heavy composite wedge-cheek turret + rotating ring + elevating 120mm cannon barrel
  const turretGroup = new THREE.Group();
  turretGroup.position.set(0, 1.58, -0.18);

  const turretRing = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.18, 0.16, 20), steelMat);
  turretRing.position.set(0, -0.34, 0.06);
  turretGroup.add(turretRing);

  const turretHull = addPart(
    turretGroup,
    new THREE.BoxGeometry(2.14, 0.68, 2.52, 6, 3, 6),
    paintMat,
    0,
    0,
    0,
    true,
    !isSoftwareGl
  );
  turretHull.name = 'tank_turret';

  // Angled composite front cheek armor wedges & side bustle storage racks
  [-1, 1].forEach((side) => {
    const cheek = addPart(
      turretGroup,
      new THREE.BoxGeometry(0.76, 0.56, 0.92, 3, 2, 3),
      paintMat,
      side * 0.68,
      -0.02,
      1.18,
      true,
      !isSoftwareGl
    );
    cheek.rotation.y = side * -0.34;
    cheek.rotation.x = 0.22;

    // 4-tube smoke grenade launcher cluster
    const launcher = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.28), armorDarkMat);
    launcher.position.set(side * 1.10, 0.08, 0.52);
    launcher.rotation.y = side * 0.42;
    launcher.rotation.x = -0.35;
    turretGroup.add(launcher);
  });

  // Rear turret bustle stowage basket & radio antennas
  const bustle = addPart(turretGroup, new THREE.BoxGeometry(1.86, 0.42, 0.68, 4, 2, 2), armorDarkMat, 0, 0.04, -1.52, true, false);
  bustle.userData.isBodywork = true;
  [-0.86, 0.86].forEach((ax) => {
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 1.25, 6), steelMat);
    antenna.position.set(ax, 0.78, -1.35);
    antenna.rotation.x = -0.14;
    turretGroup.add(antenna);
  });

  // Gunner thermal optics sight box + Commander independent periscope
  const gunnerSight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.36), armorDarkMat);
  gunnerSight.position.set(-0.58, 0.44, 0.68);
  const gunnerLens = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.04), opticGlassMat);
  gunnerLens.position.set(-0.58, 0.44, 0.87);
  turretGroup.add(gunnerSight, gunnerLens);

  // Elevating 120mm cannon barrel pivot
  const barrelPivot = new THREE.Group();
  barrelPivot.position.set(0, 0.06, 1.42);

  const turretMantlet = addPart(
    barrelPivot,
    new THREE.BoxGeometry(0.76, 0.42, 0.64, 3, 2, 2),
    armorDarkMat,
    0,
    -0.02,
    0.04,
    true,
    false
  );
  turretMantlet.name = 'tank_mantlet';

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.112, 3.32, 16), paintMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0, 1.66);
  barrel.userData.isBodywork = true;

  const evacuator = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.148, 0.62, 16), armorDarkMat);
  evacuator.rotation.x = Math.PI / 2;
  evacuator.position.set(0, 0, 1.32);
  evacuator.userData.isBodywork = true;

  const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.11, 0.26, 14), armorDarkMat);
  muzzleBrake.rotation.x = Math.PI / 2;
  muzzleBrake.position.set(0, 0, 3.24);
  barrelPivot.add(barrel, evacuator, muzzleBrake);
  turretGroup.add(barrelPivot);

  // Commander cupola ring, open hatch lid & pintle .50 cal HMG
  const hatch = addPart(
    turretGroup,
    new THREE.CylinderGeometry(0.36, 0.40, 0.16, 14),
    armorDarkMat,
    0.48,
    0.40,
    -0.25,
    true,
    false
  );
  hatch.name = 'tank_hatch';
  const hatchLid = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 14), paintMat);
  hatchLid.position.set(0.48, 0.62, -0.58);
  hatchLid.rotation.x = -1.25;
  const pintleMount = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, 0.10), steelMat);
  pintleMount.position.set(0.56, 0.56, 0.14);
  const pintleGun = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.72, 8), steelMat);
  pintleGun.rotation.x = Math.PI / 2;
  pintleGun.position.set(0.56, 0.67, 0.38);
  turretGroup.add(hatchLid, pintleMount, pintleGun);
  bodyGroup.add(turretGroup);

  // Tank interior steering yoke + commander properly seated INSIDE the cupola hatch (never floating above!)
  const steeringWheelGroup = new THREE.Group();
  steeringWheelGroup.position.set(0, 1.24, 1.32);
  const yokeBar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.04), armorDarkMat);
  steeringWheelGroup.add(yokeBar);
  bodyGroup.add(steeringWheelGroup);

  const driverGroup = buildHumanoidRig({
    jacketColor: '#3f4a3c',
    pantsColor: '#1f241e',
    hairColor: '#111827',
    castShadow: false,
  });
  const helmetMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.165, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#272c25', roughness: 0.65 })
  );
  helmetMesh.position.set(0, 1.66, -0.01);
  driverGroup.bodyTilt.add(helmetMesh);
  driverGroup.root.scale.setScalar(0.54);
  driverGroup.root.position.set(0.48, -0.26, -0.25);
  driverGroup.armL.rotation.x = -0.75;
  driverGroup.armR.rotation.x = -0.82;
  turretGroup.add(driverGroup.root);
  if (!isPlayer) driverGroup.root.visible = true;

  const headlightSpots: THREE.SpotLight[] = [];
  const headlightBeams: THREE.Mesh[] = [];
  if (isPlayer) {
    [-0.92, 0.92].forEach((lx) => {
      const spot = new THREE.SpotLight('#fef9c3', 18, 62, Math.PI / 5.5, 0.52, 1.35);
      spot.position.set(lx, 1.06, spec.halfL * 0.94);
      spot.target.position.set(lx * 0.7, 0.2, spec.halfL + 22);
      bodyGroup.add(spot, spot.target);
      headlightSpots.push(spot);

      const coneGeo = new THREE.ConeGeometry(1.9, 13.5, 14, 1, true);
      coneGeo.translate(0, -6.75, 0);
      coneGeo.rotateX(-Math.PI / 2);
      const beam = new THREE.Mesh(
        coneGeo,
        new THREE.MeshBasicMaterial({
          color: '#fef9c3',
          transparent: true,
          opacity: 0.085,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        })
      );
      beam.position.set(lx, 1.06, spec.halfL * 0.96);
      bodyGroup.add(beam);
      headlightBeams.push(beam);
    });
  }

  const frontWheelPivots: THREE.Group[] = [];
  const wheelGroups: THREE.Group[] = [];
  const wheelSpinners: THREE.Group[] = [];
  const trackX = spec.halfW - 0.25;
  const roadZ = [2.15, 1.28, 0.42, -0.44, -1.30, -2.16];
  roadZ.forEach((az, idx) => {
    [true, false].forEach((isLeft) => {
      const { pivot, spinner } = createWheelAssembly(
        spec.dims.wheelR,
        0.38,
        rimMat,
        treadMat,
        rotorMat,
        caliperMat,
        isLeft,
        6
      );
      pivot.position.set(isLeft ? trackX : -trackX, spec.dims.wheelR, az);
      root.add(pivot);
      wheelGroups.push(pivot);
      wheelSpinners.push(spinner);
      if (idx === 0) frontWheelPivots.push(pivot);
    });
  });

  return {
    root,
    bodyGroup,
    paintMat,
    rimMat,
    brakeLightMat,
    headlightMat,
    headlightSpots,
    headlightBeams,
    frontWheelPivots,
    wheelGroups,
    wheelSpinners,
    steeringWheelGroup,
    driverGroup: driverGroup.root,
    cockpitEyeLocal: { x: 0.0, y: 2.18, z: 0.52 },
    turretGroup,
    barrelPivot,
    muzzleLocal: { x: 0, y: 1.64, z: 4.58 },
    detachableParts: {},
    panelPivots: {},
    spec,
  };
}

export function syncEngineMods(
  rig: VehicleRig,
  tuning: { horsepower: number; turbos: number; maxBoost: number }
): void {
  const mods = rig.engineMods;
  if (!mods) return;
  const turboCount = Math.max(0, Math.min(4, Math.round(tuning.turbos)));
  for (let i = 0; i < mods.turbos.length; i++) {
    mods.turbos[i].visible = i < turboCount;
  }
  const hasForcedInduction = turboCount >= 1;
  mods.intercooler.visible = hasForcedInduction;
  mods.boostPipes.visible = hasForcedInduction;
  mods.intakeUpgrade.visible =
    tuning.horsepower >= Math.max(500, rig.spec.defaults.horsepower + 60) || tuning.maxBoost >= 1.8;
  mods.nosBottle.visible = tuning.horsepower >= rig.spec.defaults.horsepower + 40;
}

export function syncTuningParts(rig: VehicleRig, tuning: Partial<TuningState>): void {
  syncEngineMods(rig, {
    horsepower: tuning.horsepower ?? rig.spec.defaults.horsepower,
    turbos: tuning.turbos ?? rig.spec.defaults.turbos,
    maxBoost: tuning.maxBoost ?? rig.spec.defaults.maxBoost,
  });

  const tv = rig.tuningVisuals;
  if (!tv) return;

  const ind = tuning.inductionPart ?? 'stock';
  tv.caiIntake.visible = ind === 'cai_tune';
  tv.superchargerBlower.visible = ind === 'supercharger';
  if (rig.engineMods && ind === 'supercharger') {
    for (let i = 0; i < rig.engineMods.turbos.length; i++) {
      rig.engineMods.turbos[i].visible = false;
    }
    rig.engineMods.boostPipes.visible = false;
  }

  const ex = tuning.exhaustPart ?? 'stock';
  tv.stockExhaust.visible = ex === 'stock';
  tv.sportExhaust.visible = ex === 'sport_catback';
  tv.titaniumExhaust.visible = ex === 'titanium_straight';
  tv.hoodExitExhaust.visible = ex === 'hood_exit';

  const aero = tuning.aeroPart ?? 'stock';
  tv.streetLipAero.visible = aero === 'street_lip';
  tv.gtCarbonAero.visible = aero === 'gt_carbon';
  tv.timeAttackAero.visible = aero === 'time_attack';
  if (tv.stockSpoiler) {
    tv.stockSpoiler.visible = aero === 'stock' || aero === 'street_lip';
  }

  const chassis = tuning.chassisPart ?? 'stock';
  tv.rollCage.visible = chassis === 'roll_cage';
  tv.armorKit.visible = chassis === 'ballistic_armor';
  const targetHoodMat = chassis === 'carbon_strip' ? tv.carbonMat : tv.hoodDefaultMat;
  for (let i = 0; i < tv.hoodSkinMeshes.length; i++) {
    tv.hoodSkinMeshes[i].material = targetHoodMat;
  }

  const cool = tuning.coolingNosPart ?? 'stock';
  tv.fmicUpgrade.visible = cool === 'front_intercooler' || cool === 'radiator_twin_nos';
  tv.twinNosUpgrade.visible = cool === 'radiator_twin_nos';
  if (rig.engineMods) {
    if (cool === 'radiator_twin_nos') {
      rig.engineMods.nosBottle.visible = false;
    }
    if (cool === 'front_intercooler' || cool === 'radiator_twin_nos') {
      rig.engineMods.intercooler.visible = false;
    }
  }

  const tire = tuning.tireCompound ?? 'stock';
  for (let i = 0; i < tv.summerTireRings.length; i++) {
    tv.summerTireRings[i].visible = tire === 'sport_summer';
  }
  for (let i = 0; i < tv.slickTireRings.length; i++) {
    tv.slickTireRings[i].visible = tire === 'semi_slick';
  }
  for (let i = 0; i < tv.offroadTireLugs.length; i++) {
    tv.offroadTireLugs[i].visible = tire === 'all_terrain';
  }

  if (tuning.caliperColor) {
    tv.caliperMat.color.set(tuning.caliperColor);
  }
  const brake = tuning.brakeKit ?? 'stock';
  const rotorScale = brake === 'carbon_ceramic' ? 1.18 : brake === 'slotted_steel' ? 1.1 : 1.0;
  tv.rotorMat.color.set(brake === 'carbon_ceramic' ? '#334155' : brake === 'slotted_steel' ? '#94a3b8' : '#cbd5e1');
  for (let i = 0; i < tv.rotorMeshes.length; i++) {
    tv.rotorMeshes[i].scale.set(1, rotorScale, rotorScale);
  }
  for (let i = 0; i < tv.caliperMeshes.length; i++) {
    tv.caliperMeshes[i].scale.setScalar(brake === 'carbon_ceramic' ? 1.16 : brake === 'slotted_steel' ? 1.08 : 1.0);
  }

  const susp = tuning.suspensionPart ?? 'stock';
  if (tv.coilSpringMat) {
    tv.coilSpringMat.color.set(
      susp === 'track_coilovers'
        ? '#eab308'
        : susp === 'lowering_springs'
          ? '#ef4444'
          : susp === 'rally_lift'
            ? '#0ea5e9'
            : rig.spec.id === 'aston_valkyrie'
              ? '#a3e635'
              : rig.spec.id === 'maybach_gls'
                ? '#ca8a04'
                : rig.spec.id === 'amg_one'
                  ? '#00d2be'
                  : '#dc2626'
    );
  }
  const camberAngle = susp === 'track_coilovers' ? 0.045 : susp === 'lowering_springs' ? 0.02 : 0;
  for (let i = 0; i < rig.wheelGroups.length; i++) {
    const sideSign = i % 2 === 0 ? 1 : -1;
    rig.wheelGroups[i].rotation.z = sideSign * camberAngle;
  }
}

export function buildVehicleModel(
  spec: CarSpec,
  paintHex: string,
  rimHex: string,
  pbr: ProceduralPBR,
  isPlayer: boolean,
  isSoftwareGl: boolean,
  isPolice = false,
  twoToneHex?: string,
  modOpts?: { horsepower: number; turbos: number; maxBoost: number }
): VehicleRig {
  if (spec.id === 'apex_tank') {
    return buildTankVehicleRig(spec, paintHex, rimHex, pbr, isPlayer, isSoftwareGl);
  }

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const detachableParts: Partial<Record<DetachPartKey, THREE.Object3D>> = {};
  const effectivePaint = isPolice ? '#0f172a' : paintHex;
  const isCybertruck = spec.id === 'tesla_cybertruck';
  const isValkyrie = spec.id === 'aston_valkyrie';
  const isAe86 = spec.id === 'toyota_ae86';
  const isMaybach = spec.id === 'maybach_gls';
  const isCls63 = spec.id === 'cls63_amg';

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: effectivePaint,
    map: isCybertruck ? pbr.getBrushedMetal() : undefined,
    metalness: isCybertruck ? 0.88 : isValkyrie ? 0.52 : 0.44,
    roughness: isCybertruck ? 0.25 : 0.24,
    clearcoat: isCybertruck ? 0.22 : 0.78,
    clearcoatRoughness: 0.14,
    envMapIntensity: isCybertruck ? 0.72 : 0.54,
  });

  const resolvedTwoTone = !isPolice ? (twoToneHex || spec.defaults.twoToneColor) : undefined;
  const twoToneMat = resolvedTwoTone
    ? new THREE.MeshPhysicalMaterial({
        color: resolvedTwoTone,
        metalness: isAe86 ? 0.15 : 0.48,
        roughness: isAe86 ? 0.46 : 0.22,
        clearcoat: isAe86 ? 0.32 : 0.78,
        clearcoatRoughness: 0.14,
        envMapIntensity: 0.54,
      })
    : undefined;

  const policeDoorMat = isPolice
    ? new THREE.MeshPhysicalMaterial({
        color: '#f8fafc',
        metalness: 0.22,
        roughness: 0.30,
        clearcoat: 0.55,
      })
    : paintMat;

  const rimMat = new THREE.MeshPhysicalMaterial({
    color: rimHex,
    metalness: 0.32,
    roughness: 0.24,
    clearcoat: 0.75,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.95,
    side: THREE.DoubleSide,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    map: pbr.getCarbonWeave(),
    roughness: 0.48,
    metalness: 0.28,
  });

  const alloyMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    metalness: 0.78,
    roughness: 0.28,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    metalness: 0.92,
    roughness: 0.14,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    metalness: 0.08,
    roughness: 0.06,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    clearcoat: 0.9,
    side: THREE.DoubleSide,
  });

  const interiorMat = new THREE.MeshStandardMaterial({
    color: '#14161a',
    roughness: 0.88,
    side: THREE.DoubleSide,
  });

  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    emissive: '#ef4444',
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    emissive: '#fef9c3',
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });

  const drlMat = new THREE.MeshStandardMaterial({
    color: '#e0f2fe',
    emissive: '#bae6fd',
    emissiveIntensity: 1.8,
  });

  const amberMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    emissive: '#f59e0b',
    emissiveIntensity: 0.9,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: '#18181b',
    map: pbr.getTireTread(),
    roughness: 0.85,
  });

  const rotorMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    map: pbr.getBrakeRotor(),
    metalness: 0.72,
    roughness: 0.35,
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color:
      spec.id === 'amg_one'
        ? '#00d2be'
        : spec.id === 'chiron_ss'
          ? '#f97316'
          : isValkyrie
            ? '#a3e635'
            : isMaybach
              ? '#d4b483'
              : '#ef4444',
    metalness: 0.55,
    roughness: 0.3,
  });

  const petronasMat = new THREE.MeshStandardMaterial({
    color: '#00d2be',
    emissive: '#00a896',
    emissiveIntensity: 0.35,
    metalness: 0.5,
    roughness: 0.25,
  });

  const { yBot, yBeltF, yBeltR, roofH, wheelR, wheelW } = spec.dims;
  const isPickup = spec.id === 'g63_6x6' || isCybertruck;
  const isHyper = spec.category === 'Hypercar' || spec.id === 'supra_mk5';
  const isSuv = spec.category === 'SUV' || spec.category === 'Luxury SUV' || isPickup;
  const isHatch = spec.category === 'Hot Hatch' || isAe86;

  const frontAxleZ = spec.id === 'g63_6x6' ? 1.72 : spec.wheelbase * 0.5;
  const rearAxleZ = spec.id === 'g63_6x6' ? -0.82 : -spec.wheelbase * 0.5;
  const doorFrontZ = spec.id === 'g63_6x6' ? 1.02 : isCybertruck ? 1.06 : isHyper ? spec.halfL * 0.28 : spec.halfL * 0.36;
  const doorRearZ = spec.id === 'g63_6x6' ? -0.35 : isCybertruck ? -0.58 : isHyper ? -spec.halfL * 0.28 : -spec.halfL * 0.34;
  const trackX = spec.id === 'g63_6x6' ? 0.98 : spec.halfW - 0.14;

  // Lifelike windshield rake & cabin greenhouse length across all vehicle classes (fixes 90-deg vertical windshields)
  const roofFrontZ = isCybertruck
    ? 0.24
    : spec.id === 'g63_6x6'
      ? doorFrontZ - 0.16
      : isHyper
        ? doorFrontZ - 0.34
        : isCls63
          ? doorFrontZ - 0.28
          : isSuv
            ? doorFrontZ - 0.25
            : doorFrontZ - 0.26;
  const roofRearZ = isCybertruck
    ? 0.12
    : spec.id === 'g63_6x6'
      ? doorRearZ + 0.04
      : isHyper
        ? -spec.halfL * 0.44
        : spec.id === 'rsq8' || spec.id === 'merc_glc'
          ? -spec.halfL * 0.66
          : isSuv || isHatch
            ? -spec.halfL * 0.72
            : -spec.halfL * 0.48;
  const roofLen = Math.max(0.12, roofFrontZ - roofRearZ);
  const roofMidZ = (roofFrontZ + roofRearZ) * 0.5;
  const roofWidth =
    spec.halfW *
    (spec.id === 'g63_6x6'
      ? 1.70
      : isValkyrie
        ? 1.18
        : isCybertruck
          ? 1.54
          : isHyper
            ? 1.38
            : isSuv
              ? 1.56
              : 1.44);

  // Closed underbody tub, welded seamless monocoque core shell, and bulkheads (zero panel seam gaps)
  addRounded(
    bodyGroup,
    spec.halfW * 1.80,
    0.085,
    spec.halfL * 1.92,
    0,
    yBot + 0.042,
    0,
    carbonMat,
    true,
    0.02
  );

  const arches: BodysideArch[] = spec.id === 'g63_6x6'
    ? [
        { z: 1.72, y: wheelR, r: wheelR + 0.105 },
        { z: -0.82, y: wheelR, r: wheelR + 0.105 },
        { z: -2.05, y: wheelR, r: wheelR + 0.105 },
      ]
    : [
        { z: frontAxleZ, y: wheelR, r: wheelR + (isCybertruck ? 0.132 : 0.098) },
        { z: rearAxleZ, y: wheelR, r: wheelR + (isCybertruck ? 0.132 : 0.098) },
      ];

  const bodysideTumble = isCybertruck ? 0.095 : isPickup ? 0.035 : isValkyrie ? 0.175 : isHyper ? 0.13 : isAe86 ? 0.05 : 0.078;
  const bodysideBarrel = isCybertruck ? 0.0 : isPickup ? 0.02 : isHyper ? 0.085 : isAe86 ? 0.025 : 0.052;
  const bodysideFlare = isCybertruck ? 0.02 : isValkyrie ? 0.095 : isHyper ? 0.072 : isCls63 ? 0.062 : isSuv ? 0.045 : 0.036;
  const bodysideTaperF = isCybertruck ? 0.08 : isPickup ? 0.015 : isValkyrie ? 0.28 : isHyper ? 0.22 : 0.12;
  const bodysideTaperR = isCybertruck ? 0.03 : isPickup ? 0.015 : isValkyrie ? 0.24 : isHyper ? 0.16 : 0.09;

  const trunkHingeZ = isPickup ? -spec.halfL + 0.16 : isSuv || isHatch ? roofRearZ : Math.min(doorRearZ - 0.14, roofRearZ - 0.34);

  // Welded continuous monocoque hull underneath fenders/doors, open at cabin doors, engine bay & trunk bay
  const weldedHullGeo = AutomotiveSurfaceBuilder.createWeldedUnibodyGeometry(
    spec.halfW,
    spec.halfL,
    yBot,
    yBeltR,
    yBeltF,
    arches,
    bodysideTumble,
    bodysideBarrel,
    bodysideFlare * 0.72,
    bodysideTaperF,
    bodysideTaperR,
    isHyper,
    isPickup,
    doorRearZ,
    doorFrontZ,
    trunkHingeZ
  );
  addPart(bodyGroup, weldedHullGeo, paintMat, 0, 0, 0, true, false);
  // Thin radiator core behind front grille, cabin-to-engine firewall bulkhead, and slim rear fascia backing
  addRounded(
    bodyGroup,
    spec.halfW * 1.44,
    Math.max(0.24, yBeltF - yBot - 0.10),
    0.06,
    0,
    (yBot + yBeltF) * 0.5 - 0.02,
    spec.halfL - 0.10,
    interiorMat,
    false,
    0.015
  );
  addRounded(
    bodyGroup,
    spec.halfW * 1.54,
    Math.max(0.24, yBeltF - yBot - 0.09),
    0.06,
    0,
    (yBot + yBeltF) * 0.5 - 0.01,
    doorFrontZ + 0.025,
    interiorMat,
    false,
    0.015
  );
  addRounded(
    bodyGroup,
    spec.halfW * 1.42,
    Math.max(0.22, (yBeltR - yBot) * 0.68),
    0.06,
    0,
    yBot + Math.max(0.14, (yBeltR - yBot) * 0.35),
    -spec.halfL + 0.10,
    interiorMat,
    false,
    0.015
  );

  // Monocoque unibody and lofted bodyside define clean, sealed wheel arches (no oversized cylinder liners poking through hood)

  // Cabin interior tub, detailed sculpted bolster seats, dash, center console, backlit dial cluster & steering wheel
  const cabinLen = Math.max(1.2, doorFrontZ - doorRearZ + 0.24);
  const cabinCenterZ = (doorFrontZ + doorRearZ) * 0.5;
  const seatTrimMat = isMaybach
    ? new THREE.MeshStandardMaterial({ color: '#d6c3a5', roughness: 0.72 })
    : isAe86
      ? new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.85 })
      : interiorMat;
  addRounded(bodyGroup, spec.halfW * 1.66, 0.13, cabinLen, 0, yBot + 0.13, cabinCenterZ, interiorMat, false, 0.02);
  [-0.36, 0.36].forEach((sx) => {
    addRounded(bodyGroup, 0.38, 0.15, 0.44, sx, yBot + 0.24, cabinCenterZ - 0.08, seatTrimMat, false, 0.03);
    [-0.17, 0.17].forEach((bx) => {
      addRounded(bodyGroup, 0.075, 0.19, 0.42, sx + bx, yBot + 0.27, cabinCenterZ - 0.08, carbonMat, false, 0.02);
      addRounded(bodyGroup, 0.075, 0.44, 0.15, sx + bx, yBot + 0.52, cabinCenterZ - 0.21, carbonMat, false, 0.02);
    });
    addRounded(bodyGroup, 0.34, 0.46, 0.13, sx, yBot + 0.52, cabinCenterZ - 0.25, seatTrimMat, false, 0.03);
    addRounded(bodyGroup, 0.20, 0.15, 0.10, sx, yBot + 0.82, cabinCenterZ - 0.25, seatTrimMat, false, 0.025);
  });
  // Sculpted upper/lower dashboard + instrument binnacle cowl (omitted on minimalist Cybertruck EV dash)
  addRounded(bodyGroup, spec.halfW * 1.56, 0.22, 0.42, 0, yBeltF - 0.15, doorFrontZ - 0.14, interiorMat, false, 0.04);
  if (!isCybertruck) {
    addRounded(bodyGroup, 0.38, 0.13, 0.20, 0.36, yBeltF - 0.02, doorFrontZ - 0.20, carbonMat, false, 0.03);
  }
  // Center console + padded armrest + gear selector + infotainment screen
  addRounded(bodyGroup, 0.24, 0.22, cabinLen * 0.74, 0, yBot + 0.28, cabinCenterZ, isMaybach ? seatTrimMat : carbonMat, false, 0.025);
  addRounded(bodyGroup, 0.18, 0.06, 0.26, 0, yBot + 0.40, cabinCenterZ - 0.18, seatTrimMat, false, 0.02);
  const gearKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.016, 0.10, 8), alloyMat);
  gearKnob.position.set(0, yBot + 0.44, cabinCenterZ + 0.06);
  bodyGroup.add(gearKnob);
  let evScreen: VehicleRig['evScreen'];
  if (!isCybertruck) {
    addRounded(bodyGroup, 0.24, 0.13, 0.035, 0, yBeltF - 0.04, doorFrontZ - 0.26, drlMat, false, 0.01);
  }

  // Per-Car Calibrated Instrument Clusters: Cybertruck live EV touchscreen vs bespoke analog/F1 tach & speedo dials
  let rpmNeedle: THREE.Object3D | undefined;
  let speedNeedle: THREE.Object3D | undefined;
  let gaugeMaxSpeed: number | undefined;
  const shiftLeds: THREE.Mesh[] = [];
  if (isPlayer) {
    if (isCybertruck) {
      const evData = pbr.createDigitalEvDisplay();
      const ctScreenPos = new THREE.Vector3(0, yBeltF + 0.035, doorFrontZ - 0.365);
      const screenMount = new THREE.Group();
      screenMount.position.copy(ctScreenPos);
      screenMount.rotation.x = -0.14;
      bodyGroup.add(screenMount);
      if (evData) {
        const { canvas, ctx, texture } = evData;
        ctx.fillStyle = '#090d14';
        ctx.fillRect(0, 0, 512, 256);
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 54px sans-serif';
        ctx.fillText('0 MPH', 30, 88);
        ctx.font = 'bold 20px sans-serif';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('CYBERTRUCK OS • AWD • 96%', 30, 134);
        texture.needsUpdate = true;

        addRounded(screenMount, 0.44, 0.23, 0.025, 0, 0, 0, carbonMat, false, 0.01);
        const scrMat = new THREE.MeshBasicMaterial({ map: texture });
        const scrMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.41, 0.205), scrMat);
        scrMesh.rotation.y = Math.PI;
        scrMesh.position.set(0, 0, -0.015);
        screenMount.add(scrMesh);
        evScreen = { canvas, ctx, texture, lastUpdate: -1 };
      } else {
        addRounded(screenMount, 0.42, 0.21, 0.025, 0, 0, 0, drlMat, false, 0.01);
      }
    } else {
      // Calibrated Instrument Binnacle Cluster proud of cowl, angled towards driver's eye
      const clusterMount = new THREE.Group();
      clusterMount.position.set(0.36, yBeltF - 0.035, doorFrontZ - 0.34);
      clusterMount.rotation.x = -0.16;
      bodyGroup.add(clusterMount);

      // Casing backplate & top glare-shield visor
      addRounded(clusterMount, 0.38, 0.15, 0.032, 0, 0, 0, carbonMat, false, 0.015);
      const cowlVisor = addRounded(clusterMount, 0.39, 0.035, 0.075, 0, 0.075, -0.025, carbonMat, false, 0.012);
      cowlVisor.rotation.x = 0.22;

      const maxK = Math.max(6, Math.ceil(spec.maxRpm / 1000));
      const redK = spec.id === 'aston_valkyrie' ? 10 : spec.id === 'amg_one' ? 10 : isAe86 ? 7.5 : Math.max(5, maxK - 1);
      const topMph =
        spec.id === 'chiron_ss'
          ? 300
          : spec.id === 'amg_one' || isValkyrie
            ? 240
            : spec.category === 'Supercar' || isCls63
              ? 200
              : isAe86 || spec.id === 'rav4'
                ? 140
                : 160;
      const speedStep = topMph >= 240 ? 40 : 20;
      gaugeMaxSpeed = topMph;

      const theme = isAe86
        ? {
            unitLabel: 'x1000 RPM',
            accentColor: '#fb923c',
            ringColor: '#27272a',
            bgInner: '#18181b',
            bgOuter: '#09090b',
            tickColor: '#fdba74',
            textColor: '#ffedd5',
            redColor: '#ef4444',
          }
        : spec.id === 'amg_one'
          ? {
              unitLabel: 'F1 HYBRID RPM',
              accentColor: '#00d2be',
              ringColor: '#0f766e',
              bgInner: '#0b131e',
              bgOuter: '#04070d',
              tickColor: '#ccfbf1',
              textColor: '#f0fdfa',
              redColor: '#f43f5e',
            }
          : isValkyrie
            ? {
                unitLabel: 'COSWORTH V12',
                accentColor: '#a3e635',
                ringColor: '#365314',
                bgInner: '#111810',
                bgOuter: '#050705',
                tickColor: '#ecfccb',
                textColor: '#f7fee7',
                redColor: '#ef4444',
              }
            : spec.id === 'chiron_ss'
              ? {
                  unitLabel: 'W16 QUADS',
                  accentColor: '#60a5fa',
                  ringColor: '#1d4ed8',
                  bgInner: '#0f172a',
                  bgOuter: '#030712',
                  tickColor: '#dbeafe',
                  textColor: '#eff6ff',
                  redColor: '#ef4444',
                }
              : isMaybach || spec.id === 'range_rover'
                ? {
                    unitLabel: 'MAYBACH',
                    accentColor: '#d4b483',
                    ringColor: '#785a32',
                    bgInner: '#1c1510',
                    bgOuter: '#0b0806',
                    tickColor: '#f3e8d2',
                    textColor: '#fef9ef',
                    redColor: '#b91c1c',
                  }
                : spec.id === 'yaris_grs'
                  ? {
                      unitLabel: 'GR-FOUR',
                      accentColor: '#ef4444',
                      ringColor: '#dc2626',
                      bgInner: '#f1f5f9',
                      bgOuter: '#cbd5e1',
                      tickColor: '#0f172a',
                      textColor: '#0f172a',
                      redColor: '#dc2626',
                    }
                  : spec.id === 'bmw_5'
                    ? {
                        unitLabel: 'BMW M',
                        accentColor: '#f97316',
                        ringColor: '#475569',
                        bgInner: '#0c1220',
                        bgOuter: '#05080f',
                        tickColor: '#fed7aa',
                        textColor: '#fff7ed',
                        redColor: '#ef4444',
                      }
                    : {
                        unitLabel: isCls63 ? 'AMG V8' : 'x1000 RPM',
                        accentColor: isCls63 ? '#e2e8f0' : '#38bdf8',
                        ringColor: '#334155',
                        bgInner: '#0f172a',
                        bgOuter: '#070b14',
                        tickColor: '#e2e8f0',
                        textColor: '#f8fafc',
                        redColor: '#ef4444',
                      };

      const rpmFaceMat = new THREE.MeshBasicMaterial({
        map: pbr.getGaugeDialFace(maxK, maxK > 9 ? 2 : 1, redK, theme),
        side: THREE.DoubleSide,
      });
      const speedFaceMat = new THREE.MeshBasicMaterial({
        map: pbr.getGaugeDialFace(topMph, speedStep, undefined, {
          ...theme,
          unitLabel: 'MPH',
        }),
        side: THREE.DoubleSide,
      });
      const needleMat = new THREE.MeshBasicMaterial({
        color: spec.id === 'amg_one' ? '#00d2be' : isMaybach ? '#f59e0b' : isValkyrie ? '#a3e635' : '#ef4444',
      });

      const makeDial = (dx: number, faceMat: THREE.Material) => {
        // Dial plane facing driver in -Z direction without mirroring
        const dial = new THREE.Mesh(new THREE.PlaneGeometry(0.114, 0.114), faceMat);
        dial.position.set(dx, 0.002, -0.018);
        clusterMount.add(dial);

        const nPivot = new THREE.Group();
        nPivot.position.set(dx, 0.002, -0.023);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.042, 0.004), needleMat);
        blade.position.y = 0.019;
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.006, 12), alloyMat);
        cap.rotation.x = Math.PI / 2;
        nPivot.add(blade, cap);
        nPivot.rotation.z = -Math.PI * 0.75;
        clusterMount.add(nPivot);
        return nPivot;
      };

      rpmNeedle = makeDial(0.076, rpmFaceMat);
      speedNeedle = makeDial(-0.076, speedFaceMat);

      // Center digital display screen (gear, trip, digital speed)
      addRounded(clusterMount, 0.052, 0.042, 0.012, 0, -0.015, -0.018, drlMat, false, 0.006);

      if (isHyper || isAe86 || isCls63 || spec.id === 'yaris_grs' || spec.id === 'bmw_5') {
        for (let li = 0; li < 7; li++) {
          const ledMat = new THREE.MeshBasicMaterial({ color: '#1e293b' });
          const led = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.008, 0.006), ledMat);
          led.position.set((li - 3) * 0.022, 0.054, -0.020);
          clusterMount.add(led);
          shiftLeds.push(led);
        }
      }
    }
  } else {
    addRounded(bodyGroup, 0.28, 0.10, 0.035, 0.36, yBeltF - 0.05, doorFrontZ - 0.24, drlMat, false, 0.01);
  }

  // Interior rearview mirror suspended below windshield header
  const rvMirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.048, 0.028), carbonMat);
  rvMirror.position.set(0, roofH - 0.085, roofFrontZ - 0.04);
  bodyGroup.add(rvMirror);

  // Rotatable steering wheel assembly + column shroud (yoke on Cybertruck/Valkyrie, drift 3-spoke on AE86)
  const colShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.22, 10), interiorMat);
  colShroud.rotation.x = Math.PI / 2 - 0.32;
  colShroud.position.set(0.36, yBeltF - 0.10, doorFrontZ - 0.28);
  bodyGroup.add(colShroud);

  const steeringWheelGroup = new THREE.Group();
  steeringWheelGroup.position.set(0.36, yBeltF - 0.06, doorFrontZ - 0.40);
  steeringWheelGroup.rotation.x = 0.32;
  const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 10), alloyMat);
  swHub.rotation.x = Math.PI / 2;
  if (isCybertruck || isValkyrie || spec.id === 'amg_one') {
    // Sculpted squircle F1 / Cybertruck steering yoke
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.026, 0.024), carbonMat);
    topBar.position.y = 0.095;
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.026, 0.024), carbonMat);
    botBar.position.y = -0.095;
    [-0.125, 0.125].forEach((gx) => {
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.19, 0.028), carbonMat);
      grip.position.x = gx;
      steeringWheelGroup.add(grip);
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.032, 0.022), alloyMat);
    steeringWheelGroup.add(topBar, botBar, bridge, swHub);
  } else {
    const swRim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 8, 18), carbonMat);
    const swSpokeH = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.026, 0.022), alloyMat);
    const swSpokeV = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.14, 0.022), alloyMat);
    swSpokeV.position.y = -0.07;
    if (isAe86) {
      const topMarker = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 0.028), amberMat);
      topMarker.position.y = 0.15;
      steeringWheelGroup.add(topMarker);
    }
    steeringWheelGroup.add(swRim, swHub, swSpokeH, swSpokeV);
  }
  bodyGroup.add(steeringWheelGroup);

  // Seated Driver character inside cabin (always visible on AI/traffic, hidden in Hood & 1st Person)
  const driverRig = buildHumanoidRig({
    jacketColor: isPolice ? '#172554' : '#334155',
    pantsColor: '#0f172a',
    hairColor: '#1e1b18',
    castShadow: false,
  });
  const driverGroup = driverRig.root;
  const seatScale = Math.min(0.86, Math.max(0.68, (roofH - yBot) * 0.72));
  driverGroup.scale.setScalar(seatScale);
  driverGroup.position.set(0.36, yBot + 0.16 - 0.68 * seatScale, cabinCenterZ - 0.14);
  driverRig.legL.rotation.x = -1.35;
  driverRig.legR.rotation.x = -1.35;
  driverRig.armL.rotation.x = -1.05;
  driverRig.armR.rotation.x = -1.05;
  bodyGroup.add(driverGroup);

  // Sculpted Lofted Bodyside Left & Right Flanks (flush seams without coplanar overlap, corner fenders individually detachable)
  const fenderCornerGroups: Record<'fenderFL' | 'fenderFR' | 'fenderRL' | 'fenderRR', THREE.Group> = {
    fenderFL: new THREE.Group(),
    fenderFR: new THREE.Group(),
    fenderRL: new THREE.Group(),
    fenderRR: new THREE.Group(),
  };
  (['fenderFL', 'fenderFR', 'fenderRL', 'fenderRR'] as const).forEach((fk) => {
    fenderCornerGroups[fk].userData.detachPart = fk;
    bodyGroup.add(fenderCornerGroups[fk]);
    detachableParts[fk] = fenderCornerGroups[fk];
  });

  const frontFenderEndZ = Math.min(spec.halfL - 0.02, Math.max(frontAxleZ + wheelR + 0.04, spec.halfL - 0.24));
  const rearQuarterStartZ = Math.max(-spec.halfL + 0.02, Math.min(rearAxleZ - wheelR - 0.04, -spec.halfL + 0.24));

  const commonSideBase = {
    halfW: spec.halfW,
    yBot,
    yBeltRear: yBeltR,
    yBeltFront: yBeltF,
    arches,
    tumblehome: bodysideTumble,
    barrel: bodysideBarrel,
    flareOut: bodysideFlare,
    taperFront: bodysideTaperF,
    taperRear: bodysideTaperR,
    zBodyRear: -spec.halfL + 0.02,
    zBodyFront: spec.halfL - 0.02,
  };

  [-1, 1].forEach((sideSign) => {
    const commonSide = { sideSign, ...commonSideBase };
    const frontKey = sideSign > 0 ? 'fenderFL' : 'fenderFR';
    const rearKey = sideSign > 0 ? 'fenderRL' : 'fenderRR';
    const frontFenderGrp = fenderCornerGroups[frontKey];
    const rearFenderGrp = fenderCornerGroups[rearKey];

    // Front quarter fender (meets front door and front bumper seam cleanly with zero coplanar overlap)
    const frontFenderGeo = AutomotiveSurfaceBuilder.createLoftedBodysideGeo({
      ...commonSide,
      zStart: doorFrontZ + 0.005,
      zEnd: frontFenderEndZ,
      stepsZ: 16,
    });
    addPart(frontFenderGrp, frontFenderGeo, paintMat, 0, 0, 0, true, !isSoftwareGl);

    // Rear quarter panel (meets rear door and rear bumper seam cleanly with zero coplanar overlap)
    const rearQuarterGeo = AutomotiveSurfaceBuilder.createLoftedBodysideGeo({
      ...commonSide,
      zStart: rearQuarterStartZ,
      zEnd: doorRearZ - 0.005,
      stepsZ: 18,
    });
    addPart(rearFenderGrp, rearQuarterGeo, paintMat, 0, 0, 0, true, !isSoftwareGl);

    // Upper fender-to-hood/trunk return ledge positioned strictly outboard of hood/trunk edges (no overlap!)
    const outerTopX = spec.halfW - bodysideTumble + bodysideFlare * 0.45;
    const innerHoodX = (spec.halfW - bodysideTumble * 0.40) * 0.965;
    const fenderLedgeW = Math.max(0.11, outerTopX - innerHoodX + 0.045);
    const fenderLedgeX = (outerTopX + innerHoodX) * 0.5;
    addSculpted(
      frontFenderGrp,
      fenderLedgeW,
      0.062,
      Math.max(0.36, frontFenderEndZ - doorFrontZ - 0.02),
      sideSign * fenderLedgeX,
      yBeltF - 0.016,
      (doorFrontZ + frontFenderEndZ) * 0.5,
      paintMat,
      { taperFront: bodysideTaperF * 0.55, dropFront: isHyper ? 0.08 : 0.04, segX: 3, segZ: 6 },
      true
    );
    if (!isPickup) {
      addSculpted(
        rearFenderGrp,
        fenderLedgeW,
        0.062,
        Math.max(0.36, doorRearZ - rearQuarterStartZ - 0.02),
        sideSign * fenderLedgeX,
        yBeltR - 0.016,
        (doorRearZ + rearQuarterStartZ) * 0.5,
        paintMat,
        { taperRear: bodysideTaperR * 0.55, dropRear: isHyper ? 0.07 : 0.035, segX: 3, segZ: 6 },
        true
      );
    }

    // Recessed inner door-jamb flange seals (tucked inside body skin, never poking outward) & flush roof rail
    const jambZList = spec.doors === 4
      ? [doorFrontZ, doorRearZ + (doorFrontZ - doorRearZ) * 0.48, doorRearZ]
      : [doorFrontZ, doorRearZ];
    jambZList.forEach((jz) => {
      addRounded(
        bodyGroup,
        0.04,
        Math.max(0.28, (yBeltF + yBeltR) * 0.5 - yBot - 0.16),
        0.045,
        sideSign * (spec.halfW - bodysideTumble - 0.08),
        (yBot + 0.12 + (yBeltF + yBeltR) * 0.5) * 0.5 - 0.02,
        jz,
        interiorMat,
        false,
        0.008
      );
    });
    if (!isCybertruck) {
      addRounded(
        bodyGroup,
        0.032,
        0.026,
        roofLen + 0.02,
        sideSign * (roofWidth * 0.485),
        roofH - 0.006,
        roofMidZ,
        carbonMat,
        false,
        0.006
      );
    }

    // Lower rocker sill strictly bounded between wheel arches (never crosses wheel openings)
    const rockerZStart = Math.max(-spec.halfL + 0.2, (spec.id === 'g63_6x6' ? -0.82 : rearAxleZ) + wheelR + 0.105);
    const rockerZEnd = Math.min(spec.halfL - 0.2, frontAxleZ - wheelR - 0.105);
    const rockerLen = Math.max(0.75, rockerZEnd - rockerZStart);
    addRounded(
      bodyGroup,
      0.14,
      0.14,
      rockerLen,
      sideSign * (spec.halfW - 0.055),
      yBot + 0.08,
      (rockerZStart + rockerZEnd) * 0.5,
      isAe86 && twoToneMat ? twoToneMat : isHyper || isPickup ? carbonMat : paintMat,
      true,
      0.02
    );
  });

  // Cargo bed: Teak wood on AMG G63 6x6; armored ribbed Vault bed + taut single-apex wedge on Cybertruck
  if (spec.id === 'g63_6x6') {
    const bedLen = Math.abs(-spec.halfL + 0.14 - doorRearZ);
    const bedCenterZ = (doorRearZ - spec.halfL + 0.14) * 0.5;
    const teakMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: pbr.getTeakWood(),
      roughness: 0.62,
      metalness: 0.05,
    });
    addRounded(bodyGroup, spec.halfW * 1.72, 0.08, bedLen, 0, yBot + 0.52, bedCenterZ, teakMat, false, 0.01);
    addRounded(bodyGroup, roofWidth * 0.96, roofH - yBeltR + 0.02, 0.06, 0, (roofH + yBeltR) * 0.5, doorRearZ, paintMat, true, 0.01);
    addRounded(bodyGroup, roofWidth * 0.86, roofH - yBeltR - 0.08, 0.075, 0, (roofH + yBeltR) * 0.5, doorRearZ, glassMat, false, 0.01);
  } else if (isCybertruck) {
    const bedLen = Math.abs(-spec.halfL + 0.16 - doorRearZ);
    const bedCenterZ = (doorRearZ - spec.halfL + 0.16) * 0.5;
    addRounded(bodyGroup, spec.halfW * 1.72, 0.10, bedLen, 0, yBot + 0.42, bedCenterZ, carbonMat, false, 0.01);
    for (let rz = -spec.halfL + 0.35; rz < doorRearZ - 0.15; rz += 0.32) {
      addRounded(bodyGroup, spec.halfW * 1.62, 0.025, 0.05, 0, yBot + 0.48, rz, alloyMat, false, 0.005);
    }
    // Signature Cybertruck taut fastback tonneau glass + flush sloped stainless sail-pillar exoskeleton
    const ctTailZ = -spec.halfL + 0.14;
    const ctSailGeo = AutomotiveSurfaceBuilder.createFlushQuadGlass(
      [-roofWidth * 0.48, roofH - 0.01, roofRearZ],
      [roofWidth * 0.48, roofH - 0.01, roofRearZ],
      [(spec.halfW - bodysideTumble * 0.85) * 0.94, yBeltR + 0.04, ctTailZ],
      [-(spec.halfW - bodysideTumble * 0.85) * 0.94, yBeltR + 0.04, ctTailZ]
    );
    const ctSailMesh = addPart(bodyGroup, ctSailGeo, glassMat, 0, 0, 0, false);
    ctSailMesh.userData.detachPart = 'rearGlass';
    [-1, 1].forEach((side) => {
      bodyGroup.add(
        AutomotiveSurfaceBuilder.createPillarStrut(
          new THREE.Vector3(side * (roofWidth * 0.485), roofH - 0.01, roofRearZ),
          new THREE.Vector3(side * (spec.halfW - bodysideTumble * 0.85), yBeltR + 0.02, ctTailZ),
          0.078,
          paintMat,
          1.8
        )
      );
    });
    // Cab rear bulkhead glass behind rear passenger seats
    addRounded(bodyGroup, roofWidth * 0.84, 0.34, 0.05, 0, yBeltR + 0.18, doorRearZ - 0.02, glassMat, false, 0.01);
  }

  // Sculpted Roof Panel (Two-tone Maybach GLS upper body, Carbon AMG ONE / Valkyrie, Wedge peak Cybertruck)
  const roofMat = isPolice
    ? policeDoorMat
    : isMaybach && twoToneMat
      ? twoToneMat
      : spec.id === 'amg_one' || isValkyrie
        ? carbonMat
        : paintMat;
  const roofCrown = spec.id === 'supra_mk5' ? 0.052 : isPickup ? 0.01 : 0.036;
  addSculpted(
    bodyGroup,
    roofWidth + 0.02,
    isCybertruck ? 0.055 : 0.072,
    roofLen + (isCybertruck ? 0.02 : 0.05),
    0,
    roofH - (isCybertruck ? 0.01 : 0),
    roofMidZ,
    roofMat,
    { crownX: roofCrown, crownZ: isCybertruck ? 0.0 : 0.02, taperFront: 0.04, taperRear: 0.04, segX: 10, segZ: 8 },
    true
  );

  // Sleek Sloped Windshield, Rear Window, & Side Greenhouse Glass + Flush Inset A/B/C Pillars
  const wsWidth = (spec.halfW - bodysideTumble * 0.86) * 1.90;
  const wsBotZ = isCybertruck ? 1.18 : doorFrontZ + 0.055;
  const wsTopZ = roofFrontZ;
  const wsGeo = AutomotiveSurfaceBuilder.createFlushQuadGlass(
    [-wsWidth * 0.495, yBeltF - 0.015, wsBotZ],
    [wsWidth * 0.495, yBeltF - 0.015, wsBotZ],
    [roofWidth * 0.485, roofH - 0.008, wsTopZ],
    [-roofWidth * 0.485, roofH - 0.008, wsTopZ]
  );
  const wsMesh = addPart(bodyGroup, wsGeo, glassMat, 0, 0, 0, false);
  wsMesh.userData.detachPart = 'windshield';
  detachableParts.windshield = wsMesh;

  // Molded cowl plenum sealing the base of windshield seamlessly to hood edge
  addRounded(
    bodyGroup,
    wsWidth * 0.96,
    0.042,
    0.11,
    0,
    yBeltF - 0.01,
    wsBotZ + 0.01,
    carbonMat,
    false,
    0.01
  );

  const rwBotZ = isPickup ? doorRearZ : isSuv || isHatch ? -spec.halfL + 0.18 : trunkHingeZ;
  if (!isPickup) {
    const rwGeo = AutomotiveSurfaceBuilder.createFlushQuadGlass(
      [-roofWidth * 0.485, roofH - 0.008, roofRearZ],
      [roofWidth * 0.485, roofH - 0.008, roofRearZ],
      [wsWidth * 0.485, yBeltR - 0.015, rwBotZ],
      [-wsWidth * 0.485, yBeltR - 0.015, rwBotZ]
    );
    const rwMesh = addPart(bodyGroup, rwGeo, glassMat, 0, 0, 0, false);
    rwMesh.userData.detachPart = 'rearGlass';
    detachableParts.rearGlass = rwMesh;
  }

  const pillarMat = spec.id === 'range_rover' ? carbonMat : isMaybach && twoToneMat ? twoToneMat : paintMat;
  [-1, 1].forEach((side) => {
    // Sleek flush A-pillar tucked smoothly inside roof-to-fender corner
    bodyGroup.add(
      AutomotiveSurfaceBuilder.createPillarStrut(
        new THREE.Vector3(side * (roofWidth * 0.478), roofH - 0.012, wsTopZ),
        new THREE.Vector3(side * (wsWidth * 0.486), yBeltF - 0.02, wsBotZ),
        0.048,
        pillarMat,
        1.55
      )
    );
    // B-pillar
    if (spec.doors === 4) {
      const bTopZ = Math.min(wsTopZ - 0.08, Math.max(roofRearZ + 0.08, (wsTopZ + roofRearZ) * 0.5));
      bodyGroup.add(
        AutomotiveSurfaceBuilder.createPillarStrut(
          new THREE.Vector3(side * (roofWidth * 0.478), roofH - 0.012, bTopZ),
          new THREE.Vector3(side * (wsWidth * 0.488), yBeltF - 0.02, (doorFrontZ + doorRearZ) * 0.5),
          0.048,
          isMaybach ? chromeMat : carbonMat,
          1.35
        )
      );
    }
    // Sculpted C / D-pillar
    bodyGroup.add(
      AutomotiveSurfaceBuilder.createPillarStrut(
        new THREE.Vector3(side * (roofWidth * 0.478), roofH - 0.012, roofRearZ),
        new THREE.Vector3(side * (wsWidth * 0.486), yBeltR - 0.02, isPickup ? doorRearZ : rwBotZ),
        0.068,
        pillarMat,
        1.75
      )
    );

    // Side quarter-window glass sealing rear greenhouse behind rear door
    if (!isPickup) {
      const qTopZ = roofRearZ + 0.015;
      const qBotZ = isSuv || isHatch ? rwBotZ + 0.04 : rwBotZ;
      const qGlassGeo = AutomotiveSurfaceBuilder.createFlushQuadGlass(
        [side * (wsWidth * 0.485), yBeltR - 0.015, doorRearZ],
        [side * (wsWidth * 0.485), yBeltR - 0.015, qBotZ],
        [side * (roofWidth * 0.485), roofH - 0.012, qTopZ],
        [side * (roofWidth * 0.485), roofH - 0.012, Math.min(wsTopZ - 0.02, Math.max(qTopZ + 0.16, doorRearZ))]
      );
      addPart(bodyGroup, qGlassGeo, glassMat, 0, 0, 0, false);
    } else if (isCybertruck) {
      const qGlassGeo = AutomotiveSurfaceBuilder.createFlushQuadGlass(
        [side * (wsWidth * 0.485), yBeltR - 0.015, doorRearZ],
        [side * (wsWidth * 0.485), yBeltR + 0.02, -spec.halfL + 0.16],
        [side * (roofWidth * 0.485), roofH - 0.012, roofRearZ],
        [side * (roofWidth * 0.485), roofH - 0.012, roofRearZ]
      );
      addPart(bodyGroup, qGlassGeo, glassMat, 0, 0, 0, false);
    }

    // Sculpted side mirrors mounted cleanly on angled stalks attached to front door triangle (individually detachable!)
    const mirrorKey: DetachPartKey = side === 1 ? 'mirrorL' : 'mirrorR';
    const mirrorGrp = new THREE.Group();
    mirrorGrp.userData.detachPart = mirrorKey;
    const stalk = addRounded(
      mirrorGrp,
      0.085,
      0.028,
      0.042,
      side * (spec.halfW - bodysideTumble * 0.35 + 0.015),
      yBeltF + 0.045,
      doorFrontZ - 0.14,
      carbonMat,
      false,
      0.008
    );
    stalk.rotation.z = side * 0.35;
    addRounded(
      mirrorGrp,
      0.16,
      0.088,
      0.125,
      side * (spec.halfW - bodysideTumble * 0.25 + 0.085),
      yBeltF + 0.082,
      doorFrontZ - 0.15,
      isHyper ? carbonMat : paintMat,
      true,
      0.028
    );
    bodyGroup.add(mirrorGrp);
    detachableParts[mirrorKey] = mirrorGrp;
  });

  // Flush Lofted Articulated Doors (2 or 4) — zero step-gap against fenders & rockers
  const panelPivots: VehicleRig['panelPivots'] = {};
  const doorTotalLen = doorFrontZ - doorRearZ;
  const doorH = Math.max(0.32, (yBeltF + yBeltR) * 0.5 - (yBot + 0.14));
  const doorMidY = yBot + 0.14 + doorH * 0.5;

  const makeDoor = (
    key: PanelKey,
    sideSign: number,
    zStart: number,
    zEnd: number,
    withUpperGlass: boolean
  ) => {
    const len = Math.abs(zStart - zEnd);
    const hingeX = sideSign * (spec.halfW - bodysideTumble * 0.35);
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, doorMidY, zStart);
    const dirZ = zEnd > zStart ? 1 : -1;
    const zMin = Math.min(zStart, zEnd);
    const zMax = Math.max(zStart, zEnd);

    // Lofted outer door skin matching bodyside curvature identically (crisp shutline, zero Z-fighting)
    const doorSkinGeo = AutomotiveSurfaceBuilder.createLoftedBodysideGeo({
      sideSign,
      ...commonSideBase,
      zStart: zMin + 0.006,
      zEnd: zMax - 0.006,
      stepsZ: 14,
    });
    doorSkinGeo.translate(-hingeX, -doorMidY, -zStart);
    addPart(pivot, doorSkinGeo, policeDoorMat, 0, 0, 0, true, !isSoftwareGl);
    if (isPolice && (key === 'doorFL' || key === 'doorFR')) {
      const badgeMat = new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.6, roughness: 0.3 });
      addRounded(
        pivot,
        0.02,
        0.16,
        0.22,
        sideSign * (bodysideBarrel * 0.92 + 0.01),
        0.05,
        dirZ * len * 0.45,
        badgeMat,
        true,
        0.008
      );
    }

    // Inner structural door card tucked cleanly inside tumblehome curvature
    addRounded(
      pivot,
      0.026,
      doorH * 0.82,
      len - 0.04,
      -sideSign * (bodysideTumble * 0.78 + 0.065),
      -0.02,
      dirZ * len * 0.5,
      interiorMat,
      false,
      0.008
    );

    // Door handle seated flush on outer barrel surface
    addRounded(
      pivot,
      0.032,
      0.032,
      0.16,
      sideSign * (bodysideBarrel * 0.85 + 0.01),
      doorH * 0.28,
      dirZ * len * 0.78,
      chromeMat,
      true,
      0.01
    );

    // Flush trapezoid side door glass sloping seamlessly from beltline to A/C pillar & roofline
    if (withUpperGlass) {
      const isFrontDoor = key === 'doorFL' || key === 'doorFR';
      const xBot = sideSign * (wsWidth * 0.495);
      const xTop = sideSign * (roofWidth * 0.49);
      const spanZ = Math.max(0.1, spec.halfL * 2 - 0.04);
      const beltAt = (z: number) =>
        yBeltR + (yBeltF - yBeltR) * Math.max(0, Math.min(1, (z - (-spec.halfL + 0.02)) / spanZ));

      const glassZMax = isFrontDoor ? wsBotZ : zMax + 0.015;
      const glassZMin = zMin - 0.015;
      const yBotFront = (isFrontDoor ? yBeltF : beltAt(glassZMax)) - 0.015;
      const yBotRear = beltAt(glassZMin) - 0.015;
      const yTopW = roofH - 0.008;
      const topZMax = isFrontDoor ? wsTopZ + 0.015 : Math.min(zMax + 0.01, wsTopZ + 0.02);
      const topZMin = Math.max(zMin - 0.01, roofRearZ - 0.02);

      const sideGlassGeo = AutomotiveSurfaceBuilder.createFlushQuadGlass(
        [xBot - hingeX, yBotRear - doorMidY, glassZMin - zStart],
        [xBot - hingeX, yBotFront - doorMidY, glassZMax - zStart],
        [xTop - hingeX, yTopW - doorMidY, topZMax - zStart],
        [xTop - hingeX, yTopW - doorMidY, topZMin - zStart]
      );
      addPart(pivot, sideGlassGeo, glassMat, 0, 0, 0, false);

      // Thin upper door frame header sealing top of side window against roof rail
      const headerLen = Math.max(0.25, topZMax - topZMin);
      addRounded(
        pivot,
        0.03,
        0.028,
        headerLen,
        xTop - hingeX,
        yTopW - doorMidY,
        (topZMax + topZMin) * 0.5 - zStart,
        carbonMat,
        false,
        0.006
      );
    }

    bodyGroup.add(pivot);
    if (isPlayer) {
      // Negative sideSign swings -Z rear door edge outward (+X on left, -X on right) away from cabin
      panelPivots[key] = {
        group: pivot,
        axis: 'y',
        openAngle: -sideSign * 1.05,
        current: 0,
      };
    }
  };

  if (spec.doors === 4) {
    const splitZ = doorRearZ + doorTotalLen * 0.48;
    makeDoor('doorFL', 1, doorFrontZ, splitZ, true);
    makeDoor('doorFR', -1, doorFrontZ, splitZ, true);
    makeDoor('doorRL', 1, splitZ, doorRearZ, true);
    makeDoor('doorRR', -1, splitZ, doorRearZ, true);
  } else {
    // Seal 2-door coupes & hypercars with flush sloped side glass as well
    makeDoor('doorFL', 1, doorFrontZ, doorRearZ, true);
    makeDoor('doorFR', -1, doorFrontZ, doorRearZ, true);
  }

  // Car-Specific Detailed Engine Bays, Frunks, Pushrod Suspension & Rear Powertrain / Cargo Bays + Visible Tuning Mods
  const hoodHingeZ = doorFrontZ + 0.04;
  const hoodNoseZ = spec.halfL - 0.05;
  const hoodLen = Math.max(0.55, hoodNoseZ - hoodHingeZ);
  const engZ = (hoodHingeZ + hoodNoseZ) * 0.5;
  const isMidEngine = spec.id === 'amg_one' || spec.id === 'chiron_ss' || isValkyrie;
  const hvOrangeMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.35, metalness: 0.25 });
  const coolantMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.25, roughness: 0.3 });
  const valveRedMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.32, metalness: 0.45 });
  const valveGoldMat = new THREE.MeshStandardMaterial({ color: '#ca8a04', roughness: 0.26, metalness: 0.65 });
  const nosBlueMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.24, metalness: 0.68 });
  const couplerBlueMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.38 });

  // Under-hood bay tray & front radiator core
  addRounded(bodyGroup, spec.halfW * 1.18, 0.05, hoodLen * 0.80, 0, yBot + 0.17, engZ, interiorMat, false, 0.015);
  addRounded(bodyGroup, spec.halfW * 0.88, 0.22, 0.08, 0, yBot + 0.28, hoodNoseZ - 0.14, alloyMat, false, 0.01);

  if (spec.isElectric) {
    // EV Frunk storage tub + HV orange inverter busbars + dual-motor front drive unit shroud
    addRounded(bodyGroup, spec.halfW * 0.92, 0.24, hoodLen * 0.56, 0, yBot + 0.30, engZ - 0.04, carbonMat, false, 0.03);
    [-0.24, 0.24].forEach((ox) => {
      addRounded(bodyGroup, 0.04, 0.03, hoodLen * 0.44, ox, yBeltF - 0.16, engZ + 0.06, hvOrangeMat, false, 0.008);
    });
    addRounded(bodyGroup, 0.42, 0.08, 0.24, 0, yBeltF - 0.18, engZ + 0.14, alloyMat, false, 0.015);
  } else if (isMidEngine) {
    // Mid-engine front frunk tub + visible inboard pushrod coilover dampers + twin brake reservoirs
    addRounded(bodyGroup, 0.62, 0.18, hoodLen * 0.42, 0, yBot + 0.28, engZ + 0.08, carbonMat, false, 0.025);
    [-0.28, 0.28].forEach((px) => {
      const damper = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.34, 10), hvOrangeMat);
      damper.rotation.z = Math.sign(px) * 1.12;
      damper.position.set(px, yBeltF - 0.14, engZ - 0.14);
      bodyGroup.add(damper);
    });
    addRounded(bodyGroup, 0.10, 0.09, 0.10, -0.34, yBeltF - 0.15, engZ + 0.10, coolantMat, false, 0.02);
  } else if (isAe86) {
    // Toyota AE86 4A-GE 16V Twin-Cam Inline-4 + 4 ITB velocity trumpets + Cusco strut tower brace
    addRounded(bodyGroup, 0.34, 0.26, hoodLen * 0.56, 0, yBot + 0.28, engZ, alloyMat, false, 0.025);
    [-0.085, 0.085].forEach((cx) => {
      addRounded(bodyGroup, 0.10, 0.08, hoodLen * 0.50, cx, yBeltF - 0.14, engZ, alloyMat, false, 0.015);
    });
    for (let t = 0; t < 4; t++) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.12, 10), chromeMat);
      stack.rotation.z = -0.65;
      stack.position.set(0.18, yBeltF - 0.12, engZ - 0.18 + t * 0.12);
      bodyGroup.add(stack);
    }
    const strutBrace = new THREE.Mesh(new THREE.BoxGeometry(spec.halfW * 1.12, 0.03, 0.045), alloyMat);
    strutBrace.position.set(0, yBeltF - 0.07, hoodHingeZ + 0.14);
    bodyGroup.add(strutBrace);
    addRounded(bodyGroup, 0.11, 0.09, 0.11, -0.38, yBeltF - 0.16, engZ + 0.16, coolantMat, false, 0.02);
  } else if (spec.id === 'supra_mk5' || spec.id === 'bmw_5' || spec.id === 'audi_a3' || spec.id === 'yaris_grs') {
    // Performance Inline-6 / Inline-5 / Rally I3 + sculpted carbon engine cover + strut V-braces
    addRounded(bodyGroup, 0.44, 0.28, hoodLen * 0.62, 0, yBot + 0.29, engZ, alloyMat, false, 0.03);
    addRounded(bodyGroup, 0.34, 0.09, hoodLen * 0.52, 0, yBeltF - 0.14, engZ, valveRedMat, false, 0.02);
    addRounded(bodyGroup, 0.18, 0.04, hoodLen * 0.42, 0, yBeltF - 0.09, engZ, carbonMat, false, 0.01);
    [-1, 1].forEach((s) => {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.024, hoodLen * 0.56), alloyMat);
      brace.position.set(s * 0.26, yBeltF - 0.08, engZ - 0.04);
      brace.rotation.y = s * -0.45;
      bodyGroup.add(brace);
    });
  } else {
    // V8 Biturbo / Luxury V12 (CLS 63 AMG, Maybach GLS, G63 6x6, RS Q8, GLC 63, Range Rover)
    addRounded(bodyGroup, 0.64, 0.28, hoodLen * 0.62, 0, yBot + 0.28, engZ, alloyMat, false, 0.03);
    [-0.20, 0.20].forEach((vx) => {
      const bank = addRounded(bodyGroup, 0.20, 0.11, hoodLen * 0.50, vx, yBeltF - 0.14, engZ, isMaybach ? valveGoldMat : carbonMat, false, 0.02);
      bank.rotation.z = -Math.sign(vx) * 0.35;
    });
    addRounded(bodyGroup, 0.28, 0.08, hoodLen * 0.44, 0, yBeltF - 0.10, engZ, isMaybach ? carbonMat : alloyMat, false, 0.02);
    addRounded(bodyGroup, 0.11, 0.09, 0.11, -0.42, yBeltF - 0.16, engZ + 0.16, coolantMat, false, 0.02);
  }

  const hoodPivot = new THREE.Group();
  hoodPivot.position.set(0, yBeltF, hoodHingeZ);
  hoodPivot.userData.detachPart = 'hood';
  const hoodW = (spec.halfW - bodysideTumble * 0.40) * 1.96;
  const hoodDefaultMat = isMaybach && twoToneMat ? twoToneMat : paintMat;
  const hoodMainMesh = addSculpted(
    hoodPivot,
    hoodW,
    0.095,
    hoodLen + 0.07,
    0,
    -0.022,
    hoodLen * 0.5,
    hoodDefaultMat,
    {
      crownX: isCybertruck ? 0.005 : isPickup ? 0.03 : 0.052,
      crownZ: isCybertruck ? 0.005 : 0.022,
      taperFront: isCybertruck ? 0.07 : isPickup ? 0.02 : isHyper ? 0.20 : 0.11,
      dropFront: isCybertruck ? 0.16 : isPickup ? 0.015 : isHyper ? 0.11 : 0.06,
      segX: 12,
      segZ: 10,
    },
    true
  );
  const hoodSkinMeshes: THREE.Mesh[] = [hoodMainMesh];

  // Protruding Supercharger Roots Blower & Chrome Triple-Scoop Bug-Catcher (mounted on hood so it opens cleanly!)
  const superchargerBlower = new THREE.Group();
  const blowerX = 0;
  const blowerZ = hoodLen * 0.46;
  const blowerCase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.44), alloyMat);
  blowerCase.position.set(blowerX, 0.08, blowerZ);
  const scoopHousing = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.12, 0.30), chromeMat);
  scoopHousing.position.set(blowerX, 0.21, blowerZ + 0.04);
  [-0.085, 0, 0.085].forEach((bx) => {
    const butterfly = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.04, 12), valveRedMat);
    butterfly.rotation.x = Math.PI / 2;
    butterfly.position.set(bx, 0.21, blowerZ + 0.195);
    superchargerBlower.add(butterfly);
  });
  const driveBelt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.04), carbonMat);
  driveBelt.position.set(0, 0.05, blowerZ + 0.23);
  superchargerBlower.add(blowerCase, scoopHousing, driveBelt);
  superchargerBlower.visible = false;
  hoodPivot.add(superchargerBlower);

  // Twin Brushed-Steel Hood-Exit Wastegate Dump Pipes
  const hoodExitExhaust = new THREE.Group();
  [-0.24, 0.24].forEach((hx) => {
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.025, 12), carbonMat);
    flange.position.set(hx, 0.028, hoodLen * 0.58);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.18, 12), chromeMat);
    pipe.position.set(hx, 0.085, hoodLen * 0.56);
    pipe.rotation.x = -0.28;
    hoodExitExhaust.add(flange, pipe);
  });
  hoodExitExhaust.visible = false;
  hoodPivot.add(hoodExitExhaust);

  bodyGroup.add(hoodPivot);
  detachableParts.hood = hoodPivot;
  if (isPlayer) {
    panelPivots.hood = { group: hoodPivot, axis: 'x', openAngle: -0.96, current: 0 };
  }

  // Rear Cargo Trunk / Engine Cover Compartment Details
  const rearBayZ = (!isPickup ? (-spec.halfL + 0.24 + trunkHingeZ) * 0.5 : -spec.halfL + 0.45);
  const rearBayLen = Math.max(0.42, Math.abs(-spec.halfL + 0.22 - trunkHingeZ) * 0.72);
  if (!isPickup) {
    addRounded(bodyGroup, spec.halfW * 1.18, 0.06, rearBayLen, 0, yBot + 0.22, rearBayZ, interiorMat, false, 0.015);
    if (isValkyrie) {
      // Exposed Cosworth 6.5L NA V12 with 12 trumpet intake stacks & gold heat shielding
      addRounded(bodyGroup, 0.58, 0.26, rearBayLen * 0.85, 0, yBot + 0.36, rearBayZ, valveGoldMat, false, 0.025);
      [-0.18, 0.18].forEach((vx) => {
        for (let cyl = 0; cyl < 6; cyl++) {
          const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.11, 8), chromeMat);
          stack.position.set(vx, yBot + 0.52, rearBayZ + rearBayLen * 0.32 - cyl * 0.09);
          bodyGroup.add(stack);
        }
      });
    } else if (spec.id === 'chiron_ss') {
      // 8.0L Quad-Turbo W16 in anodized Bugatti blue/carbon
      const w16Mat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.28, metalness: 0.65 });
      addRounded(bodyGroup, 0.72, 0.28, rearBayLen * 0.88, 0, yBot + 0.38, rearBayZ, carbonMat, false, 0.025);
      [-0.22, 0.22].forEach((wx) => {
        addRounded(bodyGroup, 0.18, 0.12, rearBayLen * 0.76, wx, yBot + 0.54, rearBayZ, w16Mat, false, 0.02);
      });
    } else if (spec.id === 'amg_one') {
      // 1.6L F1 V6 Hybrid carbon airbox + orange MGU-H cables
      addRounded(bodyGroup, 0.52, 0.24, rearBayLen * 0.82, 0, yBot + 0.36, rearBayZ, carbonMat, false, 0.025);
      addRounded(bodyGroup, 0.24, 0.14, rearBayLen * 0.55, 0, yBot + 0.50, rearBayZ + 0.05, alloyMat, false, 0.02);
      [-0.22, 0.22].forEach((ox) => {
        addRounded(bodyGroup, 0.03, 0.03, rearBayLen * 0.6, ox, yBot + 0.46, rearBayZ, hvOrangeMat, false, 0.008);
      });
    } else {
      // Luggage cargo well + spare tire cover + amp rack / AE86 rear strut bar
      const spareWell = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 16), carbonMat);
      spareWell.position.set(0, yBot + 0.27, rearBayZ - 0.04);
      bodyGroup.add(spareWell);
      addRounded(bodyGroup, 0.32, 0.07, 0.18, 0.34, yBot + 0.29, rearBayZ + 0.06, alloyMat, false, 0.01);
      if (isAe86) {
        const rearBrace = new THREE.Mesh(new THREE.BoxGeometry(spec.halfW * 1.38, 0.03, 0.04), alloyMat);
        rearBrace.position.set(0, yBot + 0.44, rearBayZ + 0.08);
        bodyGroup.add(rearBrace);
      }
    }
  }

  // Dynamic Visible Tuning Mods inside Engine Bay / Trunk (toggled via syncEngineMods)
  const turboPositions: Array<[number, number, number]> = isMidEngine
    ? [
        [0.32, yBot + 0.46, rearBayZ + 0.12],
        [-0.32, yBot + 0.46, rearBayZ + 0.12],
        [0.34, yBot + 0.46, rearBayZ - 0.12],
        [-0.34, yBot + 0.46, rearBayZ - 0.12],
      ]
    : [
        [0.26, yBeltF - 0.14, engZ + 0.12],
        [-0.26, yBeltF - 0.14, engZ + 0.12],
        [0.29, yBeltF - 0.14, engZ - 0.10],
        [-0.29, yBeltF - 0.14, engZ - 0.10],
      ];
  const turbos: THREE.Object3D[] = turboPositions.map(([tx, ty, tz]) => {
    const tGrp = new THREE.Group();
    tGrp.position.set(tx, ty, tz);
    const housing = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.030, 8, 16), chromeMat);
    const hotSide = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.025, 8, 14), hvOrangeMat);
    hotSide.position.z = -0.055;
    const inletCone = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.052, 0.08, 10), valveRedMat);
    inletCone.rotation.x = Math.PI / 2;
    inletCone.position.z = 0.065;
    tGrp.add(housing, hotSide, inletCone);
    bodyGroup.add(tGrp);
    return tGrp;
  });

  const intercooler = new THREE.Group();
  addRounded(intercooler, spec.halfW * 0.84, 0.18, 0.075, 0, yBot + 0.25, hoodNoseZ - 0.10, chromeMat, false, 0.01);
  [-spec.halfW * 0.42, spec.halfW * 0.42].forEach((cx) => {
    addRounded(intercooler, 0.065, 0.065, 0.10, cx, yBot + 0.27, hoodNoseZ - 0.13, couplerBlueMat, false, 0.01);
  });
  bodyGroup.add(intercooler);

  const boostPipes = new THREE.Group();
  const pipeZ = isMidEngine ? rearBayZ : engZ;
  const pipeY = isMidEngine ? yBot + 0.50 : yBeltF - 0.11;
  [-0.22, 0.22].forEach((px) => {
    const pRun = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, isMidEngine ? 0.36 : hoodLen * 0.46, 10), chromeMat);
    pRun.rotation.x = Math.PI / 2;
    pRun.position.set(px, pipeY, pipeZ + 0.06);
    const coupler = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.07, 10), couplerBlueMat);
    coupler.rotation.x = Math.PI / 2;
    coupler.position.set(px, pipeY, pipeZ - 0.04);
    boostPipes.add(pRun, coupler);
  });
  bodyGroup.add(boostPipes);

  const intakeUpgrade = new THREE.Group();
  const intakePlenum = addRounded(
    intakeUpgrade,
    0.34,
    0.065,
    isMidEngine ? 0.36 : hoodLen * 0.44,
    0,
    isMidEngine ? yBot + 0.56 : yBeltF - 0.085,
    pipeZ,
    valveGoldMat,
    false,
    0.015
  );
  const tiBrace = new THREE.Mesh(new THREE.BoxGeometry(spec.halfW * 1.10, 0.026, 0.042), valveRedMat);
  tiBrace.position.set(0, yBeltF - 0.05, hoodHingeZ + 0.12);
  intakeUpgrade.add(intakePlenum, tiBrace);
  bodyGroup.add(intakeUpgrade);

  const nosBottle = new THREE.Group();
  const nosX = isPickup ? 0.34 : isMidEngine ? 0.24 : -0.34;
  const nosY = isPickup ? yBot + 0.62 : isMidEngine ? yBeltF - 0.14 : yBot + 0.34;
  const nosZ = isPickup ? doorRearZ - 0.45 : isMidEngine ? engZ + 0.04 : rearBayZ + 0.04;
  const bottleBody = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.28, 14), nosBlueMat);
  bottleBody.rotation.z = Math.PI / 2;
  bottleBody.position.set(nosX, nosY, nosZ);
  const bottleValve = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.06, 10), chromeMat);
  bottleValve.rotation.z = Math.PI / 2;
  bottleValve.position.set(nosX + 0.16, nosY, nosZ);
  nosBottle.add(bottleBody, bottleValve);
  bodyGroup.add(nosBottle);

  const engineMods: VehicleEngineMods = {
    turbos,
    intercooler,
    intakeUpgrade,
    boostPipes,
    nosBottle,
  };

  const trunkPivot = new THREE.Group();
  if (isPickup) {
    trunkPivot.position.set(0, yBot + (isCybertruck ? 0.44 : 0.54), trunkHingeZ);
    addRounded(trunkPivot, spec.halfW * 1.88, isCybertruck ? 0.56 : 0.48, 0.12, 0, isCybertruck ? 0.27 : 0.23, 0, paintMat, true, 0.02);
    if (isCybertruck) {
      addRounded(trunkPivot, spec.halfW * 1.82, 0.045, 0.14, 0, 0.48, -0.02, brakeLightMat, true, 0.01);
    }
    bodyGroup.add(trunkPivot);
    if (isPlayer) {
      panelPivots.trunk = { group: trunkPivot, axis: 'x', openAngle: -1.45, current: 0 };
    }
  } else if (isSuv || isHatch) {
    const gateH = Math.max(0.45, roofH - yBot - 0.20);
    const gateBackZ = -spec.halfL + 0.10;
    const gateSpanZ = Math.max(0.22, trunkHingeZ - gateBackZ);
    const gateLen = Math.hypot(gateH, gateSpanZ);
    const gateSlope = Math.atan2(gateSpanZ, gateH);
    const gateW = (spec.halfW - bodysideTumble * 0.52) * 1.90;

    trunkPivot.position.set(0, roofH - 0.01, trunkHingeZ);
    // Lower sculpted metal liftgate decklid (bottom 52% only — upper window opening stays transparent!)
    const gateLower = addRounded(
      trunkPivot,
      gateW,
      gateLen * 0.52,
      0.085,
      0,
      -gateH * 0.74,
      -gateSpanZ * 0.74,
      paintMat,
      true,
      0.02
    );
    gateLower.rotation.x = gateSlope;

    // Upper window frame stiles (left/right pillars + top header) framing clear rear windshield glass
    [-1, 1].forEach((s) => {
      const stile = addRounded(
        trunkPivot,
        0.085,
        gateLen * 0.48,
        0.075,
        s * (gateW * 0.46),
        -gateH * 0.24,
        -gateSpanZ * 0.24,
        isMaybach && twoToneMat ? twoToneMat : paintMat,
        true,
        0.012
      );
      stile.rotation.x = gateSlope;
    });
    const gateHeader = addRounded(
      trunkPivot,
      gateW * 0.94,
      0.095,
      0.075,
      0,
      -gateH * 0.04,
      -gateSpanZ * 0.04,
      isMaybach && twoToneMat ? twoToneMat : paintMat,
      true,
      0.012
    );
    gateHeader.rotation.x = gateSlope;

    const gateUpperGlass = addRounded(
      trunkPivot,
      gateW * 0.84,
      gateLen * 0.44,
      0.032,
      0,
      -gateH * 0.25,
      -gateSpanZ * 0.25,
      glassMat,
      false,
      0.01
    );
    gateUpperGlass.rotation.x = gateSlope;
    gateUpperGlass.userData.detachPart = 'rearGlass';
    detachableParts.rearGlass = gateUpperGlass;
    bodyGroup.add(trunkPivot);
    if (isPlayer) {
      panelPivots.trunk = { group: trunkPivot, axis: 'x', openAngle: 1.32, current: 0 };
    }
  } else {
    const trunkLen = Math.max(0.45, Math.abs(-spec.halfL + 0.06 - trunkHingeZ));
    trunkPivot.position.set(0, yBeltR, trunkHingeZ);
    addSculpted(
      trunkPivot,
      (spec.halfW - bodysideTumble * 0.48) * 1.93,
      0.105,
      trunkLen + 0.07,
      0,
      -0.025,
      -trunkLen * 0.5,
      paintMat,
      {
        crownX: 0.045,
        crownZ: 0.025,
        taperFront: 0.04,
        taperRear: isHyper ? 0.18 : 0.10,
        dropRear: isHyper ? 0.09 : 0.045,
        segX: 12,
        segZ: 8,
      },
      true
    );
    if (isHyper) {
      addRounded(
        trunkPivot,
        spec.halfW * 0.82,
        0.04,
        trunkLen * 0.62,
        0,
        0.035,
        -trunkLen * 0.46,
        glassMat,
        false,
        0.015
      );
    }
    bodyGroup.add(trunkPivot);
    if (isPlayer) {
      panelPivots.trunk = { group: trunkPivot, axis: 'x', openAngle: 0.82, current: 0 };
    }
  }

  // Wrap-around Front & Rear Bumpers (clamped strictly clear of wheel arches so bumpers NEVER clip tires!)
  const frontBumperGroup = new THREE.Group();
  frontBumperGroup.userData.detachPart = 'bumperF';
  bodyGroup.add(frontBumperGroup);
  detachableParts.bumperF = frontBumperGroup;

  const bumperMat = isAe86 && twoToneMat ? twoToneMat : isPickup ? carbonMat : paintMat;
  const frontBumperH = isPickup ? 0.36 : Math.max(0.32, yBeltF - yBot - 0.03);
  const frontTireLeadZ = frontAxleZ + wheelR + 0.075;
  const maxFbSpan = Math.max(0.18, spec.halfL - frontTireLeadZ);
  const fbDepth = Math.min(isPickup ? 0.32 : 0.36, maxFbSpan * 1.32);
  const fbWrap = Math.min(isCybertruck ? 0.04 : isPickup ? 0.03 : isHyper ? 0.16 : 0.13, maxFbSpan * 0.42);
  const fbPosZ = Math.max(frontTireLeadZ + fbDepth * 0.5 + fbWrap * 0.72, spec.halfL - fbDepth * 0.36);

  const fbGeo = AutomotiveSurfaceBuilder.createWrapBumperGeometry(
    spec.halfW * (isPickup ? 1.98 : 1.94),
    frontBumperH,
    fbDepth,
    fbWrap,
    isCybertruck ? 0.06 : isPickup ? 0.0 : 0.08,
    18,
    5,
    bodysideTaperF * 0.52
  );
  addPart(frontBumperGroup, fbGeo, bumperMat, 0, yBot + frontBumperH * 0.5, fbPosZ, true);

  if (isPolice) {
    // Heavy-duty police front bull push-bar mounted on front bumper
    [-0.38, 0.38].forEach((px) => {
      addRounded(frontBumperGroup, 0.075, 0.44, 0.16, px, yBot + 0.25, spec.halfL + 0.12, carbonMat, true, 0.015);
    });
    addRounded(frontBumperGroup, 0.92, 0.065, 0.08, 0, yBot + 0.40, spec.halfL + 0.17, carbonMat, true, 0.015);
    addRounded(frontBumperGroup, 0.92, 0.065, 0.08, 0, yBot + 0.20, spec.halfL + 0.17, carbonMat, true, 0.015);
  }

  const rearBumperGroup = new THREE.Group();
  rearBumperGroup.userData.detachPart = 'bumperR';
  bodyGroup.add(rearBumperGroup);
  detachableParts.bumperR = rearBumperGroup;

  if (isPickup) {
    const upperNoseH = yBeltF - (yBot + frontBumperH) + 0.02;
    addRounded(
      frontBumperGroup,
      spec.halfW * 1.92,
      upperNoseH,
      0.26,
      0,
      yBot + frontBumperH + upperNoseH * 0.5 - 0.01,
      spec.halfL - 0.14,
      paintMat,
      true,
      0.03
    );
    addRounded(
      rearBumperGroup,
      spec.halfW * 1.96,
      0.28,
      0.28,
      0,
      yBot + 0.14,
      -spec.halfL + 0.06,
      carbonMat,
      true,
      0.03
    );
    if (!isCybertruck) {
      addRounded(
        rearBumperGroup,
        spec.halfW * 1.72,
        0.06,
        0.24,
        0,
        yBot + 0.29,
        -spec.halfL + 0.04,
        alloyMat,
        true,
        0.01
      );
    }
  } else {
    const rearBumperH = Math.max(0.34, yBeltR - yBot);
    const rearTireTrailZ = rearAxleZ - wheelR - 0.075;
    const maxRbSpan = Math.max(0.18, Math.abs(-spec.halfL - rearTireTrailZ));
    const rbDepth = Math.min(0.34, maxRbSpan * 1.30);
    const rbWrap = Math.min(0.12, maxRbSpan * 0.40);
    const rbPosZ = Math.min(rearTireTrailZ - rbDepth * 0.5 - rbWrap * 0.72, -spec.halfL + rbDepth * 0.36);

    const rbGeo = AutomotiveSurfaceBuilder.createWrapBumperGeometry(
      spec.halfW * 1.94,
      rearBumperH,
      rbDepth,
      rbWrap,
      0.04,
      16,
      5,
      bodysideTaperR * 0.52
    );
    const rbMesh = addPart(rearBumperGroup, rbGeo, bumperMat, 0, yBot + rearBumperH * 0.5, rbPosZ, true);
    rbMesh.rotation.y = Math.PI;
  }

  const d: DetailDims = {
    yBot,
    yBeltF,
    yBeltR,
    roofH,
    roofMidZ,
    roofLen,
    roofRearZ,
    roofWidth,
    doorFrontZ,
    doorRearZ,
    frontAxleZ,
    rearAxleZ,
    wheelR,
    frontBumperH,
    isPickup,
    isSuv,
    isHyper,
  };

  const hlY = isCybertruck ? d.yBeltF - 0.18 : d.isPickup ? d.yBeltF - 0.24 : d.yBeltF - 0.14;
  const tlY = isCybertruck ? d.yBot + 0.88 : d.isPickup ? d.yBot + 0.58 : d.yBeltR - 0.14;
  const headlightSpots: THREE.SpotLight[] = [];
  const headlightBeams: THREE.Mesh[] = [];
  const popupHeadlightPivots: THREE.Group[] = [];

  const hlLeftGrp = new THREE.Group();
  hlLeftGrp.userData.detachPart = 'headlightL';
  const hlRightGrp = new THREE.Group();
  hlRightGrp.userData.detachPart = 'headlightR';
  const tlLeftGrp = new THREE.Group();
  tlLeftGrp.userData.detachPart = 'taillightL';
  const tlRightGrp = new THREE.Group();
  tlRightGrp.userData.detachPart = 'taillightR';
  bodyGroup.add(hlLeftGrp, hlRightGrp, tlLeftGrp, tlRightGrp);
  detachableParts.headlightL = hlLeftGrp;
  detachableParts.headlightR = hlRightGrp;
  detachableParts.taillightL = tlLeftGrp;
  detachableParts.taillightR = tlRightGrp;

  if (isCybertruck) {
    // Cybertruck split left/right front DRL lightbar + lower bumper fog pods (individually detachable!)
    addRounded(hlLeftGrp, spec.halfW * 0.94, 0.045, 0.12, spec.halfW * 0.48, hlY, spec.halfL - 0.02, drlMat, true, 0.01);
    addRounded(hlRightGrp, spec.halfW * 0.94, 0.045, 0.12, -spec.halfW * 0.48, hlY, spec.halfL - 0.02, drlMat, true, 0.01);
    [-spec.halfW * 0.68, spec.halfW * 0.68].forEach((lx) => {
      const grp = lx > 0 ? hlLeftGrp : hlRightGrp;
      addRounded(grp, 0.24, 0.055, 0.10, lx, d.yBot + 0.22, spec.halfL + 0.01, headlightMat, true, 0.01);
    });
  } else if (isAe86) {
    // Classic AE86 Trueno retractable pop-up headlights + rectangular lower amber indicators & brick taillights
    [-spec.halfW * 0.65, spec.halfW * 0.65].forEach((lx) => {
      const hGrp = lx > 0 ? hlLeftGrp : hlRightGrp;
      const tGrp = lx > 0 ? tlLeftGrp : tlRightGrp;
      const popPivot = new THREE.Group();
      popPivot.position.set(lx, d.yBeltF - 0.04, spec.halfL - 0.28);
      addRounded(popPivot, 0.28, 0.085, 0.22, 0, 0.02, 0.10, paintMat, true, 0.015);
      addRounded(popPivot, 0.24, 0.075, 0.04, 0, 0.01, 0.20, headlightMat, true, 0.01);
      hGrp.add(popPivot);
      popupHeadlightPivots.push(popPivot);

      addRounded(hGrp, 0.22, 0.048, 0.06, lx, d.yBot + 0.24, spec.halfL + 0.01, amberMat, true, 0.01);
      addRounded(tGrp, 0.44, 0.11, 0.09, lx, tlY, -spec.halfL + 0.04, brakeLightMat, true, 0.015);
    });
  }

  [-spec.halfW * 0.68, spec.halfW * 0.68].forEach((lx) => {
    const s = Math.sign(lx);
    const hGrp = s > 0 ? hlLeftGrp : hlRightGrp;
    const tGrp = s > 0 ? tlLeftGrp : tlRightGrp;
    if (isCybertruck || isAe86) {
      // Headlight meshes handled above for Cybertruck lightbar & AE86 pop-ups
    } else if (spec.id === 'g63_6x6') {
      addRounded(hGrp, 0.34, 0.32, 0.08, lx, hlY, spec.halfL - 0.01, carbonMat, true, 0.02);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.018, 10, 24), drlMat);
      halo.position.set(lx, hlY, spec.halfL + 0.036);
      halo.userData.isBodywork = true;
      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 18), headlightMat);
      bulb.rotation.x = Math.PI / 2;
      bulb.position.set(lx, hlY, spec.halfL + 0.02);
      bulb.userData.isBodywork = true;
      hGrp.add(halo, bulb);

      addRounded(hGrp, 0.085, 0.065, 0.19, lx * 1.16, d.yBeltF + 0.035, spec.halfL - 0.32, carbonMat, true, 0.015);
      addRounded(hGrp, 0.075, 0.038, 0.16, lx * 1.16, d.yBeltF + 0.065, spec.halfL - 0.32, amberMat, true, 0.012);
      addRounded(tGrp, 0.28, 0.11, 0.09, lx * 1.14, tlY, -spec.halfL + 0.08, brakeLightMat, true, 0.02);
    } else if (spec.id === 'chiron_ss') {
      addRounded(hGrp, 0.42, 0.095, 0.14, lx, hlY, spec.halfL - 0.05, carbonMat, true, 0.02);
      for (let q = 0; q < 4; q++) {
        addRounded(hGrp, 0.062, 0.045, 0.05, lx + (q - 1.5) * 0.09, hlY, spec.halfL + 0.01, headlightMat, true, 0.01);
      }
    } else if (spec.id === 'bmw_5') {
      addRounded(hGrp, 0.40, 0.095, 0.14, lx, hlY, spec.halfL - 0.05, carbonMat, true, 0.025);
      [-0.08, 0.08].forEach((ox) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 8, 16), drlMat);
        ring.position.set(lx + ox, hlY, spec.halfL + 0.015);
        ring.userData.isBodywork = true;
        hGrp.add(ring);
      });
      addRounded(tGrp, 0.48, 0.10, 0.12, lx, tlY, -spec.halfL + 0.04, brakeLightMat, true, 0.02);
    } else if (spec.id === 'range_rover') {
      addRounded(hGrp, 0.38, 0.10, 0.14, lx, hlY, spec.halfL - 0.04, headlightMat, true, 0.02);
      addRounded(tGrp, 0.11, 0.48, 0.10, lx * 1.15, tlY - 0.05, -spec.halfL + 0.04, brakeLightMat, true, 0.02);
    } else {
      // Sculpted dark headlamp housing bucket + twin projector LEDs + crisp DRL signature + sculpted taillight bezel
      const hlBucket = addRounded(hGrp, 0.39, 0.10, 0.11, lx, hlY, spec.halfL - 0.075, carbonMat, true, 0.025);
      hlBucket.rotation.y = s * 0.24;
      const hl = addRounded(hGrp, 0.35, 0.068, 0.11, lx, hlY + 0.006, spec.halfL - 0.055, headlightMat, true, 0.025);
      hl.rotation.y = s * 0.24;
      const drl = addRounded(hGrp, 0.38, 0.020, 0.125, lx, hlY - 0.040, spec.halfL - 0.048, drlMat, true, 0.008);
      drl.rotation.y = s * 0.24;
      const tlBezel = addRounded(tGrp, 0.48, 0.105, 0.09, lx, tlY, -spec.halfL + 0.055, carbonMat, true, 0.02);
      tlBezel.rotation.y = -s * 0.16;
      const tl = addRounded(tGrp, 0.44, 0.072, 0.105, lx, tlY, -spec.halfL + 0.042, brakeLightMat, true, 0.02);
      tl.rotation.y = -s * 0.16;
    }

    if (isPlayer) {
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(1.05, 8.5, 14, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#fef9c3',
          transparent: true,
          opacity: 0.042,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        })
      );
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(lx, hlY - 0.14, spec.halfL + 4.35);
      beam.visible = false;
      bodyGroup.add(beam);
      headlightBeams.push(beam);

      if (!isSoftwareGl) {
        const spot = new THREE.SpotLight('#fffbeb', 1.8, 42, Math.PI / 5, 0.45, 1.4);
        spot.position.set(lx, hlY, spec.halfL + 0.2);
        spot.target.position.set(lx, hlY - 0.6, spec.halfL + 18);
        bodyGroup.add(spot);
        bodyGroup.add(spot.target);
        headlightSpots.push(spot);
      }
    }
  });

  if (!d.isPickup) {
    addSculpted(bodyGroup, spec.halfW * 1.48, 0.16, 0.16, 0, d.yBot + 0.09, -spec.halfL + 0.01, carbonMat, { segX: 4, segZ: 2 }, true);
    [-0.40, -0.14, 0.14, 0.40].forEach((dx) => {
      addRounded(bodyGroup, 0.024, 0.14, 0.18, dx, d.yBot + 0.08, -spec.halfL - 0.01, carbonMat, true, 0.008);
    });
  }
  // Sculpted front/rear license plates for lifelike proportion
  addRounded(bodyGroup, 0.46, 0.11, 0.03, 0, d.yBot + 0.24, spec.halfL + 0.025, chromeMat, true, 0.008);
  addRounded(bodyGroup, 0.46, 0.11, 0.03, 0, d.yBot + 0.34, -spec.halfL - 0.015, chromeMat, true, 0.008);

  [-0.26, 0.24].forEach((wx) => {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.018, 0.022), carbonMat);
    wiper.position.set(wx, d.yBeltF + 0.01, d.doorFrontZ + 0.08);
    wiper.rotation.y = 0.14;
    bodyGroup.add(wiper);
  });

  switch (spec.id) {
    case 'amg_one': {
      // Mercedes-AMG ONE: F1 roof air scoop + full-length dorsal shark fin + active rear wing + Petronas aero accents
      addSculpted(
        bodyGroup,
        0.30,
        0.16,
        0.68,
        0,
        d.roofH + 0.055,
        -0.14,
        carbonMat,
        { crownX: 0.04, taperFront: 0.14, taperRear: 0.24, segX: 4, segZ: 4 },
        true
      );
      // Carbon roof intake opening lip
      addRounded(bodyGroup, 0.22, 0.08, 0.08, 0, d.roofH + 0.075, 0.16, interiorMat, false, 0.01);
      // Continuous F1 dorsal shark fin running from roof scoop to rear decklid
      const finMesh = addSculpted(
        bodyGroup,
        0.036,
        0.24,
        1.14,
        0,
        d.yBeltR + 0.16,
        -1.08,
        carbonMat,
        { dropRear: 0.08, segX: 2, segZ: 6 },
        true
      );
      finMesh.rotation.x = 0.08;

      // Active 2-element swan-neck rear wing with endplates (detachable)
      const spoilerGroup = new THREE.Group();
      spoilerGroup.userData.detachPart = 'spoiler';
      bodyGroup.add(spoilerGroup);
      detachableParts.spoiler = spoilerGroup;
      addRounded(spoilerGroup, spec.halfW * 1.88, 0.042, 0.28, 0, d.yBeltR + 0.30, -spec.halfL + 0.26, carbonMat, true, 0.01);
      addRounded(spoilerGroup, spec.halfW * 1.82, 0.032, 0.12, 0, d.yBeltR + 0.35, -spec.halfL + 0.16, carbonMat, true, 0.008);
      [-spec.halfW * 0.94, spec.halfW * 0.94].forEach((epX) => {
        addRounded(spoilerGroup, 0.025, 0.16, 0.34, epX, d.yBeltR + 0.31, -spec.halfL + 0.24, carbonMat, true, 0.008);
      });
      [-0.42, 0.42].forEach((sx) => {
        addRounded(spoilerGroup, 0.04, 0.24, 0.14, sx, d.yBeltR + 0.17, -spec.halfL + 0.28, carbonMat, true, 0.008);
      });

      // Lower front carbon splitter + Petronas Teal pinstripe + integrated front A-frame intake
      addSculpted(
        bodyGroup,
        spec.halfW * 1.86,
        0.055,
        0.24,
        0,
        d.yBot + 0.01,
        spec.halfL - 0.04,
        carbonMat,
        { taperFront: 0.12, segX: 8, segZ: 2 },
        true
      );
      addRounded(bodyGroup, spec.halfW * 1.76, 0.018, 0.08, 0, d.yBot + 0.04, spec.halfL + 0.05, petronasMat, true, 0.005);
      addSculpted(
        bodyGroup,
        spec.halfW * 1.32,
        d.frontBumperH * 0.56,
        0.10,
        0,
        d.yBot + d.frontBumperH * 0.42,
        spec.halfL - 0.03,
        carbonMat,
        { taperFront: 0.12, segX: 6, segZ: 2 },
        true
      );

      // Nose Mercedes 3-pointed star emblem flush on front fascia
      const starRing = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.011, 8, 20), chromeMat);
      starRing.rotation.x = -0.35;
      starRing.position.set(0, d.yBeltF - 0.11, spec.halfL - 0.12);
      starRing.userData.isBodywork = true;
      bodyGroup.add(starRing);
      [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].forEach((a) => {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.064, 0.011), chromeMat);
        sp.position.set(Math.sin(a) * 0.03, d.yBeltF - 0.11 + Math.cos(a) * 0.03, spec.halfL - 0.115);
        sp.rotation.z = -a;
        sp.userData.isBodywork = true;
        bodyGroup.add(sp);
      });

      // Side F1 intake pods, Petronas rocker accent, front canards & active front-fender louver gills
      [-1, 1].forEach((side) => {
        addRounded(bodyGroup, 0.12, 0.28, 0.88, side * (spec.halfW - 0.01), d.yBot + 0.26, d.doorRearZ - 0.16, carbonMat, true, 0.02);
        addRounded(bodyGroup, 0.04, 0.022, 1.56, side * (spec.halfW + 0.02), d.yBot + 0.08, (d.doorFrontZ + d.doorRearZ) * 0.5, petronasMat, true, 0.008);
        addRounded(bodyGroup, 0.13, 0.025, 0.28, side * (spec.halfW + 0.02), d.yBot + 0.22, spec.halfL - 0.26, carbonMat, true, 0.008);
        for (let lv = 0; lv < 4; lv++) {
          const louver = addRounded(
            bodyGroup,
            0.16,
            0.016,
            0.05,
            side * (spec.halfW - 0.25),
            d.yBeltF - 0.038 - lv * 0.004,
            d.frontAxleZ + 0.18 - lv * 0.10,
            carbonMat,
            true,
            0.004
          );
          louver.rotation.x = 0.08;
        }
      });

      // Horizontal AMG LED tailbar + F1 center round exhaust + twin lower tips inside carbon venturi diffuser
      addRounded(bodyGroup, spec.halfW * 1.56, 0.032, 0.08, 0, tlY, -spec.halfL + 0.02, brakeLightMat, true, 0.01);
      const f1Pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.16, 18), chromeMat);
      f1Pipe.rotation.x = Math.PI / 2;
      f1Pipe.position.set(0, d.yBot + 0.30, -spec.halfL - 0.01);
      f1Pipe.userData.isBodywork = true;
      bodyGroup.add(f1Pipe);
      [-0.14, 0.14].forEach((tx) => {
        const subPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.15, 12), chromeMat);
        subPipe.rotation.x = Math.PI / 2;
        subPipe.position.set(tx, d.yBot + 0.17, -spec.halfL - 0.01);
        subPipe.userData.isBodywork = true;
        bodyGroup.add(subPipe);
      });
      break;
    }
    case 'g63_6x6': {
      const grilleY = d.yBeltF - 0.24;
      addRounded(bodyGroup, 0.94, 0.34, 0.10, 0, grilleY, spec.halfL - 0.01, carbonMat, true, 0.02);
      for (let gx = -0.38; gx <= 0.38; gx += 0.095) {
        addRounded(bodyGroup, 0.020, 0.30, 0.11, gx, grilleY, spec.halfL + 0.005, chromeMat, true, 0.005);
      }
      const starRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 10, 22), chromeMat);
      starRing.position.set(0, grilleY, spec.halfL + 0.065);
      starRing.userData.isBodywork = true;
      bodyGroup.add(starRing);

      addRounded(bodyGroup, 1.15, 0.14, 0.24, 0, d.yBot - 0.02, spec.halfL + 0.02, alloyMat, true, 0.02);
      const bullBar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 10, 24, Math.PI), chromeMat);
      bullBar.scale.set(1.55, 0.85, 1.0);
      bullBar.position.set(0, d.yBot + 0.28, spec.halfL + 0.14);
      bullBar.userData.isBodywork = true;
      bodyGroup.add(bullBar);

      addRounded(bodyGroup, d.roofWidth * 0.96, 0.10, 0.24, 0, d.roofH + 0.05, d.roofMidZ + d.roofLen * 0.46, carbonMat, true, 0.02);
      [-0.44, 0.44].forEach((lx) => {
        addRounded(bodyGroup, 0.62, 0.045, 0.12, lx, d.roofH + 0.055, d.roofMidZ + d.roofLen * 0.54, headlightMat, true, 0.01);
      });

      [-1, 1].forEach((side) => {
        addRounded(bodyGroup, 0.04, 0.055, spec.halfL * 1.88, side * (spec.halfW + 0.005), d.yBeltF - 0.18, 0, carbonMat, true, 0.01);
        [1.72, -0.82, -2.05].forEach((az) => {
          const flare = new THREE.Mesh(new THREE.TorusGeometry(d.wheelR + 0.065, 0.088, 10, 24, Math.PI * 0.96), carbonMat);
          flare.rotation.y = Math.PI / 2;
          flare.rotation.z = Math.PI * 0.02;
          flare.position.set(side * (spec.halfW + 0.045), d.wheelR, az);
          flare.userData.isBodywork = true;
          bodyGroup.add(flare);
        });
        addRounded(bodyGroup, 0.20, 0.055, 1.58, side * (spec.halfW + 0.06), d.yBot - 0.04, (d.doorFrontZ + d.doorRearZ) * 0.5, alloyMat, true, 0.015);
        [-0.10, 0.08].forEach((ez) => {
          const sidePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.26, 12), chromeMat);
          sidePipe.rotation.z = Math.PI / 2;
          sidePipe.position.set(side * (spec.halfW + 0.08), d.yBot - 0.05, d.doorRearZ + ez);
          sidePipe.userData.isBodywork = true;
          bodyGroup.add(sidePipe);
        });
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.72, 12), chromeMat);
        post.position.set(side * (spec.halfW * 0.78), d.yBeltR + 0.20, d.doorRearZ - 0.16);
        post.userData.isBodywork = true;
        const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.95, 10), chromeMat);
        brace.rotation.x = 0.75;
        brace.position.set(side * (spec.halfW * 0.78), d.yBeltR + 0.20, d.doorRearZ - 0.52);
        brace.userData.isBodywork = true;
        bodyGroup.add(post, brace);
      });
      const topRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, spec.halfW * 1.60, 12), chromeMat);
      topRoll.rotation.z = Math.PI / 2;
      topRoll.position.set(0, d.yBeltR + 0.55, d.doorRearZ - 0.16);
      topRoll.userData.isBodywork = true;
      bodyGroup.add(topRoll);
      break;
    }
    case 'supra_mk5': {
      addRounded(bodyGroup, 0.52, d.frontBumperH * 0.46, 0.14, 0, d.yBot + d.frontBumperH * 0.34, spec.halfL + 0.02, carbonMat, true, 0.03);
      addRounded(bodyGroup, 0.16, 0.065, 0.06, 0, d.yBot + 0.16, -spec.halfL - 0.01, brakeLightMat, true, 0.01);
      const supraWing = addRounded(bodyGroup, spec.halfW * 1.56, 0.05, 0.22, 0, d.yBeltR + 0.14, -spec.halfL + 0.24, carbonMat, true, 0.01);
      supraWing.userData.detachPart = 'spoiler';
      detachableParts.spoiler = supraWing;
      [-1, 1].forEach((side) => {
        addRounded(bodyGroup, 0.38, d.frontBumperH * 0.42, 0.14, side * spec.halfW * 0.58, d.yBot + d.frontBumperH * 0.34, spec.halfL - 0.02, carbonMat, true, 0.03);
        addSculpted(bodyGroup, 0.16, 0.22, 0.76, side * (spec.halfW + 0.01), d.yBeltR - 0.08, d.rearAxleZ + 0.12, paintMat, { crownX: 0.048, crownZ: 0.03, segX: 4, segZ: 6 }, true);
        addRounded(bodyGroup, 0.06, 0.26, 0.18, side * (spec.halfW + 0.01), d.yBot + 0.34, d.doorRearZ + 0.04, carbonMat, true, 0.015);
      });
      break;
    }
    case 'rsq8': {
      addRounded(bodyGroup, spec.halfW * 1.02, d.frontBumperH * 0.66, 0.12, 0, d.yBot + d.frontBumperH * 0.48, spec.halfL + 0.02, carbonMat, true, 0.06);
      addRounded(bodyGroup, spec.halfW * 1.08, d.frontBumperH * 0.70, 0.09, 0, d.yBot + d.frontBumperH * 0.48, spec.halfL + 0.01, alloyMat, true, 0.07);
      [-0.12, -0.04, 0.04, 0.12].forEach((rx) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 16), chromeMat);
        ring.position.set(rx, d.yBot + d.frontBumperH * 0.66, spec.halfL + 0.09);
        ring.userData.isBodywork = true;
        bodyGroup.add(ring);
      });
      addRounded(bodyGroup, spec.halfW * 1.56, 0.038, 0.10, 0, tlY, -spec.halfL + 0.03, brakeLightMat, true, 0.01);
      [-d.roofWidth * 0.42, d.roofWidth * 0.42].forEach((rx) => {
        addRounded(bodyGroup, 0.04, 0.055, d.roofLen * 0.84, rx, d.roofH + 0.06, d.roofMidZ, carbonMat, true, 0.015);
      });
      break;
    }
    case 'chiron_ss': {
      const horseShoe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.14, 24), carbonMat);
      horseShoe.rotation.x = Math.PI / 2;
      horseShoe.scale.set(0.88, 1.0, 1.38);
      horseShoe.position.set(0, d.yBot + d.frontBumperH * 0.46, spec.halfL + 0.03);
      horseShoe.userData.isBodywork = true;
      const horseRim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.022, 10, 28), chromeMat);
      horseRim.scale.set(0.88, 1.38, 1.0);
      horseRim.position.set(0, d.yBot + d.frontBumperH * 0.46, spec.halfL + 0.095);
      horseRim.userData.isBodywork = true;
      bodyGroup.add(horseShoe, horseRim);

      addRounded(bodyGroup, 0.026, 0.045, d.roofLen * 0.95, 0, d.roofH + 0.055, d.roofMidZ, chromeMat, true, 0.01);
      const cArchGeo = new THREE.TorusGeometry((d.roofH - d.yBot - 0.14) * 0.48, 0.036, 10, 28, Math.PI);
      // Orient semicircular arc cleanly along side Y-Z flank (bowing rearward -Z behind B-pillar, never poking above roof)
      cArchGeo.rotateZ(-Math.PI / 2);
      cArchGeo.rotateY(Math.PI / 2);
      [-1, 1].forEach((side) => {
        const cArch = new THREE.Mesh(cArchGeo, chromeMat);
        cArch.scale.set(0.75, 1.0, 0.85);
        cArch.position.set(
          side * (spec.halfW - bodysideTumble * 0.45),
          (d.roofH + d.yBot) * 0.5,
          d.doorRearZ + 0.14
        );
        cArch.userData.isBodywork = true;
        bodyGroup.add(cArch);
      });
      addRounded(bodyGroup, spec.halfW * 1.62, 0.036, 0.10, 0, tlY, -spec.halfL + 0.03, brakeLightMat, true, 0.01);
      break;
    }
    case 'bmw_5': {
      [-0.22, 0.22].forEach((kx) => {
        addRounded(bodyGroup, 0.36, 0.26, 0.09, kx, d.yBot + d.frontBumperH * 0.56, spec.halfL + 0.01, chromeMat, true, 0.045);
        addRounded(bodyGroup, 0.32, 0.22, 0.105, kx, d.yBot + d.frontBumperH * 0.56, spec.halfL + 0.02, carbonMat, true, 0.035);
      });
      const bmwLip = addRounded(bodyGroup, spec.halfW * 1.48, 0.035, 0.12, 0, d.yBeltR + 0.03, -spec.halfL + 0.20, carbonMat, true, 0.01);
      bmwLip.userData.detachPart = 'spoiler';
      detachableParts.spoiler = bmwLip;
      break;
    }
    case 'audi_a3': {
      addRounded(bodyGroup, spec.halfW * 1.04, d.frontBumperH * 0.58, 0.12, 0, d.yBot + d.frontBumperH * 0.46, spec.halfL + 0.02, carbonMat, true, 0.05);
      [-0.10, -0.033, 0.033, 0.10].forEach((rx) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.007, 6, 14), chromeMat);
        ring.position.set(rx, d.yBot + d.frontBumperH * 0.62, spec.halfL + 0.085);
        ring.userData.isBodywork = true;
        bodyGroup.add(ring);
      });
      const rsWing = addRounded(bodyGroup, d.roofWidth * 0.92, 0.045, 0.20, 0, d.roofH + 0.02, d.roofRearZ - 0.05, carbonMat, true, 0.01);
      rsWing.userData.detachPart = 'spoiler';
      detachableParts.spoiler = rsWing;
      break;
    }
    case 'yaris_grs': {
      addRounded(bodyGroup, spec.halfW * 1.38, d.frontBumperH * 0.64, 0.13, 0, d.yBot + d.frontBumperH * 0.38, spec.halfL + 0.02, carbonMat, true, 0.03);
      const grWing = addRounded(bodyGroup, d.roofWidth * 0.96, 0.05, 0.24, 0, d.roofH + 0.03, d.roofRearZ - 0.08, carbonMat, true, 0.015);
      grWing.userData.detachPart = 'spoiler';
      detachableParts.spoiler = grWing;
      break;
    }
    case 'rav4': {
      addSculpted(bodyGroup, spec.halfW * 1.12, d.frontBumperH * 0.56, 0.14, 0, d.yBot + d.frontBumperH * 0.48, spec.halfL + 0.02, carbonMat, { taperFront: 0.08, segX: 6, segZ: 2 }, true);
      addRounded(bodyGroup, spec.halfW * 1.18, 0.10, 0.16, 0, d.yBot + 0.08, spec.halfL + 0.02, alloyMat, true, 0.02);
      [-d.roofWidth * 0.42, d.roofWidth * 0.42].forEach((rx) => {
        addRounded(bodyGroup, 0.04, 0.055, d.roofLen * 0.84, rx, d.roofH + 0.06, d.roofMidZ, carbonMat, true, 0.015);
      });
      [-1, 1].forEach((side) => {
        [d.frontAxleZ, d.rearAxleZ].forEach((az) => {
          const flareGrp = fenderCornerGroups[
            side > 0 ? (az > 0 ? 'fenderFL' : 'fenderRL') : (az > 0 ? 'fenderFR' : 'fenderRR')
          ];
          const flare = new THREE.Mesh(new THREE.TorusGeometry(d.wheelR + 0.085, 0.032, 8, 24, Math.PI * 0.94), carbonMat);
          flare.rotation.y = Math.PI / 2;
          flare.rotation.z = Math.PI * 0.03;
          flare.position.set(side * spec.halfW, d.wheelR, az);
          flare.userData.isBodywork = true;
          flareGrp.add(flare);
        });
      });
      break;
    }
    case 'merc_glc': {
      addRounded(bodyGroup, spec.halfW * 1.06, d.frontBumperH * 0.52, 0.12, 0, d.yBot + d.frontBumperH * 0.52, spec.halfL + 0.02, carbonMat, true, 0.05);
      addRounded(bodyGroup, spec.halfW * 0.98, 0.045, 0.13, 0, d.yBot + d.frontBumperH * 0.52, spec.halfL + 0.03, chromeMat, true, 0.01);
      const star = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.016, 8, 20), chromeMat);
      star.position.set(0, d.yBot + d.frontBumperH * 0.52, spec.halfL + 0.095);
      star.userData.isBodywork = true;
      bodyGroup.add(star);
      [-d.roofWidth * 0.42, d.roofWidth * 0.42].forEach((rx) => {
        addRounded(bodyGroup, 0.04, 0.055, d.roofLen * 0.84, rx, d.roofH + 0.06, d.roofMidZ, chromeMat, true, 0.015);
      });
      break;
    }
    case 'range_rover': {
      addRounded(bodyGroup, spec.halfW * 1.18, 0.22, 0.10, 0, hlY, spec.halfL + 0.02, alloyMat, true, 0.03);
      addRounded(bodyGroup, spec.halfW * 1.54, 0.12, 0.09, 0, tlY + 0.14, -spec.halfL + 0.03, carbonMat, true, 0.015);
      [-1, 1].forEach((side) => {
        addRounded(bodyGroup, 0.03, 0.44, 0.09, side * (spec.halfW + 0.004), d.yBeltF - 0.28, d.doorFrontZ - 0.12, alloyMat, true, 0.01);
      });
      break;
    }
    case 'tesla_cybertruck': {
      // Angular trapezoidal composite fender flares sized above wheel arch cutout + lower bumper valence
      [-1, 1].forEach((side) => {
        [d.frontAxleZ, d.rearAxleZ].forEach((az) => {
          const flareGrp = fenderCornerGroups[
            side > 0 ? (az > 0 ? 'fenderFL' : 'fenderRL') : (az > 0 ? 'fenderFR' : 'fenderRR')
          ];
          addRounded(flareGrp, 0.085, 0.12, 0.78, side * (spec.halfW + 0.01), d.wheelR + 0.39, az, carbonMat, true, 0.01);
          [-0.44, 0.44].forEach((fz) => {
            const leg = addRounded(flareGrp, 0.085, 0.32, 0.13, side * (spec.halfW + 0.01), d.wheelR + 0.20, az + fz, carbonMat, true, 0.01);
            leg.rotation.x = fz > 0 ? 0.32 : -0.32;
          });
        });
        addRounded(bodyGroup, 0.06, 0.09, Math.max(0.8, (d.frontAxleZ - d.wheelR - 0.10) - (d.rearAxleZ + d.wheelR + 0.10)), side * (spec.halfW - 0.01), d.yBot + 0.04, (d.frontAxleZ + d.rearAxleZ) * 0.5, carbonMat, true, 0.01);
      });
      // Center vault lightbar + stainless nose bevel + matte black front bumper air curtain
      addRounded(bodyGroup, spec.halfW * 1.84, 0.045, 0.09, 0, tlY, -spec.halfL + 0.04, brakeLightMat, true, 0.01);
      addRounded(bodyGroup, spec.halfW * 1.44, 0.12, 0.14, 0, d.yBot + 0.10, spec.halfL + 0.02, carbonMat, true, 0.015);
      addRounded(bodyGroup, spec.halfW * 1.78, 0.035, 0.08, 0, hlY + 0.035, spec.halfL - 0.04, paintMat, true, 0.008);
      break;
    }
    case 'aston_valkyrie': {
      // Aston Martin Valkyrie: F1 front Venturi wing + sculpted teardrop cockpit strakes + dorsal fin + high-exit exhaust + swan-neck wing
      addSculpted(
        bodyGroup,
        spec.halfW * 1.88,
        0.055,
        0.34,
        0,
        d.yBot + 0.02,
        spec.halfL - 0.06,
        carbonMat,
        { taperFront: 0.14, segX: 8, segZ: 2 },
        true
      );
      addRounded(bodyGroup, spec.halfW * 1.56, 0.024, 0.08, 0, d.yBot + 0.06, spec.halfL + 0.06, alloyMat, true, 0.008);
      // Carbon dorsal fin + teardrop roof intake scoop + Aston winged nose badge
      addSculpted(bodyGroup, 0.032, 0.20, 0.96, 0, d.yBeltR + 0.16, -0.98, carbonMat, { dropRear: 0.07, segX: 2, segZ: 5 }, true);
      addRounded(bodyGroup, 0.34, 0.13, 0.56, 0, d.roofH + 0.04, -0.10, carbonMat, true, 0.03);
      addRounded(bodyGroup, 0.14, 0.028, 0.04, 0, d.yBeltF - 0.09, spec.halfL - 0.08, alloyMat, true, 0.006);
      // Detachable twin-element F1 rear wing
      const vWing = new THREE.Group();
      vWing.userData.detachPart = 'spoiler';
      bodyGroup.add(vWing);
      detachableParts.spoiler = vWing;
      addRounded(vWing, spec.halfW * 1.92, 0.036, 0.24, 0, d.yBeltR + 0.26, -spec.halfL + 0.22, carbonMat, true, 0.008);
      [-spec.halfW * 0.96, spec.halfW * 0.96].forEach((epX) => {
        addRounded(vWing, 0.024, 0.18, 0.30, epX, d.yBeltR + 0.26, -spec.halfL + 0.22, carbonMat, true, 0.006);
      });
      [-0.36, 0.36].forEach((sx) => {
        addRounded(vWing, 0.034, 0.22, 0.12, sx, d.yBeltR + 0.14, -spec.halfL + 0.24, carbonMat, true, 0.006);
      });
      // Deep exposed carbon Venturi side tunnels + bargeboard winglets + high-mounted center exhausts + blade LED bar
      [-1, 1].forEach((side) => {
        addRounded(bodyGroup, 0.14, 0.22, 1.35, side * (spec.halfW - 0.05), d.yBot + 0.18, -0.12, carbonMat, true, 0.02);
        addRounded(bodyGroup, 0.08, 0.12, 0.42, side * (spec.halfW + 0.02), d.yBot + 0.16, d.frontAxleZ - 0.56, carbonMat, true, 0.01);
      });
      [-0.12, 0.12].forEach((ex) => {
        const topPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.16, 14), alloyMat);
        topPipe.rotation.x = Math.PI / 2 - 0.18;
        topPipe.position.set(ex, d.yBeltR + 0.04, -spec.halfL + 0.34);
        topPipe.userData.isBodywork = true;
        bodyGroup.add(topPipe);
      });
      addRounded(bodyGroup, spec.halfW * 1.56, 0.028, 0.06, 0, tlY, -spec.halfL + 0.02, brakeLightMat, true, 0.008);
      break;
    }
    case 'toyota_ae86': {
      // Toyota Sprinter Trueno AE86: Panda lower stripe, slatted Trueno grille, fog lamps, rear ducktail & classic orange corner markers
      const trimMat = twoToneMat ?? carbonMat;
      addRounded(bodyGroup, spec.halfW * 1.06, 0.14, 0.09, 0, d.yBeltF - 0.12, spec.halfL + 0.01, trimMat, true, 0.015);
      for (let sy = -0.03; sy <= 0.03; sy += 0.03) {
        addRounded(bodyGroup, spec.halfW * 0.96, 0.012, 0.10, 0, d.yBeltF - 0.12 + sy, spec.halfL + 0.018, chromeMat, true, 0.004);
      }
      [-0.24, 0.24].forEach((fx) => {
        addRounded(bodyGroup, 0.15, 0.075, 0.06, fx, d.yBot + 0.22, spec.halfL + 0.02, amberMat, true, 0.01);
      });
      [-1, 1].forEach((side) => {
        // Iconic Panda side belt rubbing strip
        addRounded(bodyGroup, 0.032, 0.055, Math.max(0.8, (d.frontAxleZ - d.wheelR - 0.10) - (d.rearAxleZ + d.wheelR + 0.10)), side * (spec.halfW + 0.005), d.yBot + 0.44, (d.frontAxleZ + d.rearAxleZ) * 0.5, trimMat, true, 0.008);
      });
      // Rear ducktail hatch spoiler & dark rear center panel
      const aeDuck = addRounded(bodyGroup, spec.halfW * 1.58, 0.055, 0.14, 0, d.yBeltR + 0.05, -spec.halfL + 0.14, trimMat, true, 0.01);
      aeDuck.userData.detachPart = 'spoiler';
      detachableParts.spoiler = aeDuck;
      addRounded(bodyGroup, spec.halfW * 0.72, 0.11, 0.07, 0, tlY, -spec.halfL + 0.03, trimMat, true, 0.01);
      break;
    }
    case 'maybach_gls': {
      // Maybach GLS 600: Seamless chrome waterfall grille extending to hood bottom, hood-mounted star emblem, running boards
      const maybachTrim = twoToneMat ?? chromeMat;
      const lowerGrilleY = d.yBot + d.frontBumperH * 0.52;
      const grilleH = Math.max(0.48, d.yBeltF - lowerGrilleY + 0.16);
      const grilleMidY = d.yBeltF - grilleH * 0.48;
      addRounded(bodyGroup, spec.halfW * 1.12, grilleH, 0.12, 0, grilleMidY, spec.halfL - 0.01, chromeMat, true, 0.045);
      addRounded(bodyGroup, spec.halfW * 1.02, grilleH - 0.06, 0.13, 0, grilleMidY, spec.halfL - 0.005, interiorMat, false, 0.04);
      for (let gx = -0.38; gx <= 0.38; gx += 0.064) {
        addRounded(bodyGroup, 0.018, grilleH - 0.06, 0.14, gx, grilleMidY, spec.halfL, chromeMat, true, 0.004);
      }
      // Upper headlight surround header sealing flush under hood corners
      [-spec.halfW * 0.68, spec.halfW * 0.68].forEach((lx) => {
        addRounded(bodyGroup, 0.42, 0.14, 0.12, lx, d.yBeltF - 0.06, spec.halfL - 0.04, chromeMat, true, 0.02);
      });
      // Flush hood-mounted Maybach star & plinth on hoodPivot (never floating!)
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.032, 10), chromeMat);
      plinth.position.set(0, -0.028, hoodLen - 0.06);
      const starRing = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.008, 8, 18), chromeMat);
      starRing.position.set(0, 0.026, hoodLen - 0.06);
      hoodPivot.add(plinth, starRing);
      addRounded(bodyGroup, spec.halfW * 1.48, 0.11, 0.10, 0, d.yBot + 0.14, spec.halfL - 0.02, chromeMat, true, 0.02);
      // Chrome rear bridge trim + door-bounded two-tone belt & running boards (zero overhang past tapered corners)
      addRounded(bodyGroup, spec.halfW * 1.50, 0.032, 0.08, 0, tlY + 0.06, -spec.halfL + 0.03, chromeMat, true, 0.01);
      const beltLen = Math.max(1.2, (spec.halfL - 0.32) * 2);
      const rbSpan = Math.max(0.8, (d.frontAxleZ - d.wheelR - 0.09) - (d.rearAxleZ + d.wheelR + 0.09));
      [-1, 1].forEach((side) => {
        addRounded(bodyGroup, 0.026, 0.038, beltLen, side * (spec.halfW - bodysideTumble * 0.88), d.yBeltF - 0.015, 0, maybachTrim, true, 0.008);
        addRounded(bodyGroup, 0.028, 0.020, beltLen, side * (spec.halfW - bodysideTumble * 0.86), d.yBeltF + 0.01, 0, chromeMat, true, 0.006);
        addRounded(bodyGroup, 0.14, 0.045, rbSpan, side * (spec.halfW + 0.015), d.yBot + 0.025, (d.doorFrontZ + d.doorRearZ) * 0.5, chromeMat, true, 0.01);
        addRounded(bodyGroup, 0.026, 0.075, 0.075, side * (roofWidth * 0.50), d.yBeltR + 0.24, d.roofRearZ - 0.04, chromeMat, true, 0.01);
      });
      break;
    }
    case 'cls63_amg': {
      // Mercedes CLS 63 AMG: Single-slat AMG diamond grille, central tri-star, front splitter, lower intake blades & twin hood powerdomes + rear lip spoiler
      addRounded(bodyGroup, spec.halfW * 1.08, d.frontBumperH * 0.50, 0.11, 0, d.yBot + d.frontBumperH * 0.56, spec.halfL + 0.02, carbonMat, true, 0.04);
      addRounded(bodyGroup, spec.halfW * 1.02, 0.045, 0.12, 0, d.yBot + d.frontBumperH * 0.56, spec.halfL + 0.03, chromeMat, true, 0.01);
      [-0.58, 0.58].forEach((bx) => {
        addRounded(bodyGroup, 0.36, 0.15, 0.12, bx, d.yBot + 0.16, spec.halfL + 0.005, carbonMat, true, 0.02);
      });
      const star = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.014, 8, 20), chromeMat);
      star.position.set(0, d.yBot + d.frontBumperH * 0.56, spec.halfL + 0.09);
      star.userData.isBodywork = true;
      bodyGroup.add(star);
      addRounded(bodyGroup, spec.halfW * 1.62, 0.04, 0.16, 0, d.yBot + 0.04, spec.halfL + 0.01, carbonMat, true, 0.01);
      [-0.24, 0.24].forEach((dx) => {
        addRounded(hoodPivot, 0.09, 0.025, 0.92, dx, 0.012, 0.54, paintMat, true, 0.01);
      });
      const clsLip = addRounded(bodyGroup, spec.halfW * 1.50, 0.04, 0.14, 0, d.yBeltR + 0.03, -spec.halfL + 0.18, carbonMat, true, 0.01);
      clsLip.userData.detachPart = 'spoiler';
      detachableParts.spoiler = clsLip;
      break;
    }
  }

  // Grouped Exhaust Systems (Stock vs Sport vs Titanium Quad vs Hood-Exit)
  const stockExhaust = new THREE.Group();
  bodyGroup.add(stockExhaust);
  if (!d.isPickup && spec.id !== 'amg_one' && !isValkyrie) {
    if (isCls63) {
      [-spec.halfW * 0.54, -spec.halfW * 0.36, spec.halfW * 0.36, spec.halfW * 0.54].forEach((ex) => {
        addRounded(stockExhaust, 0.11, 0.068, 0.12, ex, d.yBot + 0.10, -spec.halfL - 0.01, chromeMat, true, 0.015);
      });
    } else if (isAe86) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.18, 14), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.rotation.z = 0.14;
      pipe.position.set(spec.halfW * 0.52, d.yBot + 0.10, -spec.halfL - 0.02);
      pipe.userData.isBodywork = true;
      stockExhaust.add(pipe);
    } else {
      [-spec.halfW * 0.48, spec.halfW * 0.48].forEach((ex) => {
        const pipeR = spec.id === 'rsq8' ? 0.082 : 0.054;
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, 0.14, 14), chromeMat);
        pipe.rotation.x = Math.PI / 2;
        if (spec.id === 'rsq8') pipe.scale.set(1.4, 1.0, 0.9);
        pipe.position.set(ex, d.yBot + 0.10, -spec.halfL - 0.01);
        pipe.userData.isBodywork = true;
        stockExhaust.add(pipe);
      });
    }
  }

  const burntTiMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#1e3a8a', emissiveIntensity: 0.25, metalness: 0.85, roughness: 0.2 });
  const sportExhaust = new THREE.Group();
  [-spec.halfW * 0.46, spec.halfW * 0.46].forEach((ex) => {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.18, 14), chromeMat);
    can.rotation.x = Math.PI / 2;
    can.position.set(ex, d.yBot + 0.10, -spec.halfL - 0.02);
    sportExhaust.add(can);
  });
  sportExhaust.visible = false;
  bodyGroup.add(sportExhaust);

  const titaniumExhaust = new THREE.Group();
  [-spec.halfW * 0.55, -spec.halfW * 0.39, spec.halfW * 0.39, spec.halfW * 0.55].forEach((ex) => {
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.20, 14), burntTiMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(ex, d.yBot + 0.105, -spec.halfL - 0.03);
    titaniumExhaust.add(tip);
  });
  titaniumExhaust.visible = false;
  bodyGroup.add(titaniumExhaust);

  // Additional 3D Tuning Visual Parts (CAI, Aero Kits, Roll Cage, Armor, FMIC, Twin NOS)
  const caiIntake = new THREE.Group();
  const caiCone = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.16, 12), valveRedMat);
  caiCone.rotation.x = Math.PI / 2;
  caiCone.position.set(-0.28, yBeltF - 0.13, engZ + 0.20);
  const caiTube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.34, 10), chromeMat);
  caiTube.rotation.x = Math.PI / 2;
  caiTube.position.set(-0.22, yBeltF - 0.13, engZ - 0.02);
  caiIntake.add(caiCone, caiTube);
  caiIntake.visible = false;
  bodyGroup.add(caiIntake);

  const streetLipAero = new THREE.Group();
  addSculpted(streetLipAero, spec.halfW * 1.88, 0.038, 0.22, 0, yBot + 0.02, spec.halfL + 0.01, carbonMat, { taperFront: 0.14, segX: 8, segZ: 2 }, true);
  if (!isPickup) {
    addRounded(streetLipAero, spec.halfW * 1.48, 0.042, 0.12, 0, yBeltR + 0.035, -spec.halfL + 0.18, carbonMat, true, 0.01);
  }
  streetLipAero.visible = false;
  frontBumperGroup.add(streetLipAero);

  const gtCarbonAero = new THREE.Group();
  addSculpted(gtCarbonAero, spec.halfW * 1.92, 0.045, 0.26, 0, yBot + 0.02, spec.halfL + 0.04, carbonMat, { taperFront: 0.14, segX: 8, segZ: 2 }, true);
  [-1, 1].forEach((side) => {
    addRounded(gtCarbonAero, 0.12, 0.02, 0.24, side * (spec.halfW * 0.94), yBot + 0.18, spec.halfL - 0.14, carbonMat, true, 0.005);
  });
  const gtWingY = isSuv || isHatch ? roofH + 0.12 : yBeltR + 0.28;
  const gtWingZ = isSuv || isHatch ? roofRearZ - 0.08 : -spec.halfL + 0.20;
  addRounded(gtCarbonAero, spec.halfW * 1.92, 0.04, 0.24, 0, gtWingY, gtWingZ, carbonMat, true, 0.008);
  [-spec.halfW * 0.96, spec.halfW * 0.96].forEach((epX) => {
    addRounded(gtCarbonAero, 0.024, 0.16, 0.30, epX, gtWingY, gtWingZ, carbonMat, true, 0.006);
  });
  [-0.36, 0.36].forEach((sx) => {
    addRounded(gtCarbonAero, 0.034, Math.max(0.14, gtWingY - (isSuv || isHatch ? roofH : yBeltR)), 0.10, sx, gtWingY - 0.10, gtWingZ + 0.02, alloyMat, true, 0.006);
  });
  gtCarbonAero.visible = false;
  bodyGroup.add(gtCarbonAero);

  const timeAttackAero = new THREE.Group();
  addSculpted(timeAttackAero, spec.halfW * 1.98, 0.05, 0.32, 0, yBot + 0.02, spec.halfL + 0.08, carbonMat, { taperFront: 0.12, segX: 8, segZ: 2 }, true);
  [-0.34, 0.34].forEach((rx) => {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6), chromeMat);
    rod.position.set(rx, yBot + 0.12, spec.halfL + 0.10);
    rod.rotation.x = -0.35;
    timeAttackAero.add(rod);
  });
  [-1, 1].forEach((side) => {
    addRounded(timeAttackAero, 0.16, 0.022, 0.28, side * (spec.halfW * 0.95), yBot + 0.17, spec.halfL - 0.10, carbonMat, true, 0.005);
    addRounded(timeAttackAero, 0.16, 0.022, 0.24, side * (spec.halfW * 0.93), yBot + 0.26, spec.halfL - 0.14, carbonMat, true, 0.005);
  });
  const taWingY = isSuv || isHatch ? roofH + 0.18 : yBeltR + 0.38;
  const taWingZ = isSuv || isHatch ? roofRearZ - 0.10 : -spec.halfL + 0.16;
  addRounded(timeAttackAero, spec.halfW * 2.04, 0.044, 0.30, 0, taWingY, taWingZ, carbonMat, true, 0.008);
  [-spec.halfW * 1.02, spec.halfW * 1.02].forEach((epX) => {
    addRounded(timeAttackAero, 0.026, 0.22, 0.36, epX, taWingY, taWingZ, valveRedMat, true, 0.006);
  });
  [-0.42, 0.42].forEach((sx) => {
    addRounded(timeAttackAero, 0.036, Math.max(0.20, taWingY - (isSuv || isHatch ? roofH : yBeltR)), 0.12, sx, taWingY - 0.14, taWingZ + 0.04, carbonMat, true, 0.006);
  });
  timeAttackAero.visible = false;
  bodyGroup.add(timeAttackAero);

  // 6-Point Interior Chromoly Roll Cage (tucked safely inside cabin ceiling & pillars)
  const rollCage = new THREE.Group();
  const cageMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.35, metalness: 0.45 });
  const cageW = Math.min(roofWidth * 0.80, (spec.halfW - bodysideTumble) * 1.38);
  const cageTopY = roofH - 0.075;
  const cageBotY = yBot + 0.20;
  [-cageW * 0.5, cageW * 0.5].forEach((cx) => {
    const mainPost = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, cageTopY - cageBotY, 8), cageMat);
    mainPost.position.set(cx, (cageTopY + cageBotY) * 0.5, doorRearZ + 0.08);
    const roofRail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, Math.max(0.3, wsTopZ - doorRearZ - 0.10), 8), cageMat);
    roofRail.rotation.x = Math.PI / 2;
    roofRail.position.set(cx, cageTopY, (wsTopZ + doorRearZ) * 0.5);
    rollCage.add(mainPost, roofRail);
  });
  const mainHoopBar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, cageW, 8), cageMat);
  mainHoopBar.rotation.z = Math.PI / 2;
  mainHoopBar.position.set(0, cageTopY, doorRearZ + 0.08);
  const diagBar = AutomotiveSurfaceBuilder.createPillarStrut(
    new THREE.Vector3(cageW * 0.48, cageTopY, doorRearZ + 0.08),
    new THREE.Vector3(-cageW * 0.48, cageBotY + 0.05, doorRearZ + 0.08),
    0.036,
    cageMat,
    1.0
  );
  diagBar.userData.isBodywork = false;
  rollCage.add(mainHoopBar, diagBar);
  rollCage.visible = false;
  bodyGroup.add(rollCage);

  // Heavy Ballistic Armor Ram Bar + Armored Side Plates
  const armorKit = new THREE.Group();
  [-0.42, 0.42].forEach((ax) => {
    addRounded(armorKit, 0.085, 0.42, 0.16, ax, yBot + 0.24, spec.halfL + 0.14, carbonMat, true, 0.015);
  });
  addRounded(armorKit, spec.halfW * 1.48, 0.075, 0.09, 0, yBot + 0.38, spec.halfL + 0.18, carbonMat, true, 0.015);
  addRounded(armorKit, spec.halfW * 1.48, 0.075, 0.09, 0, yBot + 0.18, spec.halfL + 0.18, carbonMat, true, 0.015);
  const armorRockerLen = Math.max(0.8, (frontAxleZ - wheelR - 0.10) - (rearAxleZ + wheelR + 0.10));
  [-1, 1].forEach((side) => {
    addRounded(armorKit, 0.05, 0.20, armorRockerLen, side * (spec.halfW + 0.01), yBot + 0.24, (frontAxleZ + rearAxleZ) * 0.5, carbonMat, true, 0.01);
  });
  armorKit.visible = false;
  bodyGroup.add(armorKit);

  // Front-Mount Intercooler + Twin Blue N2O Purge Bottles
  const fmicUpgrade = new THREE.Group();
  addRounded(fmicUpgrade, spec.halfW * 0.92, 0.20, 0.09, 0, yBot + 0.22, spec.halfL - 0.06, chromeMat, false, 0.01);
  [-spec.halfW * 0.46, spec.halfW * 0.46].forEach((cx) => {
    addRounded(fmicUpgrade, 0.075, 0.075, 0.11, cx, yBot + 0.24, spec.halfL - 0.08, couplerBlueMat, false, 0.01);
  });
  fmicUpgrade.visible = false;
  bodyGroup.add(fmicUpgrade);

  const twinNosUpgrade = new THREE.Group();
  [-0.26, 0.26].forEach((nx) => {
    const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.28, 12), nosBlueMat);
    tb.rotation.x = Math.PI / 2;
    tb.position.set(nx, isPickup ? yBot + 0.62 : yBot + 0.34, isPickup ? doorRearZ - 0.45 : isMidEngine ? engZ + 0.04 : rearBayZ + 0.04);
    twinNosUpgrade.add(tb);
  });
  twinNosUpgrade.visible = false;
  bodyGroup.add(twinNosUpgrade);

  if (!d.isPickup && spec.id !== 'amg_one' && spec.id !== 'chiron_ss' && !isValkyrie && !isAe86) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.15, 4), roofMat);
    fin.rotation.x = -0.45;
    fin.position.set(0, d.roofH + 0.065, d.roofRearZ + 0.24);
    fin.userData.isBodywork = true;
    bodyGroup.add(fin);
  }

  let policeLightRed: THREE.Mesh | undefined;
  let policeLightBlue: THREE.Mesh | undefined;
  if (isPolice) {
    const barMount = addRounded(bodyGroup, roofWidth * 0.84, 0.055, 0.24, 0, roofH + 0.065, roofMidZ + 0.12, carbonMat, false, 0.015);
    barMount.userData.isBodywork = false;
    const redMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
    const blueMat = new THREE.MeshBasicMaterial({ color: '#3b82f6' });
    policeLightRed = new THREE.Mesh(new THREE.BoxGeometry(roofWidth * 0.36, 0.09, 0.22), redMat);
    policeLightRed.position.set(roofWidth * 0.22, roofH + 0.11, roofMidZ + 0.12);
    policeLightBlue = new THREE.Mesh(new THREE.BoxGeometry(roofWidth * 0.36, 0.09, 0.22), blueMat);
    policeLightBlue.position.set(-roofWidth * 0.22, roofH + 0.11, roofMidZ + 0.12);
    bodyGroup.add(policeLightRed, policeLightBlue);
  }

  const frontWheelPivots: THREE.Group[] = [];
  const wheelGroups: THREE.Group[] = [];
  const wheelSpinners: THREE.Group[] = [];
  const suspensionAssemblies: SuspensionAssembly[] = [];
  const summerTireRings: THREE.Object3D[] = [];
  const slickTireRings: THREE.Object3D[] = [];
  const offroadTireLugs: THREE.Object3D[] = [];
  const rotorMeshes: THREE.Mesh[] = [];
  const caliperMeshes: THREE.Mesh[] = [];
  const spokeCount = isMaybach ? 12 : spec.id === 'chiron_ss' || spec.id === 'bmw_5' || isCls63 ? 7 : isAe86 ? 4 : 5;

  const axles = spec.id === 'g63_6x6'
    ? [
        { z: 1.72, isFront: true },
        { z: -0.82, isFront: false },
        { z: -2.05, isFront: false },
      ]
    : [
        { z: frontAxleZ, isFront: true },
        { z: rearAxleZ, isFront: false },
      ];

  const coilColorMat = new THREE.MeshStandardMaterial({
    color: isValkyrie ? '#a3e635' : isMaybach ? '#ca8a04' : spec.id === 'amg_one' ? '#00d2be' : '#dc2626',
    metalness: 0.45,
    roughness: 0.32,
  });

  axles.forEach((ax) => {
    [true, false].forEach((isLeft) => {
      const wheelRes = createWheelAssembly(
        wheelR,
        wheelW,
        rimMat,
        tireMat,
        rotorMat,
        caliperMat,
        isLeft,
        spokeCount
      );
      const { pivot, spinner } = wheelRes;
      summerTireRings.push(wheelRes.summerRing);
      slickTireRings.push(wheelRes.slickRing);
      offroadTireLugs.push(wheelRes.offroadLugs);
      rotorMeshes.push(wheelRes.rotorMesh);
      caliperMeshes.push(...wheelRes.caliperMeshes);

      const sideSign = isLeft ? 1 : -1;
      const hubX = sideSign * trackX;
      pivot.position.set(hubX, wheelR, ax.z);
      root.add(pivot);
      const wheelIdx = wheelGroups.length;
      wheelGroups.push(pivot);
      wheelSpinners.push(spinner);
      if (ax.isFront) {
        frontWheelPivots.push(pivot);
      }

      // Articulated double-wishbone & MacPherson coilover strut visible inside wheel arches
      const mountX = sideSign * Math.max(0.28, trackX - 0.42);
      const armLen = Math.max(0.22, Math.abs(hubX - mountX));
      const midArmX = (mountX + hubX) * 0.5;

      const lowerArm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.032, 0.095), alloyMat);
      lowerArm.position.set(midArmX, wheelR - 0.08, ax.z);

      const upperArm = new THREE.Mesh(new THREE.BoxGeometry(armLen * 0.92, 0.026, 0.075), carbonMat);
      upperArm.position.set(midArmX, wheelR + 0.10, ax.z);

      const strut = new THREE.Group();
      strut.position.set(hubX - sideSign * 0.14, wheelR + 0.28, ax.z);
      strut.rotation.z = sideSign * 0.22;
      const damperTube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.36, 8), alloyMat);
      damperTube.position.y = -0.18;
      const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.20, 10), coilColorMat);
      spring.position.y = -0.16;
      strut.add(damperTube, spring);

      root.add(lowerArm, upperArm, strut);
      suspensionAssemblies.push({
        wheelIdx,
        upperArm,
        lowerArm,
        strut,
        spring,
        mountX,
        hubX,
        baseY: wheelR,
      });
    });
  });

  const tuningVisuals: VehicleTuningVisuals = {
    caiIntake,
    superchargerBlower,
    stockExhaust,
    sportExhaust,
    titaniumExhaust,
    hoodExitExhaust,
    streetLipAero,
    gtCarbonAero,
    timeAttackAero,
    stockSpoiler: detachableParts.spoiler,
    rollCage,
    armorKit,
    fmicUpgrade,
    twinNosUpgrade,
    summerTireRings,
    slickTireRings,
    offroadTireLugs,
    rotorMeshes,
    caliperMeshes,
    caliperMat,
    rotorMat,
    coilSpringMat: coilColorMat,
    hoodSkinMeshes,
    hoodDefaultMat,
    carbonMat,
  };

  const builtRig: VehicleRig = {
    root,
    bodyGroup,
    paintMat,
    twoToneMat,
    rimMat,
    brakeLightMat,
    headlightMat,
    headlightSpots,
    headlightBeams,
    frontWheelPivots,
    wheelGroups,
    wheelSpinners,
    steeringWheelGroup,
    rpmNeedle,
    speedNeedle,
    gaugeMaxSpeed,
    shiftLeds: shiftLeds.length ? shiftLeds : undefined,
    evScreen,
    popupHeadlightPivots: popupHeadlightPivots.length ? popupHeadlightPivots : undefined,
    suspensionAssemblies,
    engineMods,
    tuningVisuals,
    driverGroup,
    cockpitEyeLocal: {
      x: 0.36,
      y: Math.min(roofH - 0.12, Math.max(yBeltF + 0.18, yBot + 0.88)),
      z: cabinCenterZ - 0.06,
    },
    detachableParts,
    policeLightRed,
    policeLightBlue,
    panelPivots,
    spec,
  };
  syncTuningParts(builtRig, {
    ...spec.defaults,
    ...(modOpts ?? {}),
  });
  return builtRig;
}

export function applyPanelAnimations(
  rig: VehicleRig,
  panels: PanelState,
  doorsCount: 2 | 4,
  dt: number
): void {
  const keys: PanelKey[] = ['doorFL', 'doorFR', 'doorRL', 'doorRR', 'hood', 'trunk'];
  const k = 1 - Math.exp(-9 * dt);

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const p = rig.panelPivots[key];
    if (!p) continue;
    const allowed = doorsCount === 4 || (key !== 'doorRL' && key !== 'doorRR');
    const target = allowed && panels[key] ? p.openAngle : 0;
    p.current += (target - p.current) * k;
    p.group.rotation[p.axis] = p.current;
  }
}

export interface HumanoidRigOptions {
  jacketColor?: string;
  pantsColor?: string;
  skinColor?: string;
  hairColor?: string;
  castShadow?: boolean;
}

export function buildHumanoidRig(opts: HumanoidRigOptions = {}): HumanoidRig {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: opts.jacketColor || '#0284c7',
    roughness: 0.58,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: opts.pantsColor || '#1e293b',
    roughness: 0.72,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: opts.skinColor || '#f1c27d',
    roughness: 0.55,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: opts.hairColor || '#1e1b18',
    roughness: 0.75,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 });

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.22), pantsMat);
  pelvis.position.y = 0.86;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.54, 12), jacketMat);
  torso.scale.set(1.12, 1.0, 0.68);
  torso.position.y = 1.20;
  torso.castShadow = Boolean(opts.castShadow);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.10, 10), skinMat);
  neck.position.y = 1.50;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 12), skinMat);
  head.scale.set(0.92, 1.08, 0.96);
  head.position.y = 1.64;
  head.castShadow = Boolean(opts.castShadow);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.142, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hair.position.set(0, 1.66, -0.01);

  const buildArm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.28, 1.42, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.30, 8), jacketMat);
    upper.position.y = -0.15;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.26, 8), skinMat);
    forearm.position.y = -0.41;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat);
    hand.position.y = -0.55;
    shoulder.add(upper, forearm, hand);
    return shoulder;
  };

  const buildLeg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11, 0.82, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.060, 0.40, 8), pantsMat);
    thigh.position.y = -0.20;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.046, 0.38, 8), pantsMat);
    shin.position.y = -0.56;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.22), shoeMat);
    shoe.position.set(0, -0.77, 0.045);
    hip.add(thigh, shin, shoe);
    return hip;
  };

  const armL = buildArm(1);
  const armR = buildArm(-1);
  const legL = buildLeg(1);
  const legR = buildLeg(-1);

  bodyTilt.add(pelvis, torso, neck, head, hair, armL, armR, legL, legR);
  return { root, bodyTilt, legL, legR, armL, armR };
}

export function buildWalkerModel(): WalkerRig {
  return buildHumanoidRig({
    jacketColor: '#0284c7',
    pantsColor: '#0f172a',
    skinColor: '#f1c27d',
    hairColor: '#1e1b18',
    castShadow: true,
  });
}

export function buildPoliceOfficerRig(): HumanoidRig {
  const rig = buildHumanoidRig({
    jacketColor: '#172554',
    pantsColor: '#090f1d',
    skinColor: '#f1c27d',
    hairColor: '#1e1b18',
    castShadow: false,
  });

  const capMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.55 });
  const badgeMat = new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.75, roughness: 0.25 });
  const batonMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.45, metalness: 0.3 });

  // Peaked police cap + visor + gold badge on torso
  const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.135, 0.08, 12), capMat);
  capCrown.position.set(0, 1.77, 0);
  const capVisor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.12), capMat);
  capVisor.position.set(0, 1.73, 0.12);
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.03), badgeMat);
  badge.position.set(0.11, 1.30, 0.15);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.07, 0.25), batonMat);
  belt.position.set(0, 0.94, 0);
  rig.bodyTilt.add(capCrown, capVisor, badge, belt);

  // Nightstick / baton held in right hand
  const baton = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.54, 8), batonMat);
  baton.rotation.x = Math.PI / 2;
  baton.position.set(0, -0.56, 0.22);
  rig.armR.add(baton);

  return rig;
}

export function buildAmbulanceRig(pbr: ProceduralPBR, isSoftwareGl: boolean): EmergencyRig {
  const spec = CAR_CATALOG.ambulance;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const halfW = 1.12;
  const halfL = 2.85;
  const height = 2.48;
  const wheelR = 0.40;
  const wheelW = 0.26;
  const frontAxZ = 1.76;
  const rearAxZ = -1.55;

  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: '#f8fafc',
    roughness: 0.26,
    metalness: 0.08,
    clearcoat: isSoftwareGl ? 0 : 0.72,
  });
  const redStripeMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.34 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.74 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.62, metalness: 0.22 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.82, roughness: 0.24 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0b1322',
    roughness: 0.08,
    metalness: 0.14,
    transparent: true,
    opacity: 0.42,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#0c1017', map: pbr.getTireTread(), roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.25 });
  const rotorMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', map: pbr.getBrakeRotor(), metalness: 0.7, roughness: 0.35 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.3 });

  const innerChassisW = halfW * 1.36;
  const arches = [
    { z: frontAxZ, y: wheelR, r: wheelR + 0.09 },
    { z: rearAxZ, y: wheelR, r: wheelR + 0.09 },
  ];

  // Recessed chassis tub & floor pan (narrow enough to never clip wheels)
  const chassisTub = new THREE.Mesh(new THREE.BoxGeometry(innerChassisW, 0.36, halfL * 1.88, 3, 1, 5), darkMat);
  chassisTub.position.set(0, wheelR * 0.82, 0.02);
  bodyGroup.add(chassisTub);

  // Dark cylindrical wheel well liners strictly above tires
  [frontAxZ, rearAxZ].forEach((az) => {
    [-1, 1].forEach((side) => {
      const liner = new THREE.Mesh(
        AutomotiveSurfaceBuilder.createWheelWellLinerGeo(wheelR + 0.085, wheelW * 0.92),
        darkMat
      );
      liner.position.set(side * (halfW - 0.14), wheelR, az);
      bodyGroup.add(liner);
    });
  });

  // Cab interior + sculpted seats (cushion + backrest behind driver) + dash + steering wheel + paramedic driver
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.48, 0.08, 1.32), trimMat);
  cabFloor.position.set(0, 0.56, 1.45);
  const dash = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.56, 0.34, 0.38), trimMat);
  dash.position.set(0, 0.96, 1.98);
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 8, 18), darkMat);
  wheelRim.position.set(0.42, 1.06, 1.72);
  wheelRim.rotation.x = -0.35;
  [-0.42, 0.42].forEach((sx) => {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.44), trimMat);
    cushion.position.set(sx, 0.80, 1.36);
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.50, 0.10), trimMat);
    backrest.position.set(sx, 1.08, 1.16);
    bodyGroup.add(cushion, backrest);
  });
  const driver = buildHumanoidRig({ jacketColor: '#1d4ed8', pantsColor: '#0f172a', castShadow: false });
  driver.root.scale.setScalar(0.74);
  driver.root.position.set(0.42, 0.48, 1.36);
  driver.legL.rotation.x = -1.3;
  driver.legR.rotation.x = -1.3;
  driver.armL.rotation.x = -1.0;
  driver.armR.rotation.x = -1.0;
  bodyGroup.add(cabFloor, dash, wheelRim, driver.root);

  // Sloped hood, cab roof, and lofted front cab flanks with wheel arches
  const hood = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.84, 0.24, 0.88, 4, 2, 3), whiteMat);
  hood.position.set(0, 1.04, 2.34);
  hood.rotation.x = 0.09;
  hood.castShadow = !isSoftwareGl;
  hood.userData.isBodywork = true;

  const frontFascia = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.88, 0.58, 0.24, 4, 2, 2), whiteMat);
  frontFascia.position.set(0, 0.72, halfL - 0.14);
  frontFascia.userData.isBodywork = true;

  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.78, 0.12, 1.02, 3, 1, 3), whiteMat);
  cabRoof.position.set(0, 1.94, 1.36);
  cabRoof.castShadow = !isSoftwareGl;
  cabRoof.userData.isBodywork = true;

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.62, 0.76, 0.05), glassMat);
  windshield.position.set(0, 1.48, 1.94);
  windshield.rotation.x = -0.34;

  const cowl = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.72, 0.10, 0.20), trimMat);
  cowl.position.set(0, 1.13, 2.02);

  // Rear patient medical box shell (raised cleanly above rear axle arch via core + lofted side skins)
  const medRoof = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.98, 0.22, 3.62, 4, 1, 6), whiteMat);
  medRoof.position.set(0, height - 0.14, -0.94);
  medRoof.castShadow = !isSoftwareGl;
  medRoof.userData.isBodywork = true;

  const medCoreUpper = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.80, 1.36, 3.56, 3, 2, 5), whiteMat);
  medCoreUpper.position.set(0, 1.66, -0.94);
  medCoreUpper.userData.isBodywork = true;

  const rearDoors = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.88, 1.80, 0.10, 3, 3, 1), whiteMat);
  rearDoors.position.set(0, 1.44, -2.73);
  rearDoors.userData.isBodywork = true;
  const doorSeam = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.68, 0.04), darkMat);
  doorSeam.position.set(0, 1.44, -2.77);

  // Lofted bodysides with proper front & rear wheel arch cutouts (zero overlap or wheel clipping!)
  [-1, 1].forEach((side) => {
    const cabFlankGeo = AutomotiveSurfaceBuilder.createLoftedBodysideGeo({
      zStart: 0.90,
      zEnd: halfL - 0.06,
      stepsZ: 16,
      sideSign: side,
      halfW: halfW - 0.04,
      yBot: 0.36,
      yBeltRear: 1.12,
      yBeltFront: 1.00,
      arches,
      tumblehome: 0.06,
      barrel: 0.03,
      flareOut: 0.04,
      taperFront: 0.08,
      taperRear: 0,
      zBodyRear: 0.90,
      zBodyFront: halfL - 0.06,
    });
    const cabFlank = new THREE.Mesh(cabFlankGeo, whiteMat);
    cabFlank.castShadow = !isSoftwareGl;
    cabFlank.userData.isBodywork = true;

    const medFlankGeo = AutomotiveSurfaceBuilder.createLoftedBodysideGeo({
      zStart: -2.74,
      zEnd: 0.895,
      stepsZ: 22,
      sideSign: side,
      halfW,
      yBot: 0.36,
      yBeltRear: height - 0.18,
      yBeltFront: height - 0.18,
      arches,
      tumblehome: 0.02,
      barrel: 0.02,
      flareOut: 0.04,
      taperFront: 0,
      taperRear: 0,
      zBodyRear: -2.74,
      zBodyFront: 0.895,
    });
    const medFlank = new THREE.Mesh(medFlankGeo, whiteMat);
    medFlank.castShadow = !isSoftwareGl;
    medFlank.userData.isBodywork = true;

    // A-pillar, cab side window glass, and commercial mirror
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.82, 0.08), trimMat);
    aPillar.position.set(side * (halfW - 0.13), 1.52, 1.92);
    aPillar.rotation.x = -0.34;
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.62, 0.66), glassMat);
    sideGlass.position.set(side * (halfW - 0.11), 1.50, 1.38);
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.05), darkMat);
    mirrorArm.position.set(side * (halfW - 0.02), 1.24, 1.76);
    const mirrorHead = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.10), darkMat);
    mirrorHead.position.set(side * (halfW + 0.07), 1.30, 1.74);

    // Red emergency stripe (kept cleanly above rear wheel arch) & side cross
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.24, 3.52, 1, 2, 5), redStripeMat);
    stripe.position.set(side * (halfW + 0.02), 1.18, -0.94);
    stripe.userData.isBodywork = true;
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.58), redStripeMat);
    crossH.position.set(side * (halfW + 0.022), 1.82, -0.94);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.58, 0.18), redStripeMat);
    crossV.position.set(side * (halfW + 0.022), 1.82, -0.94);

    // Headlight & taillight buckets
    const hlBucket = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.05), darkMat);
    hlBucket.position.set(side * 0.72, 0.76, halfL - 0.03);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.13, 0.05), new THREE.MeshBasicMaterial({ color: '#fef9c3' }));
    hl.position.set(side * 0.72, 0.76, halfL - 0.01);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.05), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
    tl.position.set(side * 0.88, 1.02, -2.76);

    bodyGroup.add(cabFlank, medFlank, aPillar, sideGlass, mirrorArm, mirrorHead, stripe, crossH, crossV, hlBucket, hl, tl);
  });

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.38, 0.06, 3, 2, 1), darkMat);
  grille.position.set(0, 0.74, halfL - 0.02);
  const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.05, 0.07), steelMat);
  grilleBar.position.set(0, 0.74, halfL - 0.01);
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.92, 0.24, 0.16, 4, 2, 2), darkMat);
  frontBumper.position.set(0, 0.38, halfL + 0.02);
  frontBumper.userData.isBodywork = true;
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.96, 0.24, 0.16, 4, 2, 2), steelMat);
  rearBumper.position.set(0, 0.38, -2.78);
  rearBumper.userData.isBodywork = true;

  // Roof lightbar mounted on front medical module brow
  const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.08, 0.26), darkMat);
  barBase.position.set(0, height + 0.01, 0.62);
  const lightA = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.24), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
  lightA.position.set(0.44, height + 0.09, 0.62);
  const lightB = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.24), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  lightB.position.set(-0.44, height + 0.09, 0.62);

  bodyGroup.add(
    hood,
    frontFascia,
    cabRoof,
    windshield,
    cowl,
    medRoof,
    medCoreUpper,
    rearDoors,
    doorSeam,
    grille,
    grilleBar,
    frontBumper,
    rearBumper,
    barBase,
    lightA,
    lightB
  );

  const frontWheelPivots: THREE.Group[] = [];
  const wheelSpinners: THREE.Group[] = [];
  [frontAxZ, rearAxZ].forEach((az, axIdx) => {
    [true, false].forEach((isLeft) => {
      const { pivot, spinner } = createWheelAssembly(wheelR, wheelW, rimMat, tireMat, rotorMat, caliperMat, isLeft, 6);
      pivot.position.set(isLeft ? halfW - 0.14 : -(halfW - 0.14), wheelR, az);
      root.add(pivot);
      wheelSpinners.push(spinner);
      if (axIdx === 0) frontWheelPivots.push(pivot);
    });
  });

  return {
    kind: 'ambulance',
    spec,
    root,
    bodyGroup,
    frontWheelPivots,
    wheelSpinners,
    lightA,
    lightB,
    halfW,
    halfL,
    height,
    wheelR,
  };
}

export function buildFireTruckRig(pbr: ProceduralPBR, isSoftwareGl: boolean): EmergencyRig {
  const spec = CAR_CATALOG.fire_truck;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const halfW = 1.22;
  const halfL = 3.55;
  const height = 2.75;
  const wheelR = 0.46;
  const wheelW = 0.30;
  const axlesZ = [2.25, -1.15, -2.38];

  const fireRedMat = new THREE.MeshPhysicalMaterial({
    color: '#b91c1c',
    roughness: 0.26,
    metalness: 0.14,
    clearcoat: isSoftwareGl ? 0 : 0.75,
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.78, roughness: 0.28 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.72 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0b1322',
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.44,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#0c1017', map: pbr.getTireTread(), roughness: 0.85 });
  const rotorMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', map: pbr.getBrakeRotor(), metalness: 0.7, roughness: 0.35 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.3 });

  const arches = axlesZ.map((z) => ({ z, y: wheelR, r: wheelR + 0.10 }));

  // Inner frame rails tucked inside wheel track
  const frame = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.24, 0.42, halfL * 1.88, 3, 1, 6), darkMat);
  frame.position.set(0, wheelR * 0.85, 0);
  bodyGroup.add(frame);

  // Cylindrical wheel well liners over all 6 tires
  axlesZ.forEach((az) => {
    [-1, 1].forEach((side) => {
      const liner = new THREE.Mesh(
        AutomotiveSurfaceBuilder.createWheelWellLinerGeo(wheelR + 0.095, wheelW * 0.94),
        darkMat
      );
      liner.position.set(side * (halfW - 0.15), wheelR, az);
      bodyGroup.add(liner);
    });
  });

  // Crew cab interior & firefighter driver
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.56, 0.08, 1.80), darkMat);
  cabFloor.position.set(0, 0.86, 2.38);
  const dash = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.62, 0.34, 0.38), darkMat);
  dash.position.set(0, 1.32, 3.12);
  const driver = buildHumanoidRig({ jacketColor: '#7f1d1d', pantsColor: '#1e293b', castShadow: false });
  driver.root.scale.setScalar(0.80);
  driver.root.position.set(0.46, 0.86, 2.66);
  driver.legL.rotation.x = -1.3;
  driver.legR.rotation.x = -1.3;
  driver.armL.rotation.x = -1.0;
  driver.armR.rotation.x = -1.0;
  bodyGroup.add(cabFloor, dash, driver.root);

  // Crew cab upper body & roof (with raked panoramic windshield)
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.94, 0.16, 1.92, 4, 1, 4), fireRedMat);
  cabRoof.position.set(0, 2.40, 2.36);
  cabRoof.castShadow = !isSoftwareGl;
  cabRoof.userData.isBodywork = true;

  const cabLowerFront = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.94, 0.88, 0.34, 4, 2, 2), fireRedMat);
  cabLowerFront.position.set(0, 1.02, halfL - 0.24);
  cabLowerFront.userData.isBodywork = true;

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.72, 0.82, 0.05), glassMat);
  windshield.position.set(0, 1.92, 3.36);
  windshield.rotation.x = -0.14;
  const wsCenterPost = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.84, 0.07), darkMat);
  wsCenterPost.position.set(0, 1.92, 3.36);
  wsCenterPost.rotation.x = -0.14;

  const chromeGrille = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.58, 0.08, 3, 2, 1), steelMat);
  chromeGrille.position.set(0, 1.08, halfL - 0.06);
  chromeGrille.userData.isBodywork = true;
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2.02, 0.32, 0.26, 4, 2, 2), steelMat);
  frontBumper.position.set(0, 0.48, halfL + 0.04);
  frontBumper.userData.isBodywork = true;

  // Rear apparatus core (kept cleanly above rear tires, flanked by arched bodysides)
  const apparatusTop = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.92, 1.24, 4.65, 4, 2, 6), fireRedMat);
  apparatusTop.position.set(0, 1.76, -1.08);
  apparatusTop.castShadow = !isSoftwareGl;
  apparatusTop.userData.isBodywork = true;

  const rearPanel = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.96, 1.76, 0.14, 4, 3, 1), fireRedMat);
  rearPanel.position.set(0, 1.44, -3.38);
  rearPanel.userData.isBodywork = true;

  // Lofted bodyside flanks with arched cutouts around all 3 axles (flush seam join, zero gap/overlap)
  [-1, 1].forEach((side) => {
    const cabSideGeo = AutomotiveSurfaceBuilder.createLoftedBodysideGeo({
      zStart: 1.25,
      zEnd: halfL - 0.12,
      stepsZ: 18,
      sideSign: side,
      halfW,
      yBot: 0.44,
      yBeltRear: 1.54,
      yBeltFront: 1.48,
      arches,
      tumblehome: 0.03,
      barrel: 0.02,
      flareOut: 0.03,
      taperFront: 0.04,
      taperRear: 0,
      zBodyRear: 1.25,
      zBodyFront: halfL - 0.12,
    });
    const cabSide = new THREE.Mesh(cabSideGeo, fireRedMat);
    cabSide.castShadow = !isSoftwareGl;
    cabSide.userData.isBodywork = true;

    const rearSideGeo = AutomotiveSurfaceBuilder.createLoftedBodysideGeo({
      zStart: -3.40,
      zEnd: 1.245,
      stepsZ: 28,
      sideSign: side,
      halfW,
      yBot: 0.44,
      yBeltRear: 2.34,
      yBeltFront: 2.34,
      arches,
      tumblehome: 0.01,
      barrel: 0.01,
      flareOut: 0.03,
      taperFront: 0,
      taperRear: 0,
      zBodyRear: -3.40,
      zBodyFront: 1.245,
    });
    const rearSide = new THREE.Mesh(rearSideGeo, fireRedMat);
    rearSide.castShadow = !isSoftwareGl;
    rearSide.userData.isBodywork = true;

    // A/B cab pillars & crew side glass
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.86, 0.09), fireRedMat);
    aPillar.position.set(side * (halfW - 0.06), 1.94, 3.30);
    aPillar.rotation.x = -0.14;
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.86, 0.12), fireRedMat);
    bPillar.position.set(side * (halfW - 0.05), 1.94, 2.32);
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.86, 0.14), fireRedMat);
    cPillar.position.set(side * (halfW - 0.05), 1.94, 1.44);
    const cabGlassF = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.68, 0.84), glassMat);
    cabGlassF.position.set(side * (halfW - 0.06), 1.92, 2.80);
    const cabGlassR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.68, 0.72), glassMat);
    cabGlassR.position.set(side * (halfW - 0.06), 1.92, 1.88);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.11), steelMat);
    mirror.position.set(side * (halfW + 0.08), 1.82, 3.12);

    // White stripe & high-mounted roll-up bays strictly above wheel arches (y >= 1.10)
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.20, 6.72, 1, 1, 7), whiteMat);
    stripe.position.set(side * (halfW + 0.02), 1.18, 0.02);
    stripe.userData.isBodywork = true;
    [-0.1, -1.45, -2.75].forEach((bz) => {
      const bay = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.92, 1.02, 1, 2, 2), steelMat);
      bay.position.set(side * (halfW + 0.022), 1.72, bz);
      bay.userData.isBodywork = true;
      bodyGroup.add(bay);
    });

    const hlBucket = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.06), darkMat);
    hlBucket.position.set(side * 0.86, 0.90, halfL - 0.07);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.14, 0.06), new THREE.MeshBasicMaterial({ color: '#fef9c3' }));
    hl.position.set(side * 0.86, 0.90, halfL - 0.05);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.34, 0.06), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
    tl.position.set(side * 0.94, 1.12, -3.43);

    bodyGroup.add(
      cabSide,
      rearSide,
      aPillar,
      bPillar,
      cPillar,
      cabGlassF,
      cabGlassR,
      mirror,
      stripe,
      hlBucket,
      hl,
      tl
    );
  });

  // Roof extension ladder rack
  [-0.32, 0.32].forEach((lx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 4.45), steelMat);
    rail.position.set(lx, 2.52, -1.05);
    bodyGroup.add(rail);
  });
  for (let rz = -3.0; rz <= 0.9; rz += 0.45) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.06), steelMat);
    rung.position.set(0, 2.52, rz);
    bodyGroup.add(rung);
  }

  // Roof strobe lightbar
  const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.09, 0.28), darkMat);
  barBase.position.set(0, 2.52, 2.95);
  const lightA = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.26), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
  lightA.position.set(0.48, 2.62, 2.95);
  const lightB = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.26), new THREE.MeshBasicMaterial({ color: '#f59e0b' }));
  lightB.position.set(-0.48, 2.62, 2.95);

  bodyGroup.add(
    cabRoof,
    cabLowerFront,
    windshield,
    wsCenterPost,
    chromeGrille,
    frontBumper,
    apparatusTop,
    rearPanel,
    barBase,
    lightA,
    lightB
  );

  const frontWheelPivots: THREE.Group[] = [];
  const wheelSpinners: THREE.Group[] = [];
  axlesZ.forEach((az, axIdx) => {
    [true, false].forEach((isLeft) => {
      const { pivot, spinner } = createWheelAssembly(wheelR, wheelW, steelMat, tireMat, rotorMat, caliperMat, isLeft, 6);
      pivot.position.set(isLeft ? halfW - 0.14 : -(halfW - 0.14), wheelR, az);
      root.add(pivot);
      wheelSpinners.push(spinner);
      if (axIdx === 0) frontWheelPivots.push(pivot);
    });
  });

  return {
    kind: 'fire',
    spec,
    root,
    bodyGroup,
    frontWheelPivots,
    wheelSpinners,
    lightA,
    lightB,
    halfW,
    halfL,
    height,
    wheelR,
  };
}

export function buildMilitaryPatrolRig(pbr: ProceduralPBR, isSoftwareGl: boolean): EmergencyRig {
  const spec = CAR_CATALOG.military_patrol;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const halfW = spec.halfW;
  const halfL = spec.halfL;
  const height = spec.dims.roofH;
  const wheelR = spec.dims.wheelR;
  const wheelW = spec.dims.wheelW;
  const frontAxZ = spec.wheelbase * 0.5;
  const rearAxZ = -spec.wheelbase * 0.5;

  const oliveMat = new THREE.MeshPhysicalMaterial({
    color: '#4b5b3c',
    roughness: 0.60,
    metalness: 0.28,
    clearcoat: isSoftwareGl ? 0 : 0.15,
  });
  const plateMat = new THREE.MeshStandardMaterial({ color: '#272c25', roughness: 0.65, metalness: 0.45 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.72, roughness: 0.36 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.75 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    roughness: 0.10,
    metalness: 0.24,
    transparent: true,
    opacity: 0.50,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#0c1017', map: pbr.getTireTread(), roughness: 0.88 });
  const rotorMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.65, roughness: 0.4 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5 });

  const arches = [
    { z: frontAxZ, y: wheelR, r: wheelR + 0.11 },
    { z: rearAxZ, y: wheelR, r: wheelR + 0.11 },
  ];

  // Recessed armored V-hull center tub (narrow enough to never touch wheels)
  const hullCore = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.24, 0.54, halfL * 1.84, 4, 2, 6), plateMat);
  hullCore.position.set(0, wheelR + 0.12, 0);
  bodyGroup.add(hullCore);

  // Cylindrical wheel well arch liners over all 4 wheels
  [frontAxZ, rearAxZ].forEach((az) => {
    [-1, 1].forEach((side) => {
      const liner = new THREE.Mesh(
        AutomotiveSurfaceBuilder.createWheelWellLinerGeo(wheelR + 0.105, wheelW * 0.94),
        darkMat
      );
      liner.position.set(side * (halfW - 0.15), wheelR, az);
      bodyGroup.add(liner);
    });
  });

  // Interior crew seats + dash + tactical driver
  const dash = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.48, 0.30, 0.36), plateMat);
  dash.position.set(0, 1.26, 1.38);
  const driver = buildMilitaryGuardRig();
  driver.root.scale.setScalar(0.72);
  driver.root.position.set(0.38, 0.74, 0.78);
  driver.legL.rotation.x = -1.3;
  driver.legR.rotation.x = -1.3;
  driver.armL.rotation.x = -1.0;
  driver.armR.rotation.x = -1.0;
  bodyGroup.add(dash, driver.root);

  // Sloped MRAP hood, armored upper cabin & roof
  const hood = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.66, 0.24, 1.18, 4, 2, 4), oliveMat);
  hood.position.set(0, 1.30, 1.88);
  hood.rotation.x = 0.10;
  hood.castShadow = !isSoftwareGl;
  hood.userData.isBodywork = true;

  const frontArmorNose = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.72, 0.56, 0.34, 4, 2, 2), oliveMat);
  frontArmorNose.position.set(0, 1.00, halfL - 0.22);
  frontArmorNose.userData.isBodywork = true;

  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.64, 0.14, 2.54, 4, 1, 5), oliveMat);
  cabRoof.position.set(0, height - 0.16, -0.34);
  cabRoof.castShadow = !isSoftwareGl;
  cabRoof.userData.isBodywork = true;

  const rearHatch = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.74, 0.92, 0.18, 4, 2, 2), oliveMat);
  rearHatch.position.set(0, 1.38, -halfL + 0.16);
  rearHatch.userData.isBodywork = true;

  // Lofted armored bodysides with true wheel arch cutouts
  [-1, 1].forEach((side) => {
    const flankGeo = AutomotiveSurfaceBuilder.createLoftedBodysideGeo({
      zStart: -halfL + 0.14,
      zEnd: halfL - 0.14,
      stepsZ: 28,
      sideSign: side,
      halfW: halfW - 0.04,
      yBot: 0.52,
      yBeltRear: 1.44,
      yBeltFront: 1.24,
      arches,
      tumblehome: 0.08,
      barrel: 0.02,
      flareOut: 0.05,
      taperFront: 0.08,
      taperRear: 0.04,
      zBodyRear: -halfL + 0.14,
      zBodyFront: halfL - 0.14,
    });
    const flank = new THREE.Mesh(flankGeo, oliveMat);
    flank.castShadow = !isSoftwareGl;
    flank.userData.isBodywork = true;

    // Angled armored upper cabin pillars & ballistic viewports
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.58, 0.11), oliveMat);
    aPillar.position.set(side * (halfW - 0.18), 1.62, 1.24);
    aPillar.rotation.x = -0.44;
    aPillar.rotation.z = side * 0.16;
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.18), oliveMat);
    bPillar.position.set(side * (halfW - 0.18), 1.64, 0.05);
    bPillar.rotation.z = side * 0.14;
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.48), oliveMat);
    cPillar.position.set(side * (halfW - 0.18), 1.64, -1.28);
    cPillar.rotation.z = side * 0.14;

    const armorPortF = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.54), glassMat);
    armorPortF.position.set(side * (halfW - 0.16), 1.64, 0.56);
    armorPortF.rotation.z = side * 0.14;
    const armorPortR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.48), glassMat);
    armorPortR.position.set(side * (halfW - 0.16), 1.64, -0.58);
    armorPortR.rotation.z = side * 0.14;

    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.20, 0.09), plateMat);
    mirror.position.set(side * (halfW - 0.02), 1.46, 1.18);

    // Side running step cleanly between front & rear wheel arches
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, Math.max(0.8, frontAxZ - rearAxZ - wheelR * 2 - 0.24)), steelMat);
    step.position.set(side * (halfW - 0.04), 0.48, 0);
    step.userData.isBodywork = true;

    const hlBucket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.06), plateMat);
    hlBucket.position.set(side * 0.72, 1.04, halfL - 0.07);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.06), new THREE.MeshBasicMaterial({ color: '#fef9c3' }));
    hl.position.set(side * 0.72, 1.04, halfL - 0.05);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, 0.06), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
    tl.position.set(side * 0.80, 1.08, -halfL + 0.06);

    bodyGroup.add(flank, aPillar, bPillar, cPillar, armorPortF, armorPortR, mirror, step, hlBucket, hl, tl);
  });

  const grille = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.24, 0.42, 0.08), plateMat);
  grille.position.set(0, 1.02, halfL - 0.04);

  const bullbar = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.88, 0.44, 0.20, 4, 2, 2), steelMat);
  bullbar.position.set(0, 0.74, halfL + 0.06);
  bullbar.userData.isBodywork = true;

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.88, 0.28, 0.20, 4, 2, 2), steelMat);
  rearBumper.position.set(0, 0.62, -halfL + 0.04);
  rearBumper.userData.isBodywork = true;

  // Rear mounted spare wheel + jerry can rack
  const spareWheel = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.80, wheelR * 0.80, 0.24, 16), tireMat);
  spareWheel.rotation.x = Math.PI / 2;
  spareWheel.position.set(-0.34, 1.22, -halfL + 0.02);
  const jerryCan = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.40, 0.16), plateMat);
  jerryCan.position.set(0.46, 1.22, -halfL + 0.02);

  // Slanted armored split windshield
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.44, 0.52, 0.06), glassMat);
  windshield.position.set(0, 1.62, 1.22);
  windshield.rotation.x = -0.44;
  const wsDivider = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.56, 0.09), oliveMat);
  wsDivider.position.set(0, 1.62, 1.23);
  wsDivider.rotation.x = -0.44;

  // Rotating armored roof turret + armored gun shield + elevating .50 cal HMG
  const turretGroup = new THREE.Group();
  turretGroup.position.set(0, height - 0.08, -0.35);

  const turretRing = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.54, 0.16, 14), plateMat);
  turretRing.userData.isBodywork = true;
  const gunShieldFront = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.08), oliveMat);
  gunShieldFront.position.set(0, 0.28, 0.38);
  gunShieldFront.rotation.x = -0.18;
  const gunShieldL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.40, 0.46), oliveMat);
  gunShieldL.position.set(0.40, 0.26, 0.14);
  const gunShieldR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.40, 0.46), oliveMat);
  gunShieldR.position.set(-0.40, 0.26, 0.14);
  turretGroup.add(turretRing, gunShieldFront, gunShieldL, gunShieldR);

  const barrelPivot = new THREE.Group();
  barrelPivot.position.set(0, 0.26, 0.12);
  const gunReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.46), steelMat);
  gunReceiver.position.set(0, 0, 0.14);
  const hmgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.88, 10), plateMat);
  hmgBarrel.rotation.x = Math.PI / 2;
  hmgBarrel.position.set(0, 0.02, 0.68);
  const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.20, 0.24), oliveMat);
  ammoBox.position.set(0.16, -0.02, 0.12);
  barrelPivot.add(gunReceiver, hmgBarrel, ammoBox);
  turretGroup.add(barrelPivot);

  // Tactical roof beacon bar (amber / green)
  const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.22), plateMat);
  barBase.position.set(0, height - 0.08, 0.72);
  const lightA = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.12, 0.20), new THREE.MeshBasicMaterial({ color: '#f59e0b' }));
  lightA.position.set(0.36, height, 0.72);
  const lightB = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.12, 0.20), new THREE.MeshBasicMaterial({ color: '#10b981' }));
  lightB.position.set(-0.36, height, 0.72);

  bodyGroup.add(
    hood,
    frontArmorNose,
    cabRoof,
    rearHatch,
    grille,
    bullbar,
    rearBumper,
    spareWheel,
    jerryCan,
    windshield,
    wsDivider,
    turretGroup,
    barBase,
    lightA,
    lightB
  );

  const frontWheelPivots: THREE.Group[] = [];
  const wheelSpinners: THREE.Group[] = [];
  [frontAxZ, rearAxZ].forEach((az, axIdx) => {
    [true, false].forEach((isLeft) => {
      const { pivot, spinner } = createWheelAssembly(wheelR, wheelW, steelMat, tireMat, rotorMat, caliperMat, isLeft, 6);
      pivot.position.set(isLeft ? halfW - 0.14 : -(halfW - 0.14), wheelR, az);
      root.add(pivot);
      wheelSpinners.push(spinner);
      if (axIdx === 0) frontWheelPivots.push(pivot);
    });
  });

  return {
    kind: 'military_patrol',
    spec,
    root,
    bodyGroup,
    frontWheelPivots,
    wheelSpinners,
    lightA,
    lightB,
    turretGroup,
    barrelPivot,
    muzzleLocal: { x: 0, y: height + 0.18, z: 0.78 },
    halfW,
    halfL,
    height,
    wheelR,
  };
}

export function buildMilitaryGuardRig(): HumanoidRig {
  const rig = buildHumanoidRig({
    jacketColor: '#3f4a3c',
    pantsColor: '#272c25',
    skinColor: '#f1c27d',
    hairColor: '#1e1b18',
    castShadow: false,
  });

  const vestMat = new THREE.MeshStandardMaterial({ color: '#1f241e', roughness: 0.68 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: '#272c25', roughness: 0.58 });
  const visorMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.35, roughness: 0.25 });
  const gunMat = new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.7, roughness: 0.38 });

  const plateCarrier = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.28), vestMat);
  plateCarrier.position.set(0, 1.22, 0);
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.158, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    helmetMat
  );
  helmet.position.set(0, 1.66, -0.01);
  const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.055, 0.05), visorMat);
  goggles.position.set(0, 1.65, 0.125);
  rig.bodyTilt.add(plateCarrier, helmet, goggles);

  // Carbine rifle carried at the ready
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.44), gunMat);
  receiver.position.set(0, -0.54, 0.18);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.38, 8), gunMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, -0.51, 0.54);
  rig.armR.add(receiver, barrel);

  return rig;
}

