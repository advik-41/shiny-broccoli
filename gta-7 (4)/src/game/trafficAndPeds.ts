import * as THREE from 'three';
import {
  AIRPORT_ZONE,
  CAR_CATALOG,
  CITY2_ROAD_X,
  CITY2_ROAD_Z,
  CITY2_GATEWAY_Z,
  COUNTRYSIDE_INTERCHANGE_Z,
  CURVED_ROAD_SPECS,
  DrivewayCarEntry,
  HIGHWAY_COORD,
  HouseProperty,
  MILITARY_BASE,
  NORTH_HWY_Z_END,
  NORTH_HWY_Z_START,
  OUTER_EAST_AVENUE_X,
  OUTER_NORTH_AVENUE_Z,
  PED_COLORS,
  ROAD_COORDS,
  TRAFFIC_COLORS,
  WORLD_BOUNDS,
  pickWeightedTrafficModel,
} from './catalog';
import { DebrisSpawnRequest } from './debris';
import { CrashedAgentReport, EmergencyBlockadeZone } from './emergencySystem';
import { ProceduralPBR } from './pbrTextures';
import { computeCivilianPoliceYield } from './policeSystem';
import { computeTrafficAvoidance } from './roadNav';
import {
  SoftBodyDeformEvent,
  SoftBodyMeshDeformer,
  SoftBodyPhysics,
  buildLocalHitboxNodes,
  computeCrashHealthLoss,
} from './softBody';
import {
  CombatTargetBox,
  ProjectileOwner,
  computeRealisticAimSpread,
  hasLineOfSightOcclusion,
} from './combatSystem';
import {
  EmergencyRig,
  HumanoidRig,
  VehicleRig,
  buildHumanoidRig,
  buildMilitaryGuardRig,
  buildMilitaryPatrolRig,
  buildVehicleModel,
} from './vehicleBuilder';
import { ParkingSlotMeta, RoadworkZoneMeta, TrafficLightNode } from './worldBuilder';
import {
  DynamicVehicleObstacle,
  HIGHWAY_SLIP_RAMPS,
  HW_LOOP_CACHE,
  HighwaySlipRampSpec,
  InterchangeId,
  SplinePathCache,
  UNDER_HW_ROUNDABOUTS,
  WorldCollider,
  WorldElevation,
  evalNorthHighwayElevation,
  findClosestHighwayDist,
  resolveCircleOBBCollisions,
  resolveMultiNodeOBBCollisions,
  resolveVehicleCapsulePair,
  sampleHighwayLoopDist,
  sampleSplineAtDist,
} from './worldElevation';

export { resolveVehicleCapsulePair };

function buildSplineCache(points: Array<{ x: number; z: number }>): SplinePathCache {
  const cumLen = [0];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
    cumLen.push(total);
  }
  return { points, cumLen, totalLen: Math.max(1, total) };
}

interface SuburbSplineEntry {
  id: string;
  cache: SplinePathCache;
  closed: boolean;
  oneWay: boolean;
  speedBase: number;
  isDirt: boolean;
  isRacetrack: boolean;
}

const SUBURB_LOOPS: SuburbSplineEntry[] = CURVED_ROAD_SPECS.filter(
  (s) => (s.isSuburbLoop && s.id.endsWith('_loop')) || s.isDirt || s.isRacetrack
).map((s) => {
  const cache = buildSplineCache(s.points);
  const pFirst = s.points[0];
  const pLast = s.points[s.points.length - 1];
  const closed = Math.hypot(pLast.x - pFirst.x, pLast.z - pFirst.z) < 25;
  return {
    id: s.id,
    cache,
    closed,
    oneWay: Boolean(s.isRacetrack),
    speedBase: s.isRacetrack ? 32 : s.isDirt ? 11.5 : 13.0,
    isDirt: Boolean(s.isDirt),
    isRacetrack: Boolean(s.isRacetrack),
  };
});

export interface SlipRampCacheEntry {
  spec: HighwaySlipRampSpec;
  cache: SplinePathCache;
  rbIndex: number;
  isOutboundOnRamp: boolean;
  p0Angle: number;
  targetHwCwDir: 1 | -1;
}

function resolveBeltwayCwDirForInterchange(
  interId: InterchangeId,
  tx: number,
  tz: number
): 1 | -1 {
  if (interId === 'north') return tx >= 0 ? 1 : -1;
  if (interId === 'south') return tx <= 0 ? 1 : -1;
  if (interId === 'east') return tz >= 0 ? 1 : -1;
  if (interId === 'countryside' || interId === 'city2_gateway') return tz >= 0 ? 1 : -1;
  return tz <= 0 ? 1 : -1;
}

export const SLIP_RAMP_CACHES: SlipRampCacheEntry[] = HIGHWAY_SLIP_RAMPS.map((spec) => {
  const cache = buildSplineCache(spec.points);
  const rbIndex = Math.max(
    0,
    UNDER_HW_ROUNDABOUTS.findIndex((r) => r.id === spec.interchangeId)
  );
  const rb = UNDER_HW_ROUNDABOUTS[rbIndex];
  const p0 = spec.points[0];
  const p1 = spec.points[1];
  const pLast = spec.points[spec.points.length - 1];
  const pPrev = spec.points[spec.points.length - 2];

  const rx = p0.x - rb.cx;
  const rz = p0.z - rb.cz;
  const rLen = Math.hypot(rx, rz) || 1;
  // Roundabout orbits with rbAngle decreasing -> orbit tangent is (rz/r, -rx/r)
  const orbitTanX = rz / rLen;
  const orbitTanZ = -rx / rLen;
  const rampStartDot = (p1.x - p0.x) * orbitTanX + (p1.z - p0.z) * orbitTanZ;
  const isOutboundOnRamp = rampStartDot > 0;
  const p0Angle = Math.atan2(rz, rx);
  const targetHwCwDir = resolveBeltwayCwDirForInterchange(
    spec.interchangeId,
    pLast.x - pPrev.x,
    pLast.z - pPrev.z
  );
  return { spec, cache, rbIndex, isOutboundOnRamp, p0Angle, targetHwCwDir };
});

function computeRoundaboutOrbitDelta(curAngle: number, targetAngle: number): number {
  let delta = curAngle - targetAngle;
  while (delta <= 0.14) delta += Math.PI * 2;
  while (delta > Math.PI * 2 + 0.14) delta -= Math.PI * 2;
  return delta;
}

function getUnderHwCityExit(rbIndex: number, selector = 0): {
  axis: 'NS' | 'EW';
  dir: 1 | -1;
  laneCoord: number;
  exitAngle: number;
  toNorthHwy?: boolean;
  cityRegion?: 'city1' | 'city2';
} {
  const rb = UNDER_HW_ROUNDABOUTS[rbIndex];
  if (rb.id === 'north') {
    return { axis: 'NS', dir: 1, laneCoord: -4.5, exitAngle: Math.atan2(28, -4.5), cityRegion: 'city1' };
  }
  if (rb.id === 'south') {
    return { axis: 'NS', dir: -1, laneCoord: 4.5, exitAngle: Math.atan2(-28, 4.5), cityRegion: 'city1' };
  }
  if (rb.id === 'east') {
    return { axis: 'EW', dir: -1, laneCoord: -4.5, exitAngle: Math.atan2(-4.5, -28), cityRegion: 'city1' };
  }
  if (rb.id === 'countryside') {
    const goEast = selector % 2 === 0;
    return {
      axis: 'EW',
      dir: goEast ? 1 : -1,
      laneCoord: COUNTRYSIDE_INTERCHANGE_Z + (goEast ? 4.5 : -4.5),
      exitAngle: Math.atan2(goEast ? 4.5 : -4.5, goEast ? 28 : -28),
    };
  }
  if (rb.id === 'city2_gateway') {
    const mode = Math.abs(selector) % 3;
    if (mode === 0) {
      // Northbound straight into City 2 x=0 avenue
      return { axis: 'NS', dir: -1, laneCoord: 4.5, exitAngle: Math.atan2(-28, 4.5), cityRegion: 'city2' };
    }
    if (mode === 1) {
      // Eastbound onto z = -1680
      return { axis: 'EW', dir: 1, laneCoord: CITY2_GATEWAY_Z + 4.5, exitAngle: Math.atan2(4.5, 28), cityRegion: 'city2' };
    }
    // Westbound onto z = -1680
    return { axis: 'EW', dir: -1, laneCoord: CITY2_GATEWAY_Z - 4.5, exitAngle: Math.atan2(-4.5, -28), cityRegion: 'city2' };
  }
  return { axis: 'EW', dir: 1, laneCoord: 4.5, exitAngle: Math.atan2(4.5, 28), cityRegion: 'city1' };
}

export function sampleOpenSplineAtDist(
  cache: SplinePathCache,
  dist: number,
  laneOff: number,
  dir: 1 | -1
): { x: number; z: number; yaw: number } {
  const d = Math.max(0, Math.min(cache.totalLen - 0.001, dist));
  let seg = 0;
  for (let i = 0; i < cache.cumLen.length - 1; i++) {
    if (d >= cache.cumLen[i] && d <= cache.cumLen[i + 1]) {
      seg = i;
      break;
    }
  }
  const s0 = cache.cumLen[seg];
  const s1 = cache.cumLen[seg + 1] || cache.totalLen;
  const t = s1 > s0 ? (d - s0) / (s1 - s0) : 0;
  const p0 = cache.points[seg];
  const p1 = cache.points[Math.min(cache.points.length - 1, seg + 1)];
  const bx = p0.x + (p1.x - p0.x) * t;
  const bz = p0.z + (p1.z - p0.z) * t;

  let tx = (p1.x - p0.x) * dir;
  let tz = (p1.z - p0.z) * dir;
  const len = Math.hypot(tx, tz) || 1;
  tx /= len;
  tz /= len;
  const rx = -tz;
  const rz = tx;
  return {
    x: bx + rx * laneOff,
    z: bz + rz * laneOff,
    yaw: Math.atan2(tx, tz),
  };
}

export function isFlyoverNoTurnIntersection(
  axis: 'NS' | 'EW',
  baseRoad: number,
  crossCoord: number
): boolean {
  const ix = axis === 'NS' ? baseRoad : crossCoord;
  const iz = axis === 'NS' ? crossCoord : baseRoad;
  return (ix === 120 && iz === 0) || (ix === 0 && iz === -120);
}

export function isUnderFlyoverMedianBay(x: number, z: number): boolean {
  return (
    (Math.abs(z + 120) < 15.0 && Math.abs(x) > 10.5 && Math.abs(x) < 77.5) ||
    (Math.abs(x - 120) < 15.0 && Math.abs(z) > 10.5 && Math.abs(z) < 77.5)
  );
}

export function shouldYieldRoundaboutLookRight(
  entryX: number,
  entryZ: number,
  orbitVehicles: ReadonlyArray<{ x: number; z: number }>
): boolean {
  const entryAng = Math.atan2(entryZ, entryX);
  for (let i = 0; i < orbitVehicles.length; i++) {
    const b = orbitVehicles[i];
    const r = Math.hypot(b.x, b.z);
    if (r < 12.5 || r > 30.5) continue;
    let angDiff = Math.atan2(b.z, b.x) - entryAng;
    while (angDiff > Math.PI) angDiff -= Math.PI * 2;
    while (angDiff < -Math.PI) angDiff += Math.PI * 2;
    // Circulating cars decrease rbAngle, so upstream oncoming cars sit in (-0.22..+1.25) rad ahead of entry ray
    if ((angDiff > -0.22 && angDiff < 1.25) || Math.hypot(b.x - entryX, b.z - entryZ) < 18.5) {
      return true;
    }
  }
  return false;
}

export function sampleQuadraticBezierTurn(
  p0x: number,
  p0z: number,
  cpx: number,
  cpz: number,
  p1x: number,
  p1z: number,
  t: number
): { x: number; z: number; yaw: number } {
  const ct = Math.max(0, Math.min(1, t));
  const omt = 1 - ct;
  const x = omt * omt * p0x + 2 * omt * ct * cpx + ct * ct * p1x;
  const z = omt * omt * p0z + 2 * omt * ct * cpz + ct * ct * p1z;
  const dxdt = 2 * omt * (cpx - p0x) + 2 * ct * (p1x - cpx);
  const dzdt = 2 * omt * (cpz - p0z) + 2 * ct * (p1z - cpz);
  const yaw = Math.hypot(dxdt, dzdt) > 0.001 ? Math.atan2(dxdt, dzdt) : 0;
  return { x, z, yaw };
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function smoothstepDeriv(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 6 * c * (1 - c);
}

export const CRASH_DESPAWN_SECONDS = 60.0;
export const SUBURB_RIGHT_LANE_OFFSET = 3.1;
export const MAX_PROXY_RENDER_DIST = 350;

export function computeGridIntersectionTurn(
  axis: 'NS' | 'EW',
  dir: 1 | -1,
  crossCoord: number,
  turnRight: boolean
): { newAxis: 'NS' | 'EW'; newDir: 1 | -1; newLaneCoord: number; newYaw: number } {
  const fwdX = axis === 'NS' ? 0 : dir;
  const fwdZ = axis === 'NS' ? dir : 0;
  // Right-hand turn vector in (+Z fwd, +X left) frame is (-fwdZ, fwdX); Left is (fwdZ, -fwdX)
  const nfx = turnRight ? -fwdZ : fwdZ;
  const nfz = turnRight ? fwdX : -fwdX;
  const newAxis: 'NS' | 'EW' = Math.abs(nfz) > 0.5 ? 'NS' : 'EW';
  const newDir: 1 | -1 = (newAxis === 'NS' ? nfz : nfx) > 0 ? 1 : -1;
  const newLaneCoord =
    crossCoord + (newAxis === 'NS' ? (newDir === 1 ? -4.5 : 4.5) : newDir === 1 ? 4.5 : -4.5);
  const newYaw = newAxis === 'NS' ? (newDir === 1 ? 0 : Math.PI) : newDir === 1 ? Math.PI / 2 : -Math.PI / 2;
  return { newAxis, newDir, newLaneCoord, newYaw };
}

export interface TrafficAgent {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  rollVel: number;
  rolledOver: boolean;
  speed: number;
  targetSpeed: number;
  kind: 'grid' | 'highway' | 'suburb' | 'north_highway';
  gridRegion: 'city1' | 'city2';
  axis: 'NS' | 'EW';
  dir: 1 | -1;
  laneCoord: number;
  hwDist: number;
  hwLaneOffset: number;
  hwCwDir: 1 | -1;
  hwTransitionCooldown: number;
  suburbRoadIdx: number;
  suburbDist: number;
  suburbDir: 1 | -1;
  modelId: string;
  color: string;
  halfW: number;
  halfL: number;
  wheelbase: number;
  height: number;
  wheelR: number;
  mass: number;
  detailSlot: number; // -1 if currently rendered via InstancedMesh proxy
  isDetail: boolean;
  stunTimer: number;
  totaledTimer: number;
  crashDeformTimer: number | null;
  stallTimer: number;
  passOffset: number;
  passTimer: number;
  turnCooldown: number;
  lastCrossCoord: number;
  laneShift: number;
  pendingPullOver: boolean;
  turnArc: {
    active: boolean;
    p0x: number;
    p0z: number;
    cpx: number;
    cpz: number;
    p1x: number;
    p1z: number;
    t: number;
    arcLen: number;
    newAxis: 'NS' | 'EW';
    newDir: 1 | -1;
    newLaneCoord: number;
    crossCoord: number;
  };
  slipTransition: {
    active: boolean;
    rampIdx: number;
    dist: number;
    outbound: boolean;
    dir: 1 | -1;
    targetHwCwDir: 1 | -1;
    targetAxis: 'NS' | 'EW';
    targetDir: 1 | -1;
    targetLaneCoord: number;
  };
  rbState: 'none' | 'orbit';
  rbCenterX: number;
  rbCenterZ: number;
  rbAngle: number;
  rbRadius: number;
  rbRemainingAngle: number;
  rbExitKind: 'grid' | 'ramp' | 'north_highway';
  rbExitRampIdx: number;
  rbExitAxis: 'NS' | 'EW';
  rbExitDir: 1 | -1;
  rbExitRegion: 'city1' | 'city2';
  softBody: SoftBodyPhysics;
  deformEvents: SoftBodyDeformEvent[];
  hasDriver: boolean;
}

interface ParkedCar {
  id: number;
  modelId: string;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  halfW: number;
  halfL: number;
  height: number;
  mass: number;
  mesh: THREE.Group;
  rig?: VehicleRig;
  softBody?: SoftBodyPhysics;
  deformer?: SoftBodyMeshDeformer;
}

interface MilitaryPatrolUnit {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  rollVel: number;
  rolledOver: boolean;
  speed: number;
  wpIdx: number;
  homeX: number;
  homeZ: number;
  homeYaw: number;
  homeWpIdx: number;
  driverHp: number;
  driverAlive: boolean;
  wreckTimer: number;
  stunTimer: number;
  flashPhase: number;
  turretYaw: number;
  barrelPitch: number;
  fireCooldown: number;
  rig: EmergencyRig;
  softBody: SoftBodyPhysics;
  deformer: SoftBodyMeshDeformer;
}

interface MilitaryGuardUnit {
  id: number;
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  speed: number;
  walkCycle: number;
  fireCooldown: number;
  swingPhase: number;
  health: number;
  stunTimer: number;
  recoilBloom: number;
  rig: HumanoidRig;
}

export interface PlayerTrafficObstacle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  halfW: number;
  halfL: number;
  active: boolean;
}

export interface TrafficBulletSpawn {
  owner: ProjectileOwner;
  shooterKey?: string;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
}

export interface TrafficStepOutput {
  enemyBullets: TrafficBulletSpawn[];
  debrisEvents: DebrisSpawnRequest[];
  fortApexArrested: boolean;
  fortApexArrestProgress: number;
}

interface DrivewayVehicle {
  id: number;
  uid: string;
  modelId: string;
  paintColor: string;
  rimColor: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  halfW: number;
  halfL: number;
  height: number;
  mass: number;
  rig: VehicleRig;
}

export interface EnterableVehicleCandidate {
  kind: 'traffic' | 'parked' | 'driveway';
  id: number;
  uid?: string;
  modelId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  dist: number;
}

interface Pedestrian {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  speed: number;
  axis: 'NS' | 'EW';
  dir: 1 | -1;
  walkPhase: number;
  state: 'walk' | 'falling' | 'down' | 'gettingUp';
  stateTimer: number;
  fallTilt: number;
  color: string;
  detailSlot: number;
}

export interface PedestrianHitResult {
  hit: boolean;
  impactSpeed: number;
  worldPoint: { x: number; y: number; z: number };
}

const WORLD_TRAFFIC_TOTAL = 224;
const MAX_DETAIL_CARS = 32;
const WORLD_PEDS_TOTAL = 204;
const MAX_DETAIL_PEDS = 34;

const SKIN_TONES = ['#f5cba7', '#e0ac69', '#c68642', '#8d5524', '#f1c27d'];
const HAIR_TONES = ['#1e1b18', '#4a3525', '#8b5a2b', '#d4a373', '#334155'];
const PANTS_TONES = ['#0f172a', '#1e293b', '#334155', '#3f3f46', '#1e3a5f'];

function buildLowPolyCarProxyGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, 0.08);
  shape.lineTo(0.5, 0.08);
  shape.lineTo(0.49, 0.36);
  shape.lineTo(0.32, 0.42);
  shape.lineTo(0.14, 0.72);
  shape.lineTo(-0.22, 0.72);
  shape.lineTo(-0.42, 0.44);
  shape.lineTo(-0.5, 0.38);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.96, bevelEnabled: false });
  geo.translate(0, 0, -0.48);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildLowPolyPedProxyGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CapsuleGeometry(0.22, 1.15, 4, 6);
  geo.translate(0, 0.80, 0);
  return geo;
}

export class TrafficAndPedManager {
  private agents: TrafficAgent[] = [];
  private parked: ParkedCar[] = [];
  private militaryPatrols: MilitaryPatrolUnit[] = [];
  private militaryGuards: MilitaryGuardUnit[] = [];
  private drivewayCars: DrivewayVehicle[] = [];
  private peds: Pedestrian[] = [];
  private detailCarPool: VehicleRig[] = [];
  private detailDeformers: SoftBodyMeshDeformer[] = [];
  private slotLastAgentId: number[] = [];
  private slotLastDeformCount: number[] = [];
  private detailPedPool: HumanoidRig[] = [];
  private proxyCarInst: THREE.InstancedMesh;
  private proxyPedInst: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();
  private pbr: ProceduralPBR;
  private isSoftwareGl: boolean;

  private lightTimer = 0;
  private lightPhase: 0 | 1 | 2 | 3 = 0;
  private lightsInitialized = false;
  private simClock = 0;
  private baseAlertTimer = 0;
  private fortApexArrestProgress = 0;
  private group = new THREE.Group();
  private lastObstacles: DynamicVehicleObstacle[] = [];
  private lastObstacleTargets: Array<
    | { kind: 'agent'; agent: TrafficAgent }
    | { kind: 'driveway'; car: DrivewayVehicle }
    | { kind: 'military'; unit: MilitaryPatrolUnit }
    | { kind: 'parked'; car: ParkedCar }
    | null
  > = [];
  private outCombatTargets: CombatTargetBox[] = [];
  private pendingDebris: DebrisSpawnRequest[] = [];
  private outBullets: TrafficBulletSpawn[] = [];
  private stepOutput: TrafficStepOutput = {
    enemyBullets: this.outBullets,
    debrisEvents: [],
    fortApexArrested: false,
    fortApexArrestProgress: 0,
  };

  public activeDetailCount = 0;
  public proxyCount = 0;
  public activePedDetailCount = 0;
  public proxyPedCount = 0;

  constructor(
    scene: THREE.Scene,
    pbr: ProceduralPBR,
    parkingSlots: ParkingSlotMeta[],
    isSoftwareGl: boolean
  ) {
    this.pbr = pbr;
    this.isSoftwareGl = isSoftwareGl;
    scene.add(this.group);

    // 1. Prebuild 32 full 1:1 VehicleRigs + SoftBodyMeshDeformers for close-range streaming pool
    for (let s = 0; s < MAX_DETAIL_CARS; s++) {
      const modelId = pickWeightedTrafficModel((s * 0.6180339) % 1);
      const spec = CAR_CATALOG[modelId];
      const rig = buildVehicleModel(spec, '#64748b', '#94a3b8', pbr, false, isSoftwareGl);
      rig.root.visible = false;
      this.group.add(rig.root);
      this.detailCarPool.push(rig);

      const deformer = new SoftBodyMeshDeformer();
      deformer.registerBodyGroup(rig.bodyGroup);
      this.detailDeformers.push(deformer);
      this.slotLastAgentId.push(-1);
      this.slotLastDeformCount.push(0);
    }

    // 2. Single-draw-call InstancedMesh for 224 low-poly distant placeholder cars
    const proxyCarGeo = buildLowPolyCarProxyGeometry();
    const proxyCarMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.42,
      metalness: 0.35,
    });
    this.proxyCarInst = new THREE.InstancedMesh(proxyCarGeo, proxyCarMat, WORLD_TRAFFIC_TOTAL);
    this.proxyCarInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.proxyCarInst.frustumCulled = false;
    this.group.add(this.proxyCarInst);

    const raceModels = ['amg_one', 'aston_valkyrie', 'chiron_ss', 'supra_mk5', 'cls63_amg'] as const;
    const dirtModels = ['g63_6x6', 'rav4', 'range_rover', 'tesla_cybertruck', 'yaris_grs', 'toyota_ae86'] as const;

    // 3. Populate 224 traffic agents:
    // 0..39: Beltway | 40..87: Suburbs + Dirt Loops + Racetrack | 88..101: North Highway
    // 102..117: City 1 Outer Avenues | 118..189: City 1 Grid | 190..223: Northbay City 2 Grid
    for (let i = 0; i < WORLD_TRAFFIC_TOTAL; i++) {
      const kind: 'highway' | 'suburb' | 'north_highway' | 'grid' =
        i < 40
          ? 'highway'
          : i < 88 && SUBURB_LOOPS.length > 0
          ? 'suburb'
          : i < 102
          ? 'north_highway'
          : 'grid';

      let gridRegion: 'city1' | 'city2' = i >= 190 ? 'city2' : 'city1';
      let suburbRoadIdx = 0;
      let suburbDist = 0;
      let suburbDir: 1 | -1 = 1;
      let modelId = pickWeightedTrafficModel((i * 0.6180339) % 1);

      let x = 0;
      let z = 0;
      let yaw = 0;
      let axis: 'NS' | 'EW' = 'NS';
      let dir: 1 | -1 = 1;
      let laneCoord = 0;
      let hwDist = 0;
      let hwLaneOffset = 5.4;
      let hwCwDir: 1 | -1 = 1;

      if (kind === 'highway') {
        hwCwDir = i % 2 === 0 ? 1 : -1;
        // Positive laneBand along right-hand normal places cwDir=1 on inner carriageway & cwDir=-1 on outer carriageway
        hwLaneOffset = (i >> 1) % 2 === 0 ? 5.2 : 10.0;
        hwDist = ((i * HW_LOOP_CACHE.totalLen) / 40) % HW_LOOP_CACHE.totalLen;
        const s = sampleHighwayLoopDist(hwDist, hwLaneOffset, hwCwDir);
        x = s.x;
        z = s.z;
        yaw = s.yaw;
      } else if (kind === 'suburb') {
        const subIdx = i - 40;
        suburbRoadIdx = subIdx % SUBURB_LOOPS.length;
        const entry = SUBURB_LOOPS[suburbRoadIdx];
        suburbDir = entry.oneWay ? 1 : subIdx % 2 === 0 ? 1 : -1;
        if (entry.isRacetrack) {
          modelId = raceModels[subIdx % raceModels.length];
        } else if (entry.isDirt) {
          modelId = dirtModels[subIdx % dirtModels.length];
        }
        if (entry.id.startsWith('city2_') || entry.isRacetrack) {
          gridRegion = 'city2';
        }
        suburbDist = ((subIdx * 53) % Math.max(10, Math.floor(entry.cache.totalLen)));
        const laneOff = entry.isRacetrack
          ? subIdx % 2 === 0
            ? -2.8
            : 2.8
          : SUBURB_RIGHT_LANE_OFFSET;
        const s = entry.closed
          ? sampleSplineAtDist(entry.cache, suburbDist, laneOff, suburbDir)
          : sampleOpenSplineAtDist(entry.cache, suburbDist, laneOff, suburbDir);
        x = s.x;
        z = s.z;
        yaw = s.yaw;
      } else if (kind === 'north_highway') {
        const nhIdx = i - 88;
        axis = 'NS';
        dir = nhIdx % 2 === 0 ? 1 : -1;
        laneCoord = dir === 1 ? -8.5 : 8.5;
        const span = Math.abs(NORTH_HWY_Z_END - NORTH_HWY_Z_START) - 90;
        const frac = (nhIdx + 0.5) / 14;
        x = laneCoord;
        z = NORTH_HWY_Z_START - 45 - frac * span;
        yaw = dir === 1 ? 0 : Math.PI;
      } else if (gridRegion === 'city2') {
        const c2Idx = i - 190;
        axis = c2Idx % 2 === 0 ? 'NS' : 'EW';
        dir = c2Idx % 4 < 2 ? 1 : -1;
        const roadPool = axis === 'NS' ? CITY2_ROAD_X : CITY2_ROAD_Z;
        const roadCoord = roadPool[(c2Idx * 3 + 1) % roadPool.length];
        const laneOffset = axis === 'NS' ? (dir === 1 ? -4.5 : 4.5) : dir === 1 ? 4.5 : -4.5;
        laneCoord = roadCoord + laneOffset;
        if (axis === 'NS') {
          let along = -2140 + ((c2Idx * 59) % 440);
          if (roadCoord === 0 && along > -1720) along = -1735 - (c2Idx % 4) * 35;
          x = laneCoord;
          z = along;
        } else {
          let along = -225 + ((c2Idx * 61) % 450);
          if (roadCoord === CITY2_GATEWAY_Z && Math.abs(along) < 42) {
            along = along >= 0 ? 55 : -55;
          }
          x = along;
          z = laneCoord;
        }
        yaw = axis === 'NS' ? (dir === 1 ? 0 : Math.PI) : dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      } else if (i < 118) {
        // Outer North Commercial (z=-460) and Outer East Ring (x=450) boulevard traffic
        const outIdx = i - 102;
        const isNorth = outIdx % 2 === 0;
        axis = isNorth ? 'EW' : 'NS';
        dir = (outIdx >> 1) % 2 === 0 ? 1 : -1;
        const roadCoord = isNorth ? OUTER_NORTH_AVENUE_Z : OUTER_EAST_AVENUE_X;
        const laneOffset = axis === 'NS' ? (dir === 1 ? -4.5 : 4.5) : dir === 1 ? 4.5 : -4.5;
        laneCoord = roadCoord + laneOffset;
        const along = -320 + ((outIdx * 41) % 640);
        x = axis === 'NS' ? laneCoord : along;
        z = axis === 'NS' ? along : laneCoord;
        yaw = axis === 'NS' ? (dir === 1 ? 0 : Math.PI) : dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        const gIdx = i - 118;
        axis = gIdx % 2 === 0 ? 'NS' : 'EW';
        dir = gIdx % 4 < 2 ? 1 : -1;
        const roadCoord = ROAD_COORDS[(gIdx * 3 + 1) % ROAD_COORDS.length];
        const laneOffset = axis === 'NS' ? (dir === 1 ? -4.5 : 4.5) : dir === 1 ? 4.5 : -4.5;
        laneCoord = roadCoord + laneOffset;
        let along = -340 + ((gIdx * 59) % 680);
        // Never spawn ground traffic inside under-flyover median bays; push onto approach straight or elevated deck
        if (
          (roadCoord === 120 && axis === 'NS' && Math.abs(along) < 82) ||
          (roadCoord === -120 && axis === 'EW' && Math.abs(along) < 82)
        ) {
          along = along >= 0 ? Math.max(92, along) : Math.min(-92, along);
        }
        x = axis === 'NS' ? laneCoord : along;
        z = axis === 'NS' ? along : laneCoord;
        yaw = axis === 'NS' ? (dir === 1 ? 0 : Math.PI) : dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      }

      const spec = CAR_CATALOG[modelId];
      const color = TRAFFIC_COLORS[i % TRAFFIC_COLORS.length];

      const onFlyoverRoad =
        kind === 'grid' &&
        gridRegion === 'city1' &&
        ((axis === 'NS' && Math.abs(x - 120) < 9 && Math.abs(z) < 76) ||
          (axis === 'EW' && Math.abs(z + 120) < 9 && Math.abs(x) < 76));
      const hintY =
        kind === 'north_highway'
          ? evalNorthHighwayElevation(x, z) ?? 0.25
          : onFlyoverRoad
          ? 8.0
          : 0.25;
      const y = WorldElevation.getGroundHeight(x, z, hintY).y;

      const baseSpd =
        kind === 'highway' || kind === 'north_highway'
          ? 20 + ((i * 7) % 13) * 1.25
          : kind === 'suburb'
          ? SUBURB_LOOPS[suburbRoadIdx].speedBase + (i % 5) * 1.4
          : 11.5 + (i % 5) * 1.4;

      this.agents.push({
        id: i,
        x,
        y,
        z,
        vx: Math.sin(yaw) * baseSpd,
        vz: Math.cos(yaw) * baseSpd,
        yaw,
        pitch: 0,
        roll: 0,
        rollVel: 0,
        rolledOver: false,
        speed: baseSpd,
        targetSpeed: baseSpd,
        kind,
        gridRegion,
        axis,
        dir,
        laneCoord,
        hwDist,
        hwLaneOffset,
        hwCwDir,
        hwTransitionCooldown: 0,
        suburbRoadIdx,
        suburbDist,
        suburbDir,
        modelId,
        color,
        halfW: spec.halfW,
        halfL: spec.halfL,
        wheelbase: spec.wheelbase,
        height: spec.dims.roofH,
        wheelR: spec.dims.wheelR,
        mass: spec.mass,
        detailSlot: -1,
        isDetail: false,
        stunTimer: 0,
        totaledTimer: 0,
        crashDeformTimer: null,
        stallTimer: 0,
        passOffset: 0,
        passTimer: 0,
        turnCooldown: 0,
        lastCrossCoord: 999,
        laneShift: 0,
        pendingPullOver: false,
        turnArc: {
          active: false,
          p0x: 0,
          p0z: 0,
          cpx: 0,
          cpz: 0,
          p1x: 0,
          p1z: 0,
          t: 0,
          arcLen: 18,
          newAxis: axis,
          newDir: dir,
          newLaneCoord: laneCoord,
          crossCoord: 999,
        },
        slipTransition: {
          active: false,
          rampIdx: 0,
          dist: 0,
          outbound: true,
          dir: 1,
          targetHwCwDir: 1,
          targetAxis: axis,
          targetDir: dir,
          targetLaneCoord: laneCoord,
        },
        rbState: 'none',
        rbCenterX: 0,
        rbCenterZ: 0,
        rbAngle: 0,
        rbRadius: 21.5,
        rbRemainingAngle: 0,
        rbExitKind: 'grid',
        rbExitRampIdx: -1,
        rbExitAxis: axis,
        rbExitDir: dir,
        rbExitRegion: gridRegion,
        softBody: new SoftBodyPhysics(spec),
        deformEvents: [],
        hasDriver: true,
      });

      this.dummy.position.set(x, y, z);
      this.dummy.rotation.set(0, yaw, 0);
      this.dummy.scale.set(spec.halfW * 2, spec.dims.roofH, spec.halfL * 2);
      this.dummy.updateMatrix();
      this.proxyCarInst.setMatrixAt(i, this.dummy.matrix);
      this.proxyCarInst.setColorAt(i, this.tmpColor.set(color));
    }
    this.proxyCarInst.instanceMatrix.needsUpdate = true;
    if (this.proxyCarInst.instanceColor) this.proxyCarInst.instanceColor.needsUpdate = true;
    this.proxyCarInst.count = 0;

    // 4. Parked Cars + Airport Apron Fleet + Fort Apex Parked M1X Tank
    const slotStep = Math.max(1, Math.floor(parkingSlots.length / 18));
    for (let i = 0; i < parkingSlots.length && this.parked.length < 18; i += slotStep) {
      const slot = parkingSlots[i];
      const modelId = pickWeightedTrafficModel((i * 0.37) % 1);
      const spec = CAR_CATALOG[modelId];
      const color = TRAFFIC_COLORS[(i + 3) % TRAFFIC_COLORS.length];
      const rig = buildVehicleModel(spec, color, '#cbd5e1', pbr, false, isSoftwareGl);
      rig.root.position.set(slot.x, slot.y, slot.z);
      rig.root.rotation.y = slot.yaw;
      this.group.add(rig.root);
      this.parked.push({
        id: 2000 + i,
        modelId,
        color,
        x: slot.x,
        y: slot.y,
        z: slot.z,
        yaw: slot.yaw,
        halfW: spec.halfW,
        halfL: spec.halfL,
        height: spec.dims.roofH,
        mass: spec.mass,
        mesh: rig.root,
      });
    }

    // Drivable Fort Apex M1X Tanks parked across all 4 base motor pool pads (preserve id 2999 at primary tankSpawn)
    const tankSpec = CAR_CATALOG.apex_tank;
    for (let t = 0; t < MILITARY_BASE.tankSpawns.length; t++) {
      const sp = MILITARY_BASE.tankSpawns[t];
      const isPrimary = sp.x === MILITARY_BASE.tankSpawn.x && sp.z === MILITARY_BASE.tankSpawn.z;
      const tankId = isPrimary ? 2999 : 2995 + t;
      const tankRig = buildVehicleModel(
        tankSpec,
        tankSpec.defaults.paintColor,
        tankSpec.defaults.rimColor,
        pbr,
        false,
        isSoftwareGl
      );
      const tankY = WorldElevation.getGroundHeight(sp.x, sp.z, 0.25).y;
      tankRig.root.position.set(sp.x, tankY, sp.z);
      tankRig.root.rotation.y = sp.yaw;
      this.group.add(tankRig.root);
      const tankSoftBody = new SoftBodyPhysics(tankSpec);
      const tankDeformer = new SoftBodyMeshDeformer();
      tankDeformer.registerBodyGroup(tankRig.bodyGroup);
      this.parked.push({
        id: tankId,
        modelId: tankSpec.id,
        color: tankSpec.defaults.paintColor,
        x: sp.x,
        y: tankY,
        z: sp.z,
        yaw: sp.yaw,
        halfW: tankSpec.halfW,
        halfL: tankSpec.halfL,
        height: tankSpec.dims.roofH,
        mass: tankSpec.mass,
        mesh: tankRig.root,
        rig: tankRig,
        softBody: tankSoftBody,
        deformer: tankDeformer,
      });
    }

    // 3 Sentinel Armored Guard Patrols defending Fort Apex Military Base
    const patrolSpawns = [
      { x: MILITARY_BASE.gateX - 18, z: MILITARY_BASE.gateZ - 36, yaw: 0, wpIdx: 0 },
      { x: MILITARY_BASE.centerX - 38, z: MILITARY_BASE.centerZ + 44, yaw: Math.PI / 2, wpIdx: 2 },
      { x: MILITARY_BASE.gateX - 18, z: MILITARY_BASE.gateZ + 42, yaw: Math.PI, wpIdx: 1 },
    ];
    for (let m = 0; m < patrolSpawns.length; m++) {
      const ps = patrolSpawns[m];
      const rig = buildMilitaryPatrolRig(pbr, isSoftwareGl);
      const py = WorldElevation.getGroundHeight(ps.x, ps.z, 0.25).y;
      rig.root.position.set(ps.x, py, ps.z);
      rig.root.rotation.y = ps.yaw;
      this.group.add(rig.root);
      const sb = new SoftBodyPhysics(CAR_CATALOG.military_patrol);
      const df = new SoftBodyMeshDeformer();
      df.registerBodyGroup(rig.bodyGroup);
      this.militaryPatrols.push({
        id: m,
        x: ps.x,
        y: py,
        z: ps.z,
        vx: 0,
        vz: 0,
        yaw: ps.yaw,
        pitch: 0,
        roll: 0,
        rollVel: 0,
        rolledOver: false,
        speed: 9.5,
        wpIdx: ps.wpIdx,
        homeX: ps.x,
        homeZ: ps.z,
        homeYaw: ps.yaw,
        homeWpIdx: ps.wpIdx,
        driverHp: 120,
        driverAlive: true,
        wreckTimer: 0,
        stunTimer: 0,
        flashPhase: m * 1.1,
        turretYaw: 0,
        barrelPitch: 0,
        fireCooldown: 0.4 + m * 0.15,
        rig,
        softBody: sb,
        deformer: df,
      });
    }

    // 4 Dismounted Fort Apex Tactical Security Guards (deploy on foot during base breach)
    const guardSpawns = [
      { x: MILITARY_BASE.gateX - 10, z: MILITARY_BASE.gateZ - 14 },
      { x: MILITARY_BASE.gateX - 10, z: MILITARY_BASE.gateZ + 14 },
      { x: MILITARY_BASE.centerX - 18, z: MILITARY_BASE.gateZ - 26 },
      { x: MILITARY_BASE.centerX - 18, z: MILITARY_BASE.gateZ + 26 },
    ];
    for (let gIdx = 0; gIdx < guardSpawns.length; gIdx++) {
      const gs = guardSpawns[gIdx];
      const gRig = buildMilitaryGuardRig();
      gRig.root.visible = false;
      this.group.add(gRig.root);
      this.militaryGuards.push({
        id: gIdx,
        active: false,
        x: gs.x,
        y: WorldElevation.getGroundHeight(gs.x, gs.z, 0.25).y,
        z: gs.z,
        vx: 0,
        vz: 0,
        yaw: 0,
        speed: 0,
        walkCycle: gIdx * 0.9,
        fireCooldown: 0.5 + gIdx * 0.18,
        swingPhase: 0,
        health: 100,
        stunTimer: 0,
        recoilBloom: 0,
        rig: gRig,
      });
    }

    // 5. Pedestrians: 34 full animated HumanoidRigs + 180 single-draw-call InstancedMesh proxies
    for (let s = 0; s < MAX_DETAIL_PEDS; s++) {
      const rig = buildHumanoidRig({
        jacketColor: PED_COLORS[s % PED_COLORS.length],
        pantsColor: PANTS_TONES[s % PANTS_TONES.length],
        skinColor: SKIN_TONES[s % SKIN_TONES.length],
        hairColor: HAIR_TONES[s % HAIR_TONES.length],
        castShadow: false,
      });
      rig.root.visible = false;
      this.group.add(rig.root);
      this.detailPedPool.push(rig);
    }

    const proxyPedGeo = buildLowPolyPedProxyGeometry();
    const proxyPedMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72 });
    this.proxyPedInst = new THREE.InstancedMesh(proxyPedGeo, proxyPedMat, WORLD_PEDS_TOTAL);
    this.proxyPedInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.proxyPedInst.frustumCulled = false;
    this.group.add(this.proxyPedInst);

    for (let i = 0; i < WORLD_PEDS_TOTAL; i++) {
      const inCity2 = i >= 174;
      const isNS = i % 2 === 0;
      const road = inCity2
        ? (isNS ? CITY2_ROAD_X[i % CITY2_ROAD_X.length] : CITY2_ROAD_Z[i % CITY2_ROAD_Z.length])
        : ROAD_COORDS[i % ROAD_COORDS.length];
      const sidewalkOff = (i % 4 < 2 ? 1 : -1) * 12.6;
      let along = inCity2
        ? (isNS ? -2140 + ((i * 53) % 440) : -220 + ((i * 53) % 440))
        : -340 + ((i * 53) % 680);
      if (!inCity2 && ((isNS && road === 120 && Math.abs(along) < 82) || (!isNS && road === -120 && Math.abs(along) < 82))) {
        along = along >= 0 ? 96 + (i % 40) : -96 - (i % 40);
      }
      const px = isNS ? road + sidewalkOff : along;
      const pz = isNS ? along : road + sidewalkOff;
      const py = WorldElevation.getGroundHeight(px, pz, 0.25).y;
      const color = PED_COLORS[i % PED_COLORS.length];

      this.peds.push({
        x: px,
        y: py,
        z: pz,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: isNS ? 0 : Math.PI / 2,
        speed: 1.45 + (i % 4) * 0.24,
        axis: isNS ? 'NS' : 'EW',
        dir: i % 2 === 0 ? 1 : -1,
        walkPhase: i * 0.8,
        state: 'walk',
        stateTimer: 0,
        fallTilt: 0,
        color,
        detailSlot: -1,
      });
      this.proxyPedInst.setColorAt(i, this.tmpColor.set(color));
    }
    if (this.proxyPedInst.instanceColor) this.proxyPedInst.instanceColor.needsUpdate = true;
    this.proxyPedInst.count = 0;
  }

  syncDrivewayFleet(
    house: HouseProperty | null,
    fleet: DrivewayCarEntry[],
    pbr: ProceduralPBR,
    isSoftwareGl: boolean
  ): void {
    for (let i = 0; i < this.drivewayCars.length; i++) {
      this.group.remove(this.drivewayCars[i].rig.root);
    }
    this.drivewayCars = [];
    if (!house) return;

    const count = Math.min(fleet.length, house.carSlots.length);
    for (let i = 0; i < count; i++) {
      const entry = fleet[i];
      const slot = house.carSlots[i];
      const spec = CAR_CATALOG[entry.carId] || CAR_CATALOG.amg_one;
      const rig = buildVehicleModel(spec, entry.paintColor, entry.rimColor, pbr, false, isSoftwareGl);
      rig.root.position.set(slot.x, slot.y, slot.z);
      rig.root.rotation.y = slot.yaw;
      this.group.add(rig.root);
      this.drivewayCars.push({
        id: 5000 + i,
        uid: entry.uid,
        modelId: spec.id,
        paintColor: entry.paintColor,
        rimColor: entry.rimColor,
        x: slot.x,
        y: slot.y,
        z: slot.z,
        yaw: slot.yaw,
        halfW: spec.halfW,
        halfL: spec.halfL,
        height: spec.dims.roofH,
        mass: spec.mass,
        rig,
      });
    }
  }

  private recordAgentImpact(
    a: TrafficAgent,
    worldPt: { x: number; y: number; z: number },
    worldNorm: { x: number; y: number; z: number },
    impactSpeed: number,
    worldVel: { x: number; y: number; z: number },
    obsMass: number
  ): void {
    if (impactSpeed < 2.2) return;
    const sinY = Math.sin(a.yaw);
    const cosY = Math.cos(a.yaw);
    const dx = worldPt.x - a.x;
    const dz = worldPt.z - a.z;
    const localPt = {
      x: dx * cosY - dz * sinY,
      y: worldPt.y - a.y,
      z: dx * sinY + dz * cosY,
    };
    const localNorm = {
      x: worldNorm.x * cosY - worldNorm.z * sinY,
      y: worldNorm.y,
      z: worldNorm.x * sinY + worldNorm.z * cosY,
    };
    const localVel = {
      x: worldVel.x * cosY - worldVel.z * sinY,
      y: worldVel.y,
      z: worldVel.x * sinY + worldVel.z * cosY,
    };

    const evt = a.softBody.applyImpact(localPt, localNorm, impactSpeed, localVel, obsMass);
    if (evt) {
      a.deformEvents.push(evt);
      if (a.deformEvents.length > 8) {
        a.deformEvents.shift();
      }
      if (a.crashDeformTimer === null) {
        a.crashDeformTimer = 0;
      }
    }
    if (a.crashDeformTimer === null && (a.softBody.totaled || a.softBody.getOverallHealth() < 94)) {
      a.crashDeformTimer = 0;
    }

    const detached = a.softBody.consumePendingDebris();
    for (let d = 0; d < detached.length; d++) {
      const de = detached[d];
      const wx = a.x + de.localPos.x * cosY + de.localPos.z * sinY;
      const wz = a.z - de.localPos.x * sinY + de.localPos.z * cosY;
      const wy = a.y + Math.max(0.25, de.localPos.y);
      const ivx = de.localImpulse.x * cosY + de.localImpulse.z * sinY;
      const ivz = -de.localImpulse.x * sinY + de.localImpulse.z * cosY;
      this.pendingDebris.push({
        kind: de.kind,
        key: de.key,
        worldPos: { x: wx, y: wy, z: wz },
        worldVel: { x: a.vx * 0.65 + ivx, y: Math.max(2.6, de.localImpulse.y), z: a.vz * 0.65 + ivz },
        angVel: { x: (Math.random() - 0.5) * 10, y: (Math.random() - 0.5) * 8, z: (Math.random() - 0.5) * 10 },
        halfW: a.halfW,
        halfL: a.halfL,
        wheelR: a.wheelR,
        paintColor: a.color,
        rimColor: '#94a3b8',
      });
    }

    // Side impact rollover impulse on CPU vehicles (tightened threshold to match realistic rollover model)
    const rightX = cosY;
    const rightZ = -sinY;
    const sideComp = worldNorm.x * rightX + worldNorm.z * rightZ;
    if (impactSpeed >= 6.8 && Math.abs(sideComp) > 0.42) {
      a.rollVel += -sideComp * impactSpeed * 0.24;
    }
  }

  consumeDebrisRequests(): DebrisSpawnRequest[] {
    if (this.pendingDebris.length === 0) return [];
    return this.pendingDebris.splice(0, this.pendingDebris.length);
  }

  private updateTrafficLights(lights: TrafficLightNode[], dt: number): void {
    this.lightTimer += dt;
    const durations = [9.5, 2.2, 9.5, 2.2];
    if (!this.lightsInitialized || this.lightTimer >= durations[this.lightPhase]) {
      if (this.lightTimer >= durations[this.lightPhase]) {
        this.lightTimer = 0;
        this.lightPhase = ((this.lightPhase + 1) % 4) as 0 | 1 | 2 | 3;
      }
      this.lightsInitialized = true;
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        let st: 'GREEN' | 'YELLOW' | 'RED' = 'RED';
        if (l.axis === 'NS') {
          st = this.lightPhase === 0 ? 'GREEN' : this.lightPhase === 1 ? 'YELLOW' : 'RED';
        } else {
          st = this.lightPhase === 2 ? 'GREEN' : this.lightPhase === 3 ? 'YELLOW' : 'RED';
        }
        l.state = st;
        if (l.redLamp?.material) {
          (l.redLamp.material as THREE.MeshBasicMaterial).color.set(st === 'RED' ? '#ef4444' : '#450a0a');
        }
        if (l.yelLamp?.material) {
          (l.yelLamp.material as THREE.MeshBasicMaterial).color.set(st === 'YELLOW' ? '#facc15' : '#451a03');
        }
        if (l.grnLamp?.material) {
          (l.grnLamp.material as THREE.MeshBasicMaterial).color.set(st === 'GREEN' ? '#22c55e' : '#052e16');
        }
      }
    }
  }

  private sampleAgentSlope(a: TrafficAgent): void {
    const wbHalf = a.wheelbase * 0.5;
    const trHalf = a.halfW * 0.82;
    const fwdX = Math.sin(a.yaw);
    const fwdZ = Math.cos(a.yaw);
    const rightX = Math.cos(a.yaw);
    const rightZ = -Math.sin(a.yaw);

    const refY = a.y;
    const hFL = WorldElevation.getGroundHeight(a.x + fwdX * wbHalf - rightX * trHalf, a.z + fwdZ * wbHalf - rightZ * trHalf, refY).y;
    const hFR = WorldElevation.getGroundHeight(a.x + fwdX * wbHalf + rightX * trHalf, a.z + fwdZ * wbHalf + rightZ * trHalf, refY).y;
    const hRL = WorldElevation.getGroundHeight(a.x - fwdX * wbHalf - rightX * trHalf, a.z - fwdZ * wbHalf - rightZ * trHalf, refY).y;
    const hRR = WorldElevation.getGroundHeight(a.x - fwdX * wbHalf + rightX * trHalf, a.z - fwdZ * wbHalf + rightZ * trHalf, refY).y;

    const avgY = (hFL + hFR + hRL + hRR) * 0.25;
    const frontAvg = (hFL + hFR) * 0.5;
    const rearAvg = (hRL + hRR) * 0.5;
    const leftAvg = (hFL + hRL) * 0.5;
    const rightAvg = (hFR + hRR) * 0.5;

    if (Math.abs(frontAvg - rearAvg) < 1.8) {
      const targetPitch = Math.atan2(rearAvg - frontAvg, a.wheelbase);
      a.pitch += (targetPitch - a.pitch) * 0.35;
    } else {
      a.pitch *= 0.85;
    }

    if (!a.rolledOver && Math.abs(a.rollVel) < 0.35) {
      if (Math.abs(rightAvg - leftAvg) < 1.2) {
        const targetRoll = Math.atan2(rightAvg - leftAvg, trHalf * 2);
        a.roll += (targetRoll - a.roll) * 0.35;
      } else {
        a.roll *= 0.85;
      }
    }

    a.y = Math.abs(avgY - a.y) < 1.6 ? avgY : WorldElevation.getGroundHeight(a.x, a.z, refY).y;
  }

  private relocateAgentNearPlayer(
    a: TrafficAgent,
    playerX: number,
    playerZ: number,
    minDist: number,
    maxDist: number,
    nearBeltway: boolean
  ): void {
    const safeMin = Math.max(165, minDist);
    const safeMax = Math.max(safeMin + 25, Math.min(MAX_PROXY_RENDER_DIST - 8, maxDist));
    if (nearBeltway) {
      const baseDist = findClosestHighwayDist(playerX, playerZ);
      const sign = a.id % 2 === 0 ? 1 : -1;
      const offsetD = (safeMin + ((a.id * 37) % Math.max(20, safeMax - safeMin))) * sign;
      const hwCwDir: 1 | -1 = a.id % 2 === 0 ? 1 : -1;
      const hwLaneOffset = (a.id >> 1) % 2 === 0 ? 5.2 : 10.0;
      const d = ((baseDist + offsetD) % HW_LOOP_CACHE.totalLen + HW_LOOP_CACHE.totalLen) % HW_LOOP_CACHE.totalLen;
      const s = sampleHighwayLoopDist(d, hwLaneOffset, hwCwDir);
      const distPlayer = Math.hypot(s.x - playerX, s.z - playerZ);
      if (distPlayer < safeMin || distPlayer > safeMax) return;
      for (let j = 0; j < this.agents.length; j++) {
        const other = this.agents[j];
        if (other !== a && Math.hypot(other.x - s.x, other.z - s.z) < 12) return;
      }
      a.kind = 'highway';
      a.hwDist = d;
      a.hwCwDir = hwCwDir;
      a.hwLaneOffset = hwLaneOffset;
      a.hwTransitionCooldown = 4.0;
      a.x = s.x;
      a.z = s.z;
      a.yaw = s.yaw;
      const bridgeHint = Math.abs(s.x) < 68 || Math.abs(s.z) < 68 ? 7.5 : 0.6;
      a.y = WorldElevation.getGroundHeight(s.x, s.z, bridgeHint).y;
      a.targetSpeed = 20 + ((a.id * 7) % 13) * 1.25;
      a.speed = a.targetSpeed * 0.9;
      a.vx = Math.sin(a.yaw) * a.speed;
      a.vz = Math.cos(a.yaw) * a.speed;
      a.stunTimer = 0;
      a.totaledTimer = 0;
      a.crashDeformTimer = null;
      a.stallTimer = 0;
      a.passOffset = 0;
      a.passTimer = 0;
      a.turnCooldown = 0;
      a.lastCrossCoord = 999;
      a.laneShift = 0;
      a.pendingPullOver = false;
      a.turnArc.active = false;
      a.slipTransition.active = false;
      a.rbState = 'none';
      a.rbCenterX = 0;
      a.rbCenterZ = 0;
      a.rbExitKind = 'grid';
      a.rbExitRampIdx = -1;
      a.roll = 0;
      a.rollVel = 0;
      a.rolledOver = false;
      a.hasDriver = true;
      a.softBody.repair();
      a.deformEvents = [];
      return;
    }

    // City 2 grid relocation when player is in Northbay City (z < -1600)
    if (playerZ < -1600) {
      const roadCoord =
        a.id % 2 === 0
          ? CITY2_ROAD_X[a.id % CITY2_ROAD_X.length]
          : CITY2_ROAD_Z[a.id % CITY2_ROAD_Z.length];
      const isNS = a.id % 2 === 0;
      const dir: 1 | -1 = a.id % 4 < 2 ? 1 : -1;
      const laneOffset = isNS ? (dir === 1 ? -4.5 : 4.5) : dir === 1 ? 4.5 : -4.5;
      const laneCoord = roadCoord + laneOffset;
      const spanOff = (safeMin + ((a.id * 29) % Math.max(20, safeMax - safeMin))) * (a.id % 3 === 0 ? 1 : -1);
      const along = isNS
        ? Math.max(-2155, Math.min(-1685, playerZ + spanOff))
        : Math.max(-235, Math.min(235, playerX + spanOff));
      const nx = isNS ? laneCoord : along;
      const nz = isNS ? along : laneCoord;
      const distPlayer = Math.hypot(nx - playerX, nz - playerZ);
      if (distPlayer < safeMin || distPlayer > safeMax || Math.hypot(nx, nz - CITY2_GATEWAY_Z) < 34) return;
      for (let j = 0; j < this.agents.length; j++) {
        const other = this.agents[j];
        if (other !== a && Math.hypot(other.x - nx, other.z - nz) < 11.0) return;
      }
      a.kind = 'grid';
      a.gridRegion = 'city2';
      a.axis = isNS ? 'NS' : 'EW';
      a.dir = dir;
      a.laneCoord = laneCoord;
      a.x = nx;
      a.z = nz;
      a.yaw = isNS ? (dir === 1 ? 0 : Math.PI) : dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      a.y = WorldElevation.getGroundHeight(nx, nz, 0.25).y;
      a.targetSpeed = 11.5 + (a.id % 5) * 1.4;
      a.speed = a.targetSpeed * 0.85;
      a.vx = Math.sin(a.yaw) * a.speed;
      a.vz = Math.cos(a.yaw) * a.speed;
      a.stunTimer = 0;
      a.totaledTimer = 0;
      a.crashDeformTimer = null;
      a.stallTimer = 0;
      a.passOffset = 0;
      a.passTimer = 0;
      a.turnCooldown = 0;
      a.lastCrossCoord = 9999;
      a.laneShift = 0;
      a.pendingPullOver = false;
      a.turnArc.active = false;
      a.slipTransition.active = false;
      a.rbState = 'none';
      a.rbCenterX = 0;
      a.rbCenterZ = 0;
      a.rbExitKind = 'grid';
      a.rbExitRampIdx = -1;
      a.rbExitRegion = 'city2';
      a.roll = 0;
      a.rollVel = 0;
      a.rolledOver = false;
      a.hasDriver = true;
      a.softBody.repair();
      a.deformEvents = [];
      return;
    }

    // Countryside / North Interstate Highway relocation when player is between -1600 and -620
    if (playerZ < -620) {
      const dir: 1 | -1 = a.id % 2 === 0 ? 1 : -1;
      const nx = dir === 1 ? -8.5 : 8.5;
      const spanOff = (safeMin + ((a.id * 31) % Math.max(20, safeMax - safeMin))) * (a.id % 3 === 0 ? 1 : -1);
      const nz = Math.max(NORTH_HWY_Z_END + 35, Math.min(NORTH_HWY_Z_START - 35, playerZ + spanOff));
      const distPlayer = Math.hypot(nx - playerX, nz - playerZ);
      if (distPlayer < safeMin || distPlayer > safeMax) return;
      for (let j = 0; j < this.agents.length; j++) {
        const other = this.agents[j];
        if (other !== a && Math.hypot(other.x - nx, other.z - nz) < 12.0) return;
      }
      a.kind = 'north_highway';
      a.axis = 'NS';
      a.dir = dir;
      a.laneCoord = nx;
      a.x = nx;
      a.z = nz;
      a.yaw = dir === 1 ? 0 : Math.PI;
      a.y = WorldElevation.getGroundHeight(nx, nz, evalNorthHighwayElevation(nx, nz) ?? 0.25).y;
      a.targetSpeed = 20 + ((a.id * 7) % 13) * 1.25;
      a.speed = a.targetSpeed * 0.9;
      a.vx = 0;
      a.vz = Math.cos(a.yaw) * a.speed;
      a.stunTimer = 0;
      a.totaledTimer = 0;
      a.crashDeformTimer = null;
      a.stallTimer = 0;
      a.passOffset = 0;
      a.passTimer = 0;
      a.turnCooldown = 0;
      a.lastCrossCoord = 9999;
      a.laneShift = 0;
      a.pendingPullOver = false;
      a.turnArc.active = false;
      a.slipTransition.active = false;
      a.rbState = 'none';
      a.rbCenterX = 0;
      a.rbCenterZ = 0;
      a.rbExitKind = 'grid';
      a.rbExitRampIdx = -1;
      a.roll = 0;
      a.rollVel = 0;
      a.rolledOver = false;
      a.hasDriver = true;
      a.softBody.repair();
      a.deformEvents = [];
      return;
    }

    const candidates = ROAD_COORDS.filter((rc) => Math.abs(rc - playerX) < safeMax * 0.92 || Math.abs(rc - playerZ) < safeMax * 0.92);
    const roadCoord = candidates.length > 0
      ? candidates[a.id % candidates.length]
      : ROAD_COORDS.reduce((best, rc) => (Math.abs(rc - playerX) < Math.abs(best - playerX) ? rc : best), ROAD_COORDS[0]);

    const isNS = Math.abs(roadCoord - playerX) <= Math.abs(roadCoord - playerZ);
    const dir: 1 | -1 = a.id % 2 === 0 ? 1 : -1;
    const laneOffset = isNS ? (dir === 1 ? -4.5 : 4.5) : dir === 1 ? 4.5 : -4.5;
    const laneCoord = roadCoord + laneOffset;

    const spanOff = (safeMin + ((a.id * 29) % Math.max(20, safeMax - safeMin))) * (a.id % 3 === 0 ? 1 : -1);
    const alongRaw = (isNS ? playerZ : playerX) + spanOff;
    const along = Math.max(-355, Math.min(355, alongRaw));

    const nx = isNS ? laneCoord : along;
    const nz = isNS ? along : laneCoord;
    const distPlayer = Math.hypot(nx - playerX, nz - playerZ);

    if (distPlayer < safeMin || distPlayer > safeMax || Math.hypot(nx, nz) < 28 || isUnderFlyoverMedianBay(nx, nz)) return;
    if ((roadCoord === 120 && isNS && Math.abs(along) < 82) || (roadCoord === -120 && !isNS && Math.abs(along) < 82)) {
      return;
    }
    for (let j = 0; j < this.agents.length; j++) {
      const other = this.agents[j];
      if (other !== a && Math.hypot(other.x - nx, other.z - nz) < 11.0) return;
    }

    a.kind = 'grid';
    a.gridRegion = 'city1';
    a.axis = isNS ? 'NS' : 'EW';
    a.dir = dir;
    a.laneCoord = laneCoord;
    a.x = nx;
    a.z = nz;
    a.yaw = isNS ? (dir === 1 ? 0 : Math.PI) : dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    a.y = WorldElevation.getGroundHeight(nx, nz, 0.25).y;
    a.targetSpeed = 11.5 + (a.id % 5) * 1.4;
    a.speed = a.targetSpeed * 0.85;
    a.vx = Math.sin(a.yaw) * a.speed;
    a.vz = Math.cos(a.yaw) * a.speed;
    a.stunTimer = 0;
    a.totaledTimer = 0;
    a.crashDeformTimer = null;
    a.stallTimer = 0;
    a.passOffset = 0;
    a.passTimer = 0;
    a.turnCooldown = 0;
    a.lastCrossCoord = 9999;
    a.laneShift = 0;
    a.pendingPullOver = false;
    a.turnArc.active = false;
    a.slipTransition.active = false;
    a.rbState = 'none';
    a.rbCenterX = 0;
    a.rbCenterZ = 0;
    a.rbExitKind = 'grid';
    a.rbExitRampIdx = -1;
    a.rbExitRegion = 'city1';
    a.roll = 0;
    a.rollVel = 0;
    a.rolledOver = false;
    a.hasDriver = true;
    a.softBody.repair();
    a.deformEvents = [];
  }

  update(
    dt: number,
    playerX: number,
    playerZ: number,
    trafficDensity: number,
    cpuRenderDistance: number,
    trafficLights: TrafficLightNode[],
    colliders: ReadonlyArray<WorldCollider> = [],
    roadworkZones: ReadonlyArray<RoadworkZoneMeta> = [],
    policeCruisers: ReadonlyArray<{ x: number; z: number; pursuing: boolean }> = [],
    emergencyBlockades: ReadonlyArray<EmergencyBlockadeZone> = [],
    extraVehicleObstacles: ReadonlyArray<DynamicVehicleObstacle> = [],
    emergencySirens: ReadonlyArray<{ x: number; z: number; pursuing: boolean }> = [],
    playerObstacle?: PlayerTrafficObstacle,
    combatTargets: ReadonlyArray<CombatTargetBox> = [],
    militaryWantedActive = false
  ): TrafficStepOutput {
    const safeDt = Math.min(0.05, dt);
    this.simClock += safeDt;
    this.outBullets.length = 0;
    this.stepOutput.debrisEvents.length = 0;
    this.stepOutput.fortApexArrested = false;
    this.updateTrafficLights(trafficLights, safeDt);

    const desiredDetailLimit = Math.min(MAX_DETAIL_CARS, Math.max(0, Math.round(trafficDensity)));
    const nsState = this.lightPhase === 0 ? 'GREEN' : this.lightPhase === 1 ? 'YELLOW' : 'RED';
    const ewState = this.lightPhase === 2 ? 'GREEN' : this.lightPhase === 3 ? 'YELLOW' : 'RED';
    const nearBeltway = playerZ >= -635 && Math.max(Math.abs(playerX), Math.abs(playerZ)) > 480;
    const activeSirens = emergencySirens.length > 0 ? policeCruisers.concat(emergencySirens) : policeCruisers;

    // Collect roundabout circulating cars per roundabout center (Civic Plaza + 4 Under-Highway Roundabouts)
    const civicOrbitCars: Array<{ x: number; z: number }> = [];
    const underHwOrbitCars: Array<Array<{ x: number; z: number }>> = UNDER_HW_ROUNDABOUTS.map(() => []);
    for (let i = 0; i < this.agents.length; i++) {
      const rCar = this.agents[i];
      if (rCar.rbState === 'orbit') {
        if (Math.hypot(rCar.rbCenterX, rCar.rbCenterZ) < 1) {
          civicOrbitCars.push(rCar);
        } else {
          for (let k = 0; k < UNDER_HW_ROUNDABOUTS.length; k++) {
            const rb = UNDER_HW_ROUNDABOUTS[k];
            if (Math.hypot(rCar.rbCenterX - rb.cx, rCar.rbCenterZ - rb.cz) < 2) {
              underHwOrbitCars[k].push({ x: rCar.x - rb.cx, z: rCar.z - rb.cz });
              break;
            }
          }
        }
      } else if (Math.hypot(rCar.x, rCar.z) < 28.5) {
        civicOrbitCars.push(rCar);
      } else {
        for (let k = 0; k < UNDER_HW_ROUNDABOUTS.length; k++) {
          const rb = UNDER_HW_ROUNDABOUTS[k];
          if (Math.abs(rCar.y) < 2.2 && Math.hypot(rCar.x - rb.cx, rCar.z - rb.cz) < 29.0) {
            underHwOrbitCars[k].push({ x: rCar.x - rb.cx, z: rCar.z - rb.cz });
            break;
          }
        }
      }
    }

    // Step A: Update motion, soft-body mechanics, roadwork overtaking, turning & physics of all 180 traffic vehicles
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (a.stunTimer > 0) a.stunTimer = Math.max(0, a.stunTimer - safeDt);
      if (a.hwTransitionCooldown > 0) a.hwTransitionCooldown = Math.max(0, a.hwTransitionCooldown - safeDt);
      if (a.turnCooldown > 0) a.turnCooldown = Math.max(0, a.turnCooldown - safeDt);
      if (a.passTimer > 0) {
        a.passTimer = Math.max(0, a.passTimer - safeDt);
        if (a.passTimer <= 0) a.passOffset = 0;
      }

      // Update CPU rollover state & upright recovery once stun clears
      if (Math.abs(a.rollVel) > 0.02 || Math.abs(a.roll) > 0.22) {
        if (Math.abs(a.roll) >= 0.78) {
          a.rollVel += Math.sin(a.roll) * 7.2 * safeDt;
          a.rollVel *= Math.max(0, 1 - safeDt * 2.5);
        } else {
          a.rollVel += (-a.roll * 26 - a.rollVel * 6.4) * safeDt;
        }
        a.roll += a.rollVel * safeDt;
        while (a.roll > Math.PI) a.roll -= Math.PI * 2;
        while (a.roll < -Math.PI) a.roll += Math.PI * 2;
        a.rolledOver = Math.abs(a.roll) > 0.85;
        if (a.rolledOver && a.stunTimer <= 0 && Math.abs(a.speed) < 1.5 && !a.softBody.totaled) {
          a.roll *= Math.max(0, 1 - safeDt * 2.4);
          if (Math.abs(a.roll) < 0.2) {
            a.roll = 0;
            a.rollVel = 0;
            a.rolledOver = false;
          }
        }
      }

      const perfMods = a.softBody.getPerformanceModifiers();
      const onBeltwayOrRamp =
        a.kind === 'highway' || a.slipTransition.active || Math.max(Math.abs(a.x), Math.abs(a.z)) > 525;
      const wreckTimeout = onBeltwayOrRamp ? 14.0 : CRASH_DESPAWN_SECONDS;
      const hasDeformation = a.deformEvents.length > 0 || perfMods.totaled || a.softBody.getOverallHealth() < 94;
      if (hasDeformation) {
        if (a.crashDeformTimer === null) a.crashDeformTimer = 0;
        a.crashDeformTimer += safeDt;
        if (perfMods.totaled) a.totaledTimer += safeDt;
        const distPlayerNow = Math.hypot(a.x - playerX, a.z - playerZ);
        const isUnrenderedWreck = distPlayerNow > Math.max(MAX_PROXY_RENDER_DIST + 12, cpuRenderDistance + 25);
        if (a.crashDeformTimer >= wreckTimeout && isUnrenderedWreck) {
          a.crashDeformTimer = null;
          a.totaledTimer = 0;
          this.relocateAgentNearPlayer(
            a,
            playerX,
            playerZ,
            Math.max(cpuRenderDistance + 24, 195),
            MAX_PROXY_RENDER_DIST - 10,
            nearBeltway || onBeltwayOrRamp
          );
          continue;
        }
      } else {
        a.crashDeformTimer = null;
        a.totaledTimer = 0;
      }

      let stopForLight = false;
      let yieldForIntersection = false;
      let blockedByEmergency = false;
      let blockedByRoadworkYield = false;
      let roadworkTargetShift = 0;
      let roadworkYawBias = 0;
      let roadworkSpeedCap = 999;

      const fwdX = Math.sin(a.yaw);
      const fwdZ = Math.cos(a.yaw);

      // Behind stop line ONLY: never stop mid-intersection or mid-turnArc!
      if (a.kind === 'grid' && a.rbState === 'none' && !a.turnArc.active && !a.slipTransition.active) {
        const myState = a.axis === 'NS' ? nsState : ewState;
        const isCity2 = a.gridRegion === 'city2';
        const isOuterNorth = !isCity2 && Math.abs(a.laneCoord - OUTER_NORTH_AVENUE_Z) < 12;
        const isOuterEast = !isCity2 && Math.abs(a.laneCoord - OUTER_EAST_AVENUE_X) < 12;
        const baseRoad = Math.round(a.laneCoord / 120) * 120;
        const onFlyover =
          !isCity2 &&
          ((a.axis === 'NS' && Math.abs(a.x - 120) < 9 && Math.abs(a.z) < 76) ||
            (a.axis === 'EW' && Math.abs(a.z + 120) < 9 && Math.abs(a.x) < 76));

        if (!onFlyover) {
          const crossList = isCity2
            ? a.axis === 'NS'
              ? CITY2_ROAD_Z
              : CITY2_ROAD_X
            : isOuterNorth || isOuterEast
            ? [-120, 0, 120]
            : ROAD_COORDS;
          for (let r = 0; r < crossList.length; r++) {
            const rc = crossList[r];
            if (isCity2) {
              if ((a.axis === 'NS' && baseRoad === 0 && rc === CITY2_GATEWAY_Z) ||
                  (a.axis === 'EW' && baseRoad === CITY2_GATEWAY_Z && rc === 0)) {
                continue;
              }
            } else if (!isOuterNorth && !isOuterEast) {
              if (baseRoad === 0 && rc === 0) continue;
              if (isFlyoverNoTurnIntersection(a.axis, baseRoad, rc)) continue;
            }

            const posAlong = a.axis === 'NS' ? a.z : a.x;
            const distToStop = (rc - a.dir * 13.8 - posAlong) * a.dir;
            const stopWindow = myState === 'RED' ? 19.5 : 14.5;
            if (distToStop > 0 && distToStop < stopWindow) {
              if (myState !== 'GREEN') {
                if (myState === 'YELLOW' && distToStop < 2.8) continue;
                stopForLight = true;
                break;
              }
              if (isOuterNorth || isOuterEast) continue;
              // Green light look-both-ways & exit lane clearance scan before committing into box
              const ix = a.axis === 'NS' ? baseRoad : rc;
              const iz = a.axis === 'NS' ? rc : baseRoad;
              const checkTurning = ((a.id * 7 + Math.round(Math.abs(rc))) % 3) === 0;
              const turnRight = (a.id + Math.round(rc * 0.01) + (a.dir === 1 ? 0 : 1)) % 2 === 0;
              const turnPlan = checkTurning ? computeGridIntersectionTurn(a.axis, a.dir, rc, turnRight) : null;
              const exitAxis = turnPlan ? turnPlan.newAxis : a.axis;
              const exitDir = turnPlan ? turnPlan.newDir : a.dir;
              const exitLane = turnPlan ? turnPlan.newLaneCoord : a.laneCoord;

              for (let j = 0; j < this.agents.length; j++) {
                if (i === j) continue;
                const b = this.agents[j];
                if (Math.abs(b.y - a.y) > 2.0) continue;
                const bDx = b.x - ix;
                const bDz = b.z - iz;
                if (Math.abs(bDx) > 28 || Math.abs(bDz) > 28) continue;

                // 1. Box occupied by crossing or stalled traffic
                if (Math.abs(bDx) < 11.2 && Math.abs(bDz) < 11.2 && Math.hypot(b.x - a.x, b.z - a.z) > 4.0) {
                  yieldForIntersection = true;
                  break;
                }
                // 2. Cross-traffic rushing fast right toward this box
                const bCrossDist = Math.hypot(bDx, bDz);
                if (bCrossDist >= 11.2 && bCrossDist < 22.5 && b.speed > 3.5) {
                  const bFwdX = Math.sin(b.yaw);
                  const bFwdZ = Math.cos(b.yaw);
                  const bHeadedIn = (-bDx * bFwdX - bDz * bFwdZ) / Math.max(0.1, bCrossDist);
                  const crossAlign = Math.abs(bFwdX * fwdX + bFwdZ * fwdZ);
                  if (bHeadedIn > 0.72 && crossAlign < 0.35) {
                    yieldForIntersection = true;
                    break;
                  }
                }
                // 3. Exit street right beyond intersection is backed up with slow/stopped traffic
                const exitCoordDiff = Math.abs((exitAxis === 'NS' ? b.x : b.z) - exitLane);
                const exitAlong = ((exitAxis === 'NS' ? b.z : b.x) - (exitAxis === 'NS' ? iz : ix)) * exitDir;
                if (exitCoordDiff < 3.6 && exitAlong > 10.5 && exitAlong < 27.5 && b.speed < 2.2) {
                  yieldForIntersection = true;
                  break;
                }
              }
              if (yieldForIntersection) break;
            }
          }
        }
      }

      // Smoothly detour around active emergency crash-scene cordons like roadworks; halt only if bypass is impossible
      for (let eb = 0; eb < emergencyBlockades.length; eb++) {
        const blk = emergencyBlockades[eb];
        const dxE = blk.x - a.x;
        const dzE = blk.z - a.z;
        if (Math.abs(dxE) > 48 || Math.abs(dzE) > 48) continue;
        const aheadE = dxE * fwdX + dzE * fwdZ;
        const sideSigned = dxE * fwdZ - dzE * fwdX;
        const sideE = Math.abs(sideSigned);
        if (aheadE > -6 && aheadE < blk.radius + 22 && sideE < 12.5) {
          if (a.kind === 'suburb' || a.slipTransition.active || a.turnArc.active) {
            if (aheadE > 6 && aheadE < blk.radius + 8 && sideE < 10.5) {
              blockedByEmergency = true;
              break;
            }
          } else {
            const rampSpan = blk.radius + 20;
            const alongDist = Math.hypot(dxE, dzE);
            const t = Math.max(0, Math.min(1, 1 - alongDist / rampSpan));
            const frac = smoothstep(t);
            const rightSign = a.kind === 'grid' ? (a.axis === 'NS' ? -a.dir : a.dir) : 1;
            const bypassOffset = -rightSign * 6.8;
            roadworkTargetShift = bypassOffset * frac;
            roadworkYawBias = -Math.sign(bypassOffset) * 0.22 * smoothstepDeriv(t);
            roadworkSpeedCap = Math.min(roadworkSpeedCap, 9.2);
            break;
          }
        }
      }

      // Smooth cubic-Hermite S-curve overtaking toward centerline (yield to oncoming open-lane traffic to prevent head-on gridlock)
      for (let rz = 0; rz < roadworkZones.length; rz++) {
        const zone = roadworkZones[rz];
        if (a.kind === 'suburb' || a.slipTransition.active) continue;
        if (zone.axis !== a.axis && a.kind !== 'highway') continue;
        const crossDist = Math.abs((zone.axis === 'NS' ? a.x : a.z) - zone.roadCoord);
        if (crossDist > 12.5) continue;
        const baseSide = (a.kind === 'highway' ? (zone.axis === 'NS' ? a.x : a.z) : a.laneCoord) - zone.roadCoord;
        if (Math.sign(baseSide) !== zone.closedLaneDir && Math.abs(baseSide) > 1.5) continue;

        const u = zone.axis === 'NS' ? a.z : a.x;
        const rampLen = 34;
        const entryStart = zone.minU - rampLen - 4;
        const entryEnd = zone.minU - 4;
        const exitStart = zone.maxU + 4;
        const exitEnd = zone.maxU + rampLen + 4;

        if (u >= entryStart && u <= exitEnd) {
          const approachingQueueSide =
            a.kind === 'grid' &&
            ((a.dir === 1 && u < zone.minU + 2) || (a.dir === -1 && u > zone.maxU - 2));

          // Bidirectional yield scan: if we are about to move into the opposing lane, check opposing vehicles already in or entering corridor
          if (approachingQueueSide && Math.abs(a.laneShift) < 2.6) {
            let oncomingOccupied = false;
            const corridorMin = zone.minU - 56;
            const corridorMax = zone.maxU + 56;
            for (let j = 0; j < this.agents.length; j++) {
              if (j === i) continue;
              const b = this.agents[j];
              if (Math.abs(b.y - a.y) > 2.0 || b.kind === 'suburb') continue;
              const bCross = Math.abs((zone.axis === 'NS' ? b.x : b.z) - zone.roadCoord);
              if (bCross > 11.5) continue;
              const bu = zone.axis === 'NS' ? b.z : b.x;
              if (bu < corridorMin || bu > corridorMax) continue;
              const bDotFwd = (zone.axis === 'NS' ? Math.cos(b.yaw) : Math.sin(b.yaw)) * a.dir;
              // Opposing direction OR already straddling the open bypass lane
              const bOpenSide = (zone.axis === 'NS' ? b.x : b.z) - zone.roadCoord;
              if (bDotFwd < -0.35 || (Math.sign(bOpenSide) === -zone.closedLaneDir && Math.abs(bOpenSide) > 1.8)) {
                oncomingOccupied = true;
                break;
              }
            }
            if (!oncomingOccupied && playerObstacle?.active && Math.abs(playerObstacle.y - a.y) <= 2.2) {
              const pCross = Math.abs((zone.axis === 'NS' ? playerObstacle.x : playerObstacle.z) - zone.roadCoord);
              const pu = zone.axis === 'NS' ? playerObstacle.z : playerObstacle.x;
              if (pCross < 11.0 && pu >= corridorMin && pu <= corridorMax) {
                const pOpenSide = (zone.axis === 'NS' ? playerObstacle.x : playerObstacle.z) - zone.roadCoord;
                if (Math.sign(pOpenSide) === -zone.closedLaneDir) {
                  oncomingOccupied = true;
                }
              }
            }
            if (oncomingOccupied) {
              blockedByRoadworkYield = true;
              roadworkSpeedCap = 0;
              break;
            }
          }

          const shiftAmp = -zone.closedLaneDir * 6.8;
          let frac = 1;
          let dFracDU = 0;
          if (u < entryEnd) {
            const t = (u - entryStart) / rampLen;
            frac = smoothstep(t);
            dFracDU = smoothstepDeriv(t) / rampLen;
          } else if (u > exitStart) {
            const t = 1 - (u - exitStart) / rampLen;
            frac = smoothstep(t);
            dFracDU = -smoothstepDeriv(t) / rampLen;
          }
          roadworkTargetShift = shiftAmp * frac;
          const dShiftDU = shiftAmp * dFracDU;
          roadworkYawBias = Math.atan(dShiftDU);
          roadworkSpeedCap = 10.5;
          break;
        }
      }

      const rawSirenYield =
        activeSirens.length > 0
          ? computeCivilianPoliceYield(a.x, a.z, a.yaw, activeSirens)
          : { speedFactor: 1, pullRightOffset: 0 };

      let nearestSirenDist = 999;
      for (let sIdx = 0; sIdx < activeSirens.length; sIdx++) {
        const sr = activeSirens[sIdx];
        if (!sr.pursuing) continue;
        const sd = Math.hypot(sr.x - a.x, sr.z - a.z);
        if (sd < nearestSirenDist) nearestSirenDist = sd;
      }

      // Inside Civic Plaza roundabout: remember siren request, exit cleanly FIRST, then pull right & stop!
      if (a.rbState === 'orbit') {
        if (rawSirenYield.pullRightOffset > 0.05) {
          a.pendingPullOver = true;
        }
      } else if (a.pendingPullOver && nearestSirenDist > 75) {
        a.pendingPullOver = false;
      }

      const effectivePullRight =
        a.rbState === 'orbit'
          ? 0
          : Math.max(rawSirenYield.pullRightOffset, a.pendingPullOver && nearestSirenDist < 68 ? 3.0 : 0);
      const policeYield = {
        speedFactor:
          a.rbState === 'orbit'
            ? 1.0
            : a.pendingPullOver && nearestSirenDist < 68
            ? Math.min(rawSirenYield.speedFactor, 0.55)
            : rawSirenYield.speedFactor,
        pullRightOffset: effectivePullRight,
      };

      let shoulderShift = 0;
      if (policeYield.pullRightOffset > 0.05 && Math.abs(roadworkTargetShift) < 0.1 && !a.turnArc.active) {
        if (a.kind === 'grid') {
          shoulderShift = (a.axis === 'NS' ? -a.dir : a.dir) * Math.min(2.8, policeYield.pullRightOffset * 1.05);
        } else if (a.kind === 'highway') {
          shoulderShift = Math.min(2.5, Math.max(0, 13.4 - a.hwLaneOffset));
        } else if (a.kind === 'suburb') {
          shoulderShift = Math.min(1.25, policeYield.pullRightOffset * 0.55);
        }
      }
      let targetLatShift = Math.abs(roadworkTargetShift) > 0.1 ? roadworkTargetShift : a.passOffset + shoulderShift;
      if (a.kind === 'grid') {
        const homeRoad = Math.round(a.laneCoord / 120) * 120;
        const maxLaneCoord = homeRoad + 7.6;
        const minLaneCoord = homeRoad - 7.6;
        if (Math.abs(a.laneCoord - homeRoad) < 15) {
          targetLatShift = Math.max(minLaneCoord - a.laneCoord, Math.min(maxLaneCoord - a.laneCoord, targetLatShift));
        }
      }
      a.laneShift += (targetLatShift - a.laneShift) * Math.min(1, safeDt * 6.5);

      const sirenPullOverHalt =
        a.rbState === 'none' &&
        !a.turnArc.active &&
        !a.slipTransition.active &&
        policeYield.pullRightOffset > 0.4 &&
        nearestSirenDist < 28 &&
        (Math.abs(a.laneShift) > 1.1 || Math.abs(shoulderShift) > 0.8);

      // Look ahead along current heading AND curved path (turns, Beltway corners, slip ramps & roundabouts)
      let lookFwdX = fwdX;
      let lookFwdZ = fwdZ;
      if (a.turnArc.active) {
        const ta = a.turnArc;
        const aheadCurve = sampleQuadraticBezierTurn(
          ta.p0x,
          ta.p0z,
          ta.cpx,
          ta.cpz,
          ta.p1x,
          ta.p1z,
          Math.min(1, ta.t + 0.25)
        );
        lookFwdX = Math.sin(aheadCurve.yaw);
        lookFwdZ = Math.cos(aheadCurve.yaw);
      } else if (a.slipTransition.active) {
        const entry = SLIP_RAMP_CACHES[a.slipTransition.rampIdx];
        const aheadCurve = sampleOpenSplineAtDist(
          entry.cache,
          a.slipTransition.dist + a.slipTransition.dir * 9.0,
          0,
          a.slipTransition.dir
        );
        lookFwdX = Math.sin(aheadCurve.yaw);
        lookFwdZ = Math.cos(aheadCurve.yaw);
      } else if (a.kind === 'highway') {
        const aheadCurve = sampleHighwayLoopDist(
          a.hwDist + a.hwCwDir * Math.max(9.0, a.speed * 0.48),
          a.hwLaneOffset + a.laneShift,
          a.hwCwDir
        );
        lookFwdX = Math.sin(aheadCurve.yaw);
        lookFwdZ = Math.cos(aheadCurve.yaw);
      } else if (a.rbState === 'orbit') {
        const rbYaw = Math.atan2(Math.sin(a.rbAngle - 0.36), -Math.cos(a.rbAngle - 0.36));
        lookFwdX = Math.sin(rbYaw);
        lookFwdZ = Math.cos(rbYaw);
      }

      const hasCurvedLook = a.turnArc.active || a.slipTransition.active || a.kind === 'highway' || a.rbState === 'orbit';

      const dxP = playerX - a.x;
      const dzP = playerZ - a.z;
      const pHalfW = playerObstacle ? playerObstacle.halfW : 0.95;
      const pHalfL = playerObstacle ? playerObstacle.halfL : 2.1;
      const pHeightDiff = playerObstacle ? Math.abs(playerObstacle.y - a.y) : 0;
      let playerBlocking = false;
      const playerBrakeRange = a.kind === 'highway' ? Math.max(16.0, a.speed * 0.85) : 9.2;
      if (pHeightDiff <= 2.4 && Math.abs(dxP) < playerBrakeRange + 8 && Math.abs(dzP) < playerBrakeRange + 8) {
        const aheadDot = dxP * fwdX + dzP * fwdZ;
        const sideDist = Math.abs(dxP * fwdZ - dzP * fwdX);
        const aheadLook = dxP * lookFwdX + dzP * lookFwdZ;
        const sideLook = Math.abs(dxP * lookFwdZ - dzP * lookFwdX);
        const stopThreshold = a.halfL + pHalfL + (a.turnArc.active ? 5.8 : playerBrakeRange * 0.72);
        const sideThreshold = a.halfW + pHalfW + 1.15;
        if (
          (aheadDot > 0.3 && aheadDot < stopThreshold && sideDist < sideThreshold) ||
          (hasCurvedLook && aheadLook > 0.3 && aheadLook < stopThreshold && sideLook < sideThreshold)
        ) {
          playerBlocking = true;
        }
      }

      let cpuBlocking = false;
      let leadAgent: TrafficAgent | null = null;
      let minLeadAhead = 999;
      let matchLeadSpeed = Math.min(a.targetSpeed * perfMods.engineFactor * policeYield.speedFactor, roadworkSpeedCap);
      const leadLookRange =
        a.kind === 'highway'
          ? Math.max(22.0, a.speed * 1.15)
          : a.slipTransition.active
          ? Math.max(15.0, a.speed * 0.95)
          : a.rbState === 'orbit'
          ? 14.0
          : Math.max(11.5, a.speed * 0.78);
      const scanWindow = Math.max(24, a.halfL * 2 + leadLookRange + 3);
      for (let j = 0; j < this.agents.length; j++) {
        if (i === j) continue;
        const b = this.agents[j];
        const dxB = b.x - a.x;
        const dzB = b.z - a.z;
        if (Math.abs(dxB) > scanWindow || Math.abs(dzB) > scanWindow) continue;
        if (Math.abs(b.y - a.y) > 2.2) continue;
        const bAhead = dxB * fwdX + dzB * fwdZ;
        const bSide = Math.abs(dxB * fwdZ - dzB * fwdX);
        const bAheadLook = hasCurvedLook ? dxB * lookFwdX + dzB * lookFwdZ : bAhead;
        const bSideLook = hasCurvedLook ? Math.abs(dxB * lookFwdZ - dzB * lookFwdX) : bSide;

        // Exact Beltway same-carriageway arc-distance lead detection around curved corners
        let sameHwArcAhead = -999;
        if (
          a.kind === 'highway' &&
          b.kind === 'highway' &&
          !a.slipTransition.active &&
          !b.slipTransition.active &&
          a.hwCwDir === b.hwCwDir &&
          Math.abs((a.hwLaneOffset + a.laneShift) - (b.hwLaneOffset + b.laneShift)) < 2.65
        ) {
          let arcD = (b.hwDist - a.hwDist) * a.hwCwDir;
          if (arcD < -HW_LOOP_CACHE.totalLen * 0.5) arcD += HW_LOOP_CACHE.totalLen;
          if (arcD > 0.25 && arcD < a.halfL + b.halfL + leadLookRange) {
            sameHwArcAhead = arcD;
          }
        }

        const inPrimaryCone = bAhead > 0.2 && bAhead < a.halfL + b.halfL + leadLookRange && bSide < a.halfW + b.halfW + 1.25;
        const inCurveCone =
          hasCurvedLook && bAheadLook > 0.2 && bAheadLook < a.halfL + b.halfL + leadLookRange * 0.85 && bSideLook < a.halfW + b.halfW + 1.35;
        const inSameHwArc = sameHwArcAhead > 0.25;

        if (inPrimaryCone || inCurveCone || inSameHwArc) {
          const effAhead = Math.min(
            inPrimaryCone ? bAhead : 999,
            inCurveCone ? bAheadLook : 999,
            inSameHwArc ? sameHwArcAhead : 999
          );
          cpuBlocking = true;
          if (effAhead < minLeadAhead) {
            minLeadAhead = effAhead;
            leadAgent = b;
          }
          const stopPad = a.kind === 'highway' ? 4.8 : a.slipTransition.active ? 4.2 : 3.4;
          const safeGap = Math.max(0, effAhead - (a.halfL + b.halfL + stopPad));
          const kinCap = Math.sqrt(2 * 8.2 * safeGap);
          matchLeadSpeed = Math.min(matchLeadSpeed, Math.min(Math.max(0, b.speed * 0.92 + 0.25), kinCap));
          if (safeGap <= 0.35) {
            matchLeadSpeed = 0;
          }
        } else if (
          Math.abs(bAhead) <= a.halfL + b.halfL + 2.4 &&
          bSide < a.halfW + b.halfW + 1.45 &&
          Math.abs(a.laneShift - b.laneShift) < 2.4 &&
          !a.turnArc.active &&
          a.rbState === 'none' &&
          !a.slipTransition.active &&
          b.id < a.id
        ) {
          // Enforce strict single-file discipline so cars never cruise or stop side-by-side in the same lane
          cpuBlocking = true;
          matchLeadSpeed = Math.min(matchLeadSpeed, Math.max(0, b.speed * 0.55));
          if (Math.abs(bAhead) < a.halfL + b.halfL + 0.8) {
            matchLeadSpeed = 0;
          }
        }
      }

      // Highway multi-lane passing: shift smoothly between inner (5.2m) and outer (10.0m) lanes around slower Beltway traffic
      const hwAlong = Math.min(Math.abs(a.x), Math.abs(a.z)) < 50 ? Math.max(Math.abs(a.x), Math.abs(a.z)) : Math.max(Math.abs(a.x), Math.abs(a.z));
      const inSlipMergeGore = hwAlong > 152 && hwAlong < 246;
      if (
        a.kind === 'highway' &&
        cpuBlocking &&
        !a.slipTransition.active &&
        a.hwTransitionCooldown <= 0 &&
        (matchLeadSpeed < a.targetSpeed * 0.88 || (leadAgent !== null && leadAgent.speed < a.targetSpeed * 0.88)) &&
        Math.abs(roadworkTargetShift) < 0.2 &&
        Math.abs(a.x) < 515 &&
        Math.abs(a.z) < 515 &&
        !inSlipMergeGore
      ) {
        const altLane = a.hwLaneOffset < 7.5 ? 10.0 : 5.2;
        const altProbe = sampleHighwayLoopDist(a.hwDist, altLane, a.hwCwDir);
        const altProbeFwd = sampleHighwayLoopDist(a.hwDist + a.hwCwDir * 14, altLane, a.hwCwDir);
        const altProbeBack = sampleHighwayLoopDist(a.hwDist - a.hwCwDir * 12, altLane, a.hwCwDir);
        let altClear = true;
        for (let j = 0; j < this.agents.length; j++) {
          if (j === i) continue;
          const b = this.agents[j];
          if (b.kind !== 'highway' && !b.slipTransition.active) continue;
          if (
            Math.hypot(b.x - altProbe.x, b.z - altProbe.z) < 13.5 ||
            Math.hypot(b.x - altProbeFwd.x, b.z - altProbeFwd.z) < 11.0 ||
            Math.hypot(b.x - altProbeBack.x, b.z - altProbeBack.z) < 11.0
          ) {
            altClear = false;
            break;
          }
        }
        if (altClear) {
          a.hwLaneOffset = altLane;
          a.hwTransitionCooldown = 2.2;
          cpuBlocking = false;
        }
      }

      // Yield cleanly behind police, ambulance, fire & parked cars during straight or turning maneuvers
      for (let e = 0; e < extraVehicleObstacles.length; e++) {
        const obs = extraVehicleObstacles[e];
        if (Math.abs(obs.y - a.y) > 2.2) continue;
        const dxE = obs.x - a.x;
        const dzE = obs.z - a.z;
        if (Math.abs(dxE) > 26 || Math.abs(dzE) > 26) continue;
        const eAhead = dxE * fwdX + dzE * fwdZ;
        const eSide = Math.abs(dxE * fwdZ - dzE * fwdX);
        const eAheadLook = hasCurvedLook ? dxE * lookFwdX + dzE * lookFwdZ : eAhead;
        const eSideLook = hasCurvedLook ? Math.abs(dxE * lookFwdZ - dzE * lookFwdX) : eSide;
        const maxRange = a.halfL + obs.halfL + (a.kind === 'highway' ? 16.0 : 10.5);
        const maxWidth = a.halfW + obs.halfW + 1.15;
        if (
          (eAhead > 0.2 && eAhead < maxRange && eSide < maxWidth) ||
          (hasCurvedLook && eAheadLook > 0.2 && eAheadLook < maxRange && eSideLook < maxWidth)
        ) {
          cpuBlocking = true;
          const distNow = Math.min(eAhead > 0.2 ? eAhead : 999, hasCurvedLook && eAheadLook > 0.2 ? eAheadLook : 999);
          const safeObsGap = Math.max(0, distNow - (a.halfL + obs.halfL + 3.6));
          matchLeadSpeed = Math.min(matchLeadSpeed, Math.min(Math.max(0, obs.speed * 0.85), Math.sqrt(2 * 8.0 * safeObsGap)));
          if (safeObsGap <= 0.35) {
            matchLeadSpeed = 0;
          }
        }
      }

      // Compute proximity to any grid intersection or roundabout before allowing any passing maneuver
      const nearCrossAxis = a.kind === 'grid' ? Math.abs((a.axis === 'NS' ? a.z : a.x) - Math.round((a.axis === 'NS' ? a.z : a.x) / 120) * 120) : 999;
      const distRoundEarly = Math.hypot(a.x, a.z);
      const nearJunction = nearCrossAxis < 52 || distRoundEarly < 58;
      const leadIsWreck =
        leadAgent !== null &&
        (leadAgent.crashDeformTimer !== null ||
          leadAgent.stunTimer > 0 ||
          leadAgent.rolledOver ||
          leadAgent.softBody.totaled);
      const leadIsHeadOnDeadlock =
        leadAgent !== null &&
        a.kind === 'grid' &&
        !stopForLight &&
        !yieldForIntersection &&
        a.speed < 2.2 &&
        leadAgent.speed < 2.2 &&
        minLeadAhead < a.halfL + leadAgent.halfL + 5.2 &&
        fwdX * Math.sin(leadAgent.yaw) + fwdZ * Math.cos(leadAgent.yaw) < -0.55;

      // Only overtake wrecked/disabled cars mid-block strictly on the LEFT (never pass normal signal/queue lines!)
      // Or resolve rare head-on deadlocks by yielding right back toward home right-hand lane
      if (
        leadIsHeadOnDeadlock &&
        a.rbState === 'none' &&
        !a.turnArc.active &&
        !a.slipTransition.active &&
        a.passTimer <= 0 &&
        (Math.abs(a.laneShift) > 0.8 || (leadAgent !== null && a.id > leadAgent.id && Math.abs(leadAgent.laneShift) < 0.8))
      ) {
        a.passTimer = 2.2;
        const rightShift = a.axis === 'NS' ? -a.dir : a.dir;
        a.passOffset = rightShift * 4.2;
      } else if (
        cpuBlocking &&
        leadIsWreck &&
        !nearJunction &&
        matchLeadSpeed < 2.2 &&
        a.speed < 2.6 &&
        !stopForLight &&
        !yieldForIntersection &&
        !blockedByEmergency &&
        !sirenPullOverHalt &&
        !playerBlocking &&
        a.kind !== 'suburb' &&
        a.rbState === 'none' &&
        !a.turnArc.active &&
        !a.slipTransition.active &&
        a.passTimer <= 0
      ) {
        a.stallTimer += safeDt;
        if (a.stallTimer >= 1.15) {
          a.stallTimer = 0;
          a.passTimer = 2.8;
          const rightShift = a.kind === 'grid' ? (a.axis === 'NS' ? -a.dir : a.dir) : 1;
          a.passOffset = -rightShift * 5.2;
        }
      } else if (!cpuBlocking || !leadIsWreck || nearJunction || a.speed > 4.5) {
        a.stallTimer = Math.max(0, a.stallTimer - safeDt * 2);
      }

      if (a.passTimer > 0 && Math.abs(a.laneShift) > 2.2 && matchLeadSpeed < 2.5 && (leadIsWreck || leadIsHeadOnDeadlock) && !nearJunction) {
        cpuBlocking = false;
      }

      const distCivicRound = Math.hypot(a.x, a.z);
      let nearAnyRoundabout = distCivicRound < 33;
      let roundaboutYield = false;
      if (a.kind === 'grid' && a.rbState === 'none' && !a.turnArc.active && !a.slipTransition.active && Math.abs(a.laneCoord) < 8) {
        // 1) Civic Plaza Roundabout (0, 0)
        const headingInwardCivic = a.x * fwdX + a.z * fwdZ < -0.25;
        if (headingInwardCivic && distCivicRound >= 27.5 && distCivicRound <= 38.0) {
          roundaboutYield = shouldYieldRoundaboutLookRight(a.x, a.z, civicOrbitCars);
        }
        if (headingInwardCivic && !roundaboutYield && distCivicRound < 29.5 && distCivicRound > 14.0) {
          a.rbState = 'orbit';
          a.rbCenterX = 0;
          a.rbCenterZ = 0;
          a.rbAngle = Math.atan2(a.z, a.x);
          a.rbExitKind = 'grid';
          a.rbExitRampIdx = -1;
          const turnIdx = (a.id + (a.dir === 1 ? 0 : 1)) % 3;
          const quarterTurns = turnIdx === 0 ? 1 : turnIdx === 1 ? 2 : 3;
          a.rbRadius = turnIdx === 2 ? 17.5 : 22.4;
          a.rbRemainingAngle = quarterTurns * (Math.PI * 0.5) - 0.14;

          const arms: Array<{ axis: 'NS' | 'EW'; dir: 1 | -1 }> = [
            { axis: 'EW', dir: 1 },
            { axis: 'NS', dir: -1 },
            { axis: 'EW', dir: -1 },
            { axis: 'NS', dir: 1 },
          ];
          const entryArmIdx =
            a.axis === 'NS' && a.dir === -1 ? 1
            : a.axis === 'EW' && a.dir === -1 ? 0
            : a.axis === 'NS' && a.dir === 1 ? 3
            : 2;
          const exitArm = arms[(entryArmIdx + quarterTurns) % 4];
          a.rbExitAxis = exitArm.axis;
          a.rbExitDir = exitArm.dir;
        } else {
          // 2) Under-Highway Roundabouts at (0, ±580) & (±580, 0)
          for (let rk = 0; rk < UNDER_HW_ROUNDABOUTS.length; rk++) {
            const rb = UNDER_HW_ROUNDABOUTS[rk];
            const rx = a.x - rb.cx;
            const rz = a.z - rb.cz;
            const distRb = Math.hypot(rx, rz);
            if (distRb < 34) nearAnyRoundabout = true;
            if (distRb > 39.0) continue;
            const headingIntoRb = rx * fwdX + rz * fwdZ < -0.25;
            if (headingIntoRb && distRb >= 28.0 && distRb <= 38.5) {
              roundaboutYield = shouldYieldRoundaboutLookRight(rx, rz, underHwOrbitCars[rk]);
            }
            if (headingIntoRb && !roundaboutYield && distRb < 31.2 && distRb > 14.0) {
              a.rbState = 'orbit';
              a.rbCenterX = rb.cx;
              a.rbCenterZ = rb.cz;
              a.rbAngle = Math.atan2(rz, rx);
              a.rbRadius = 24.4;

              const onRamps = SLIP_RAMP_CACHES.map((entry, idx) => ({ entry, idx })).filter(
                (item) => item.entry.rbIndex === rk && item.entry.isOutboundOnRamp
              );
              const wantNorthHwyFromRb =
                (rb.id === 'north' && a.gridRegion === 'city1' && a.id % 7 === 0) ||
                (rb.id === 'city2_gateway' && a.gridRegion === 'city2' && a.id % 4 === 0);
              const wantHighway = !wantNorthHwyFromRb && onRamps.length > 0 && a.hwTransitionCooldown <= 0 && a.id % 5 !== 0;
              if (wantNorthHwyFromRb) {
                a.rbExitKind = 'north_highway';
                a.rbExitRampIdx = -1;
                a.rbExitAxis = 'NS';
                a.rbExitDir = rb.id === 'north' ? -1 : 1;
                a.rbExitRegion = 'city1';
                const exitAng = rb.id === 'north' ? Math.atan2(-28, 8.5) : Math.atan2(28, -8.5);
                a.rbRemainingAngle = computeRoundaboutOrbitDelta(a.rbAngle, exitAng);
              } else if (wantHighway) {
                const pick = onRamps[(a.id + rk) % onRamps.length];
                a.rbExitKind = 'ramp';
                a.rbExitRampIdx = pick.idx;
                a.rbRemainingAngle = computeRoundaboutOrbitDelta(a.rbAngle, pick.entry.p0Angle);
              } else {
                const cityExit = getUnderHwCityExit(rk, a.id);
                a.rbExitKind = 'grid';
                a.rbExitRampIdx = -1;
                a.rbExitAxis = cityExit.axis;
                a.rbExitDir = cityExit.dir;
                a.rbExitRegion = cityExit.cityRegion ?? a.gridRegion;
                a.rbRemainingAngle = computeRoundaboutOrbitDelta(a.rbAngle, cityExit.exitAngle);
              }
              break;
            }
          }
        }
      }

      const roundaboutSlow = a.rbState === 'orbit' || nearAnyRoundabout;
      const turnSlow = a.turnArc.active || a.slipTransition.active;
      const degradedMax = Math.min(a.targetSpeed * perfMods.engineFactor * policeYield.speedFactor, roadworkSpeedCap);

      const desiredSpeed =
        stopForLight ||
        yieldForIntersection ||
        roundaboutYield ||
        blockedByEmergency ||
        blockedByRoadworkYield ||
        sirenPullOverHalt ||
        playerBlocking ||
        a.stunTimer > 0 ||
        a.rolledOver ||
        perfMods.totaled
          ? 0
          : cpuBlocking
          ? matchLeadSpeed
          : roundaboutSlow
          ? Math.min(degradedMax, 10.5)
          : turnSlow
          ? Math.min(degradedMax, 13.5)
          : degradedMax;
      const decelRate =
        stopForLight ||
        yieldForIntersection ||
        roundaboutYield ||
        blockedByEmergency ||
        blockedByRoadworkYield ||
        sirenPullOverHalt ||
        playerBlocking ||
        (cpuBlocking && desiredSpeed < a.speed * 0.72)
          ? 9.6
          : 4.5;
      a.speed += (desiredSpeed - a.speed) * Math.min(1, safeDt * decelRate);

      // If stunned from a crash or totaled, integrate momentum with anisotropic tire friction (scrub lateral slip fast)
      if (a.stunTimer > 0 || perfMods.totaled) {
        a.x += a.vx * safeDt;
        a.z += a.vz * safeDt;
        const fX = Math.sin(a.yaw);
        const fZ = Math.cos(a.yaw);
        const rX = Math.cos(a.yaw);
        const rZ = -Math.sin(a.yaw);
        let vFwd = a.vx * fX + a.vz * fZ;
        let vLat = a.vx * rX + a.vz * rZ;
        const fwdDamp = perfMods.totaled ? 4.4 : 2.3;
        const latDamp = perfMods.totaled ? 7.2 : 9.6;
        vFwd *= Math.max(0, 1 - safeDt * fwdDamp);
        vLat *= Math.max(0, 1 - safeDt * latDamp);
        a.vx = fX * vFwd + rX * vLat;
        a.vz = fZ * vFwd + rZ * vLat;
      } else if (a.slipTransition.active) {
        const entry = SLIP_RAMP_CACHES[a.slipTransition.rampIdx];
        a.slipTransition.dist += a.speed * a.slipTransition.dir * safeDt;
        const s = sampleOpenSplineAtDist(entry.cache, a.slipTransition.dist, 0.0, a.slipTransition.dir);
        a.x = s.x;
        a.z = s.z;
        let dYaw = s.yaw - a.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        a.yaw += dYaw * Math.min(1, safeDt * 12);
        a.vx = Math.sin(a.yaw) * a.speed;
        a.vz = Math.cos(a.yaw) * a.speed;

        if (a.slipTransition.outbound && a.slipTransition.dist >= entry.cache.totalLen) {
          a.slipTransition.active = false;
          if (entry.spec.interchangeId === 'countryside') {
            a.kind = 'north_highway';
            a.axis = 'NS';
            a.dir = entry.spec.turnSign >= 0 ? 1 : -1;
            a.laneCoord = a.dir === 1 ? -8.5 : 8.5;
            a.x = entry.spec.carriagewaySign * 11.2;
            a.hwTransitionCooldown = 12.0;
          } else {
            a.kind = 'highway';
            a.hwCwDir = entry.targetHwCwDir;
            a.hwLaneOffset = 10.0;
            a.hwDist = findClosestHighwayDist(a.x, a.z);
            a.hwTransitionCooldown = 14.0;
          }
          a.targetSpeed = 20 + ((a.id * 7) % 13) * 1.25;
          a.laneShift = 0;
        } else if (!a.slipTransition.outbound && a.slipTransition.dist <= 0) {
          // Inbound OFF-ramp feeds directly into its Under-Highway Roundabout orbit without teleporting
          const rb = UNDER_HW_ROUNDABOUTS[entry.rbIndex];
          a.slipTransition.active = false;
          a.kind = 'grid';
          a.rbState = 'orbit';
          a.rbCenterX = rb.cx;
          a.rbCenterZ = rb.cz;
          a.rbAngle = Math.atan2(a.z - rb.cz, a.x - rb.cx);
          a.rbRadius = 24.4;
          const onRamps = SLIP_RAMP_CACHES.map((rItem, idx) => ({ rItem, idx })).filter(
            (item) => item.rItem.rbIndex === entry.rbIndex && item.rItem.isOutboundOnRamp
          );
          if (rb.id === 'countryside' && onRamps.length > 0) {
            const pick = onRamps[(a.id >> 1) % onRamps.length];
            a.rbExitKind = 'ramp';
            a.rbExitRampIdx = pick.idx;
            a.rbRemainingAngle = computeRoundaboutOrbitDelta(a.rbAngle, pick.rItem.p0Angle);
          } else {
            const loopBackHw = onRamps.length > 0 && a.id % 4 === 0;
            if (loopBackHw) {
              const pick = onRamps[(a.id >> 2) % onRamps.length];
              a.rbExitKind = 'ramp';
              a.rbExitRampIdx = pick.idx;
              a.rbRemainingAngle = computeRoundaboutOrbitDelta(a.rbAngle, pick.rItem.p0Angle);
            } else {
              const cityExit = getUnderHwCityExit(entry.rbIndex, a.id);
              a.rbExitKind = 'grid';
              a.rbExitRampIdx = -1;
              a.rbExitAxis = cityExit.axis;
              a.rbExitDir = cityExit.dir;
              a.rbExitRegion = cityExit.cityRegion ?? 'city1';
              a.rbRemainingAngle = computeRoundaboutOrbitDelta(a.rbAngle, cityExit.exitAngle);
            }
          }
          a.hwTransitionCooldown = 14.0;
          a.targetSpeed = 11.5 + (a.id % 5) * 1.4;
          a.turnCooldown = 2.0;
          a.laneShift = 0;
        }
      } else if (a.kind === 'north_highway') {
        const targetLaneX = (a.dir === 1 ? -8.5 : 8.5) + a.laneShift;
        a.x += (targetLaneX - a.x) * Math.min(1, safeDt * 5.0);
        a.z += a.dir * a.speed * safeDt;
        const targetYaw = a.dir === 1 ? 0 : Math.PI;
        let dYaw = targetYaw - a.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        a.yaw += dYaw * Math.min(1, safeDt * 10);
        a.vx = Math.sin(a.yaw) * a.speed;
        a.vz = Math.cos(a.yaw) * a.speed;

        // Allow smooth exit onto Countryside Interchange inbound OFF-ramps
        if (a.hwTransitionCooldown <= 0 && a.id % 4 === 0) {
          const hwFwdZ = Math.cos(a.yaw);
          for (let sr = 0; sr < SLIP_RAMP_CACHES.length; sr++) {
            const ramp = SLIP_RAMP_CACHES[sr];
            if (ramp.spec.interchangeId !== 'countryside' || ramp.isOutboundOnRamp) continue;
            const pts = ramp.cache.points;
            const endPt = pts[pts.length - 1];
            const prevPt = pts[pts.length - 2];
            if (Math.hypot(a.x - endPt.x, a.z - endPt.z) < 16.0) {
              const inDz = prevPt.z - endPt.z;
              const inLen = Math.hypot(prevPt.x - endPt.x, inDz) || 1;
              if ((inDz * hwFwdZ) / inLen > 0.45) {
                a.slipTransition = {
                  active: true,
                  rampIdx: sr,
                  dist: ramp.cache.totalLen - 0.5,
                  outbound: false,
                  dir: -1,
                  targetHwCwDir: 1,
                  targetAxis: 'EW',
                  targetDir: 1,
                  targetLaneCoord: COUNTRYSIDE_INTERCHANGE_Z,
                };
                break;
              }
            }
          }
        }

        // Transition smoothly into North Beltway Roundabout (0, -580) or City 2 Gateway Roundabout (0, -1680)
        if (!a.slipTransition.active) {
          if (a.dir === 1 && a.z >= -608) {
            const rb = UNDER_HW_ROUNDABOUTS[0];
            a.kind = 'grid';
            a.gridRegion = 'city1';
            a.rbState = 'orbit';
            a.rbCenterX = rb.cx;
            a.rbCenterZ = rb.cz;
            a.rbAngle = Math.atan2(a.z - rb.cz, a.x - rb.cx);
            a.rbRadius = 24.4;
            const cityExit = getUnderHwCityExit(0, a.id);
            a.rbExitKind = 'grid';
            a.rbExitAxis = cityExit.axis;
            a.rbExitDir = cityExit.dir;
            a.rbExitRegion = 'city1';
            a.rbRemainingAngle = computeRoundaboutOrbitDelta(a.rbAngle, cityExit.exitAngle);
            a.targetSpeed = 11.5 + (a.id % 5) * 1.4;
          } else if (a.dir === -1 && a.z <= -1652) {
            const rbIdx = UNDER_HW_ROUNDABOUTS.findIndex((r) => r.id === 'city2_gateway');
            const rb = UNDER_HW_ROUNDABOUTS[rbIdx];
            a.kind = 'grid';
            a.gridRegion = 'city2';
            a.rbState = 'orbit';
            a.rbCenterX = rb.cx;
            a.rbCenterZ = rb.cz;
            a.rbAngle = Math.atan2(a.z - rb.cz, a.x - rb.cx);
            a.rbRadius = 24.4;
            const cityExit = getUnderHwCityExit(rbIdx, a.id);
            a.rbExitKind = 'grid';
            a.rbExitAxis = cityExit.axis;
            a.rbExitDir = cityExit.dir;
            a.rbExitRegion = 'city2';
            a.rbRemainingAngle = computeRoundaboutOrbitDelta(a.rbAngle, cityExit.exitAngle);
            a.targetSpeed = 11.5 + (a.id % 5) * 1.4;
          }
        }
      } else if (a.kind === 'highway') {
        a.hwDist = ((a.hwDist + a.speed * a.hwCwDir * safeDt) % HW_LOOP_CACHE.totalLen + HW_LOOP_CACHE.totalLen) % HW_LOOP_CACHE.totalLen;
        const s = sampleHighwayLoopDist(a.hwDist, a.hwLaneOffset + a.laneShift, a.hwCwDir);
        a.x = s.x;
        a.z = s.z;
        let dYaw = (s.yaw + (Math.abs(a.x - HIGHWAY_COORD) < 18 ? roadworkYawBias : 0)) - a.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        a.yaw += dYaw * Math.min(1, safeDt * 11);
        a.vx = Math.sin(a.yaw) * a.speed;
        a.vz = Math.cos(a.yaw) * a.speed;

        // Exit Beltway strictly via matching-direction inbound OFF-ramps (isOutboundOnRamp === false)
        if (a.hwTransitionCooldown <= 0 && Math.abs(a.laneShift) < 0.8 && (a.id + Math.floor(this.simClock * 0.4)) % 6 === 0) {
          const hwFwdX = Math.sin(a.yaw);
          const hwFwdZ = Math.cos(a.yaw);
          for (let sr = 0; sr < SLIP_RAMP_CACHES.length; sr++) {
            const ramp = SLIP_RAMP_CACHES[sr];
            if (ramp.isOutboundOnRamp || ramp.spec.interchangeId === 'countryside') continue;
            const pts = ramp.cache.points;
            const endPt = pts[pts.length - 1];
            const prevPt = pts[pts.length - 2];
            if (Math.hypot(a.x - endPt.x, a.z - endPt.z) < 14.5) {
              const inDx = prevPt.x - endPt.x;
              const inDz = prevPt.z - endPt.z;
              const inLen = Math.hypot(inDx, inDz) || 1;
              if ((inDx * hwFwdX + inDz * hwFwdZ) / inLen < 0.45) continue;

              // Guard: do not dive into ramp if another CPU is queued right on the gore
              let rampBlocked = false;
              for (let q = 0; q < this.agents.length; q++) {
                if (q === i) continue;
                const ob = this.agents[q];
                if (ob.slipTransition.active && ob.slipTransition.rampIdx === sr && Math.hypot(ob.x - endPt.x, ob.z - endPt.z) < 16) {
                  rampBlocked = true;
                  break;
                }
              }
              if (rampBlocked) continue;

              const cityExit = getUnderHwCityExit(ramp.rbIndex, a.id);
              a.slipTransition = {
                active: true,
                rampIdx: sr,
                dist: ramp.cache.totalLen - 0.5,
                outbound: false,
                dir: -1,
                targetHwCwDir: a.hwCwDir,
                targetAxis: cityExit.axis,
                targetDir: cityExit.dir,
                targetLaneCoord: cityExit.laneCoord,
              };
              break;
            }
          }
        }
      } else if (a.kind === 'suburb') {
        const entry = SUBURB_LOOPS[a.suburbRoadIdx];
        a.suburbDist += a.speed * a.suburbDir * safeDt;
        if (!entry.closed) {
          if (a.suburbDist >= entry.cache.totalLen) {
            a.suburbDist = entry.cache.totalLen;
            a.suburbDir = -1;
          } else if (a.suburbDist <= 0) {
            a.suburbDist = 0;
            a.suburbDir = 1;
          }
        }
        const laneOff = entry.isRacetrack
          ? (a.id % 2 === 0 ? -2.8 : 2.8) + a.laneShift
          : SUBURB_RIGHT_LANE_OFFSET + Math.max(0, a.laneShift);
        const s = entry.closed
          ? sampleSplineAtDist(entry.cache, a.suburbDist, laneOff, a.suburbDir)
          : sampleOpenSplineAtDist(entry.cache, a.suburbDist, laneOff, a.suburbDir);
        a.x = s.x;
        a.z = s.z;
        let dYaw = s.yaw - a.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        a.yaw += dYaw * Math.min(1, safeDt * 9);
        a.vx = Math.sin(a.yaw) * a.speed;
        a.vz = Math.cos(a.yaw) * a.speed;
      } else if (a.rbState === 'orbit') {
        const omega = a.speed / Math.max(15, a.rbRadius);
        const stepAng = omega * safeDt;
        a.rbAngle -= stepAng;
        a.rbRemainingAngle -= stepAng;

        const distFromRbCenter = Math.hypot(a.x - a.rbCenterX, a.z - a.rbCenterZ);
        const curR = Math.max(15.2, Math.min(31.0, distFromRbCenter));
        const nextR = curR + (a.rbRadius - curR) * Math.min(1, safeDt * 3.8);
        a.x = a.rbCenterX + Math.cos(a.rbAngle) * nextR;
        a.z = a.rbCenterZ + Math.sin(a.rbAngle) * nextR;

        const targetYaw = Math.atan2(Math.sin(a.rbAngle), -Math.cos(a.rbAngle));
        let diffYaw = targetYaw - a.yaw;
        while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
        while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
        a.yaw += diffYaw * Math.min(1, safeDt * 8.5);
        a.vx = Math.sin(a.yaw) * a.speed;
        a.vz = Math.cos(a.yaw) * a.speed;

        if (a.rbRemainingAngle <= 0) {
          a.rbState = 'none';
          if (a.rbExitKind === 'north_highway') {
            a.kind = 'north_highway';
            a.axis = 'NS';
            a.dir = a.rbExitDir;
            a.laneCoord = a.dir === 1 ? -8.5 : 8.5;
            a.x = a.laneCoord;
            a.z = a.rbCenterZ + a.dir * 30.0;
            a.yaw = a.dir === 1 ? 0 : Math.PI;
            a.targetSpeed = 20 + ((a.id * 7) % 13) * 1.25;
            a.hwTransitionCooldown = 10.0;
          } else if (a.rbExitKind === 'ramp' && a.rbExitRampIdx >= 0 && a.rbExitRampIdx < SLIP_RAMP_CACHES.length) {
            const rampEntry = SLIP_RAMP_CACHES[a.rbExitRampIdx];
            a.slipTransition = {
              active: true,
              rampIdx: a.rbExitRampIdx,
              dist: 0.2,
              outbound: true,
              dir: 1,
              targetHwCwDir: rampEntry.targetHwCwDir,
              targetAxis: a.axis,
              targetDir: a.dir,
              targetLaneCoord: a.laneCoord,
            };
          } else {
            a.gridRegion = a.rbExitRegion;
            a.axis = a.rbExitAxis;
            a.dir = a.rbExitDir;
            if (a.rbExitRegion === 'city2' && a.axis === 'EW') {
              a.laneCoord = CITY2_GATEWAY_Z + (a.dir === 1 ? 4.5 : -4.5);
              a.z = a.laneCoord;
              a.x = a.rbCenterX + a.dir * 30.0;
            } else {
              a.laneCoord =
                a.axis === 'NS'
                  ? (a.dir === 1 ? -4.5 : 4.5)
                  : (a.dir === 1 ? 4.5 : -4.5);
              const outDist = Math.max(28.5, Math.min(31.5, Math.hypot(a.x - a.rbCenterX, a.z - a.rbCenterZ)));
              if (a.axis === 'NS') {
                a.x = a.rbCenterX + a.laneCoord;
                a.z = a.rbCenterZ + a.dir * outDist;
              } else {
                a.z = a.rbCenterZ + a.laneCoord;
                a.x = a.rbCenterX + a.dir * outDist;
              }
            }
            a.yaw =
              a.axis === 'NS'
                ? (a.dir === 1 ? 0 : Math.PI)
                : (a.dir === 1 ? Math.PI / 2 : -Math.PI / 2);
            a.turnCooldown = 2.0;
          }
          a.rbCenterX = 0;
          a.rbCenterZ = 0;
          a.rbExitKind = 'grid';
          a.rbExitRampIdx = -1;
        }
      } else if (a.turnArc.active) {
        const ta = a.turnArc;
        ta.t += (a.speed * safeDt) / Math.max(7.5, ta.arcLen);
        const bPos = sampleQuadraticBezierTurn(ta.p0x, ta.p0z, ta.cpx, ta.cpz, ta.p1x, ta.p1z, ta.t);
        a.x = bPos.x;
        a.z = bPos.z;
        let dYaw = bPos.yaw - a.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        a.yaw += dYaw * Math.min(1, safeDt * 12);
        a.vx = Math.sin(a.yaw) * a.speed;
        a.vz = Math.cos(a.yaw) * a.speed;

        if (ta.t >= 1) {
          ta.active = false;
          a.axis = ta.newAxis;
          a.dir = ta.newDir;
          a.laneCoord = ta.newLaneCoord;
          a.x = ta.p1x;
          a.z = ta.p1z;
          a.turnCooldown = 4.5;
          a.lastCrossCoord = ta.crossCoord;
        }
      } else {
        const desiredCoord = a.laneCoord + a.laneShift;
        const isCity2 = a.gridRegion === 'city2';
        const isOuterNorth = !isCity2 && a.axis === 'EW' && Math.abs(a.laneCoord - OUTER_NORTH_AVENUE_Z) < 12;
        const isOuterEast = !isCity2 && a.axis === 'NS' && Math.abs(a.laneCoord - OUTER_EAST_AVENUE_X) < 12;
        const baseRoad = isOuterNorth
          ? OUTER_NORTH_AVENUE_Z
          : isOuterEast
          ? OUTER_EAST_AVENUE_X
          : Math.round(a.laneCoord / 120) * 120;
        // Only the central cardinal avenues (x=0 / z=0) continue out to the 4 Under-Highway Roundabouts
        const hasBeltConnector = !isCity2 && baseRoad === 0;
        const mySigState = a.axis === 'NS' ? nsState : ewState;

        // Smooth Quadratic-Bezier 90-degree corner turns onto perpendicular right-hand lanes (never turn on red/yellow, never turn at road ends)
        if (a.turnCooldown <= 0 && Math.abs(a.laneShift) < 0.9 && !stopForLight && !yieldForIntersection) {
          const alongNow = a.axis === 'NS' ? a.z : a.x;
          const crossCandidates = isCity2
            ? a.axis === 'NS'
              ? CITY2_ROAD_Z
              : CITY2_ROAD_X
            : isOuterNorth || isOuterEast
            ? [-240, -120, 0, 120, 240]
            : ROAD_COORDS;
          for (let r = 0; r < crossCandidates.length; r++) {
            const cross = crossCandidates[r];
            if (cross === a.lastCrossCoord) continue;
            if (isCity2) {
              if ((a.axis === 'NS' && baseRoad === 0 && cross === CITY2_GATEWAY_Z) ||
                  (a.axis === 'EW' && baseRoad === CITY2_GATEWAY_Z && cross === 0)) {
                continue;
              }
            } else if (!isOuterNorth && !isOuterEast) {
              if (baseRoad === 0 && cross === 0) continue;
              if (isFlyoverNoTurnIntersection(a.axis, baseRoad, cross)) continue;
            }

            const entryAlong = cross - a.dir * 12.0;
            const deltaEntry = (entryAlong - alongNow) * a.dir;
            if (deltaEntry >= -1.8 && deltaEntry <= 2.4) {
              // If signalized and currently non-green, do not initiate a turn through the signal
              const isSigJunction = isCity2
                ? !((a.axis === 'NS' && baseRoad === 0 && cross === CITY2_GATEWAY_Z) ||
                    (a.axis === 'EW' && baseRoad === CITY2_GATEWAY_Z && cross === 0))
                : isOuterNorth || isOuterEast
                ? Math.abs(cross) <= 120
                : !isFlyoverNoTurnIntersection(a.axis, baseRoad, cross) && !(baseRoad === 0 && cross === 0);
              if (isSigJunction && mySigState !== 'GREEN') {
                break;
              }

              a.lastCrossCoord = cross;
              const atCity2End = isCity2
                ? a.axis === 'NS'
                  ? (cross === -1680 && a.dir === 1) || (cross === -2160 && a.dir === -1)
                  : (cross === 240 && a.dir === 1) || (cross === -240 && a.dir === -1)
                : false;
              const atInnerGridEnd =
                !isCity2 &&
                !isOuterNorth &&
                !isOuterEast &&
                !hasBeltConnector &&
                ((cross === 360 && a.dir === 1) || (cross === -360 && a.dir === -1));
              const atOuterTurnEnd =
                !isCity2 &&
                ((isOuterNorth && ((cross === 240 && a.dir === 1) || (cross === -240 && a.dir === -1))) ||
                  (isOuterEast && ((cross === 240 && a.dir === 1) || (cross === -240 && a.dir === -1))));

              const shouldTurn =
                atCity2End || atInnerGridEnd || atOuterTurnEnd || ((a.id * 7 + Math.round(Math.abs(cross))) % 3) === 0;

              if (shouldTurn) {
                let turnRight = (a.id + Math.round(cross * 0.01) + (a.dir === 1 ? 0 : 1)) % 2 === 0;
                if (isCity2) {
                  const probe = computeGridIntersectionTurn(a.axis, a.dir, cross, turnRight);
                  if (probe.newAxis === 'NS') {
                    if ((baseRoad === -2160 && probe.newDir === -1) || (baseRoad === -1680 && probe.newDir === 1)) {
                      turnRight = !turnRight;
                    }
                  } else {
                    if ((baseRoad === 240 && probe.newDir === 1) || (baseRoad === -240 && probe.newDir === -1)) {
                      turnRight = !turnRight;
                    }
                  }
                } else if (isOuterNorth) {
                  turnRight = a.dir === 1;
                } else if (isOuterEast) {
                  turnRight = a.dir === 1;
                } else if (Math.abs(baseRoad) === 360) {
                  const probe = computeGridIntersectionTurn(a.axis, a.dir, cross, turnRight);
                  if ((baseRoad === 360 && probe.newDir === 1) || (baseRoad === -360 && probe.newDir === -1)) {
                    turnRight = !turnRight;
                  }
                }
                const plan = computeGridIntersectionTurn(a.axis, a.dir, cross, turnRight);
                const p0x = a.axis === 'NS' ? a.x : alongNow;
                const p0z = a.axis === 'NS' ? alongNow : a.z;
                const cpx = a.axis === 'NS' ? a.x : plan.newLaneCoord;
                const cpz = a.axis === 'NS' ? plan.newLaneCoord : a.z;
                const p1Along = baseRoad + plan.newDir * 12.0;
                const p1x = plan.newAxis === 'NS' ? plan.newLaneCoord : p1Along;
                const p1z = plan.newAxis === 'NS' ? p1Along : plan.newLaneCoord;
                const chord = Math.hypot(p1x - p0x, p1z - p0z);
                const poly = Math.hypot(cpx - p0x, cpz - p0z) + Math.hypot(p1x - cpx, p1z - cpz);
                a.turnArc = {
                  active: true,
                  p0x,
                  p0z,
                  cpx,
                  cpz,
                  p1x,
                  p1z,
                  t: 0,
                  arcLen: Math.max(9.0, 0.5 * (chord + poly)),
                  newAxis: plan.newAxis,
                  newDir: plan.newDir,
                  newLaneCoord: plan.newLaneCoord,
                  crossCoord: baseRoad,
                };
              }
              break;
            }
          }
        }

        if (!a.turnArc.active) {
          if (a.axis === 'NS') {
            const errX = desiredCoord - a.x;
            const maxLatRate = Math.max(1.0, Math.abs(a.speed) * 0.44);
            const latVelX = Math.max(-maxLatRate, Math.min(maxLatRate, errX * 3.8));
            a.x += latVelX * safeDt;
            a.z += a.dir * a.speed * safeDt;
            if (isCity2) {
              if ((a.dir === 1 && a.z > -1678 && baseRoad !== 0) || (a.dir === -1 && a.z < -2162)) {
                const crossEnd = a.dir === 1 ? -1680 : -2160;
                let turnRight = (a.id + (a.dir === 1 ? 0 : 1)) % 2 === 0;
                const probe = computeGridIntersectionTurn('NS', a.dir, crossEnd, turnRight);
                if ((baseRoad === 240 && probe.newDir === 1) || (baseRoad === -240 && probe.newDir === -1)) {
                  turnRight = !turnRight;
                }
                const plan = computeGridIntersectionTurn('NS', a.dir, crossEnd, turnRight);
                a.turnArc = {
                  active: true,
                  p0x: a.x,
                  p0z: a.z,
                  cpx: a.x,
                  cpz: plan.newLaneCoord,
                  p1x: baseRoad + plan.newDir * 12.0,
                  p1z: plan.newLaneCoord,
                  t: 0,
                  arcLen: 18,
                  newAxis: plan.newAxis,
                  newDir: plan.newDir,
                  newLaneCoord: plan.newLaneCoord,
                  crossCoord: baseRoad,
                };
              }
            } else {
              const mergeLimit = hasBeltConnector ? 608 : isOuterEast ? 345 : 362;
              if (Math.abs(a.z) > mergeLimit && Math.sign(a.z) === a.dir && !hasBeltConnector) {
                const crossEnd = isOuterEast ? 240 * a.dir : 360 * a.dir;
                let turnRight = (a.id + (a.dir === 1 ? 0 : 1)) % 2 === 0;
                if (isOuterEast) {
                  turnRight = a.dir === 1;
                } else if (Math.abs(baseRoad) === 360) {
                  const probe = computeGridIntersectionTurn('NS', a.dir, crossEnd, turnRight);
                  if ((baseRoad === 360 && probe.newDir === 1) || (baseRoad === -360 && probe.newDir === -1)) {
                    turnRight = !turnRight;
                  }
                }
                const plan = computeGridIntersectionTurn('NS', a.dir, crossEnd, turnRight);
                a.turnArc = {
                  active: true,
                  p0x: a.x,
                  p0z: a.z,
                  cpx: a.x,
                  cpz: plan.newLaneCoord,
                  p1x: baseRoad + plan.newDir * 12.0,
                  p1z: plan.newLaneCoord,
                  t: 0,
                  arcLen: 18,
                  newAxis: plan.newAxis,
                  newDir: plan.newDir,
                  newLaneCoord: plan.newLaneCoord,
                  crossCoord: baseRoad,
                };
              }
            }
            const baseYaw = a.dir === 1 ? 0 : Math.PI;
            const tYaw =
              Math.abs(errX) > 0.25 && Math.abs(a.speed) > 0.6
                ? Math.atan2(latVelX, a.dir * Math.max(2.5, a.speed))
                : baseYaw + roadworkYawBias;
            let dYaw = tYaw - a.yaw;
            while (dYaw > Math.PI) dYaw -= Math.PI * 2;
            while (dYaw < -Math.PI) dYaw += Math.PI * 2;
            a.yaw += dYaw * Math.min(1, safeDt * 9);
          } else {
            const errZ = desiredCoord - a.z;
            const maxLatRate = Math.max(1.0, Math.abs(a.speed) * 0.44);
            const latVelZ = Math.max(-maxLatRate, Math.min(maxLatRate, errZ * 3.8));
            a.z += latVelZ * safeDt;
            a.x += a.dir * a.speed * safeDt;
            const mergeLimit = isCity2 ? 242 : hasBeltConnector ? 608 : isOuterNorth ? 345 : 362;
            if (Math.abs(a.x) > mergeLimit && Math.sign(a.x) === a.dir && !hasBeltConnector) {
              const crossEnd = isCity2 ? 240 * a.dir : isOuterNorth ? 240 * a.dir : 360 * a.dir;
              let turnRight = (a.id + (a.dir === 1 ? 0 : 1)) % 2 === 0;
              if (isCity2) {
                const probe = computeGridIntersectionTurn('EW', a.dir, crossEnd, turnRight);
                if ((baseRoad === -1680 && probe.newDir === 1) || (baseRoad === -2160 && probe.newDir === -1)) {
                  turnRight = !turnRight;
                }
              } else if (isOuterNorth) {
                turnRight = a.dir === 1;
              } else if (Math.abs(baseRoad) === 360) {
                const probe = computeGridIntersectionTurn('EW', a.dir, crossEnd, turnRight);
                if ((baseRoad === 360 && probe.newDir === 1) || (baseRoad === -360 && probe.newDir === -1)) {
                  turnRight = !turnRight;
                }
              }
              const plan = computeGridIntersectionTurn('EW', a.dir, crossEnd, turnRight);
              a.turnArc = {
                active: true,
                p0x: a.x,
                p0z: a.z,
                cpx: plan.newLaneCoord,
                cpz: a.z,
                p1x: plan.newLaneCoord,
                p1z: baseRoad + plan.newDir * 12.0,
                t: 0,
                arcLen: 18,
                newAxis: plan.newAxis,
                newDir: plan.newDir,
                newLaneCoord: plan.newLaneCoord,
                crossCoord: baseRoad,
              };
            }
            const baseYaw = a.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
            const tYaw = Math.abs(errZ) > 0.25 && Math.abs(a.speed) > 0.6
              ? Math.atan2(a.dir * Math.max(2.5, a.speed), latVelZ)
              : baseYaw - roadworkYawBias;
            let dYaw = tYaw - a.yaw;
            while (dYaw > Math.PI) dYaw -= Math.PI * 2;
            while (dYaw < -Math.PI) dYaw += Math.PI * 2;
            a.yaw += dYaw * Math.min(1, safeDt * 9);
          }
          a.vx = Math.sin(a.yaw) * a.speed;
          a.vz = Math.cos(a.yaw) * a.speed;
        }
      }

      // Resolve CPU-vs-world colliders with full multi-node OBB hitbox & soft-body crush when stunned/off-lane
      if (colliders.length > 0 && (a.stunTimer > 0 || Math.abs(a.laneShift) > 0.5 || a.rolledOver)) {
        const pos = { x: a.x, y: a.y, z: a.z };
        const vel = { x: a.vx, z: a.vz };
        const nodes = buildLocalHitboxNodes(a.softBody.spec);
        const colRes = resolveMultiNodeOBBCollisions(pos, a.yaw, vel, a.softBody.spec, nodes, colliders, WORLD_BOUNDS);
        a.x = pos.x;
        a.z = pos.z;
        a.vx = vel.x;
        a.vz = vel.z;
        if (colRes.collided && colRes.impactSpeed > 3.2) {
          this.recordAgentImpact(
            a,
            colRes.worldPoint,
            colRes.worldNormal,
            colRes.impactSpeed,
            { x: vel.x, y: 0, z: vel.z },
            5000
          );
          a.speed *= 0.45;
          a.stunTimer = Math.max(a.stunTimer, 1.0);
        }
      }

      const onFlyoverSpan =
        a.kind === 'grid' &&
        a.gridRegion === 'city1' &&
        !a.slipTransition.active &&
        !a.turnArc.active &&
        ((a.axis === 'NS' && Math.abs(a.x - 120) < 9 && Math.abs(a.z) < 76) ||
          (a.axis === 'EW' && Math.abs(a.z + 120) < 9 && Math.abs(a.x) < 76));
      const onBeltwayBridgeSpan =
        a.kind === 'highway' &&
        ((Math.abs(a.x) < 60 && Math.abs(a.z) > 555) || (Math.abs(a.z) < 60 && Math.abs(a.x) > 555));
      const onCountrysideBridgeSpan =
        a.kind === 'north_highway' && Math.abs(a.z - COUNTRYSIDE_INTERCHANGE_Z) < 170;
      const prevSampleY =
        onCountrysideBridgeSpan
          ? Math.max(a.y, evalNorthHighwayElevation(a.x, a.z) ?? 0.25)
          : onBeltwayBridgeSpan
          ? Math.max(a.y, 6.2)
          : onFlyoverSpan
          ? Math.max(a.y, 1.0)
          : a.y;
      const g = WorldElevation.getGroundHeight(a.x, a.z, prevSampleY);
      a.y = g.y;
    }

    // Unconditional 2-circle capsule CPU-vs-CPU separation + soft-body collision damage (no phasing!)
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      for (let j = i + 1; j < this.agents.length; j++) {
        const b = this.agents[j];
        const col = resolveVehicleCapsulePair(a, b, false);
        if (!col.collided) continue;

        const onSplineRampOrHw =
          a.slipTransition.active || b.slipTransition.active || a.kind === 'highway' || b.kind === 'highway';
        const stunThreshold = onSplineRampOrHw ? 4.4 : 2.3;
        if (col.relVn > stunThreshold) {
          const midPt = { x: col.midX, y: a.y + 0.6, z: col.midZ };
          this.recordAgentImpact(a, midPt, { x: -col.nx, y: 0, z: -col.nz }, col.relVn, { x: a.vx, y: 0, z: a.vz }, b.mass);
          this.recordAgentImpact(b, midPt, { x: col.nx, y: 0, z: col.nz }, col.relVn, { x: b.vx, y: 0, z: b.vz }, a.mass);

          a.vx -= col.nx * col.relVn * 0.55;
          a.vz -= col.nz * col.relVn * 0.55;
          b.vx += col.nx * col.relVn * 0.55;
          b.vz += col.nz * col.relVn * 0.55;
          a.speed *= 0.45;
          b.speed *= 0.45;
          a.stunTimer = Math.max(a.stunTimer, 1.2);
          b.stunTimer = Math.max(b.stunTimer, 1.2);
        } else {
          // Gentle queue tap: keep both cars cleanly on spline and match lead speed without off-ramp teleporting
          const leadIsB = (b.x - a.x) * Math.sin(a.yaw) + (b.z - a.z) * Math.cos(a.yaw) > 0;
          if (leadIsB) {
            a.speed = Math.min(a.speed, Math.max(0, b.speed * 0.65));
          } else {
            b.speed = Math.min(b.speed, Math.max(0, a.speed * 0.65));
          }
        }
      }

      // Also keep CPUs physically separated from police cruisers & emergency units
      for (let e = 0; e < extraVehicleObstacles.length; e++) {
        const obs = extraVehicleObstacles[e];
        const obsProxy = {
          x: obs.x,
          y: obs.y,
          z: obs.z,
          vx: Math.sin(obs.yaw) * obs.speed,
          vz: Math.cos(obs.yaw) * obs.speed,
          yaw: obs.yaw,
          halfW: obs.halfW,
          halfL: obs.halfL,
          mass: obs.mass,
        };
        const col = resolveVehicleCapsulePair(a, obsProxy, true);
        if (!col.collided) continue;
        if (col.relVn > 2.4) {
          this.recordAgentImpact(
            a,
            { x: col.midX, y: a.y + 0.6, z: col.midZ },
            { x: -col.nx, y: 0, z: -col.nz },
            col.relVn,
            { x: a.vx, y: 0, z: a.vz },
            obs.mass
          );
          a.vx -= col.nx * col.relVn * 0.7;
          a.vz -= col.nz * col.relVn * 0.7;
          a.speed *= 0.4;
          a.stunTimer = Math.max(a.stunTimer, 1.1);
        } else {
          a.speed = 0;
        }
      }
    }

    // Step B: Dual-render streaming — keep traffic in detail range & 350m proxy ring without pop-in
    let inProxyRingCount = 0;
    let inDetailRangeCount = 0;
    const ranked = this.agents.map((a, idx) => {
      const d = Math.hypot(a.x - playerX, a.z - playerZ);
      if (d <= MAX_PROXY_RENDER_DIST) inProxyRingCount++;
      if (d <= cpuRenderDistance) inDetailRangeCount++;
      return { idx, dist: d };
    });

    if (inDetailRangeCount < desiredDetailLimit || inProxyRingCount < desiredDetailLimit) {
      let needed = Math.max(desiredDetailLimit - inDetailRangeCount, desiredDetailLimit - inProxyRingCount);
      ranked.sort((a, b) => b.dist - a.dist);
      for (let k = 0; k < ranked.length && needed > 0; k++) {
        const ag = this.agents[ranked[k].idx];
        if (ag.kind !== 'grid' || ag.slipTransition.active || ag.rbState === 'orbit' || ag.turnArc.active) continue;
        if (ag.crashDeformTimer !== null || ag.stunTimer > 0) continue;
        if (ranked[k].dist <= cpuRenderDistance + 8) continue;
        this.relocateAgentNearPlayer(
          ag,
          playerX,
          playerZ,
          Math.max(82, cpuRenderDistance * 0.55),
          Math.max(95, cpuRenderDistance - 6),
          nearBeltway
        );
        needed--;
      }
    }

    const sorted = this.agents
      .map((a, idx) => ({ idx, dist: Math.hypot(a.x - playerX, a.z - playerZ) }))
      .sort((a, b) => a.dist - b.dist);

    for (let s = 0; s < this.detailCarPool.length; s++) {
      this.detailCarPool[s].root.visible = false;
    }
    const usedPoolSlots = new Uint8Array(MAX_DETAIL_CARS);
    let detailAssigned = 0;
    let proxyIndex = 0;

    for (let k = 0; k < sorted.length; k++) {
      const a = this.agents[sorted[k].idx];
      const d = sorted[k].dist;

      if (d <= cpuRenderDistance && detailAssigned < desiredDetailLimit) {
        let chosenSlot = -1;
        for (let s = 0; s < MAX_DETAIL_CARS; s++) {
          if (!usedPoolSlots[s] && this.detailCarPool[s].spec.id === a.modelId) {
            chosenSlot = s;
            break;
          }
        }
        if (chosenSlot === -1) {
          for (let s = 0; s < MAX_DETAIL_CARS; s++) {
            if (!usedPoolSlots[s]) {
              chosenSlot = s;
              break;
            }
          }
        }

        if (chosenSlot !== -1) {
          usedPoolSlots[chosenSlot] = 1;
          a.detailSlot = chosenSlot;
          a.isDetail = true;
          detailAssigned++;

          const rig = this.detailCarPool[chosenSlot];
          a.halfW = rig.spec.halfW;
          a.halfL = rig.spec.halfL;
          a.wheelbase = rig.spec.wheelbase;
          a.height = rig.spec.dims.roofH;
          a.wheelR = rig.spec.dims.wheelR;
          a.mass = rig.spec.mass;

          this.sampleAgentSlope(a);
          const aPerf = a.softBody.getPerformanceModifiers();
          const deformer = this.detailDeformers[chosenSlot];

          // Sync soft-body mesh deformation onto detail pool slot whenever agent or damage count changes
          if (
            this.slotLastAgentId[chosenSlot] !== a.id ||
            this.slotLastDeformCount[chosenSlot] !== a.deformEvents.length
          ) {
            deformer.reset();
            for (let ev = 0; ev < a.deformEvents.length; ev++) {
              deformer.deform(a.deformEvents[ev], rig.bodyGroup);
            }
            this.slotLastAgentId[chosenSlot] = a.id;
            this.slotLastDeformCount[chosenSlot] = a.deformEvents.length;
          }
          deformer.syncDetachedParts(a.softBody.detachedParts);

          const visPitch = a.pitch + aPerf.cornerPitchDrop;
          const visRoll = a.roll + aPerf.cornerRollDrop;
          const rollLift =
            Math.abs(visRoll) > 0.15
              ? Math.abs(Math.sin(visRoll)) * (a.halfW * 0.55) + Math.max(0, -Math.cos(visRoll)) * (a.height * 0.52)
              : 0;

          rig.paintMat.color.set(a.color);
          rig.root.visible = true;
          if (rig.driverGroup) {
            rig.driverGroup.visible = a.hasDriver;
          }
          rig.root.position.set(a.x, a.y + rollLift, a.z);
          // Unified root rotation fixes wheels detaching/floating on rollover
          rig.root.rotation.set(visPitch, a.yaw, visRoll, 'YXZ');
          rig.bodyGroup.rotation.set(0, 0, 0);

          for (let w = 0; w < rig.wheelGroups.length; w++) {
            rig.wheelGroups[w].visible = !a.softBody.missingWheels[w];
          }

          const spinDelta = (a.speed * safeDt) / Math.max(0.28, a.wheelR);
          for (let w = 0; w < rig.wheelSpinners.length; w++) {
            rig.wheelSpinners[w].rotation.x += spinDelta;
          }
          continue;
        }
      }

      a.detailSlot = -1;
      a.isDetail = false;
      if (d <= MAX_PROXY_RENDER_DIST) {
        this.dummy.position.set(a.x, a.y, a.z);
        this.dummy.rotation.set(0, a.yaw, 0, 'YXZ');
        this.dummy.scale.set(a.halfW * 2, a.height, a.halfL * 2);
        this.dummy.updateMatrix();
        this.proxyCarInst.setMatrixAt(proxyIndex, this.dummy.matrix);
        this.proxyCarInst.setColorAt(proxyIndex, this.tmpColor.set(a.color));
        proxyIndex++;
      }
    }

    this.proxyCarInst.count = proxyIndex;
    this.proxyCarInst.instanceMatrix.needsUpdate = true;
    if (this.proxyCarInst.instanceColor) this.proxyCarInst.instanceColor.needsUpdate = true;

    this.activeDetailCount = detailAssigned;
    this.proxyCount = proxyIndex;

    // Step B2: Update 3 Fort Apex Military Armored Guard Patrols (non-overlapping capsules, driver HP, wreck despawn)
    const patrolWaypoints = [
      { x: MILITARY_BASE.gateX - 18, z: MILITARY_BASE.gateZ - 48 },
      { x: MILITARY_BASE.gateX - 18, z: MILITARY_BASE.gateZ + 48 },
      { x: MILITARY_BASE.centerX - 38, z: MILITARY_BASE.gateZ + 48 },
      { x: MILITARY_BASE.centerX - 38, z: MILITARY_BASE.gateZ - 48 },
    ];
    const baseBreached =
      playerX >= MILITARY_BASE.minX &&
      playerX <= MILITARY_BASE.maxX &&
      playerZ >= MILITARY_BASE.minZ &&
      playerZ <= MILITARY_BASE.maxZ;
    if (baseBreached) {
      this.baseAlertTimer = Math.max(this.baseAlertTimer, 18.0);
    } else if (this.baseAlertTimer > 0) {
      this.baseAlertTimer = Math.max(0, this.baseAlertTimer - safeDt);
    }
    const alertActive = baseBreached || this.baseAlertTimer > 0 || militaryWantedActive;
    const playerWorldY = playerObstacle ? playerObstacle.y : WorldElevation.getGroundHeight(playerX, playerZ, 0.25).y;
    const unrenderedMilThreshold = Math.max(225, cpuRenderDistance + 30);

    for (let m = 0; m < this.militaryPatrols.length; m++) {
      const mp = this.militaryPatrols[m];
      const mpDeadOrTotaled = !mp.driverAlive || mp.softBody.totaled || mp.rolledOver;
      mp.flashPhase += safeDt * (alertActive && !mpDeadOrTotaled ? 14 : 4);
      if (mp.stunTimer > 0) mp.stunTimer = Math.max(0, mp.stunTimer - safeDt);
      if (mp.fireCooldown > 0) mp.fireCooldown = Math.max(0, mp.fireCooldown - safeDt);

      if (Math.abs(mp.rollVel) > 0.02 || Math.abs(mp.roll) > 0.22) {
        if (Math.abs(mp.roll) >= 0.78) {
          mp.rollVel += Math.sin(mp.roll) * 7.2 * safeDt;
          mp.rollVel *= Math.max(0, 1 - safeDt * 2.5);
        } else {
          mp.rollVel += (-mp.roll * 24 - mp.rollVel * 6.0) * safeDt;
        }
        mp.roll += mp.rollVel * safeDt;
        while (mp.roll > Math.PI) mp.roll -= Math.PI * 2;
        while (mp.roll < -Math.PI) mp.roll += Math.PI * 2;
        mp.rolledOver = Math.abs(mp.roll) > 0.85;
      }

      const distPlayerMp = Math.hypot(playerX - mp.x, playerZ - mp.z);
      const mpMods = mp.softBody.getPerformanceModifiers();
      const isDisabledNow = !mp.driverAlive || mp.softBody.totaled || mp.rolledOver;

      if (isDisabledNow) {
        mp.x += mp.vx * safeDt;
        mp.z += mp.vz * safeDt;
        mp.vx *= Math.max(0, 1 - safeDt * 3.4);
        mp.vz *= Math.max(0, 1 - safeDt * 3.4);
        mp.speed *= Math.max(0, 1 - safeDt * 3.4);
        mp.wreckTimer += safeDt;
        if (mp.wreckTimer >= 8.0 && distPlayerMp > unrenderedMilThreshold) {
          mp.x = mp.homeX;
          mp.z = mp.homeZ;
          mp.yaw = mp.homeYaw;
          mp.y = WorldElevation.getGroundHeight(mp.homeX, mp.homeZ, 0.25).y;
          mp.vx = 0;
          mp.vz = 0;
          mp.speed = 9.5;
          mp.wpIdx = mp.homeWpIdx;
          mp.pitch = 0;
          mp.roll = 0;
          mp.rollVel = 0;
          mp.rolledOver = false;
          mp.stunTimer = 0;
          mp.driverHp = 120;
          mp.driverAlive = true;
          mp.wreckTimer = 0;
          mp.softBody.repair();
          mp.deformer.reset();
        }
      } else {
        const pursueIntruder = alertActive || Math.hypot(playerX - MILITARY_BASE.centerX, playerZ - MILITARY_BASE.centerZ) < 115;
        if (mp.stunTimer > 0) {
          mp.x += mp.vx * safeDt;
          mp.z += mp.vz * safeDt;
          mp.vx *= Math.max(0, 1 - safeDt * 3.0);
          mp.vz *= Math.max(0, 1 - safeDt * 3.0);
          mp.speed *= Math.max(0, 1 - safeDt * 3.0);
        } else {
          const tgt = pursueIntruder ? { x: playerX, z: playerZ } : patrolWaypoints[mp.wpIdx % patrolWaypoints.length];
          const distTgt = Math.hypot(tgt.x - mp.x, tgt.z - mp.z);
          if (!pursueIntruder && distTgt < 7.5) {
            mp.wpIdx = (mp.wpIdx + 1) % patrolWaypoints.length;
          }

          const avoid = computeTrafficAvoidance(
            mp.x,
            mp.y,
            mp.z,
            mp.yaw,
            mp.rig.halfW,
            9700 + mp.id,
            extraVehicleObstacles,
            -1,
            pursueIntruder
          );
          const targetYaw = Math.atan2(tgt.x - mp.x, tgt.z - mp.z) + avoid.avoidBias * 0.6;
          let dYaw = targetYaw - mp.yaw;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          mp.yaw += Math.max(-2.6 * safeDt, Math.min(2.6 * safeDt, dYaw));

          const baseSpd = pursueIntruder ? (distTgt < 11 ? 3.5 : 18.0) : 9.2;
          const wantSpd = Math.min(avoid.speedCap, baseSpd * mpMods.engineFactor);
          mp.speed += (wantSpd - mp.speed) * Math.min(1, safeDt * 4.0);
          mp.vx = Math.sin(mp.yaw) * mp.speed;
          mp.vz = Math.cos(mp.yaw) * mp.speed;
          mp.x += mp.vx * safeDt;
          mp.z += mp.vz * safeDt;

          if (!pursueIntruder) {
            mp.x = Math.max(MILITARY_BASE.minX + 12, Math.min(MILITARY_BASE.maxX - 10, mp.x));
            mp.z = Math.max(MILITARY_BASE.minZ + 12, Math.min(MILITARY_BASE.maxZ - 12, mp.z));
          }
        }

        if (colliders.length > 0) {
          const pos = { x: mp.x, y: mp.y, z: mp.z };
          const vel = { x: mp.vx, z: mp.vz };
          const colRes = resolveMultiNodeOBBCollisions(
            pos,
            mp.yaw,
            vel,
            mp.rig.spec,
            buildLocalHitboxNodes(mp.rig.spec),
            colliders,
            WORLD_BOUNDS
          );
          mp.x = pos.x;
          mp.z = pos.z;
          mp.vx = vel.x;
          mp.vz = vel.z;
          if (colRes.collided) {
            mp.speed *= 0.6;
            mp.yaw += (m % 2 === 0 ? 1 : -1) * 0.6 * safeDt * 8;
            if (colRes.impactSpeed > 4.5) {
              const evt = mp.softBody.applyImpact(
                { x: 0, y: 0.7, z: mp.rig.halfL },
                { x: 0, y: 0, z: -1 },
                colRes.impactSpeed * 0.5,
                { x: mp.vx, y: 0, z: mp.vz },
                5000
              );
              if (evt) mp.deformer.deform(evt, mp.rig.bodyGroup);
              const crashLoss = computeCrashHealthLoss(colRes.impactSpeed, mp.rig.spec.toughness || 1.8, 2.0);
              if (crashLoss > 0) {
                mp.driverHp = Math.max(0, mp.driverHp - crashLoss);
                if (mp.driverHp <= 0) mp.driverAlive = false;
              }
            }
          }
        }

        // Separate against extra vehicles (police/emergency) & parked Fort Apex tanks so patrols never overlap other cars
        const mProxy = {
          x: mp.x,
          y: mp.y,
          z: mp.z,
          vx: mp.vx,
          vz: mp.vz,
          yaw: mp.yaw,
          halfW: mp.rig.halfW,
          halfL: mp.rig.halfL,
          mass: mp.rig.spec.mass,
        };
        for (let o = 0; o < extraVehicleObstacles.length; o++) {
          const obs = extraVehicleObstacles[o];
          if (obs.id === 9700 + mp.id) continue;
          if (Math.abs(obs.x - mp.x) > 12 || Math.abs(obs.z - mp.z) > 12 || Math.abs(obs.y - mp.y) > 2.4) continue;
          const oProxy = {
            x: obs.x,
            y: obs.y,
            z: obs.z,
            vx: Math.sin(obs.yaw) * obs.speed,
            vz: Math.cos(obs.yaw) * obs.speed,
            yaw: obs.yaw,
            halfW: obs.halfW,
            halfL: obs.halfL,
            mass: obs.mass,
          };
          const sep = resolveVehicleCapsulePair(mProxy, oProxy, true);
          if (sep.collided) {
            mp.x = mProxy.x;
            mp.z = mProxy.z;
            if (sep.relVn > 2.2) {
              mp.speed *= 0.55;
              const vehLoss = computeCrashHealthLoss(sep.relVn, mp.rig.spec.toughness || 1.8, obs.mass / Math.max(400, mp.rig.spec.mass));
              if (vehLoss > 0) {
                mp.driverHp = Math.max(0, mp.driverHp - vehLoss);
                if (mp.driverHp <= 0) mp.driverAlive = false;
              }
            }
          }
        }
        for (let pIdx = 0; pIdx < this.parked.length; pIdx++) {
          const pk = this.parked[pIdx];
          if (Math.abs(pk.x - mp.x) > 12 || Math.abs(pk.z - mp.z) > 12 || Math.abs(pk.y - mp.y) > 2.4) continue;
          const pProxy = {
            x: pk.x,
            y: pk.y,
            z: pk.z,
            vx: 0,
            vz: 0,
            yaw: pk.yaw,
            halfW: pk.halfW,
            halfL: pk.halfL,
            mass: pk.mass,
          };
          const sep = resolveVehicleCapsulePair(mProxy, pProxy, true);
          if (sep.collided) {
            mp.x = mProxy.x;
            mp.z = mProxy.z;
            mp.speed *= 0.6;
          }
        }
        for (let aIdx = 0; aIdx < this.agents.length; aIdx++) {
          const ag = this.agents[aIdx];
          if (Math.abs(ag.x - mp.x) > 12 || Math.abs(ag.z - mp.z) > 12 || Math.abs(ag.y - mp.y) > 2.4) continue;
          const aProxy = {
            x: ag.x,
            y: ag.y,
            z: ag.z,
            vx: ag.vx,
            vz: ag.vz,
            yaw: ag.yaw,
            halfW: ag.halfW,
            halfL: ag.halfL,
            mass: ag.mass,
          };
          const sep = resolveVehicleCapsulePair(mProxy, aProxy, false);
          if (sep.collided) {
            mp.x = mProxy.x;
            mp.z = mProxy.z;
            ag.x = aProxy.x;
            ag.z = aProxy.z;
            if (sep.relVn > 2.4) {
              mp.speed *= 0.6;
              ag.speed *= 0.5;
              const agLoss = computeCrashHealthLoss(sep.relVn, mp.rig.spec.toughness || 1.8, ag.mass / Math.max(400, mp.rig.spec.mass));
              if (agLoss > 0) {
                mp.driverHp = Math.max(0, mp.driverHp - agLoss);
                if (mp.driverHp <= 0) mp.driverAlive = false;
              }
            }
          }
        }
      }
    }

    // Separate pairs of military patrols so army vehicles never overlap or drive inside each other
    for (let m = 0; m < this.militaryPatrols.length; m++) {
      const ma = this.militaryPatrols[m];
      for (let n = m + 1; n < this.militaryPatrols.length; n++) {
        const mb = this.militaryPatrols[n];
        const aFixed = !ma.driverAlive || ma.softBody.totaled || ma.rolledOver;
        const bFixed = !mb.driverAlive || mb.softBody.totaled || mb.rolledOver;
        if (aFixed && bFixed) continue;
        const aP = {
          x: ma.x,
          y: ma.y,
          z: ma.z,
          vx: ma.vx,
          vz: ma.vz,
          yaw: ma.yaw,
          halfW: ma.rig.halfW,
          halfL: ma.rig.halfL,
          mass: ma.rig.spec.mass,
        };
        const bP = {
          x: mb.x,
          y: mb.y,
          z: mb.z,
          vx: mb.vx,
          vz: mb.vz,
          yaw: mb.yaw,
          halfW: mb.rig.halfW,
          halfL: mb.rig.halfL,
          mass: mb.rig.spec.mass,
        };
        const sep = resolveVehicleCapsulePair(aP, bP, bFixed);
        if (sep.collided) {
          if (!aFixed) {
            ma.x = aP.x;
            ma.z = aP.z;
          }
          if (!bFixed) {
            mb.x = bP.x;
            mb.z = bP.z;
          }
          if (sep.relVn > 2.2) {
            ma.speed *= 0.65;
            mb.speed *= 0.65;
          }
        }
      }
    }

    // Finalize terrain height, turret tracking, and mesh visuals for military patrols
    for (let m = 0; m < this.militaryPatrols.length; m++) {
      const mp = this.militaryPatrols[m];
      const mpMods = mp.softBody.getPerformanceModifiers();
      const mpDead = !mp.driverAlive || mp.softBody.totaled || mp.rolledOver;

      const fwdX = Math.sin(mp.yaw);
      const fwdZ = Math.cos(mp.yaw);
      const hF = WorldElevation.getGroundHeight(mp.x + fwdX * 1.4, mp.z + fwdZ * 1.4, mp.y).y;
      const hR = WorldElevation.getGroundHeight(mp.x - fwdX * 1.4, mp.z - fwdZ * 1.4, mp.y).y;
      mp.y = WorldElevation.getGroundHeight(mp.x, mp.z, mp.y).y;
      if (Math.abs(hF - hR) < 1.5) mp.pitch += (Math.atan2(hR - hF, 2.8) - mp.pitch) * 0.35;

      const distPlayerMp = Math.hypot(playerX - mp.x, playerZ - mp.z);
      const desiredTurretYaw = alertActive && !mpDead ? Math.atan2(playerX - mp.x, playerZ - mp.z) - mp.yaw : 0;
      let dTurret = desiredTurretYaw - mp.turretYaw;
      while (dTurret > Math.PI) dTurret -= Math.PI * 2;
      while (dTurret < -Math.PI) dTurret += Math.PI * 2;
      mp.turretYaw += Math.max(-3.6 * safeDt, Math.min(3.6 * safeDt, dTurret));

      const gunY = mp.y + mp.rig.height + 0.18;
      const desiredPitch =
        alertActive && !mpDead
          ? Math.max(-0.26, Math.min(0.24, -Math.atan2(playerWorldY + 0.85 - gunY, Math.max(4, distPlayerMp))))
          : 0;
      mp.barrelPitch += (desiredPitch - mp.barrelPitch) * Math.min(1, safeDt * 6.0);

      if (mp.rig.turretGroup) mp.rig.turretGroup.rotation.y = mp.turretYaw;
      if (mp.rig.barrelPivot) mp.rig.barrelPivot.rotation.x = mp.barrelPitch;

      mp.rig.root.position.set(mp.x, mp.y, mp.z);
      mp.rig.root.rotation.set(mp.pitch + mpMods.cornerPitchDrop, mp.yaw, mp.roll + mpMods.cornerRollDrop, 'YXZ');
      const spinD = (mp.speed * safeDt) / Math.max(0.32, mp.rig.wheelR);
      for (let w = 0; w < mp.rig.wheelSpinners.length; w++) {
        mp.rig.wheelSpinners[w].rotation.x += spinD;
      }
      const strobeA = mp.rig.lightA.material as THREE.MeshBasicMaterial;
      const strobeB = mp.rig.lightB.material as THREE.MeshBasicMaterial;
      if (alertActive && !mpDead) {
        const flip = Math.sin(mp.flashPhase) >= 0;
        strobeA.color.set(flip ? '#f59e0b' : '#451a03');
        strobeB.color.set(flip ? '#064e3b' : '#10b981');
      } else {
        strobeA.color.set('#78350f');
        strobeB.color.set('#064e3b');
      }
    }

    // Step B3: 4 Fort Apex Dismounted Tactical Guards (deploy, LoS-checked realistic rifle fire, and arrest intruders)
    let anyGuardArrestRange = false;
    const distCenterPlayer = Math.hypot(playerX - MILITARY_BASE.centerX, playerZ - MILITARY_BASE.centerZ);
    const playerVxNow = playerObstacle ? playerObstacle.vx : 0;
    const playerVzNow = playerObstacle ? playerObstacle.vz : 0;
    const playerHWNow = playerObstacle ? playerObstacle.halfW : 0.45;
    const playerHLNow = playerObstacle ? playerObstacle.halfL : 0.45;

    for (let gIdx = 0; gIdx < this.militaryGuards.length; gIdx++) {
      const mg = this.militaryGuards[gIdx];
      if (!alertActive && distCenterPlayer > unrenderedMilThreshold) {
        mg.active = false;
        mg.health = 100;
        mg.recoilBloom = 0;
        mg.stunTimer = 0;
        mg.rig.root.visible = false;
        continue;
      }

      if (!alertActive && distCenterPlayer > 145) {
        if (mg.active) {
          mg.active = false;
          mg.rig.root.visible = false;
        }
        continue;
      }

      if (alertActive && !mg.active && mg.health > 0) {
        const anchor = this.militaryPatrols[gIdx % this.militaryPatrols.length];
        if (anchor && anchor.driverAlive && !anchor.softBody.totaled && Math.hypot(anchor.x - playerX, anchor.z - playerZ) < 130) {
          const sideSign = gIdx % 2 === 0 ? 1 : -1;
          mg.x = anchor.x + Math.cos(anchor.yaw) * 2.4 * sideSign;
          mg.z = anchor.z - Math.sin(anchor.yaw) * 2.4 * sideSign;
        } else {
          mg.x = MILITARY_BASE.gateX - 10;
          mg.z = MILITARY_BASE.gateZ + (gIdx - 1.5) * 10;
        }
        mg.y = WorldElevation.getGroundHeight(mg.x, mg.z, 0.25).y;
        mg.active = true;
        mg.rig.root.visible = true;
      }

      if (!mg.active || mg.health <= 0) {
        mg.rig.root.visible = false;
        continue;
      }

      if (mg.stunTimer > 0) mg.stunTimer = Math.max(0, mg.stunTimer - safeDt);
      if (mg.fireCooldown > 0) mg.fireCooldown = Math.max(0, mg.fireCooldown - safeDt);
      if (mg.recoilBloom > 0) mg.recoilBloom = Math.max(0, mg.recoilBloom - safeDt * 1.45);
      if (mg.swingPhase > 0) {
        mg.swingPhase = Math.min(1, mg.swingPhase + safeDt * 3.8);
        if (mg.swingPhase >= 1) mg.swingPhase = 0;
      }

      const dpx = playerX - mg.x;
      const dpz = playerZ - mg.z;
      const dToP = Math.hypot(dpx, dpz);
      mg.yaw = Math.atan2(dpx, dpz);

      if (dToP > 2.3 && mg.stunTimer <= 0) {
        mg.speed = dToP > 14 ? 5.8 : 4.9;
        mg.vx = (dpx / Math.max(0.1, dToP)) * mg.speed;
        mg.vz = (dpz / Math.max(0.1, dToP)) * mg.speed;
        mg.x += mg.vx * safeDt;
        mg.z += mg.vz * safeDt;
        mg.walkCycle += mg.speed * safeDt * 2.7;
      } else {
        mg.speed = 0;
        mg.vx = 0;
        mg.vz = 0;
      }

      if (colliders.length > 0) {
        const gPos = { x: mg.x, y: mg.y, z: mg.z };
        const gVel = { x: mg.vx, z: mg.vz };
        resolveCircleOBBCollisions(gPos, gVel, 0.45, colliders, WORLD_BOUNDS);
        mg.x = gPos.x;
        mg.z = gPos.z;
      }
      mg.y = WorldElevation.getGroundHeight(mg.x, mg.z, Math.min(mg.y, 0.45)).y;

      if (alertActive && dToP <= 58 && dToP > 2.4 && mg.fireCooldown <= 0 && mg.stunTimer <= 0) {
        const sx = mg.x + Math.sin(mg.yaw) * 0.65;
        const gMuzzleY = mg.y + 1.32;
        const sz = mg.z + Math.cos(mg.yaw) * 0.65;
        const ty = playerWorldY + 0.85;
        const occluded = hasLineOfSightOcclusion(
          sx,
          gMuzzleY,
          sz,
          playerX,
          ty,
          playerZ,
          colliders,
          combatTargets,
          `guard:${mg.id}`,
          'player:0'
        );
        if (!occluded) {
          const aim = computeRealisticAimSpread({
            originX: sx,
            originY: gMuzzleY,
            originZ: sz,
            targetX: playerX,
            targetY: ty,
            targetZ: playerZ,
            shooterSpeed: mg.speed,
            targetVx: playerVxNow,
            targetVz: playerVzNow,
            targetHalfW: playerHWNow,
            targetHalfL: playerHLNow,
            recoilBloom: mg.recoilBloom,
            baseSpreadRad: 0.022,
          });
          mg.recoilBloom = Math.min(1.6, mg.recoilBloom + 0.34);
          this.outBullets.push({
            owner: 'guard',
            shooterKey: `guard:${mg.id}`,
            x: sx,
            y: gMuzzleY,
            z: sz,
            dx: aim.dx,
            dy: aim.dy,
            dz: aim.dz,
          });
          mg.fireCooldown = 0.48 + (mg.id % 2) * 0.14;
        } else {
          mg.fireCooldown = 0.25;
        }
      }

      if (dToP < 5.2 && mg.stunTimer <= 0) {
        anyGuardArrestRange = true;
        if (dToP < 3.4 && mg.swingPhase === 0) {
          mg.swingPhase = 0.05;
        }
      }

      mg.rig.root.visible = true;
      mg.rig.root.position.set(mg.x, mg.y, mg.z);
      mg.rig.root.rotation.y = mg.yaw;
      const gSwing = mg.speed > 0.2 ? Math.sin(mg.walkCycle) * 0.58 : 0;
      mg.rig.legL.rotation.x = gSwing;
      mg.rig.legR.rotation.x = -gSwing;
      mg.rig.armL.rotation.x = -gSwing * 0.65;
      mg.rig.armR.rotation.x =
        mg.swingPhase > 0 ? -Math.PI * 0.55 * Math.sin(mg.swingPhase * Math.PI) : -0.45;
      mg.rig.bodyTilt.position.y = mg.speed > 0.2 ? Math.abs(Math.cos(mg.walkCycle)) * 0.04 : 0;
    }

    const pSpd = playerObstacle ? Math.hypot(playerObstacle.vx, playerObstacle.vz) : 0;
    const playerVulnerable = !playerObstacle || !playerObstacle.active || pSpd < 4.5;
    if (alertActive && anyGuardArrestRange && playerVulnerable) {
      this.fortApexArrestProgress = Math.min(1.0, this.fortApexArrestProgress + safeDt * 0.52);
    } else {
      this.fortApexArrestProgress = Math.max(0, this.fortApexArrestProgress - safeDt * 0.3);
    }
    this.stepOutput.fortApexArrestProgress = this.fortApexArrestProgress;
    if (this.fortApexArrestProgress >= 1.0) {
      this.stepOutput.fortApexArrested = true;
    }

    // Automatic Fort Apex tank respawn once stolen/absent AND player leaves Fort Apex render distance
    const distTankSpawn = Math.hypot(playerX - MILITARY_BASE.tankSpawn.x, playerZ - MILITARY_BASE.tankSpawn.z);
    if (distTankSpawn > Math.max(175, cpuRenderDistance + 25)) {
      this.ensureFortApexTankRespawned(false);
    }

    // Step C: Update 180 Pedestrians (clamped to ground, pushed clear of vehicles so nobody stands on car roofs)
    for (let s = 0; s < this.detailPedPool.length; s++) {
      this.detailPedPool[s].root.visible = false;
    }

    const pedSorted = this.peds
      .map((p, idx) => ({ idx, dist: Math.hypot(p.x - playerX, p.z - playerZ) }))
      .sort((a, b) => a.dist - b.dist);

    let pedDetailUsed = 0;
    let pedProxyUsed = 0;
    const pedDetailRadius = Math.min(135, cpuRenderDistance);

    for (let k = 0; k < pedSorted.length; k++) {
      const p = this.peds[pedSorted[k].idx];
      const dist = pedSorted[k].dist;

      if (p.state === 'walk') {
        p.walkPhase += p.speed * safeDt * 3.8;
        if (p.axis === 'NS') {
          p.z += p.dir * p.speed * safeDt;
          const outOfCity2 = p.z < -2150 || (p.z < -1200 && p.z > -1690);
          const outOfCity1 = p.z > -600 && Math.abs(p.z) > 290;
          if (outOfCity2 || outOfCity1 || isUnderFlyoverMedianBay(p.x, p.z)) p.dir = (p.dir * -1) as 1 | -1;
          p.yaw = p.dir === 1 ? 0 : Math.PI;
        } else {
          p.x += p.dir * p.speed * safeDt;
          const maxPedX = p.z < -1200 ? 232 : 290;
          if (Math.abs(p.x) > maxPedX || isUnderFlyoverMedianBay(p.x, p.z)) p.dir = (p.dir * -1) as 1 | -1;
          p.yaw = p.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        }

        // Push walking pedestrians laterally out of overlapping close-range vehicle footprints (prevents roof-standing)
        if (dist < 140) {
          for (let j = 0; j < this.agents.length; j++) {
            const ag = this.agents[j];
            const dxA = p.x - ag.x;
            const dzA = p.z - ag.z;
            if (Math.abs(dxA) > 4.0 || Math.abs(dzA) > 4.0 || Math.abs(ag.y - p.y) > 1.8) continue;
            const dA = Math.hypot(dxA, dzA);
            const minR = ag.halfW + 0.65;
            if (dA < minR && dA > 0.001) {
              p.x = ag.x + (dxA / dA) * minR;
              p.z = ag.z + (dzA / dA) * minR;
            }
          }
          if (playerObstacle && playerObstacle.active) {
            const dxPl = p.x - playerObstacle.x;
            const dzPl = p.z - playerObstacle.z;
            const minRP = playerObstacle.halfW + 0.65;
            const dPl = Math.hypot(dxPl, dzPl);
            if (dPl < minRP && dPl > 0.001 && Math.abs(playerObstacle.y - p.y) <= 1.8) {
              p.x = playerObstacle.x + (dxPl / dPl) * minRP;
              p.z = playerObstacle.z + (dzPl / dPl) * minRP;
            }
          }
        }

        if (colliders.length > 0 && dist < 180) {
          const pPos = { x: p.x, y: p.y, z: p.z };
          const pVel = { x: Math.sin(p.yaw) * p.speed, z: Math.cos(p.yaw) * p.speed };
          const hit = resolveCircleOBBCollisions(pPos, pVel, 0.42, colliders, WORLD_BOUNDS);
          if (hit.collided) {
            p.x = pPos.x;
            p.z = pPos.z;
            p.dir = (p.dir * -1) as 1 | -1;
          }
        }
        p.y = WorldElevation.getGroundHeight(p.x, p.z, p.y > 2.5 ? p.y : 0.35).y;
        p.fallTilt = 0;
      } else if (p.state === 'falling') {
        p.vy -= 9.81 * safeDt;
        p.x += p.vx * safeDt;
        p.y += p.vy * safeDt;
        p.z += p.vz * safeDt;
        p.vx *= Math.max(0, 1 - safeDt * 2.2);
        p.vz *= Math.max(0, 1 - safeDt * 2.2);
        p.fallTilt = Math.min(Math.PI * 0.48, p.fallTilt + safeDt * 5.2);

        if (colliders.length > 0) {
          const pPos = { x: p.x, y: p.y, z: p.z };
          const pVel = { x: p.vx, z: p.vz };
          resolveCircleOBBCollisions(pPos, pVel, 0.42, colliders, WORLD_BOUNDS);
          p.x = pPos.x;
          p.z = pPos.z;
          p.vx = pVel.x;
          p.vz = pVel.z;
        }

        const gY = WorldElevation.getGroundHeight(p.x, p.z, p.y + 0.3).y;
        if (p.y <= gY && p.vy <= 0) {
          p.y = gY;
          p.vy = 0;
          if (p.fallTilt >= Math.PI * 0.45) {
            p.state = 'down';
            p.stateTimer = 2.0;
          }
        }
      } else if (p.state === 'down') {
        p.stateTimer -= safeDt;
        p.vx *= Math.max(0, 1 - safeDt * 6.0);
        p.vz *= Math.max(0, 1 - safeDt * 6.0);
        p.x += p.vx * safeDt;
        p.z += p.vz * safeDt;
        if (p.stateTimer <= 0) {
          p.state = 'gettingUp';
          p.stateTimer = 0.75;
        }
      } else if (p.state === 'gettingUp') {
        p.stateTimer -= safeDt;
        const frac = Math.max(0, p.stateTimer / 0.75);
        p.fallTilt = frac * Math.PI * 0.48;
        if (p.stateTimer <= 0) {
          p.state = 'walk';
          p.fallTilt = 0;
        }
      }

      const needsDetail = (dist <= pedDetailRadius || p.state !== 'walk') && pedDetailUsed < MAX_DETAIL_PEDS;
      if (needsDetail) {
        const rig = this.detailPedPool[pedDetailUsed];
        p.detailSlot = pedDetailUsed;
        pedDetailUsed++;

        rig.root.visible = true;
        rig.root.position.set(p.x, p.y, p.z);
        rig.root.rotation.y = p.yaw;

        if (p.state === 'walk') {
          const swing = Math.sin(p.walkPhase) * 0.48;
          rig.legL.rotation.x = swing;
          rig.legR.rotation.x = -swing;
          rig.armL.rotation.x = -swing * 0.72;
          rig.armR.rotation.x = swing * 0.72;
          rig.bodyTilt.rotation.x = 0;
          rig.bodyTilt.position.y = Math.abs(Math.cos(p.walkPhase)) * 0.035;
        } else if (p.state === 'falling' || p.state === 'gettingUp') {
          rig.bodyTilt.rotation.x = p.fallTilt;
          rig.bodyTilt.position.y = -0.15 * Math.sin(p.fallTilt);
          rig.armL.rotation.x = -0.8;
          rig.armR.rotation.x = -0.6;
          rig.legL.rotation.x = 0.25;
          rig.legR.rotation.x = -0.2;
        } else {
          rig.bodyTilt.rotation.x = Math.PI * 0.48;
          rig.bodyTilt.position.y = -0.15;
        }
      } else if (dist <= MAX_PROXY_RENDER_DIST) {
        p.detailSlot = -1;
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.rotation.set(0, p.yaw, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        this.proxyPedInst.setMatrixAt(pedProxyUsed, this.dummy.matrix);
        this.proxyPedInst.setColorAt(pedProxyUsed, this.tmpColor.set(p.color));
        pedProxyUsed++;
      } else {
        p.detailSlot = -1;
      }
    }

    this.proxyPedInst.count = pedProxyUsed;
    this.proxyPedInst.instanceMatrix.needsUpdate = true;
    if (this.proxyPedInst.instanceColor) this.proxyPedInst.instanceColor.needsUpdate = true;
    this.activePedDetailCount = pedDetailUsed;
    this.proxyPedCount = pedProxyUsed;

    return this.stepOutput;
  }

  checkPedestrianHits(
    carX: number,
    carY: number,
    carZ: number,
    carVx: number,
    carVz: number,
    carHalfW: number,
    carHalfL: number,
    carYaw: number
  ): PedestrianHitResult {
    const carSpeed = Math.hypot(carVx, carVz);
    if (carSpeed < 1.8) {
      return { hit: false, impactSpeed: 0, worldPoint: { x: carX, y: carY, z: carZ } };
    }
    const cosY = Math.cos(carYaw);
    const sinY = Math.sin(carYaw);
    const broadR = carHalfL + 0.6;

    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      if (p.state !== 'walk') continue;
      if (Math.abs(p.y - carY) > 1.8) continue;
      const dx = p.x - carX;
      const dz = p.z - carZ;
      if (Math.abs(dx) > broadR || Math.abs(dz) > broadR) continue;

      const lx = dx * cosY - dz * sinY;
      const lz = dx * sinY + dz * cosY;
      if (Math.abs(lx) <= carHalfW + 0.32 && Math.abs(lz) <= carHalfL + 0.32) {
        p.state = 'falling';
        p.fallTilt = 0.15;
        const dirLen = Math.hypot(dx, dz) || 1;
        const pushScale = Math.min(11, Math.max(4.5, carSpeed * 0.65));
        p.vx = carVx * 0.55 + (dx / dirLen) * pushScale * 0.45;
        p.vz = carVz * 0.55 + (dz / dirLen) * pushScale * 0.45;
        p.vy = Math.min(5.2, 2.2 + carSpeed * 0.16);
        p.yaw = Math.atan2(-p.vx, -p.vz);
        return {
          hit: true,
          impactSpeed: carSpeed,
          worldPoint: { x: p.x, y: p.y + 0.8, z: p.z },
        };
      }
    }

    return { hit: false, impactSpeed: 0, worldPoint: { x: carX, y: carY, z: carZ } };
  }

  checkMilitaryGuardRunOvers(
    carX: number,
    carY: number,
    carZ: number,
    carVx: number,
    carVz: number,
    carHalfW: number,
    carHalfL: number,
    carYaw: number,
    carMass = 1650
  ): { hit: boolean; killed: boolean; worldPoint: { x: number; y: number; z: number } } {
    const carSpeed = Math.hypot(carVx, carVz);
    if (carSpeed < 2.2) {
      return { hit: false, killed: false, worldPoint: { x: carX, y: carY, z: carZ } };
    }
    const cosY = Math.cos(carYaw);
    const sinY = Math.sin(carYaw);
    const broadR = carHalfL + 0.65;
    const massScale = Math.max(0.55, Math.min(3.5, Math.pow(Math.max(400, carMass) / 1650, 0.72)));

    for (let i = 0; i < this.militaryGuards.length; i++) {
      const mg = this.militaryGuards[i];
      if (!mg.active || mg.health <= 0 || mg.stunTimer > 0) continue;
      if (Math.abs(mg.y - carY) > 1.8) continue;
      const dx = mg.x - carX;
      const dz = mg.z - carZ;
      if (Math.abs(dx) > broadR || Math.abs(dz) > broadR) continue;
      const lx = dx * cosY - dz * sinY;
      const lz = dx * sinY + dz * cosY;
      if (Math.abs(lx) <= carHalfW + 0.35 && Math.abs(lz) <= carHalfL + 0.35) {
        this.notifyBaseAttacked();
        const dLen = Math.hypot(dx, dz) || 1;
        const dmg = Math.max(18, Math.min(130, carSpeed * 2.4 * massScale));
        mg.x += (dx / dLen) * 1.4 + carVx * 0.08;
        mg.z += (dz / dLen) * 1.4 + carVz * 0.08;
        mg.stunTimer = 0.78;
        mg.health = Math.max(0, mg.health - dmg);
        const killed = mg.health <= 0;
        if (killed) {
          mg.active = false;
          mg.rig.root.visible = false;
        }
        return { hit: true, killed, worldPoint: { x: mg.x, y: mg.y + 0.85, z: mg.z } };
      }
    }
    return { hit: false, killed: false, worldPoint: { x: carX, y: carY, z: carZ } };
  }

  notifyBaseAttacked(): void {
    this.baseAlertTimer = Math.max(this.baseAlertTimer, 22.0);
  }

  resetMilitaryAlert(): void {
    this.baseAlertTimer = 0;
    this.fortApexArrestProgress = 0;
    for (let i = 0; i < this.militaryGuards.length; i++) {
      const mg = this.militaryGuards[i];
      mg.active = false;
      mg.health = 100;
      mg.stunTimer = 0;
      mg.recoilBloom = 0;
      mg.rig.root.visible = false;
    }
    for (let i = 0; i < this.militaryPatrols.length; i++) {
      const mp = this.militaryPatrols[i];
      mp.driverHp = 120;
      mp.driverAlive = true;
      mp.wreckTimer = 0;
      if (mp.softBody.totaled || mp.rolledOver) {
        mp.softBody.repair();
        mp.deformer.reset();
        mp.roll = 0;
        mp.rollVel = 0;
        mp.rolledOver = false;
      }
    }
  }

  ensureFortApexTankRespawned(force = false): boolean {
    const tankSpec = CAR_CATALOG.apex_tank;
    let spawned = false;
    for (let t = 0; t < MILITARY_BASE.tankSpawns.length; t++) {
      const sp = MILITARY_BASE.tankSpawns[t];
      const isPrimary = sp.x === MILITARY_BASE.tankSpawn.x && sp.z === MILITARY_BASE.tankSpawn.z;
      const tankId = isPrimary ? 2999 : 2995 + t;
      const existingIdx = this.parked.findIndex((p) => p.id === tankId);
      if (existingIdx !== -1 && !force) continue;
      if (existingIdx !== -1 && force) {
        this.group.remove(this.parked[existingIdx].mesh);
        this.parked.splice(existingIdx, 1);
      }
      const tankRig = buildVehicleModel(
        tankSpec,
        tankSpec.defaults.paintColor,
        tankSpec.defaults.rimColor,
        this.pbr,
        false,
        this.isSoftwareGl
      );
      const tankY = WorldElevation.getGroundHeight(sp.x, sp.z, 0.25).y;
      tankRig.root.position.set(sp.x, tankY, sp.z);
      tankRig.root.rotation.y = sp.yaw;
      this.group.add(tankRig.root);
      const tankSoftBody = new SoftBodyPhysics(tankSpec);
      const tankDeformer = new SoftBodyMeshDeformer();
      tankDeformer.registerBodyGroup(tankRig.bodyGroup);
      this.parked.push({
        id: tankId,
        modelId: tankSpec.id,
        color: tankSpec.defaults.paintColor,
        x: sp.x,
        y: tankY,
        z: sp.z,
        yaw: sp.yaw,
        halfW: tankSpec.halfW,
        halfL: tankSpec.halfL,
        height: tankSpec.dims.roofH,
        mass: tankSpec.mass,
        mesh: tankRig.root,
        rig: tankRig,
        softBody: tankSoftBody,
        deformer: tankDeformer,
      });
      spawned = true;
    }
    return spawned;
  }

  getCombatTargets(playerBox?: CombatTargetBox): CombatTargetBox[] {
    this.outCombatTargets.length = 0;
    if (playerBox) this.outCombatTargets.push(playerBox);
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      this.outCombatTargets.push({
        id: a.id,
        kind: 'traffic',
        x: a.x,
        y: a.y,
        z: a.z,
        yaw: a.yaw,
        halfW: a.halfW,
        halfL: a.halfL,
        height: a.height,
      });
    }
    for (let i = 0; i < this.parked.length; i++) {
      const pk = this.parked[i];
      this.outCombatTargets.push({
        id: pk.id,
        kind: 'parked',
        x: pk.x,
        y: pk.y,
        z: pk.z,
        yaw: pk.yaw,
        halfW: pk.halfW,
        halfL: pk.halfL,
        height: pk.height,
      });
    }
    for (let i = 0; i < this.militaryPatrols.length; i++) {
      const mp = this.militaryPatrols[i];
      this.outCombatTargets.push({
        id: mp.id,
        kind: 'patrol',
        x: mp.x,
        y: mp.y,
        z: mp.z,
        yaw: mp.yaw,
        halfW: mp.rig.halfW,
        halfL: mp.rig.halfL,
        height: mp.rig.height,
      });
    }
    for (let i = 0; i < this.militaryGuards.length; i++) {
      const mg = this.militaryGuards[i];
      if (!mg.active || mg.health <= 0) continue;
      this.outCombatTargets.push({
        id: mg.id,
        kind: 'guard',
        x: mg.x,
        y: mg.y,
        z: mg.z,
        yaw: mg.yaw,
        halfW: 0.45,
        halfL: 0.45,
        height: 1.75,
      });
    }
    return this.outCombatTargets;
  }

  applyBulletImpactToVehicles(
    targetKind: CombatTargetBox['kind'],
    targetId: number,
    worldPt: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
    damage: number
  ): void {
    const nearBase = Math.hypot(worldPt.x - MILITARY_BASE.centerX, worldPt.z - MILITARY_BASE.centerZ) < 170;
    if (nearBase) this.notifyBaseAttacked();

    if (targetKind === 'traffic') {
      const a = this.agents.find((ag) => ag.id === targetId);
      if (!a) return;
      this.recordAgentImpact(
        a,
        worldPt,
        { x: -dir.x, y: -dir.y, z: -dir.z },
        Math.max(4.5, damage * 1.35),
        { x: dir.x * 11, y: 0, z: dir.z * 11 },
        650
      );
      a.vx += dir.x * 0.6;
      a.vz += dir.z * 0.6;
      return;
    }

    if (targetKind === 'parked') {
      const pk = this.parked.find((p) => p.id === targetId);
      if (pk && pk.softBody && pk.deformer && pk.rig) {
        const sinY = Math.sin(pk.yaw);
        const cosY = Math.cos(pk.yaw);
        const dx = worldPt.x - pk.x;
        const dz = worldPt.z - pk.z;
        const evt = pk.softBody.applyImpact(
          { x: dx * cosY - dz * sinY, y: worldPt.y - pk.y, z: dx * sinY + dz * cosY },
          { x: -dir.x * cosY + dir.z * sinY, y: -dir.y, z: -dir.x * sinY - dir.z * cosY },
          Math.max(4.5, damage * 1.2),
          { x: dir.x * 9, y: 0, z: dir.z * 9 },
          650
        );
        if (evt) pk.deformer.deform(evt, pk.rig.bodyGroup);
      }
      return;
    }

    if (targetKind === 'patrol') {
      const mp = this.militaryPatrols.find((u) => u.id === targetId || 9700 + u.id === targetId);
      if (!mp) return;
      this.notifyBaseAttacked();
      const sinY = Math.sin(mp.yaw);
      const cosY = Math.cos(mp.yaw);
      const dx = worldPt.x - mp.x;
      const dz = worldPt.z - mp.z;
      const evt = mp.softBody.applyImpact(
        { x: dx * cosY - dz * sinY, y: worldPt.y - mp.y, z: dx * sinY + dz * cosY },
        { x: -dir.x * cosY + dir.z * sinY, y: -dir.y, z: -dir.x * sinY - dir.z * cosY },
        Math.max(4.5, damage * 1.15),
        { x: dir.x * 9, y: 0, z: dir.z * 9 },
        650
      );
      if (evt) mp.deformer.deform(evt, mp.rig.bodyGroup);
      mp.driverHp = Math.max(0, mp.driverHp - damage * 0.75);
      if (mp.driverHp <= 0) mp.driverAlive = false;
      return;
    }

    if (targetKind === 'guard') {
      const mg = this.militaryGuards.find((g) => g.id === targetId);
      if (!mg) return;
      this.notifyBaseAttacked();
      mg.health -= damage * 4.5;
      mg.stunTimer = 0.35;
      if (mg.health <= 0) {
        mg.health = 0;
        mg.active = false;
        mg.rig.root.visible = false;
      }
    }
  }

  applyTankExplosion(cx: number, cy: number, cz: number, radius = 11.5): { hitVehicles: number; hitMilitary: boolean } {
    let hitVehicles = 0;
    let hitMilitary = Math.hypot(cx - MILITARY_BASE.centerX, cz - MILITARY_BASE.centerZ) < 175;
    if (hitMilitary) this.notifyBaseAttacked();

    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      const dx = a.x - cx;
      const dz = a.z - cz;
      const d = Math.hypot(dx, dz);
      if (d > radius + a.halfL) continue;
      hitVehicles++;
      const falloff = Math.max(0.25, 1 - d / (radius + a.halfL));
      const nx = d > 0.05 ? dx / d : 0;
      const nz = d > 0.05 ? dz / d : 1;
      const blastSpd = 12 + falloff * 24;
      a.vx += nx * blastSpd;
      a.vz += nz * blastSpd;
      a.speed = 0;
      a.stunTimer = Math.max(a.stunTimer, 4.2);
      a.rollVel += (i % 2 === 0 ? 1 : -1) * falloff * 7.5;
      this.recordAgentImpact(
        a,
        { x: a.x - nx * 0.4, y: a.y + 0.65, z: a.z - nz * 0.4 },
        { x: -nx, y: -0.25, z: -nz },
        16 + falloff * 24,
        { x: nx * blastSpd, y: 2.5, z: nz * blastSpd },
        4500
      );
      if (falloff > 0.42) {
        this.recordAgentImpact(
          a,
          { x: a.x, y: a.y + a.height, z: a.z },
          { x: 0, y: -1, z: 0 },
          24 * falloff,
          { x: 0, y: -12, z: 0 },
          4500
        );
      }
    }

    for (let i = 0; i < this.militaryPatrols.length; i++) {
      const mp = this.militaryPatrols[i];
      const dx = mp.x - cx;
      const dz = mp.z - cz;
      const d = Math.hypot(dx, dz);
      if (d > radius + mp.rig.halfL) continue;
      hitVehicles++;
      hitMilitary = true;
      this.notifyBaseAttacked();
      const falloff = Math.max(0.25, 1 - d / (radius + mp.rig.halfL));
      const nx = d > 0.05 ? dx / d : 0;
      const nz = d > 0.05 ? dz / d : 1;
      const sinY = Math.sin(mp.yaw);
      const cosY = Math.cos(mp.yaw);
      mp.vx += nx * (10 + falloff * 18);
      mp.vz += nz * (10 + falloff * 18);
      mp.speed = 0;
      mp.stunTimer = Math.max(mp.stunTimer, 3.2);
      mp.rollVel += (i % 2 === 0 ? 1 : -1) * falloff * 5.2;
      const evt = mp.softBody.applyImpact(
        { x: -nx * cosY + nz * sinY, y: 0.85, z: -nx * sinY - nz * cosY },
        { x: -nx * cosY + nz * sinY, y: -0.25, z: -nx * sinY - nz * cosY },
        18 + falloff * 24,
        { x: nx * 16, y: 2, z: nz * 16 },
        5000
      );
      if (evt) mp.deformer.deform(evt, mp.rig.bodyGroup);
      mp.driverHp = Math.max(0, mp.driverHp - 120 * falloff);
      if (mp.driverHp <= 0) mp.driverAlive = false;
    }

    for (let i = 0; i < this.militaryGuards.length; i++) {
      const mg = this.militaryGuards[i];
      if (!mg.active) continue;
      if (Math.hypot(mg.x - cx, mg.z - cz) <= radius + 1.5) {
        mg.health = 0;
        mg.active = false;
        mg.rig.root.visible = false;
        hitMilitary = true;
      }
    }

    for (let i = 0; i < this.parked.length; i++) {
      const pk = this.parked[i];
      const dx = pk.x - cx;
      const dz = pk.z - cz;
      const d = Math.hypot(dx, dz);
      if (d > radius + pk.halfL) continue;
      hitVehicles++;
      if (pk.softBody && pk.deformer && pk.rig) {
        const falloff = Math.max(0.25, 1 - d / (radius + pk.halfL));
        const nx = d > 0.05 ? dx / d : 0;
        const nz = d > 0.05 ? dz / d : 1;
        const sinY = Math.sin(pk.yaw);
        const cosY = Math.cos(pk.yaw);
        const evt = pk.softBody.applyImpact(
          { x: -nx * cosY + nz * sinY, y: 0.75, z: -nx * sinY - nz * cosY },
          { x: -nx * cosY + nz * sinY, y: -0.2, z: -nx * sinY - nz * cosY },
          14 + falloff * 20,
          { x: nx * 14, y: 0, z: nz * 14 },
          4000
        );
        if (evt) pk.deformer.deform(evt, pk.rig.bodyGroup);
      }
    }

    return { hitVehicles, hitMilitary };
  }

  getCrashedAgents(): CrashedAgentReport[] {
    const out: CrashedAgentReport[] = [];
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (a.crashDeformTimer !== null && a.crashDeformTimer < CRASH_DESPAWN_SECONDS) {
        out.push({
          id: a.id,
          x: a.x,
          y: a.y,
          z: a.z,
          axis: a.axis,
          roadCoord: Math.round(a.laneCoord / 120) * 120,
          kind: a.kind,
          crashDeformTimer: a.crashDeformTimer,
        });
      }
    }
    return out;
  }

  getTrafficSnapshot(): Array<{ x: number; z: number; isDetail: boolean; active: boolean }> {
    return this.agents.map((a) => ({ x: a.x, z: a.z, isDetail: a.isDetail, active: true }));
  }

  getVehicleObstacles(): DynamicVehicleObstacle[] {
    this.lastObstacles.length = 0;
    this.lastObstacleTargets.length = 0;

    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      const spec = CAR_CATALOG[a.modelId];
      const hp = spec ? spec.defaults.horsepower : 185;
      this.lastObstacles.push({
        id: a.id,
        kind: 'traffic',
        x: a.x,
        y: a.y,
        z: a.z,
        yaw: a.yaw,
        halfW: a.halfW,
        halfL: a.halfL,
        height: a.height,
        speed: a.speed,
        mass: a.mass,
        powerToWeight: hp / Math.max(500, a.mass),
      });
      this.lastObstacleTargets.push({ kind: 'agent', agent: a });
    }

    for (let i = 0; i < this.parked.length; i++) {
      const pk = this.parked[i];
      const spec = CAR_CATALOG[pk.modelId];
      const hp = spec ? spec.defaults.horsepower : 185;
      this.lastObstacles.push({
        id: pk.id,
        kind: 'parked',
        x: pk.x,
        y: pk.y,
        z: pk.z,
        yaw: pk.yaw,
        halfW: pk.halfW,
        halfL: pk.halfL,
        height: pk.height,
        speed: 0,
        mass: pk.mass,
        powerToWeight: hp / Math.max(500, pk.mass),
      });
      this.lastObstacleTargets.push({ kind: 'parked', car: pk });
    }

    for (let i = 0; i < this.militaryPatrols.length; i++) {
      const mp = this.militaryPatrols[i];
      this.lastObstacles.push({
        id: 9700 + mp.id,
        kind: 'traffic',
        x: mp.x,
        y: mp.y,
        z: mp.z,
        yaw: mp.yaw,
        halfW: mp.rig.halfW,
        halfL: mp.rig.halfL,
        height: mp.rig.height,
        speed: mp.speed,
        mass: mp.rig.spec.mass,
        powerToWeight: mp.rig.spec.defaults.horsepower / Math.max(500, mp.rig.spec.mass),
      });
      this.lastObstacleTargets.push({ kind: 'military', unit: mp });
    }

    for (let i = 0; i < this.drivewayCars.length; i++) {
      const dc = this.drivewayCars[i];
      const spec = CAR_CATALOG[dc.modelId];
      const hp = spec ? spec.defaults.horsepower : 220;
      this.lastObstacles.push({
        id: dc.id,
        kind: 'parked',
        x: dc.x,
        y: dc.y,
        z: dc.z,
        yaw: dc.yaw,
        halfW: dc.halfW,
        halfL: dc.halfL,
        height: dc.height,
        speed: 0,
        mass: dc.mass,
        powerToWeight: hp / Math.max(500, dc.mass),
      });
      this.lastObstacleTargets.push({ kind: 'driveway', car: dc });
    }

    return this.lastObstacles;
  }

  applyObstacleImpact(
    index: number,
    pushX: number,
    pushZ: number,
    impactSpeed: number,
    worldPoint: { x: number; y: number; z: number },
    worldNormal: { x: number; y: number; z: number },
    playerVel: { x: number; z: number },
    playerMass: number,
    playerPowerToWeight = 0.25
  ): void {
    const target = this.lastObstacleTargets[index];
    if (!target) return;

    if (target.kind === 'parked') {
      const pk = target.car;
      if (pk.softBody && pk.deformer && pk.rig && impactSpeed >= 2.2) {
        const sinY = Math.sin(pk.yaw);
        const cosY = Math.cos(pk.yaw);
        const dx = worldPoint.x - pk.x;
        const dz = worldPoint.z - pk.z;
        const evt = pk.softBody.applyImpact(
          { x: dx * cosY - dz * sinY, y: worldPoint.y - pk.y, z: dx * sinY + dz * cosY },
          { x: worldNormal.x * cosY - worldNormal.z * sinY, y: worldNormal.y, z: worldNormal.x * sinY + worldNormal.z * cosY },
          impactSpeed,
          { x: playerVel.x * cosY - playerVel.z * sinY, y: 0, z: playerVel.x * sinY + playerVel.z * cosY },
          playerMass
        );
        if (evt) pk.deformer.deform(evt, pk.rig.bodyGroup);
      }
      return;
    }

    if (target.kind === 'military') {
      const mp = target.unit;
      mp.x += pushX;
      mp.z += pushZ;
      const mpPtw = mp.rig.spec.defaults.horsepower / Math.max(500, mp.rig.spec.mass);
      const pEffort = playerMass * (0.35 + Math.min(2.2, playerPowerToWeight * 2.2));
      const tEffort = mp.rig.spec.mass * (0.35 + Math.min(2.2, mpPtw * 2.2));
      const massShare = pEffort / Math.max(500, pEffort + tEffort);
      const pushLen = Math.hypot(pushX, pushZ) || 1;
      const impulseSpeed = Math.max(impactSpeed * massShare * 1.15, Math.hypot(playerVel.x, playerVel.z) * massShare * 0.72);
      mp.vx = mp.vx * 0.4 + (pushX / pushLen) * impulseSpeed + playerVel.x * massShare * 0.35;
      mp.vz = mp.vz * 0.4 + (pushZ / pushLen) * impulseSpeed + playerVel.z * massShare * 0.35;
      mp.speed *= 0.4;
      mp.stunTimer = Math.max(mp.stunTimer, 1.1);
      if (impactSpeed >= 2.2) {
        const sinY = Math.sin(mp.yaw);
        const cosY = Math.cos(mp.yaw);
        const dx = worldPoint.x - mp.x;
        const dz = worldPoint.z - mp.z;
        const evt = mp.softBody.applyImpact(
          { x: dx * cosY - dz * sinY, y: worldPoint.y - mp.y, z: dx * sinY + dz * cosY },
          { x: worldNormal.x * cosY - worldNormal.z * sinY, y: worldNormal.y, z: worldNormal.x * sinY + worldNormal.z * cosY },
          impactSpeed,
          { x: (playerVel.x - mp.vx) * cosY - (playerVel.z - mp.vz) * sinY, y: 0, z: (playerVel.x - mp.vx) * sinY + (playerVel.z - mp.vz) * cosY },
          playerMass
        );
        if (evt) {
          mp.deformer.deform(evt, mp.rig.bodyGroup);
        }
        const sideComp = worldNormal.x * cosY + worldNormal.z * -sinY;
        if (impactSpeed >= 7.5 && Math.abs(sideComp) > 0.45) {
          mp.rollVel += -sideComp * impactSpeed * 0.22;
        }
        const crashLoss = computeCrashHealthLoss(
          impactSpeed,
          mp.rig.spec.toughness || 1.8,
          playerMass / Math.max(400, mp.rig.spec.mass)
        );
        if (crashLoss > 0) {
          mp.driverHp = Math.max(0, mp.driverHp - crashLoss);
          if (mp.driverHp <= 0) mp.driverAlive = false;
        }
      }
      return;
    }

    if (target.kind !== 'agent') return;
    const a = target.agent;
    a.x += pushX;
    a.z += pushZ;

    const aSpec = CAR_CATALOG[a.modelId];
    const aPtw = (aSpec ? aSpec.defaults.horsepower : 185) / Math.max(500, a.mass);
    const pEffort = playerMass * (0.35 + Math.min(2.2, playerPowerToWeight * 2.2));
    const aEffort = a.mass * (0.35 + Math.min(2.2, aPtw * 2.2));
    const massShare = pEffort / Math.max(400, pEffort + aEffort);
    const pushLen = Math.hypot(pushX, pushZ) || 1;
    const impulseSpeed = Math.max(impactSpeed * massShare * 1.25, Math.hypot(playerVel.x, playerVel.z) * massShare * 0.78);
    a.vx = a.vx * 0.35 + (pushX / pushLen) * impulseSpeed + playerVel.x * massShare * 0.4;
    a.vz = a.vz * 0.35 + (pushZ / pushLen) * impulseSpeed + playerVel.z * massShare * 0.4;
    a.speed *= 0.35;
    a.stunTimer = Math.max(a.stunTimer, 1.8);

    this.recordAgentImpact(
      a,
      worldPoint,
      worldNormal,
      impactSpeed,
      { x: playerVel.x - a.vx, y: 0, z: playerVel.z - a.vz },
      playerMass
    );
  }

  findClosestEnterableVehicle(
    px: number,
    py: number,
    pz: number,
    maxDist = 6.8
  ): EnterableVehicleCandidate | null {
    let best: EnterableVehicleCandidate | null = null;

    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (Math.abs(a.y - py) > 2.2) continue;
      const d = Math.hypot(a.x - px, a.z - pz);
      if (d <= maxDist && (!best || d < best.dist)) {
        const modelId = a.detailSlot >= 0 ? this.detailCarPool[a.detailSlot].spec.id : a.modelId;
        const spec = CAR_CATALOG[modelId] || CAR_CATALOG.bmw_5;
        best = {
          kind: 'traffic',
          id: a.id,
          modelId: spec.id,
          name: spec.name,
          color: a.color,
          x: a.x,
          y: a.y,
          z: a.z,
          yaw: a.yaw,
          speed: a.speed,
          dist: d,
        };
      }
    }

    for (let i = 0; i < this.parked.length; i++) {
      const pk = this.parked[i];
      if (Math.abs(pk.y - py) > 2.2) continue;
      const d = Math.hypot(pk.x - px, pk.z - pz);
      if (d <= maxDist && (!best || d < best.dist)) {
        const spec = CAR_CATALOG[pk.modelId] || CAR_CATALOG.bmw_5;
        best = {
          kind: 'parked',
          id: pk.id,
          modelId: spec.id,
          name: spec.name,
          color: pk.color,
          x: pk.x,
          y: pk.y,
          z: pk.z,
          yaw: pk.yaw,
          speed: 0,
          dist: d,
        };
      }
    }

    for (let i = 0; i < this.drivewayCars.length; i++) {
      const dc = this.drivewayCars[i];
      if (Math.abs(dc.y - py) > 2.2) continue;
      const d = Math.hypot(dc.x - px, dc.z - pz);
      if (d <= maxDist && (!best || d < best.dist)) {
        const spec = CAR_CATALOG[dc.modelId] || CAR_CATALOG.amg_one;
        best = {
          kind: 'driveway',
          id: dc.id,
          uid: dc.uid,
          modelId: spec.id,
          name: spec.name,
          color: dc.paintColor,
          x: dc.x,
          y: dc.y,
          z: dc.z,
          yaw: dc.yaw,
          speed: 0,
          dist: d,
        };
      }
    }

    return best;
  }

  ejectHijackedDriver(
    carX: number,
    carY: number,
    carZ: number,
    carYaw: number,
    carVx: number,
    carVz: number
  ): void {
    const driverDoorX = Math.cos(carYaw);
    const driverDoorZ = -Math.sin(carYaw);
    const spawnX = carX + driverDoorX * 1.65;
    const spawnZ = carZ + driverDoorZ * 1.65;
    let target = this.peds.find((p) => p.state === 'walk' && Math.hypot(p.x - spawnX, p.z - spawnZ) > 95);
    if (!target) {
      target = this.peds[this.peds.length - 1];
    }
    if (!target) return;
    target.x = spawnX;
    target.y = carY + 0.35;
    target.z = spawnZ;
    target.vx = driverDoorX * 5.8 + carVx * 0.25;
    target.vz = driverDoorZ * 5.8 + carVz * 0.25;
    target.vy = 2.6;
    target.yaw = carYaw + Math.PI * 0.5;
    target.state = 'falling';
    target.stateTimer = 0;
    target.fallTilt = 0.2;
  }

  claimEnterableVehicle(
    kind: 'traffic' | 'parked' | 'driveway',
    id: number
  ): { modelId: string; color: string; rimColor?: string; uid?: string; x: number; y: number; z: number; yaw: number; speed: number; hadDriver?: boolean } | null {
    if (kind === 'traffic') {
      const ag = this.agents.find((a) => a.id === id);
      if (!ag) return null;
      const modelId = ag.detailSlot >= 0 ? this.detailCarPool[ag.detailSlot].spec.id : ag.modelId;
      const snapshot = {
        modelId,
        color: ag.color,
        x: ag.x,
        y: ag.y,
        z: ag.z,
        yaw: ag.yaw,
        speed: ag.speed,
        hadDriver: ag.hasDriver,
      };
      const farCoord = ROAD_COORDS[(ag.id + 2) % ROAD_COORDS.length];
      ag.kind = 'grid';
      ag.rbState = 'none';
      ag.axis = ag.id % 2 === 0 ? 'NS' : 'EW';
      ag.dir = ag.id % 4 < 2 ? 1 : -1;
      const laneOff = ag.axis === 'NS' ? (ag.dir === 1 ? -4.5 : 4.5) : ag.dir === 1 ? 4.5 : -4.5;
      ag.laneCoord = farCoord + laneOff;
      ag.x = ag.axis === 'NS' ? ag.laneCoord : ag.x > 0 ? -340 : 340;
      ag.z = ag.axis === 'NS' ? (ag.z > 0 ? -340 : 340) : ag.laneCoord;
      ag.y = WorldElevation.getGroundHeight(ag.x, ag.z, 0.25).y;
      ag.speed = ag.targetSpeed;
      ag.stunTimer = 0;
      ag.totaledTimer = 0;
      ag.crashDeformTimer = null;
      ag.stallTimer = 0;
      ag.passOffset = 0;
      ag.passTimer = 0;
      ag.turnCooldown = 0;
      ag.lastCrossCoord = 999;
      ag.laneShift = 0;
      ag.pendingPullOver = false;
      ag.turnArc.active = false;
      ag.slipTransition.active = false;
      ag.roll = 0;
      ag.rollVel = 0;
      ag.rolledOver = false;
      ag.hasDriver = true;
      ag.softBody.repair();
      ag.deformEvents = [];
      return snapshot;
    }

    if (kind === 'driveway') {
      const idx = this.drivewayCars.findIndex((c) => c.id === id);
      if (idx === -1) return null;
      const dc = this.drivewayCars[idx];
      this.group.remove(dc.rig.root);
      this.drivewayCars.splice(idx, 1);
      return {
        modelId: dc.modelId,
        color: dc.paintColor,
        rimColor: dc.rimColor,
        uid: dc.uid,
        x: dc.x,
        y: dc.y,
        z: dc.z,
        yaw: dc.yaw,
        speed: 0,
      };
    }

    const idx = this.parked.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    const pk = this.parked[idx];
    this.group.remove(pk.mesh);
    this.parked.splice(idx, 1);
    return {
      modelId: pk.modelId,
      color: pk.color,
      x: pk.x,
      y: pk.y,
      z: pk.z,
      yaw: pk.yaw,
      speed: 0,
    };
  }

  parkOldPlayerCar(
    modelId: string,
    paintColor: string,
    rimColor: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
    pbr: ProceduralPBR,
    isSoftwareGl: boolean
  ): void {
    const spec = CAR_CATALOG[modelId] || CAR_CATALOG.amg_one;
    const rig = buildVehicleModel(spec, paintColor, rimColor, pbr, false, isSoftwareGl);
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = yaw;
    this.group.add(rig.root);
    this.parked.push({
      id: 3000 + this.parked.length,
      modelId: spec.id,
      color: paintColor,
      x,
      y,
      z,
      yaw,
      halfW: spec.halfW,
      halfL: spec.halfL,
      height: spec.dims.roofH,
      mass: spec.mass,
      mesh: rig.root,
    });
  }
}
