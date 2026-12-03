import { CAR_CATALOG, CarSpec, HIGHWAY_COORD, WORLD_BOUNDS } from './catalog';
import {
  SignalLightState,
  computeRoadAwareTarget,
  computeTrafficAvoidance,
  extractSignalPhases,
  isStoppedAtRedLight,
  nearestRoadCoord,
} from './roadNav';
import {
  DetachedDebrisEvent,
  SoftBodyDeformEvent,
  SoftBodyPhysics,
  buildLocalHitboxNodes,
  computeCrashHealthLoss,
} from './softBody';
import {
  DynamicVehicleObstacle,
  HW_LOOP_CACHE,
  WorldCollider,
  WorldElevation,
  findClosestHighwayDist,
  resolveMultiNodeOBBCollisions,
  resolveVehicleCapsulePair,
  sampleHighwayLoopDist,
} from './worldElevation';

export type EmergencyUnitKind = 'police' | 'ambulance' | 'fire';

export interface CrashedAgentReport {
  id: number;
  x: number;
  y: number;
  z: number;
  axis: 'NS' | 'EW';
  roadCoord: number;
  kind: 'grid' | 'highway' | 'suburb' | 'north_highway';
  crashDeformTimer: number;
}

export interface EmergencyBlockadeZone {
  sceneId: number;
  agentId: number;
  x: number;
  z: number;
  axis: 'NS' | 'EW';
  roadCoord: number;
  radius: number;
}

export interface EmergencyUnitState {
  id: number;
  kind: EmergencyUnitKind;
  sceneId: number;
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
  mode: 'patrol' | 'responding' | 'blocking' | 'departing' | 'disabled';
  driverHp: number;
  driverAlive: boolean;
  wreckTimer: number;
  emergencyActive: boolean;
  patrolAxis: 'NS' | 'EW';
  patrolCoord: number;
  patrolDir: 1 | -1;
  patrolMin: number;
  patrolMax: number;
  patrolHwDist: number;
  patrolHwCwDir: 1 | -1;
  patrolHwLane: number;
  homeX: number;
  homeZ: number;
  homeYaw: number;
  stunTimer: number;
  targetX: number;
  targetZ: number;
  targetYaw: number;
  departX: number;
  departZ: number;
  departTimer: number;
  flashPhase: number;
  spec: CarSpec;
  softBody: SoftBodyPhysics;
  deformEvents: SoftBodyDeformEvent[];
  halfW: number;
  halfL: number;
  height: number;
  wheelR: number;
  mass: number;
}

interface ActiveEmergencyScene {
  sceneId: number;
  active: boolean;
  agentId: number;
  x: number;
  z: number;
  axis: 'NS' | 'EW';
  roadCoord: number;
}

const MAX_SCENES = 3;
const UNIT_KINDS: EmergencyUnitKind[] = ['police', 'ambulance', 'fire'];

const EMERGENCY_PATROL_ROUTES: Array<{
  x: number;
  z: number;
  axis: 'NS' | 'EW';
  coord: number;
  dir: 1 | -1;
  minU: number;
  maxU: number;
}> = [
  // Trio 1: Downtown & Medical Quarter
  { x: -124.5, z: -20, axis: 'NS', coord: -124.5, dir: 1, minU: -330, maxU: 330 },
  { x: 184.5, z: 45, axis: 'NS', coord: 184.5, dir: -1, minU: -330, maxU: 330 },
  { x: -90, z: 124.5, axis: 'EW', coord: 124.5, dir: 1, minU: -330, maxU: 330 },
  // Trio 2: Northgate, Civic, Eastside
  { x: 60, z: -244.5, axis: 'EW', coord: -244.5, dir: -1, minU: -330, maxU: 330 },
  { x: 235.5, z: -160, axis: 'NS', coord: 235.5, dir: 1, minU: -330, maxU: 330 },
  { x: -244.5, z: -195, axis: 'NS', coord: -244.5, dir: 1, minU: -330, maxU: 330 },
  // Trio 3: Outer Ring & Beltway Perimeter
  { x: -HIGHWAY_COORD + 6.5, z: 220, axis: 'NS', coord: -HIGHWAY_COORD + 6.5, dir: -1, minU: -500, maxU: 500 },
  { x: 210, z: HIGHWAY_COORD - 6.5, axis: 'EW', coord: HIGHWAY_COORD - 6.5, dir: -1, minU: -500, maxU: 500 },
  { x: -195, z: 235.5, axis: 'EW', coord: 235.5, dir: -1, minU: -330, maxU: 330 },
];

function clampWorldX(v: number): number {
  return Math.max(WORLD_BOUNDS.minX + 16, Math.min(WORLD_BOUNDS.maxX - 16, v));
}

function clampWorldZ(v: number): number {
  return Math.max(WORLD_BOUNDS.minZ + 16, Math.min(WORLD_BOUNDS.maxZ - 16, v));
}

function getUnitSpec(kind: EmergencyUnitKind): CarSpec {
  if (kind === 'police') return CAR_CATALOG.bmw_5;
  if (kind === 'ambulance') return CAR_CATALOG.ambulance;
  return CAR_CATALOG.fire_truck;
}

export class EmergencySceneManager {
  private scenes: ActiveEmergencyScene[] = [];
  private units: EmergencyUnitState[] = [];
  private obstaclesCache: DynamicVehicleObstacle[] = [];
  private blockadesCache: EmergencyBlockadeZone[] = [];
  private pendingDebris: Array<{ unit: EmergencyUnitState; evt: DetachedDebrisEvent }> = [];

  constructor() {
    for (let s = 0; s < MAX_SCENES; s++) {
      this.scenes.push({
        sceneId: s,
        active: false,
        agentId: -1,
        x: 0,
        z: 0,
        axis: 'NS',
        roadCoord: 0,
      });

      for (let k = 0; k < UNIT_KINDS.length; k++) {
        const idx = s * 3 + k;
        const kind = UNIT_KINDS[k];
        const spec = getUnitSpec(kind);
        const rt = EMERGENCY_PATROL_ROUTES[idx % EMERGENCY_PATROL_ROUTES.length];
        const yaw =
          rt.axis === 'NS' ? (rt.dir === 1 ? 0 : Math.PI) : rt.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        const y = WorldElevation.getGroundHeight(rt.x, rt.z, 0.25).y;
        const isBeltway = Math.abs(rt.coord) > 420;
        const spd = isBeltway ? 20.5 : 11.2;

        this.units.push({
          id: idx,
          kind,
          sceneId: -1,
          x: rt.x,
          y,
          z: rt.z,
          vx: Math.sin(yaw) * spd,
          vz: Math.cos(yaw) * spd,
          yaw,
          pitch: 0,
          roll: 0,
          rollVel: 0,
          rolledOver: false,
          speed: spd,
          mode: 'patrol',
          driverHp: 100,
          driverAlive: true,
          wreckTimer: 0,
          emergencyActive: false,
          patrolAxis: rt.axis,
          patrolCoord: rt.coord,
          patrolDir: rt.dir,
          patrolMin: rt.minU,
          patrolMax: rt.maxU,
          patrolHwDist: isBeltway ? findClosestHighwayDist(rt.x, rt.z) : 0,
          patrolHwCwDir: rt.dir,
          patrolHwLane: 8.2,
          homeX: rt.x,
          homeZ: rt.z,
          homeYaw: yaw,
          stunTimer: 0,
          targetX: 0,
          targetZ: 0,
          targetYaw: 0,
          departX: 0,
          departZ: 0,
          departTimer: 0,
          flashPhase: idx * 0.9,
          spec,
          softBody: new SoftBodyPhysics(spec),
          deformEvents: [],
          halfW: spec.halfW,
          halfL: spec.halfL,
          height: spec.dims.roofH,
          wheelR: spec.dims.wheelR,
          mass: spec.mass,
        });
      }
    }
  }

  getUnits(): ReadonlyArray<EmergencyUnitState> {
    return this.units;
  }

  getActiveSceneCount(): number {
    let count = 0;
    for (let i = 0; i < this.scenes.length; i++) {
      if (this.scenes[i].active) count++;
    }
    return count;
  }

  getBlockadeZones(): ReadonlyArray<EmergencyBlockadeZone> {
    return this.blockadesCache;
  }

  getActiveSirenCoords(): Array<{ x: number; z: number; pursuing: boolean }> {
    const out: Array<{ x: number; z: number; pursuing: boolean }> = [];
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (u.emergencyActive && u.mode !== 'disabled' && u.mode !== 'blocking') {
        out.push({ x: u.x, z: u.z, pursuing: true });
      }
    }
    return out;
  }

  getVehicleObstacles(): DynamicVehicleObstacle[] {
    this.obstaclesCache.length = 0;
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      this.obstaclesCache.push({
        id: 9500 + u.id,
        kind: 'traffic',
        x: u.x,
        y: u.y,
        z: u.z,
        yaw: u.yaw,
        halfW: u.halfW,
        halfL: u.halfL,
        height: u.height,
        speed: u.speed,
        mass: u.mass,
        powerToWeight: u.spec.defaults.horsepower / Math.max(500, u.mass),
      });
    }
    return this.obstaclesCache;
  }

  consumeDebrisEvents(): Array<{ unit: EmergencyUnitState; evt: DetachedDebrisEvent }> {
    if (this.pendingDebris.length === 0) return [];
    return this.pendingDebris.splice(0, this.pendingDebris.length);
  }

  applyUnitImpact(
    obstacleId: number,
    pushX: number,
    pushZ: number,
    impactSpeed: number,
    worldPoint: { x: number; y: number; z: number },
    worldNormal: { x: number; y: number; z: number },
    otherVel: { x: number; z: number },
    otherMass: number
  ): DetachedDebrisEvent[] {
    const idx = obstacleId - 9500;
    const u = this.units[idx];
    if (!u || impactSpeed < 2.2) return [];

    u.x += pushX;
    u.z += pushZ;

    const massShare = otherMass / Math.max(900, otherMass + u.mass);
    const pushLen = Math.hypot(pushX, pushZ) || 1;
    const impulseSpeed = Math.max(
      impactSpeed * massShare * 1.05,
      Math.hypot(otherVel.x, otherVel.z) * massShare * 0.65
    );
    u.vx = u.vx * 0.45 + (pushX / pushLen) * impulseSpeed + otherVel.x * massShare * 0.35;
    u.vz = u.vz * 0.45 + (pushZ / pushLen) * impulseSpeed + otherVel.z * massShare * 0.35;
    u.speed *= 0.42;
    u.stunTimer = Math.max(u.stunTimer, 1.1);

    const sinY = Math.sin(u.yaw);
    const cosY = Math.cos(u.yaw);
    const dx = worldPoint.x - u.x;
    const dz = worldPoint.z - u.z;
    const localPt = { x: dx * cosY - dz * sinY, y: worldPoint.y - u.y, z: dx * sinY + dz * cosY };
    const localNorm = {
      x: worldNormal.x * cosY - worldNormal.z * sinY,
      y: worldNormal.y,
      z: worldNormal.x * sinY + worldNormal.z * cosY,
    };
    const localVel = {
      x: (otherVel.x - u.vx) * cosY - (otherVel.z - u.vz) * sinY,
      y: 0,
      z: (otherVel.x - u.vx) * sinY + (otherVel.z - u.vz) * cosY,
    };

    const evt = u.softBody.applyImpact(localPt, localNorm, impactSpeed, localVel, otherMass);
    if (evt) {
      u.deformEvents.push(evt);
      if (u.deformEvents.length > 8) u.deformEvents.shift();
    }

    const rightX = cosY;
    const rightZ = -sinY;
    const sideComp = worldNormal.x * rightX + worldNormal.z * rightZ;
    if (impactSpeed >= 7.8 && Math.abs(sideComp) > 0.45) {
      u.rollVel += -sideComp * impactSpeed * 0.2;
    }

    const hpLoss = computeCrashHealthLoss(
      impactSpeed,
      u.spec.toughness || 1.0,
      otherMass / Math.max(400, u.mass)
    );
    if (hpLoss > 0) {
      u.driverHp = Math.max(0, u.driverHp - hpLoss);
      if (u.driverHp <= 0) u.driverAlive = false;
    }

    if (u.softBody.totaled || u.rolledOver || !u.driverAlive) {
      u.mode = 'disabled';
      u.emergencyActive = false;
    }

    return u.softBody.consumePendingDebris();
  }

  applyBulletDamageToUnit(
    unitIdx: number,
    worldPt: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
    damage = 4.5
  ): DetachedDebrisEvent[] {
    const u = this.units[unitIdx];
    if (!u) return [];
    const sinY = Math.sin(u.yaw);
    const cosY = Math.cos(u.yaw);
    const dx = worldPt.x - u.x;
    const dz = worldPt.z - u.z;
    const localPt = { x: dx * cosY - dz * sinY, y: Math.max(0.3, worldPt.y - u.y), z: dx * sinY + dz * cosY };
    const localNorm = { x: -(dir.x * cosY - dir.z * sinY), y: -dir.y, z: -(dir.x * sinY + dir.z * cosY) };
    const evt = u.softBody.applyImpact(localPt, localNorm, 6.0, { x: dir.x * 7, y: 0, z: dir.z * 7 }, 220);
    if (evt) {
      u.deformEvents.push(evt);
      if (u.deformEvents.length > 8) u.deformEvents.shift();
    }
    u.driverHp = Math.max(0, u.driverHp - damage * 0.85);
    if (u.driverHp <= 0) u.driverAlive = false;
    if (u.softBody.totaled || !u.driverAlive) {
      u.mode = 'disabled';
      u.emergencyActive = false;
    }
    return u.softBody.consumePendingDebris();
  }

  applyExplosionToUnits(
    center: { x: number; y: number; z: number },
    radius: number
  ): { hitCount: number; debris: Array<{ unit: EmergencyUnitState; evt: DetachedDebrisEvent }> } {
    const debrisOut: Array<{ unit: EmergencyUnitState; evt: DetachedDebrisEvent }> = [];
    let hitCount = 0;
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      const dx = u.x - center.x;
      const dz = u.z - center.z;
      const d = Math.hypot(dx, dz);
      if (d > radius) continue;
      hitCount++;
      const falloff = Math.max(0.25, 1 - d / radius);
      const len = Math.max(0.1, d);
      const nx = dx / len;
      const nz = dz / len;
      u.vx += nx * 15 * falloff;
      u.vz += nz * 15 * falloff;
      u.speed *= 0.25;
      u.stunTimer = Math.max(u.stunTimer, 3.5);
      u.rollVel += (i % 2 === 0 ? 1 : -1) * 4.0 * falloff;
      const sinY = Math.sin(u.yaw);
      const cosY = Math.cos(u.yaw);
      const localNorm = { x: -(nx * cosY - nz * sinY), y: -0.25, z: -(nx * sinY + nz * cosY) };
      const evt = u.softBody.applyImpact(
        { x: 0, y: 0.8, z: 0 },
        localNorm,
        25 * falloff,
        { x: localNorm.x * 16, y: 0, z: localNorm.z * 16 },
        12000
      );
      if (evt) {
        u.deformEvents.push(evt);
        if (u.deformEvents.length > 8) u.deformEvents.shift();
      }
      if (falloff > 0.35) {
        const topEvt = u.softBody.applyImpact(
          { x: 0, y: 1.8, z: 0 },
          { x: 0, y: -1, z: 0 },
          26 * falloff,
          { x: 0, y: -14, z: 0 },
          12000
        );
        if (topEvt) {
          u.deformEvents.push(topEvt);
          if (u.deformEvents.length > 8) u.deformEvents.shift();
        }
        u.softBody.totaled = true;
      }
      u.driverHp = Math.max(0, u.driverHp - 120 * falloff);
      if (u.driverHp <= 0) u.driverAlive = false;
      u.mode = 'disabled';
      u.emergencyActive = false;
      const debris = u.softBody.consumePendingDebris();
      for (let k = 0; k < debris.length; k++) {
        debrisOut.push({ unit: u, evt: debris[k] });
      }
    }
    return { hitCount, debris: debrisOut };
  }

  private sampleUnitSlope(u: EmergencyUnitState): void {
    const fwdX = Math.sin(u.yaw);
    const fwdZ = Math.cos(u.yaw);
    const hFront = WorldElevation.getGroundHeight(u.x + fwdX * u.halfL * 0.6, u.z + fwdZ * u.halfL * 0.6, u.y).y;
    const hRear = WorldElevation.getGroundHeight(u.x - fwdX * u.halfL * 0.6, u.z - fwdZ * u.halfL * 0.6, u.y).y;
    const gMid = WorldElevation.getGroundHeight(u.x, u.z, u.y).y;
    u.y = gMid;
    if (Math.abs(hFront - hRear) < 1.8) {
      const targetPitch = Math.atan2(hRear - hFront, Math.max(1.5, u.halfL * 1.2));
      u.pitch += (targetPitch - u.pitch) * 0.35;
    } else {
      u.pitch *= 0.85;
    }
  }

  private dispatchScene(scene: ActiveEmergencyScene, crash: CrashedAgentReport): void {
    const axis: 'NS' | 'EW' =
      crash.kind === 'highway' ? (Math.abs(crash.x) > Math.abs(crash.z) ? 'NS' : 'EW') : crash.axis;
    const roadCoord =
      crash.kind === 'grid'
        ? nearestRoadCoord(axis === 'NS' ? crash.x : crash.z)
        : axis === 'NS'
        ? crash.x
        : crash.z;
    const roadX = axis === 'NS' ? roadCoord : crash.x;
    const roadZ = axis === 'NS' ? crash.z : roadCoord;

    const picked: EmergencyUnitState[] = [];
    for (let k = 0; k < UNIT_KINDS.length; k++) {
      const kind = UNIT_KINDS[k];
      let best: EmergencyUnitState | null = null;
      let bestD = Infinity;
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (u.kind !== kind) continue;
        if (u.mode !== 'patrol' && u.mode !== 'departing') continue;
        const d = Math.hypot(u.x - crash.x, u.z - crash.z);
        if (d < bestD) {
          bestD = d;
          best = u;
        }
      }
      if (best) picked.push(best);
    }

    if (picked.length === 0) return;

    scene.active = true;
    scene.agentId = crash.id;
    scene.x = crash.x;
    scene.z = crash.z;
    scene.axis = axis;
    scene.roadCoord = roadCoord;

    // Cordon incident lane diagonally around wrecked CPU while keeping opposite bypass lane open
    const specs: Array<{
      offAlong: number;
      offAcross: number;
      yaw: number;
      spawnAlong: number;
      spawnAcross: number;
    }> =
      axis === 'NS'
        ? [
            { offAlong: -11.5, offAcross: -2.4, yaw: 0.62, spawnAlong: -96, spawnAcross: -4.5 },
            { offAlong: 10.5, offAcross: 3.4, yaw: Math.PI - 0.36, spawnAlong: 102, spawnAcross: 4.5 },
            { offAlong: -19.5, offAcross: -2.8, yaw: -0.74, spawnAlong: -118, spawnAcross: -4.5 },
          ]
        : [
            { offAlong: -11.5, offAcross: 2.4, yaw: Math.PI / 2 - 0.62, spawnAlong: -96, spawnAcross: 4.5 },
            { offAlong: 10.5, offAcross: -3.4, yaw: -Math.PI / 2 + 0.36, spawnAlong: 102, spawnAcross: -4.5 },
            { offAlong: -19.5, offAcross: 2.8, yaw: Math.PI / 2 + 0.74, spawnAlong: -118, spawnAcross: 4.5 },
          ];

    for (let k = 0; k < picked.length; k++) {
      const u = picked[k];
      const sp = specs[k % specs.length];
      const tx = clampWorldX(axis === 'NS' ? roadX + sp.offAcross : roadX + sp.offAlong);
      const tz = clampWorldZ(axis === 'NS' ? roadZ + sp.offAlong : roadZ + sp.offAcross);

      // Drive live from current patrol position (stage closer if spawned very far across town > 280m)
      if (Math.hypot(tx - u.x, tz - u.z) > 280) {
        const sx = clampWorldX(axis === 'NS' ? roadX + sp.spawnAcross : roadX + sp.spawnAlong);
        const sz = clampWorldZ(axis === 'NS' ? roadZ + sp.spawnAlong : roadZ + sp.spawnAcross);
        u.x = sx;
        u.z = sz;
        u.y = WorldElevation.getGroundHeight(sx, sz, crash.y).y;
        u.yaw = Math.atan2(tx - sx, tz - sz);
      }

      u.sceneId = scene.sceneId;
      u.mode = 'responding';
      u.emergencyActive = true;
      u.targetX = tx;
      u.targetZ = tz;
      u.targetYaw = sp.yaw;
      u.speed = Math.max(u.speed, 14);
      u.departTimer = 0;
    }
  }

  private triggerDeparture(scene: ActiveEmergencyScene): void {
    scene.active = false;
    scene.agentId = -1;

    for (let k = 0; k < this.units.length; k++) {
      const u = this.units[k];
      if (u.sceneId !== scene.sceneId || u.mode === 'disabled' || u.mode === 'patrol') continue;
      u.mode = 'departing';
      u.emergencyActive = false;
      u.departTimer = 0;
      const dirSign = u.kind === 'ambulance' ? 1 : -1;
      const dist = 165 + (k % 3) * 20;
      if (scene.axis === 'NS') {
        u.departX = clampWorldX(scene.roadCoord + (dirSign === 1 ? -4.5 : 4.5));
        u.departZ = clampWorldZ(scene.z + dirSign * dist);
      } else {
        u.departX = clampWorldX(scene.x + dirSign * dist);
        u.departZ = clampWorldZ(scene.roadCoord + (dirSign === 1 ? 4.5 : -4.5));
      }
      if (Math.hypot(u.departX - u.x, u.departZ - u.z) < 60) {
        if (scene.axis === 'NS') {
          u.departZ = clampWorldZ(scene.z - dirSign * dist);
        } else {
          u.departX = clampWorldX(scene.x - dirSign * dist);
        }
      }
    }
  }

  private reenterPatrolRoute(u: EmergencyUnitState): void {
    u.mode = 'patrol';
    u.emergencyActive = false;
    u.sceneId = -1;
    const isBeltway = Math.abs(u.patrolCoord) > 420;
    if (isBeltway) {
      u.patrolHwDist = findClosestHighwayDist(u.x, u.z);
    } else if (u.patrolAxis === 'NS') {
      u.patrolCoord = nearestRoadCoord(u.x) + (u.patrolDir === 1 ? -4.5 : 4.5);
    } else {
      u.patrolCoord = nearestRoadCoord(u.z) + (u.patrolDir === 1 ? 4.5 : -4.5);
    }
  }

  update(
    dt: number,
    crashedAgents: ReadonlyArray<CrashedAgentReport>,
    colliders: ReadonlyArray<WorldCollider> = [],
    vehicleObstacles: ReadonlyArray<DynamicVehicleObstacle> = [],
    trafficLights: ReadonlyArray<{ axis: 'NS' | 'EW'; state: SignalLightState }> = [],
    playerPos?: { x: number; z: number },
    cpuRenderDistance = 180
  ): void {
    const safeDt = Math.min(0.05, dt);
    const unrenderedThreshold = Math.max(225, cpuRenderDistance + 30);
    const sigPhases = extractSignalPhases(trafficLights);

    // 1. Check active scenes: if linked crashed CPU despawned, emergency units depart cleanly
    for (let s = 0; s < this.scenes.length; s++) {
      const sc = this.scenes[s];
      if (!sc.active) continue;
      const match = crashedAgents.find((c) => c.id === sc.agentId);
      if (!match) {
        this.triggerDeparture(sc);
      } else {
        sc.x = match.x;
        sc.z = match.z;
      }
    }

    // 2. Dispatch emergency response to any newly deformed CPU crash without an active scene nearby
    for (let i = 0; i < crashedAgents.length; i++) {
      const crash = crashedAgents[i];
      if (crash.crashDeformTimer >= 58.0) continue;

      let alreadyCovered = false;
      for (let s = 0; s < this.scenes.length; s++) {
        const sc = this.scenes[s];
        if (!sc.active) continue;
        if (sc.agentId === crash.id || Math.hypot(sc.x - crash.x, sc.z - crash.z) < 28) {
          alreadyCovered = true;
          break;
        }
      }
      if (alreadyCovered) continue;

      for (let s = 0; s < this.scenes.length; s++) {
        const sc = this.scenes[s];
        if (sc.active) continue;
        this.dispatchScene(sc, crash);
        if (sc.active) break;
      }
    }

    // 3. Step all 9 Police / Ambulance / Fire units across Patrol + Emergency + Disabled states
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (u.stunTimer > 0) u.stunTimer = Math.max(0, u.stunTimer - safeDt);

      if (Math.abs(u.rollVel) > 0.02 || Math.abs(u.roll) > 0.22) {
        if (Math.abs(u.roll) >= 0.78) {
          u.rollVel += Math.sin(u.roll) * 7.2 * safeDt;
          u.rollVel *= Math.max(0, 1 - safeDt * 2.5);
        } else {
          u.rollVel += (-u.roll * 24 - u.rollVel * 6.0) * safeDt;
        }
        u.roll += u.rollVel * safeDt;
        while (u.roll > Math.PI) u.roll -= Math.PI * 2;
        while (u.roll < -Math.PI) u.roll += Math.PI * 2;
        u.rolledOver = Math.abs(u.roll) > 0.85;
      }

      if (u.softBody.totaled || u.rolledOver || !u.driverAlive) {
        u.mode = 'disabled';
        u.emergencyActive = false;
      }

      if (u.emergencyActive && u.mode !== 'disabled') {
        u.flashPhase += safeDt * 14;
      }

      if (u.mode === 'disabled') {
        u.speed *= Math.max(0, 1 - safeDt * 2.8);
        u.x += u.vx * safeDt;
        u.z += u.vz * safeDt;
        u.vx *= Math.max(0, 1 - safeDt * 3.4);
        u.vz *= Math.max(0, 1 - safeDt * 3.4);
        u.wreckTimer += safeDt;
        this.sampleUnitSlope(u);
        const distP = playerPos ? Math.hypot(u.x - playerPos.x, u.z - playerPos.z) : 999;
        if (u.wreckTimer >= 8.0 && distP > unrenderedThreshold) {
          if (!playerPos || Math.hypot(u.homeX - playerPos.x, u.homeZ - playerPos.z) > unrenderedThreshold) {
            u.x = u.homeX;
            u.z = u.homeZ;
            u.yaw = u.homeYaw;
          } else {
            const pSign = playerPos.z > 0 ? -1 : 1;
            u.x = (u.id % 2 === 0 ? -244.5 : 244.5);
            u.z = pSign * 315;
            u.yaw = pSign === 1 ? Math.PI : 0;
          }
          u.y = WorldElevation.getGroundHeight(u.x, u.z, 0.25).y;
          u.vx = 0;
          u.vz = 0;
          u.speed = Math.abs(u.patrolCoord) > 420 ? 20.5 : 11.2;
          u.pitch = 0;
          u.roll = 0;
          u.rollVel = 0;
          u.rolledOver = false;
          u.stunTimer = 0;
          u.driverHp = 100;
          u.driverAlive = true;
          u.wreckTimer = 0;
          u.sceneId = -1;
          u.mode = 'patrol';
          u.emergencyActive = false;
          u.softBody.repair();
          u.deformEvents = [];
        }
        continue;
      }

      if (u.mode === 'blocking') {
        u.speed *= Math.max(0, 1 - safeDt * 8);
        let dYaw = u.targetYaw - u.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        u.yaw += dYaw * Math.min(1, safeDt * 5.0);
        u.vx = 0;
        u.vz = 0;
        this.sampleUnitSlope(u);
        continue;
      }

      const uMods = u.softBody.getPerformanceModifiers();
      const avoid = computeTrafficAvoidance(
        u.x,
        u.y,
        u.z,
        u.yaw,
        u.halfW,
        9500 + u.id,
        vehicleObstacles,
        -1,
        u.emergencyActive
      );

      if (u.stunTimer > 0) {
        u.x += u.vx * safeDt;
        u.z += u.vz * safeDt;
        u.vx *= Math.max(0, 1 - safeDt * 2.8);
        u.vz *= Math.max(0, 1 - safeDt * 2.8);
      } else if (u.mode === 'patrol') {
        u.emergencyActive = false;
        const isBeltway = Math.abs(u.patrolCoord) > 420;
        const stopRed =
          !isBeltway && sigPhases !== null && isStoppedAtRedLight(u.x, u.z, u.yaw, sigPhases.nsState, sigPhases.ewState);
        const targetSpd = stopRed ? 0 : Math.min(avoid.speedCap, (isBeltway ? 20.5 : 11.2) * uMods.engineFactor);
        u.speed += (targetSpd - u.speed) * Math.min(1, safeDt * 4.2);

        if (isBeltway) {
          u.patrolHwDist =
            ((u.patrolHwDist + u.speed * u.patrolHwCwDir * safeDt) % HW_LOOP_CACHE.totalLen + HW_LOOP_CACHE.totalLen) %
            HW_LOOP_CACHE.totalLen;
          const s = sampleHighwayLoopDist(u.patrolHwDist, u.patrolHwLane, u.patrolHwCwDir);
          u.x += (s.x - u.x) * Math.min(1, safeDt * 7.5);
          u.z += (s.z - u.z) * Math.min(1, safeDt * 7.5);
          let dY = s.yaw - u.yaw;
          while (dY > Math.PI) dY -= Math.PI * 2;
          while (dY < -Math.PI) dY += Math.PI * 2;
          u.yaw += dY * Math.min(1, safeDt * 8);
        } else if (u.patrolAxis === 'NS') {
          u.x += (u.patrolCoord - u.x) * Math.min(1, safeDt * 4.5);
          u.z += u.patrolDir * u.speed * safeDt;
          const baseRoad = Math.round(u.patrolCoord / 120) * 120;
          if (u.z > u.patrolMax) {
            u.patrolDir = -1;
            u.patrolCoord = baseRoad + 4.5;
          } else if (u.z < u.patrolMin) {
            u.patrolDir = 1;
            u.patrolCoord = baseRoad - 4.5;
          }
          const tYaw = u.patrolDir === 1 ? 0 : Math.PI;
          let dY = tYaw - u.yaw;
          while (dY > Math.PI) dY -= Math.PI * 2;
          while (dY < -Math.PI) dY += Math.PI * 2;
          u.yaw += dY * Math.min(1, safeDt * 6);
        } else {
          u.z += (u.patrolCoord - u.z) * Math.min(1, safeDt * 4.5);
          u.x += u.patrolDir * u.speed * safeDt;
          const baseRoad = Math.round(u.patrolCoord / 120) * 120;
          if (u.x > u.patrolMax) {
            u.patrolDir = -1;
            u.patrolCoord = baseRoad - 4.5;
          } else if (u.x < u.patrolMin) {
            u.patrolDir = 1;
            u.patrolCoord = baseRoad + 4.5;
          }
          const tYaw = u.patrolDir === 1 ? Math.PI / 2 : -Math.PI / 2;
          let dY = tYaw - u.yaw;
          while (dY > Math.PI) dY -= Math.PI * 2;
          while (dY < -Math.PI) dY += Math.PI * 2;
          u.yaw += dY * Math.min(1, safeDt * 6);
        }
        u.vx = Math.sin(u.yaw) * u.speed;
        u.vz = Math.cos(u.yaw) * u.speed;
      } else {
        // Responding (emergencyActive=true) or Departing (non-emergency return to patrol)
        const goalX = u.mode === 'responding' ? u.targetX : u.departX;
        const goalZ = u.mode === 'responding' ? u.targetZ : u.departZ;
        const dist = Math.hypot(goalX - u.x, goalZ - u.z);

        if (u.mode === 'responding' && dist < 3.2) {
          u.mode = 'blocking';
          u.speed = 0;
          u.vx = 0;
          u.vz = 0;
          continue;
        }

        if (u.mode === 'departing') {
          u.departTimer += safeDt;
          if (dist < 10.5 || u.departTimer >= 9.0) {
            this.reenterPatrolRoute(u);
            continue;
          }
        }

        const wp =
          dist > 14
            ? computeRoadAwareTarget(u.x, u.z, goalX, goalZ, 4.5)
            : { wx: goalX, wz: goalZ, onRoad: true, isBeltway: false };

        const desiredYaw =
          Math.atan2(wp.wx - u.x, wp.wz - u.z) + Math.max(-0.48, Math.min(0.38, avoid.avoidBias));
        let dYaw = desiredYaw - u.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        u.yaw += Math.max(-3.4 * safeDt, Math.min(3.4 * safeDt, dYaw));

        const baseSpd =
          u.mode === 'departing'
            ? 14.0
            : dist > 26
            ? 20.5
            : Math.max(5.5, (dist / 26) * 18.0);
        const desiredSpeed = Math.min(avoid.speedCap, baseSpd * uMods.engineFactor);
        const emergBrakeRate = desiredSpeed < u.speed * 0.72 ? 8.8 : 4.5;
        u.speed += (desiredSpeed - u.speed) * Math.min(1, safeDt * emergBrakeRate);

        u.vx = Math.sin(u.yaw) * u.speed;
        u.vz = Math.cos(u.yaw) * u.speed;
        u.x += u.vx * safeDt;
        u.z += u.vz * safeDt;
      }

      if (colliders.length > 0 && (u.mode !== 'patrol' || u.stunTimer > 0)) {
        const pos = { x: u.x, y: u.y, z: u.z };
        const vel = { x: u.vx, z: u.vz };
        const nodes = buildLocalHitboxNodes(u.spec);
        const hit = resolveMultiNodeOBBCollisions(pos, u.yaw, vel, u.spec, nodes, colliders, WORLD_BOUNDS);
        u.x = pos.x;
        u.z = pos.z;
        u.vx = vel.x;
        u.vz = vel.z;
        if (hit.collided) {
          u.speed *= 0.62;
          if (hit.impactSpeed > 4.0) {
            const evt = u.softBody.applyImpact(
              { x: 0, y: 0.7, z: u.halfL },
              { x: 0, y: 0, z: -1 },
              hit.impactSpeed * 0.5,
              { x: u.vx, y: 0, z: u.vz },
              5000
            );
            if (evt) {
              u.deformEvents.push(evt);
              if (u.deformEvents.length > 8) u.deformEvents.shift();
            }
          }
          u.yaw += (u.id % 2 === 0 ? 1 : -1) * 0.45 * safeDt * 10;
        }
      }

      if (vehicleObstacles.length > 0) {
        const uProxy = {
          x: u.x,
          y: u.y,
          z: u.z,
          vx: u.vx,
          vz: u.vz,
          yaw: u.yaw,
          halfW: u.halfW,
          halfL: u.halfL,
          mass: u.mass,
        };
        for (let o = 0; o < vehicleObstacles.length; o++) {
          const obs = vehicleObstacles[o];
          if (obs.id === 9500 + u.id) continue;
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
          const sep = resolveVehicleCapsulePair(uProxy, oProxy, true);
          if (sep.collided) {
            u.x = uProxy.x;
            u.z = uProxy.z;
            if (sep.relVn > 2.4) {
              u.speed *= 0.52;
              const evt = u.softBody.applyImpact(
                { x: 0, y: 0.6, z: u.halfL * 0.8 },
                { x: -sep.nx, y: 0, z: -sep.nz },
                sep.relVn * 0.65,
                { x: u.vx, y: 0, z: u.vz },
                obs.mass
              );
              if (evt) {
                u.deformEvents.push(evt);
                if (u.deformEvents.length > 8) u.deformEvents.shift();
              }
              const vehLoss = computeCrashHealthLoss(
                sep.relVn,
                u.spec.toughness || 1.0,
                obs.mass / Math.max(400, u.mass)
              );
              if (vehLoss > 0) {
                u.driverHp = Math.max(0, u.driverHp - vehLoss);
                if (u.driverHp <= 0) {
                  u.driverAlive = false;
                  u.mode = 'disabled';
                  u.emergencyActive = false;
                }
              }
            } else {
              u.speed = Math.min(u.speed, Math.max(0, obs.speed * 0.85));
            }
          }
        }
      }

      const debris = u.softBody.consumePendingDebris();
      for (let d = 0; d < debris.length; d++) {
        this.pendingDebris.push({ unit: u, evt: debris[d] });
      }

      this.sampleUnitSlope(u);
    }

    // Separate pairs of emergency units
    for (let i = 0; i < this.units.length; i++) {
      const a = this.units[i];
      for (let j = i + 1; j < this.units.length; j++) {
        const b = this.units[j];
        const aP = {
          x: a.x,
          y: a.y,
          z: a.z,
          vx: a.vx,
          vz: a.vz,
          yaw: a.yaw,
          halfW: a.halfW,
          halfL: a.halfL,
          mass: a.mass,
        };
        const bP = {
          x: b.x,
          y: b.y,
          z: b.z,
          vx: b.vx,
          vz: b.vz,
          yaw: b.yaw,
          halfW: b.halfW,
          halfL: b.halfL,
          mass: b.mass,
        };
        const sep = resolveVehicleCapsulePair(aP, bP, a.mode === 'blocking' || b.mode === 'blocking');
        if (sep.collided) {
          if (a.mode !== 'blocking') {
            a.x = aP.x;
            a.z = aP.z;
          }
          if (b.mode !== 'blocking') {
            b.x = bP.x;
            b.z = bP.z;
          }
        }
      }
    }

    // 4. Rebuild active blockade zones
    this.blockadesCache.length = 0;
    for (let s = 0; s < this.scenes.length; s++) {
      const sc = this.scenes[s];
      if (!sc.active) continue;
      this.blockadesCache.push({
        sceneId: sc.sceneId,
        agentId: sc.agentId,
        x: sc.x,
        z: sc.z,
        axis: sc.axis,
        roadCoord: sc.roadCoord,
        radius: 26,
      });
    }
  }

  reset(): void {
    for (let s = 0; s < this.scenes.length; s++) {
      this.scenes[s].active = false;
      this.scenes[s].agentId = -1;
    }
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      u.sceneId = -1;
      u.x = u.homeX;
      u.z = u.homeZ;
      u.y = WorldElevation.getGroundHeight(u.homeX, u.homeZ, 0.25).y;
      u.yaw = u.homeYaw;
      u.vx = 0;
      u.vz = 0;
      u.speed = Math.abs(u.patrolCoord) > 420 ? 20.5 : 11.2;
      u.pitch = 0;
      u.roll = 0;
      u.rollVel = 0;
      u.rolledOver = false;
      u.stunTimer = 0;
      u.driverHp = 100;
      u.driverAlive = true;
      u.wreckTimer = 0;
      u.mode = 'patrol';
      u.emergencyActive = false;
      u.departTimer = 0;
      u.softBody.repair();
      u.deformEvents = [];
    }
    this.blockadesCache.length = 0;
    this.obstaclesCache.length = 0;
    this.pendingDebris.length = 0;
  }
}
