import {
  CAR_CATALOG,
  CITY2_ROAD_X,
  HIGHWAY_COORD,
  NORTH_HWY_Z_END,
  NORTH_HWY_Z_START,
  ROAD_COORDS,
  WORLD_BOUNDS,
} from './catalog';
import {
  CombatTargetBox,
  computeRealisticAimSpread,
  hasLineOfSightOcclusion,
} from './combatSystem';
import {
  SignalLightState,
  computeRoadAwareTarget,
  computeTrafficAvoidance,
  extractSignalPhases,
  isStoppedAtRedLight,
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
  resolveCircleOBBCollisions,
  resolveMultiNodeOBBCollisions,
  resolveVehicleCapsulePair,
  sampleHighwayLoopDist,
} from './worldElevation';

export const PRECINCT_CENTER = { x: -180, z: 60 };
export const PRECINCT_RESPAWN = { x: -180, z: 8, yaw: 0 };
export const EVADE_ESCAPE_DISTANCE = 400;

export type PoliceOffenseKind =
  | 'speeding'
  | 'pedestrian'
  | 'collision'
  | 'rammed_police'
  | 'hijack'
  | 'base_breach';

export interface WantedAggressionTier {
  level: 1 | 2 | 3 | 4 | 5 | 6;
  label: string;
  maxPursuers: number;
  chaseSpeed: number;
  leadTime: number;
  pitBias: number;
}

export const WANTED_AGGRESSION: Record<1 | 2 | 3 | 4 | 5 | 6, WantedAggressionTier> = {
  1: { level: 1, label: 'Monitor', maxPursuers: 2, chaseSpeed: 15.0, leadTime: 0.25, pitBias: 0.0 },
  2: { level: 2, label: 'Pursuit', maxPursuers: 3, chaseSpeed: 17.5, leadTime: 0.36, pitBias: 0.08 },
  3: { level: 3, label: 'Tactical', maxPursuers: 5, chaseSpeed: 20.0, leadTime: 0.48, pitBias: 0.18 },
  4: { level: 4, label: 'Aggressive', maxPursuers: 7, chaseSpeed: 22.5, leadTime: 0.62, pitBias: 0.32 },
  5: { level: 5, label: 'Maximum Force', maxPursuers: 9, chaseSpeed: 25.0, leadTime: 0.75, pitBias: 0.48 },
  6: { level: 6, label: 'Military Lockdown', maxPursuers: 12, chaseSpeed: 27.5, leadTime: 0.85, pitBias: 0.60 },
};

export function wantedLevelFromOffenseCount(count: number): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  if (count >= 90) return 6;
  if (count >= 55) return 5;
  if (count >= 32) return 4;
  if (count >= 17) return 3;
  if (count >= 8) return 2;
  if (count >= 3) return 1;
  return 0;
}

export type PoliceStatus = 'clear' | 'chasing' | 'evaded' | 'busted';

export interface TankPursuerState {
  id: number;
  active: boolean;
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
  mode: 'pursue' | 'disabled';
  crewHp: number;
  crewAlive: boolean;
  wreckTimer: number;
  recoilBloom: number;
  turretYaw: number;
  barrelPitch: number;
  fireCooldown: number;
  shellCooldown: number;
  stunTimer: number;
  softBody: SoftBodyPhysics;
  deformEvents: SoftBodyDeformEvent[];
}

export interface PoliceCruiserState {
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
  mode: 'patrol' | 'pursue' | 'stopped_arrest' | 'disabled';
  driverHp: number;
  driverAlive: boolean;
  wreckTimer: number;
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
  officerActive: boolean;
  flashPhase: number;
  fireCooldown: number;
  softBody: SoftBodyPhysics;
  deformEvents: SoftBodyDeformEvent[];
}

export interface PoliceOfficerState {
  cruiserId: number;
  hostCruiserId: number;
  active: boolean;
  alive: boolean;
  hp: number;
  stunTimer: number;
  recoilBloom: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  walkCycle: number;
  swingTimer: number;
  swingPhase: number;
  hitPulse: number;
  fireCooldown: number;
}

export interface PoliceHudState {
  status: PoliceStatus;
  wantedLevel: number;
  offenseCount: number;
  aggressionLabel: string;
  activePursuers: number;
  nearestDist: number;
  evadeProgress: number;
  arrestProgress: number;
  bustedReason: string | null;
  offenseLabel: string | null;
}

export interface PolicePlayerContext {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  speedMph: number;
  mode: 'driving' | 'walking';
  totaled: boolean;
  rolledOver: boolean;
  halfW?: number;
  halfL?: number;
  height?: number;
}

export interface PoliceStepOutput {
  batonHitCount: number;
  batonKnockDir: { x: number; z: number };
  debrisEvents: Array<{ cruiser: PoliceCruiserState; evt: DetachedDebrisEvent }>;
  sirenDist: number;
  bulletSpawns: Array<{ x: number; y: number; z: number; dx: number; dy: number; dz: number; shooterKey?: string }>;
  tankShellSpawns: Array<{ x: number; y: number; z: number; dx: number; dy: number; dz: number; shooterKey?: string }>;
}

const CRUISER_SPAWNS: Array<{
  x: number;
  z: number;
  axis: 'NS' | 'EW';
  coord: number;
  dir: 1 | -1;
  minU: number;
  maxU: number;
}> = [
  // 2 stationed/patrolling around Metro Police Precinct (-180, 60) on strict right-hand lanes
  { x: -244.5, z: 42, axis: 'NS', coord: -244.5, dir: 1, minU: -330, maxU: 330 },
  { x: -115.5, z: 92, axis: 'NS', coord: -115.5, dir: -1, minU: -330, maxU: 330 },
  // Downtown / Civic Plaza patrol
  { x: 4.5, z: -64, axis: 'NS', coord: 4.5, dir: -1, minU: -330, maxU: 330 },
  // Eastside & North Skyway Ave
  { x: 115.5, z: 225, axis: 'NS', coord: 115.5, dir: 1, minU: -330, maxU: 330 },
  { x: 228, z: -124.5, axis: 'EW', coord: -124.5, dir: -1, minU: -330, maxU: 330 },
  // Beltway North & South cruisers (right-hand carriageways)
  { x: 180, z: -HIGHWAY_COORD + 6.5, axis: 'EW', coord: -HIGHWAY_COORD + 6.5, dir: 1, minU: -460, maxU: 460 },
  { x: -180, z: HIGHWAY_COORD - 6.5, axis: 'EW', coord: HIGHWAY_COORD - 6.5, dir: -1, minU: -460, maxU: 460 },
  // Westside South Harbor patrol
  { x: -244.5, z: 180, axis: 'NS', coord: -244.5, dir: 1, minU: -330, maxU: 330 },
  // Additional Outer Grid, North Highway & Northbay City (City 2) reinforcement patrol units
  { x: -60, z: 244.5, axis: 'EW', coord: 244.5, dir: 1, minU: -330, maxU: 330 },
  { x: 60, z: 355.5, axis: 'EW', coord: 355.5, dir: -1, minU: -330, maxU: 330 },
  { x: 8.5, z: -1150, axis: 'NS', coord: 8.5, dir: -1, minU: -1620, maxU: -640 },
  { x: -115.5, z: -1920, axis: 'NS', coord: -115.5, dir: 1, minU: -2140, maxU: -1700 },
];

export function computeCivilianPoliceYield(
  ax: number,
  az: number,
  aYaw: number,
  cruisers: ReadonlyArray<{ x: number; z: number; pursuing: boolean }>
): { speedFactor: number; pullRightOffset: number } {
  let minD = 999;
  for (let i = 0; i < cruisers.length; i++) {
    const c = cruisers[i];
    if (!c.pursuing) continue;
    const d = Math.hypot(c.x - ax, c.z - az);
    if (d < minD) minD = d;
  }

  if (minD >= 38) {
    return { speedFactor: 1.0, pullRightOffset: 0 };
  }

  const closeness = Math.max(0, Math.min(1, (38 - minD) / 28));
  // Subtle direction-aware pull toward road shoulder (+2.6m to vehicle's right)
  const _headingBias = Math.abs(Math.sin(aYaw)) + Math.abs(Math.cos(aYaw));
  const pull = 2.6 * closeness * Math.min(1, _headingBias);
  const speedFactor = 0.72 - 0.34 * closeness;
  return { speedFactor, pullRightOffset: pull };
}

export class PoliceSystem {
  public readonly cruiserSpec = CAR_CATALOG.bmw_5;
  public readonly tankSpec = CAR_CATALOG.apex_tank;
  private cruisers: PoliceCruiserState[] = [];
  private tankPursuers: TankPursuerState[] = [];
  private officers: PoliceOfficerState[] = [];
  private obstaclesCache: DynamicVehicleObstacle[] = [];

  public status: PoliceStatus = 'clear';
  public wantedLevel = 0;
  public offenseCount = 0;
  public offenseLabel: string | null = null;
  public bustedReason: string | null = null;
  public arrestProgress = 0;
  public evadeTimer = 0;
  public chaseDuration = 0;
  private speedingCooldown = 0;
  private baseBreachCooldown = 0;
  private evadeBannerTimer = 0;
  private immobilizedTotaledTimer = 0;
  private nearestDist = 999;

  constructor() {
    for (let i = 0; i < CRUISER_SPAWNS.length; i++) {
      const sp = CRUISER_SPAWNS[i];
      const yaw =
        sp.axis === 'NS'
          ? sp.dir === 1
            ? 0
            : Math.PI
          : sp.dir === 1
          ? Math.PI / 2
          : -Math.PI / 2;
      const y = WorldElevation.getGroundHeight(sp.x, sp.z, 0.25).y;
      this.cruisers.push({
        id: i,
        x: sp.x,
        y,
        z: sp.z,
        vx: 0,
        vz: 0,
        yaw,
        pitch: 0,
        roll: 0,
        rollVel: 0,
        rolledOver: false,
        speed: 12.0,
        mode: 'patrol',
        driverHp: 100,
        driverAlive: true,
        wreckTimer: 0,
        patrolAxis: sp.axis,
        patrolCoord: sp.coord,
        patrolDir: sp.dir,
        patrolMin: sp.minU,
        patrolMax: sp.maxU,
        patrolHwDist: Math.abs(sp.coord) > 420 ? findClosestHighwayDist(sp.x, sp.z) : 0,
        patrolHwCwDir: 1,
        patrolHwLane: 6.5,
        homeX: sp.x,
        homeZ: sp.z,
        homeYaw: yaw,
        stunTimer: 0,
        officerActive: false,
        flashPhase: i * 0.7,
        fireCooldown: 0.6 + (i % 3) * 0.25,
        softBody: new SoftBodyPhysics(this.cruiserSpec),
        deformEvents: [],
      });
    }

    for (let i = 0; i < 8; i++) {
      this.officers.push({
        cruiserId: -1,
        hostCruiserId: -1,
        active: false,
        alive: true,
        hp: 100,
        stunTimer: 0,
        recoilBloom: 0,
        x: PRECINCT_CENTER.x,
        y: 0,
        z: PRECINCT_CENTER.z,
        yaw: 0,
        speed: 0,
        walkCycle: 0,
        swingTimer: 0,
        swingPhase: 0,
        hitPulse: 0,
        fireCooldown: 0.4 + (i % 3) * 0.2,
      });
    }

    for (let t = 0; t < 2; t++) {
      this.tankPursuers.push({
        id: t,
        active: false,
        x: -492,
        y: 0,
        z: 214 + t * 34,
        vx: 0,
        vz: 0,
        yaw: Math.PI * 0.5,
        pitch: 0,
        roll: 0,
        rollVel: 0,
        rolledOver: false,
        speed: 0,
        mode: 'pursue',
        crewHp: 140,
        crewAlive: true,
        wreckTimer: 0,
        recoilBloom: 0,
        turretYaw: 0,
        barrelPitch: 0,
        fireCooldown: 1.5 + t * 0.8,
        shellCooldown: 2.2 + t * 1.1,
        stunTimer: 0,
        softBody: new SoftBodyPhysics(this.tankSpec),
        deformEvents: [],
      });
    }
  }

  getCruisers(): ReadonlyArray<PoliceCruiserState> {
    return this.cruisers;
  }

  getTankPursuers(): ReadonlyArray<TankPursuerState> {
    return this.tankPursuers;
  }

  getOfficers(): ReadonlyArray<PoliceOfficerState> {
    return this.officers;
  }

  getPursuingCruiserCoords(): Array<{ x: number; z: number; pursuing: boolean }> {
    const out: Array<{ x: number; z: number; pursuing: boolean }> = [];
    for (let i = 0; i < this.cruisers.length; i++) {
      const c = this.cruisers[i];
      out.push({
        x: c.x,
        z: c.z,
        pursuing: c.mode === 'pursue' || c.mode === 'stopped_arrest',
      });
    }
    return out;
  }

  reportBaseBreach(px: number, pz: number): boolean {
    if (this.baseBreachCooldown > 0) return false;
    this.baseBreachCooldown = 4.5;
    return this.reportOffense('base_breach', px, pz);
  }

  reportOffense(
    kind: PoliceOffenseKind,
    px: number,
    pz: number
  ): boolean {
    if (this.status === 'busted') return false;
    if (kind === 'speeding' && this.speedingCooldown > 0) return false;

    const sightRadius =
      kind === 'rammed_police' || kind === 'base_breach' ? 9999 : kind === 'hijack' ? 140 : 88;
    let spotted = false;
    for (let i = 0; i < this.cruisers.length; i++) {
      const c = this.cruisers[i];
      if (c.mode === 'disabled') continue;
      if (Math.hypot(c.x - px, c.z - pz) <= sightRadius) {
        spotted = true;
        break;
      }
    }

    // Station proximity near Precinct HQ also spots reckless driving within 68m
    if (!spotted && Math.hypot(PRECINCT_CENTER.x - px, PRECINCT_CENTER.z - pz) <= 68 && kind !== 'collision') {
      spotted = true;
    }

    if (!spotted && this.status !== 'chasing') return false;

    const labels: Record<PoliceOffenseKind, string> = {
      speeding: 'Reckless Speeding',
      pedestrian: 'Pedestrian Strike',
      collision: 'Reckless Collision',
      rammed_police: 'Assaulting Police Cruiser',
      hijack: 'Grand Theft Auto',
      base_breach: 'Military Base Trespassing',
    };
    this.offenseLabel = labels[kind];

    if (kind === 'speeding') {
      this.speedingCooldown = 3.2;
    }

    const offenseWeight =
      kind === 'base_breach' ? 8 : kind === 'rammed_police' || kind === 'pedestrian' || kind === 'hijack' ? 2 : 1;
    this.offenseCount += offenseWeight;
    const rawLevel = wantedLevelFromOffenseCount(this.offenseCount);
    if (rawLevel === 0) {
      return false;
    }

    if (this.status !== 'chasing') {
      this.status = 'chasing';
      this.wantedLevel = rawLevel;
      this.evadeTimer = 0;
      this.evadeBannerTimer = 0;
      this.chaseDuration = 0;
    } else {
      this.wantedLevel = Math.max(this.wantedLevel, rawLevel);
    }

    const tier = WANTED_AGGRESSION[(Math.max(1, Math.min(6, this.wantedLevel)) as 1 | 2 | 3 | 4 | 5 | 6)];
    const targetPursuers = Math.min(this.cruisers.length, tier.maxPursuers);
    const ranked = this.cruisers
      .map((c) => ({ c, d: Math.hypot(c.x - px, c.z - pz) }))
      .sort((a, b) => a.d - b.d);

    let promoted = 0;
    for (let k = 0; k < ranked.length; k++) {
      const item = ranked[k];
      if (item.c.mode === 'disabled') continue;
      if (item.c.mode === 'pursue' || item.c.mode === 'stopped_arrest') {
        promoted++;
        continue;
      }
      if (promoted < targetPursuers && (k < 2 || item.d < 220 + this.wantedLevel * 60)) {
        item.c.mode = 'pursue';
        promoted++;
      }
    }
    return true;
  }

  applyCruiserImpact(
    obstacleId: number,
    pushX: number,
    pushZ: number,
    impactSpeed: number,
    worldPoint: { x: number; y: number; z: number },
    worldNormal: { x: number; y: number; z: number },
    playerVel: { x: number; z: number },
    playerMass: number,
    playerPowerToWeight?: number
  ): DetachedDebrisEvent[] {
    const idx = obstacleId - 9000;
    const c = this.cruisers[idx];
    if (!c) return [];

    c.x += pushX;
    c.z += pushZ;

    const pPtw = playerPowerToWeight ?? 380 / Math.max(500, playerMass);
    const cPtw = this.cruiserSpec.defaults.horsepower / Math.max(500, this.cruiserSpec.mass);
    const ptwEffort = playerMass * Math.pow(Math.max(0.25, pPtw) / Math.max(0.12, cPtw), 0.55);
    const massShare = Math.min(0.92, Math.max(0.08, ptwEffort / Math.max(900, ptwEffort + this.cruiserSpec.mass)));
    const pushLen = Math.hypot(pushX, pushZ) || 1;
    const impulseSpeed = Math.max(
      impactSpeed * massShare * 1.15,
      Math.hypot(playerVel.x, playerVel.z) * massShare * 0.72
    );
    c.vx = c.vx * 0.45 + (pushX / pushLen) * impulseSpeed + playerVel.x * massShare * 0.35;
    c.vz = c.vz * 0.45 + (pushZ / pushLen) * impulseSpeed + playerVel.z * massShare * 0.35;
    c.speed *= 0.4;
    c.stunTimer = Math.max(c.stunTimer, 1.1);

    const sinY = Math.sin(c.yaw);
    const cosY = Math.cos(c.yaw);
    const dx = worldPoint.x - c.x;
    const dz = worldPoint.z - c.z;
    const localPt = { x: dx * cosY - dz * sinY, y: worldPoint.y - c.y, z: dx * sinY + dz * cosY };
    const localNorm = {
      x: worldNormal.x * cosY - worldNormal.z * sinY,
      y: worldNormal.y,
      z: worldNormal.x * sinY + worldNormal.z * cosY,
    };
    const localVel = {
      x: (playerVel.x - c.vx) * cosY - (playerVel.z - c.vz) * sinY,
      y: 0,
      z: (playerVel.x - c.vx) * sinY + (playerVel.z - c.vz) * cosY,
    };

    const evt = c.softBody.applyImpact(localPt, localNorm, impactSpeed, localVel, playerMass);
    if (evt) {
      c.deformEvents.push(evt);
      if (c.deformEvents.length > 8) c.deformEvents.shift();
    }

    const rightX = cosY;
    const rightZ = -sinY;
    const sideComp = worldNormal.x * rightX + worldNormal.z * rightZ;
    if (impactSpeed >= 7.5 && Math.abs(sideComp) > 0.45) {
      c.rollVel += -sideComp * impactSpeed * 0.24;
    }

    const hpLoss = computeCrashHealthLoss(
      impactSpeed,
      this.cruiserSpec.toughness || 1.0,
      playerMass / Math.max(400, this.cruiserSpec.mass)
    );
    if (hpLoss > 0) {
      c.driverHp = Math.max(0, c.driverHp - hpLoss);
      if (c.driverHp <= 0) {
        c.driverAlive = false;
      }
    }

    if (c.softBody.totaled || c.rolledOver || !c.driverAlive) {
      c.mode = 'disabled';
      c.officerActive = false;
    }

    if (impactSpeed > 2.2) {
      this.reportOffense('rammed_police', c.x, c.z);
    }

    return c.softBody.consumePendingDebris();
  }

  triggerExternalBusted(reason: string): void {
    this.status = 'busted';
    this.arrestProgress = 1;
    this.bustedReason = reason;
  }

  applyOfficerDamage(
    officerIdx: number,
    damage: number,
    knockVx = 0,
    knockVz = 0
  ): boolean {
    const off = this.officers[officerIdx];
    if (!off || !off.alive) return false;
    off.hp = Math.max(0, off.hp - damage);
    off.stunTimer = Math.max(off.stunTimer, 0.35);
    off.x += knockVx * 0.045;
    off.z += knockVz * 0.045;
    if (off.hp <= 0) {
      off.hp = 0;
      off.alive = false;
      off.active = false;
      const cid = off.hostCruiserId >= 0 ? off.hostCruiserId : off.cruiserId;
      off.hostCruiserId = cid;
      off.cruiserId = -1;
      if (cid >= 0 && this.cruisers[cid]) {
        const hc = this.cruisers[cid];
        hc.driverHp = 0;
        hc.driverAlive = false;
        hc.officerActive = false;
        hc.mode = 'disabled';
      }
      return true;
    }
    return false;
  }

  checkOfficerRunOvers(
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

    for (let o = 0; o < this.officers.length; o++) {
      const off = this.officers[o];
      if (!off.active || !off.alive || off.stunTimer > 0) continue;
      if (Math.abs(off.y - carY) > 1.8) continue;
      const dx = off.x - carX;
      const dz = off.z - carZ;
      if (Math.abs(dx) > broadR || Math.abs(dz) > broadR) continue;
      const lx = dx * cosY - dz * sinY;
      const lz = dx * sinY + dz * cosY;
      if (Math.abs(lx) <= carHalfW + 0.35 && Math.abs(lz) <= carHalfL + 0.35) {
        const dLen = Math.hypot(dx, dz) || 1;
        const dmg = Math.max(18, Math.min(130, carSpeed * 2.4 * massScale));
        off.x += (dx / dLen) * 1.4 + carVx * 0.08;
        off.z += (dz / dLen) * 1.4 + carVz * 0.08;
        off.stunTimer = 0.78;
        const killed = this.applyOfficerDamage(o, dmg, carVx, carVz);
        return { hit: true, killed, worldPoint: { x: off.x, y: off.y + 0.85, z: off.z } };
      }
    }
    return { hit: false, killed: false, worldPoint: { x: carX, y: carY, z: carZ } };
  }

  applyBulletDamageToCruiser(
    cruiserIdx: number,
    worldPt: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
    damage = 4.5
  ): DetachedDebrisEvent[] {
    const c = this.cruisers[cruiserIdx];
    if (!c) return [];
    const sinY = Math.sin(c.yaw);
    const cosY = Math.cos(c.yaw);
    const dx = worldPt.x - c.x;
    const dz = worldPt.z - c.z;
    const localPt = { x: dx * cosY - dz * sinY, y: Math.max(0.25, worldPt.y - c.y), z: dx * sinY + dz * cosY };
    const localNorm = {
      x: -(dir.x * cosY - dir.z * sinY),
      y: -dir.y,
      z: -(dir.x * sinY + dir.z * cosY),
    };
    const evt = c.softBody.applyImpact(localPt, localNorm, 6.4, { x: dir.x * 8, y: 0, z: dir.z * 8 }, 220);
    if (evt) {
      c.deformEvents.push(evt);
      if (c.deformEvents.length > 8) c.deformEvents.shift();
    }
    c.driverHp = Math.max(0, c.driverHp - damage * 0.85);
    if (c.driverHp <= 0) {
      c.driverAlive = false;
    }
    if (c.softBody.totaled || !c.driverAlive) {
      c.mode = 'disabled';
      c.officerActive = false;
    }
    return c.softBody.consumePendingDebris();
  }

  applyExplosionToCruisers(
    center: { x: number; y: number; z: number },
    radius: number
  ): { hitCount: number; debris: Array<{ cruiser: PoliceCruiserState; evt: DetachedDebrisEvent }> } {
    const debrisOut: Array<{ cruiser: PoliceCruiserState; evt: DetachedDebrisEvent }> = [];
    let hitCount = 0;
    for (let o = 0; o < this.officers.length; o++) {
      const off = this.officers[o];
      if (!off.active || !off.alive) continue;
      const od = Math.hypot(off.x - center.x, off.z - center.z);
      if (od <= radius + 1.5) {
        const oFalloff = Math.max(0.3, 1 - od / (radius + 1.5));
        this.applyOfficerDamage(o, 125 * oFalloff, (off.x - center.x) * 2, (off.z - center.z) * 2);
      }
    }
    for (let i = 0; i < this.cruisers.length; i++) {
      const c = this.cruisers[i];
      const dx = c.x - center.x;
      const dz = c.z - center.z;
      const d = Math.hypot(dx, dz);
      if (d > radius) continue;
      hitCount++;
      const falloff = Math.max(0.25, 1 - d / radius);
      const len = Math.max(0.1, d);
      const nx = dx / len;
      const nz = dz / len;
      c.vx += nx * 18 * falloff;
      c.vz += nz * 18 * falloff;
      c.speed *= 0.25;
      c.stunTimer = Math.max(c.stunTimer, 3.5);
      c.rollVel += (i % 2 === 0 ? 1 : -1) * 4.5 * falloff;
      const sinY = Math.sin(c.yaw);
      const cosY = Math.cos(c.yaw);
      const localNorm = { x: -(nx * cosY - nz * sinY), y: -0.25, z: -(nx * sinY + nz * cosY) };
      const evt = c.softBody.applyImpact(
        { x: 0, y: 0.7, z: 0 },
        localNorm,
        24 * falloff,
        { x: localNorm.x * 16, y: 0, z: localNorm.z * 16 },
        12000
      );
      if (evt) {
        c.deformEvents.push(evt);
        if (c.deformEvents.length > 8) c.deformEvents.shift();
      }
      if (falloff > 0.35) {
        const topEvt = c.softBody.applyImpact(
          { x: 0, y: 1.4, z: 0 },
          { x: 0, y: -1, z: 0 },
          26 * falloff,
          { x: 0, y: -14, z: 0 },
          12000
        );
        if (topEvt) {
          c.deformEvents.push(topEvt);
          if (c.deformEvents.length > 8) c.deformEvents.shift();
        }
        c.softBody.totaled = true;
      }
      c.driverHp = Math.max(0, c.driverHp - 120 * falloff);
      if (c.driverHp <= 0) c.driverAlive = false;
      c.mode = 'disabled';
      c.officerActive = false;
      const debris = c.softBody.consumePendingDebris();
      for (let k = 0; k < debris.length; k++) {
        debrisOut.push({ cruiser: c, evt: debris[k] });
      }
    }
    return { hitCount, debris: debrisOut };
  }

  applyTankPursuerImpact(
    obstacleId: number,
    pushX: number,
    pushZ: number,
    impactSpeed: number,
    worldPoint: { x: number; y: number; z: number },
    worldNormal: { x: number; y: number; z: number },
    playerVel: { x: number; z: number },
    playerMass: number,
    playerPowerToWeight?: number
  ): DetachedDebrisEvent[] {
    const idx = obstacleId - 9800;
    const t = this.tankPursuers[idx];
    if (!t || !t.active) return [];

    t.x += pushX;
    t.z += pushZ;

    const pPtw = playerPowerToWeight ?? 380 / Math.max(500, playerMass);
    const tPtw = this.tankSpec.defaults.horsepower / Math.max(500, this.tankSpec.mass);
    const ptwEffort = playerMass * Math.pow(Math.max(0.25, pPtw) / Math.max(0.12, tPtw), 0.55);
    const massShare = Math.min(0.85, Math.max(0.05, ptwEffort / Math.max(2000, ptwEffort + this.tankSpec.mass)));
    const pushLen = Math.hypot(pushX, pushZ) || 1;
    const impulseSpeed = Math.max(
      impactSpeed * massShare * 0.85,
      Math.hypot(playerVel.x, playerVel.z) * massShare * 0.55
    );
    t.vx = t.vx * 0.5 + (pushX / pushLen) * impulseSpeed + playerVel.x * massShare * 0.25;
    t.vz = t.vz * 0.5 + (pushZ / pushLen) * impulseSpeed + playerVel.z * massShare * 0.25;
    t.speed *= 0.65;
    t.stunTimer = Math.max(t.stunTimer, 0.45);

    const sinY = Math.sin(t.yaw);
    const cosY = Math.cos(t.yaw);
    const dx = worldPoint.x - t.x;
    const dz = worldPoint.z - t.z;
    const localPt = { x: dx * cosY - dz * sinY, y: worldPoint.y - t.y, z: dx * sinY + dz * cosY };
    const localNorm = {
      x: worldNormal.x * cosY - worldNormal.z * sinY,
      y: worldNormal.y,
      z: worldNormal.x * sinY + worldNormal.z * cosY,
    };
    const localVel = {
      x: (playerVel.x - t.vx) * cosY - (playerVel.z - t.vz) * sinY,
      y: 0,
      z: (playerVel.x - t.vx) * sinY + (playerVel.z - t.vz) * cosY,
    };
    const evt = t.softBody.applyImpact(localPt, localNorm, impactSpeed, localVel, playerMass);
    if (evt) {
      t.deformEvents.push(evt);
      if (t.deformEvents.length > 8) t.deformEvents.shift();
    }
    const crewLoss = computeCrashHealthLoss(
      impactSpeed,
      this.tankSpec.toughness || 4.0,
      playerMass / Math.max(500, this.tankSpec.mass)
    );
    if (crewLoss > 0) {
      t.crewHp = Math.max(0, t.crewHp - crewLoss);
      if (t.crewHp <= 0) t.crewAlive = false;
    }
    if (t.softBody.totaled || t.rolledOver || !t.crewAlive) {
      t.mode = 'disabled';
    }
    if (impactSpeed > 2.2) {
      this.reportOffense('rammed_police', t.x, t.z);
    }
    return t.softBody.consumePendingDebris();
  }

  applyBulletDamageToTankPursuer(
    tankIdx: number,
    worldPt: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
    damage = 4.5
  ): DetachedDebrisEvent[] {
    const t = this.tankPursuers[tankIdx];
    if (!t || !t.active) return [];
    const sinY = Math.sin(t.yaw);
    const cosY = Math.cos(t.yaw);
    const dx = worldPt.x - t.x;
    const dz = worldPt.z - t.z;
    const localPt = { x: dx * cosY - dz * sinY, y: Math.max(0.35, worldPt.y - t.y), z: dx * sinY + dz * cosY };
    const localNorm = {
      x: -(dir.x * cosY - dir.z * sinY),
      y: -dir.y,
      z: -(dir.x * sinY + dir.z * cosY),
    };
    const evt = t.softBody.applyImpact(localPt, localNorm, 4.2, { x: dir.x * 6, y: 0, z: dir.z * 6 }, 140);
    if (evt) {
      t.deformEvents.push(evt);
      if (t.deformEvents.length > 8) t.deformEvents.shift();
    }
    t.crewHp = Math.max(0, t.crewHp - damage * 0.25);
    if (t.crewHp <= 0) t.crewAlive = false;
    if (t.softBody.totaled || !t.crewAlive) t.mode = 'disabled';
    return t.softBody.consumePendingDebris();
  }

  applyExplosionToTankPursuers(
    center: { x: number; y: number; z: number },
    radius: number
  ): { hitCount: number } {
    let hitCount = 0;
    for (let i = 0; i < this.tankPursuers.length; i++) {
      const t = this.tankPursuers[i];
      if (!t.active) continue;
      const dx = t.x - center.x;
      const dz = t.z - center.z;
      const d = Math.hypot(dx, dz);
      if (d > radius + 1.5) continue;
      hitCount++;
      const falloff = Math.max(0.25, 1 - d / (radius + 1.5));
      const len = Math.max(0.1, d);
      const nx = dx / len;
      const nz = dz / len;
      t.vx += nx * 10 * falloff;
      t.vz += nz * 10 * falloff;
      t.speed *= 0.45;
      t.stunTimer = Math.max(t.stunTimer, 1.8);
      const sinY = Math.sin(t.yaw);
      const cosY = Math.cos(t.yaw);
      const localNorm = { x: -(nx * cosY - nz * sinY), y: -0.2, z: -(nx * sinY + nz * cosY) };
      const evt = t.softBody.applyImpact(
        { x: 0, y: 0.9, z: 0 },
        localNorm,
        22 * falloff,
        { x: localNorm.x * 14, y: 0, z: localNorm.z * 14 },
        9000
      );
      if (evt) {
        t.deformEvents.push(evt);
        if (t.deformEvents.length > 8) t.deformEvents.shift();
      }
      t.crewHp = Math.max(0, t.crewHp - 115 * falloff);
      if (t.crewHp <= 0) t.crewAlive = false;
      if (t.softBody.totaled || !t.crewAlive) {
        t.mode = 'disabled';
      }
    }
    return { hitCount };
  }

  private sampleCruiserSlope(c: PoliceCruiserState): void {
    const wbHalf = this.cruiserSpec.wheelbase * 0.5;
    const trHalf = this.cruiserSpec.halfW * 0.82;
    const fwdX = Math.sin(c.yaw);
    const fwdZ = Math.cos(c.yaw);
    const rightX = Math.cos(c.yaw);
    const rightZ = -Math.sin(c.yaw);

    const refY = c.y;
    const hFL = WorldElevation.getGroundHeight(c.x + fwdX * wbHalf - rightX * trHalf, c.z + fwdZ * wbHalf - rightZ * trHalf, refY).y;
    const hFR = WorldElevation.getGroundHeight(c.x + fwdX * wbHalf + rightX * trHalf, c.z + fwdZ * wbHalf + rightZ * trHalf, refY).y;
    const hRL = WorldElevation.getGroundHeight(c.x - fwdX * wbHalf - rightX * trHalf, c.z - fwdZ * wbHalf - rightZ * trHalf, refY).y;
    const hRR = WorldElevation.getGroundHeight(c.x - fwdX * wbHalf + rightX * trHalf, c.z - fwdZ * wbHalf + rightZ * trHalf, refY).y;

    const avgY = (hFL + hFR + hRL + hRR) * 0.25;
    const frontAvg = (hFL + hFR) * 0.5;
    const rearAvg = (hRL + hRR) * 0.5;
    if (Math.abs(frontAvg - rearAvg) < 1.8) {
      const targetPitch = Math.atan2(rearAvg - frontAvg, this.cruiserSpec.wheelbase);
      c.pitch += (targetPitch - c.pitch) * 0.35;
    } else {
      c.pitch *= 0.85;
    }
    c.y = Math.abs(avgY - c.y) < 1.6 ? avgY : WorldElevation.getGroundHeight(c.x, c.z, refY).y;
  }

  private sampleTankSlope(t: TankPursuerState): void {
    const wbHalf = this.tankSpec.wheelbase * 0.5;
    const trHalf = this.tankSpec.halfW * 0.82;
    const fwdX = Math.sin(t.yaw);
    const fwdZ = Math.cos(t.yaw);
    const rightX = Math.cos(t.yaw);
    const rightZ = -Math.sin(t.yaw);

    const refY = t.y;
    const hFL = WorldElevation.getGroundHeight(t.x + fwdX * wbHalf - rightX * trHalf, t.z + fwdZ * wbHalf - rightZ * trHalf, refY).y;
    const hFR = WorldElevation.getGroundHeight(t.x + fwdX * wbHalf + rightX * trHalf, t.z + fwdZ * wbHalf + rightZ * trHalf, refY).y;
    const hRL = WorldElevation.getGroundHeight(t.x - fwdX * wbHalf - rightX * trHalf, t.z - fwdZ * wbHalf - rightZ * trHalf, refY).y;
    const hRR = WorldElevation.getGroundHeight(t.x - fwdX * wbHalf + rightX * trHalf, t.z - fwdZ * wbHalf + rightZ * trHalf, refY).y;

    const avgY = (hFL + hFR + hRL + hRR) * 0.25;
    const frontAvg = (hFL + hFR) * 0.5;
    const rearAvg = (hRL + hRR) * 0.5;
    if (Math.abs(frontAvg - rearAvg) < 1.8) {
      const targetPitch = Math.atan2(rearAvg - frontAvg, this.tankSpec.wheelbase);
      t.pitch += (targetPitch - t.pitch) * 0.35;
    } else {
      t.pitch *= 0.85;
    }
    t.y = Math.abs(avgY - t.y) < 1.6 ? avgY : WorldElevation.getGroundHeight(t.x, t.z, refY).y;
  }

  update(
    dt: number,
    player: PolicePlayerContext,
    colliders: ReadonlyArray<WorldCollider> = [],
    vehicleObstacles: ReadonlyArray<DynamicVehicleObstacle> = [],
    trafficLights: ReadonlyArray<{ axis: 'NS' | 'EW'; state: SignalLightState }> = [],
    cpuRenderDistance = 180,
    combatTargets: ReadonlyArray<CombatTargetBox> = [],
    pursuingMilitaryCoords: ReadonlyArray<{ x: number; z: number }> = [],
    airScoutActive = false
  ): PoliceStepOutput {
    const safeDt = Math.min(0.05, dt);
    const unrenderedThreshold = Math.max(225, cpuRenderDistance + 30);
    const sigPhases = extractSignalPhases(trafficLights);
    const out: PoliceStepOutput = {
      batonHitCount: 0,
      batonKnockDir: { x: 0, z: 0 },
      debrisEvents: [],
      sirenDist: 999,
      bulletSpawns: [],
      tankShellSpawns: [],
    };

    if (this.status === 'evaded') {
      this.evadeBannerTimer -= safeDt;
      if (this.evadeBannerTimer <= 0) {
        this.status = 'clear';
        this.offenseLabel = null;
      }
    }

    if (this.status === 'busted') {
      return out;
    }

    // Totaling player vehicle during an active police chase immediately results in BUSTED
    if (this.status === 'chasing' && player.totaled) {
      this.status = 'busted';
      this.arrestProgress = 1;
      this.bustedReason = 'Vehicle totaled during police pursuit';
      return out;
    }

    if (this.speedingCooldown > 0) {
      this.speedingCooldown = Math.max(0, this.speedingCooldown - safeDt);
    }
    if (this.baseBreachCooldown > 0) {
      this.baseBreachCooldown = Math.max(0, this.baseBreachCooldown - safeDt);
    }

    // Raised speed limits (82 mph city / 118 mph Beltway & North Interstate highway)
    const onBeltwayHwy = player.z > -635 && Math.max(Math.abs(player.x), Math.abs(player.z)) > 520;
    const onNorthHwy = Math.abs(player.x) < 22 && player.z <= NORTH_HWY_Z_START && player.z >= NORTH_HWY_Z_END;
    const onHighway = onBeltwayHwy || onNorthHwy;
    const speedLimitMph = onHighway ? 118 : 82;
    if (player.mode === 'driving' && player.speedMph > speedLimitMph && !player.totaled) {
      this.reportOffense('speeding', player.x, player.z);
    }

    // Wanted level is driven strictly by offenseCount (not elapsed time)
    if (this.status === 'chasing') {
      this.chaseDuration += safeDt;
      this.wantedLevel = Math.max(1, wantedLevelFromOffenseCount(this.offenseCount));
    }

    let minPursuerDist = 999;
    let activePursuerCount = 0;
    for (let i = 0; i < this.cruisers.length; i++) {
      const c = this.cruisers[i];
      if (c.mode === 'pursue' || c.mode === 'stopped_arrest') {
        activePursuerCount++;
        const d = Math.hypot(player.x - c.x, player.z - c.z);
        if (d < minPursuerDist) minPursuerDist = d;
      }
    }
    for (let m = 0; m < pursuingMilitaryCoords.length; m++) {
      const mc = pursuingMilitaryCoords[m];
      const d = Math.hypot(player.x - mc.x, player.z - mc.z);
      if (d < minPursuerDist) minPursuerDist = d;
    }

    const activeTier =
      WANTED_AGGRESSION[(Math.max(1, Math.min(6, this.wantedLevel || 1)) as 1 | 2 | 3 | 4 | 5 | 6)];

    if (this.status === 'chasing') {
      const targetPursuers = Math.min(this.cruisers.length, activeTier.maxPursuers);
      if (activePursuerCount < targetPursuers) {
        const patrolCandidates = this.cruisers
          .filter((c) => c.mode === 'patrol')
          .map((c) => ({ c, d: Math.hypot(player.x - c.x, player.z - c.z) }))
          .sort((a, b) => a.d - b.d);

        for (let k = 0; k < patrolCandidates.length && activePursuerCount < targetPursuers; k++) {
          const cand = patrolCandidates[k];
          if (cand.d <= 220 + this.wantedLevel * 35) {
            cand.c.mode = 'pursue';
            activePursuerCount++;
          } else if (minPursuerDist < 340 && this.wantedLevel >= 2 && cand.d > 300) {
            // Dispatch distant backup unit outside render distance so it drives in without popping in nearby
            const spawnDist = Math.max(225, cpuRenderDistance + 26);
            let sx = 0;
            let iz = 0;
            if (player.z < -1600) {
              const road = CITY2_ROAD_X.reduce(
                (best, rc) => (Math.abs(rc - player.x) < Math.abs(best - player.x) ? rc : best),
                CITY2_ROAD_X[0]
              );
              const sign = player.z > -1920 ? -1 : 1;
              iz = Math.max(-2160, Math.min(-1680, player.z + sign * spawnDist));
              sx = road + (sign === 1 ? -4.5 : 4.5);
            } else if (player.z < -620) {
              const sign = player.z > -1080 ? -1 : 1;
              iz = Math.max(NORTH_HWY_Z_END + 20, Math.min(NORTH_HWY_Z_START - 20, player.z + sign * spawnDist));
              sx = sign === 1 ? -8.5 : 8.5;
            } else {
              const road = ROAD_COORDS.reduce(
                (best, rc) => (Math.abs(rc - player.x) < Math.abs(best - player.x) ? rc : best),
                ROAD_COORDS[0]
              );
              const sign = player.z > 0 ? -1 : 1;
              iz = Math.max(-520, Math.min(520, player.z + sign * spawnDist));
              sx = road + (sign === 1 ? -4.5 : 4.5);
            }
            if (Math.hypot(sx - player.x, iz - player.z) >= Math.max(205, cpuRenderDistance + 12)) {
              cand.c.x = sx;
              cand.c.z = iz;
              cand.c.y = WorldElevation.getGroundHeight(cand.c.x, cand.c.z, player.y).y;
              cand.c.yaw = Math.atan2(player.x - cand.c.x, player.z - cand.c.z);
              cand.c.speed = 24;
              cand.c.mode = 'pursue';
              activePursuerCount++;
            }
          }
        }
      }
    }

    minPursuerDist = 999;
    activePursuerCount = 0;

    // Step cruisers
    for (let i = 0; i < this.cruisers.length; i++) {
      const c = this.cruisers[i];
      c.flashPhase += safeDt * 12;
      if (c.stunTimer > 0) c.stunTimer = Math.max(0, c.stunTimer - safeDt);

      // Cruiser rollover state
      if (Math.abs(c.rollVel) > 0.02 || Math.abs(c.roll) > 0.22) {
        if (Math.abs(c.roll) >= 0.78) {
          c.rollVel += Math.sin(c.roll) * 7.2 * safeDt;
          c.rollVel *= Math.max(0, 1 - safeDt * 2.5);
        } else {
          c.rollVel += (-c.roll * 24 - c.rollVel * 6.0) * safeDt;
        }
        c.roll += c.rollVel * safeDt;
        while (c.roll > Math.PI) c.roll -= Math.PI * 2;
        while (c.roll < -Math.PI) c.roll += Math.PI * 2;
        c.rolledOver = Math.abs(c.roll) > 0.85;
      }

      if (c.softBody.totaled || c.rolledOver || !c.driverAlive) {
        c.mode = 'disabled';
        c.officerActive = false;
      }

      const dPlayer = Math.hypot(player.x - c.x, player.z - c.z);

      if (this.status === 'chasing' && c.mode !== 'disabled') {
        if (c.mode === 'pursue' || c.mode === 'stopped_arrest') {
          if (dPlayer < minPursuerDist) minPursuerDist = dPlayer;
        }
        if (c.mode === 'patrol' && dPlayer < 175 + this.wantedLevel * 20) {
          c.mode = 'pursue';
        }
      }

      if (c.mode === 'pursue' || c.mode === 'stopped_arrest') {
        activePursuerCount++;
        if (dPlayer < out.sirenDist) out.sirenDist = dPlayer;
      }

      if (c.mode === 'disabled') {
        c.speed *= Math.max(0, 1 - safeDt * 2.8);
        c.x += c.vx * safeDt;
        c.z += c.vz * safeDt;
        c.vx *= Math.max(0, 1 - safeDt * 3.4);
        c.vz *= Math.max(0, 1 - safeDt * 3.4);
        c.wreckTimer += safeDt;
        this.sampleCruiserSlope(c);
        // Stopped wreck stays until unrendered outside render range
        if (c.wreckTimer >= 8.0 && dPlayer > unrenderedThreshold) {
          const homeDist = Math.hypot(c.homeX - player.x, c.homeZ - player.z);
          if (homeDist > unrenderedThreshold) {
            c.x = c.homeX;
            c.z = c.homeZ;
            c.yaw = c.homeYaw;
          } else {
            const pSign = player.z > 0 ? -1 : 1;
            c.x = (c.id % 2 === 0 ? -244.5 : 244.5);
            c.z = pSign * 320;
            c.yaw = pSign === 1 ? Math.PI : 0;
          }
          c.y = WorldElevation.getGroundHeight(c.x, c.z, 0.25).y;
          c.vx = 0;
          c.vz = 0;
          c.speed = 12.0;
          c.pitch = 0;
          c.roll = 0;
          c.rollVel = 0;
          c.rolledOver = false;
          c.stunTimer = 0;
          c.driverHp = 100;
          c.driverAlive = true;
          c.wreckTimer = 0;
          c.mode = 'patrol';
          c.officerActive = false;
          c.softBody.repair();
          c.deformEvents = [];
          for (let oi = 0; oi < this.officers.length; oi++) {
            if (this.officers[oi].hostCruiserId === c.id) {
              this.officers[oi].hostCruiserId = -1;
              this.officers[oi].alive = true;
              this.officers[oi].hp = 100;
            }
          }
        }
        continue;
      }

      // Non-emergency cruisers obey single-file right-hand lanes & stop lines; chasing cruisers avoid civilians responsibly
      const isEmergencyPursuit = c.mode === 'pursue';
      const playerAvoidObs =
        c.mode === 'patrol'
          ? vehicleObstacles.concat([
              {
                id: -999,
                kind: 'traffic',
                x: player.x,
                y: player.y,
                z: player.z,
                yaw: Math.atan2(player.vx, player.vz),
                halfW: 1.0,
                halfL: 2.35,
                height: 1.6,
                speed: Math.hypot(player.vx, player.vz),
                mass: 1800,
              },
            ])
          : vehicleObstacles;
      const avoid =
        c.mode !== 'stopped_arrest'
          ? computeTrafficAvoidance(
              c.x,
              c.y,
              c.z,
              c.yaw,
              this.cruiserSpec.halfW,
              9000 + c.id,
              playerAvoidObs,
              -1,
              isEmergencyPursuit
            )
          : { avoidBias: 0, speedCap: 999 };
      const avoidBias = avoid.avoidBias;
      const obstacleSpeedCap = avoid.speedCap;

      if (c.stunTimer > 0) {
        c.x += c.vx * safeDt;
        c.z += c.vz * safeDt;
        c.vx *= Math.max(0, 1 - safeDt * 2.8);
        c.vz *= Math.max(0, 1 - safeDt * 2.8);
      } else if (c.mode === 'patrol') {
        const isBeltway = Math.abs(c.patrolCoord) > 420;
        const stopRed =
          !isBeltway && sigPhases !== null && isStoppedAtRedLight(c.x, c.z, c.yaw, sigPhases.nsState, sigPhases.ewState);
        const targetSpd = stopRed ? 0 : Math.min(obstacleSpeedCap, isBeltway ? 22.0 : 12.2);
        const pDecel = targetSpd < c.speed * 0.72 ? 8.8 : 4.5;
        c.speed += (targetSpd - c.speed) * Math.min(1, safeDt * pDecel);
        if (isBeltway) {
          c.patrolHwDist =
            ((c.patrolHwDist + c.speed * c.patrolHwCwDir * safeDt) % HW_LOOP_CACHE.totalLen + HW_LOOP_CACHE.totalLen) %
            HW_LOOP_CACHE.totalLen;
          const s = sampleHighwayLoopDist(c.patrolHwDist, c.patrolHwLane, c.patrolHwCwDir);
          c.x += (s.x - c.x) * Math.min(1, safeDt * 7.5);
          c.z += (s.z - c.z) * Math.min(1, safeDt * 7.5);
          let dY = s.yaw - c.yaw;
          while (dY > Math.PI) dY -= Math.PI * 2;
          while (dY < -Math.PI) dY += Math.PI * 2;
          c.yaw += dY * Math.min(1, safeDt * 8);
        } else if (c.patrolAxis === 'NS') {
          c.x += (c.patrolCoord - c.x) * Math.min(1, safeDt * 4.5);
          c.z += c.patrolDir * c.speed * safeDt;
          const baseRoad = Math.round(c.patrolCoord / 120) * 120;
          if (c.z > c.patrolMax) {
            c.patrolDir = -1;
            c.patrolCoord = baseRoad + 4.5;
          } else if (c.z < c.patrolMin) {
            c.patrolDir = 1;
            c.patrolCoord = baseRoad - 4.5;
          }
          const tYaw = (c.patrolDir === 1 ? 0 : Math.PI) + avoidBias * 0.3;
          let dY = tYaw - c.yaw;
          while (dY > Math.PI) dY -= Math.PI * 2;
          while (dY < -Math.PI) dY += Math.PI * 2;
          c.yaw += dY * Math.min(1, safeDt * 6);
        } else {
          c.z += (c.patrolCoord + avoidBias * 2.2 - c.z) * Math.min(1, safeDt * 3.5);
          c.x += c.patrolDir * c.speed * safeDt;
          const baseRoad = Math.round(c.patrolCoord / 120) * 120;
          if (c.x > c.patrolMax) {
            c.patrolDir = -1;
            c.patrolCoord = baseRoad - 4.5;
          } else if (c.x < c.patrolMin) {
            c.patrolDir = 1;
            c.patrolCoord = baseRoad + 4.5;
          }
          const tYaw = (c.patrolDir === 1 ? Math.PI / 2 : -Math.PI / 2) + avoidBias * 0.3;
          let dY = tYaw - c.yaw;
          while (dY > Math.PI) dY -= Math.PI * 2;
          while (dY < -Math.PI) dY += Math.PI * 2;
          c.yaw += dY * Math.min(1, safeDt * 6);
        }
        c.vx = Math.sin(c.yaw) * c.speed;
        c.vz = Math.cos(c.yaw) * c.speed;
      } else {
        // Pursue along paved right-hand roads using tier aggression settings, or stop for on-foot arrest
        const playerVulnerable =
          player.mode === 'walking' ||
          player.totaled ||
          player.rolledOver ||
          player.speedMph < 6;

        if (playerVulnerable && dPlayer <= 17.0) {
          c.mode = 'stopped_arrest';
          c.officerActive = true;
          c.speed *= Math.max(0, 1 - safeDt * 6.5);
        } else {
          if (dPlayer > 22.0 || !playerVulnerable) {
            c.mode = 'pursue';
            c.officerActive = false;
          }
          // Dynamic tactical roles among active pursuit cruisers:
          // Cruiser % 4 === 0: Direct aggressive tail chase
          // Cruiser % 4 === 1: Lead intercept ahead of player velocity
          // Cruiser % 4 === 2: Left flanking pincer
          // Cruiser % 4 === 3: Right flanking pincer
          const tacticalRole = c.id % 4;
          const pSpeed = Math.hypot(player.vx, player.vz);
          const pFwdX = pSpeed > 0.5 ? player.vx / pSpeed : Math.sin(c.yaw);
          const pFwdZ = pSpeed > 0.5 ? player.vz / pSpeed : Math.cos(c.yaw);
          const pRightX = -pFwdZ;
          const pRightZ = pFwdX;

          let aimX = player.x;
          let aimZ = player.z;

          if (tacticalRole === 1) {
            // Cut off ahead
            const leadSec = Math.min(2.2, 0.45 + activeTier.leadTime * 1.5);
            aimX = player.x + player.vx * leadSec;
            aimZ = player.z + player.vz * leadSec;
          } else if (tacticalRole === 2) {
            // Left flank
            aimX = player.x - pRightX * 12 + player.vx * 0.4;
            aimZ = player.z - pRightZ * 12 + player.vz * 0.4;
          } else if (tacticalRole === 3) {
            // Right flank
            aimX = player.x + pRightX * 12 + player.vx * 0.4;
            aimZ = player.z + pRightZ * 12 + player.vz * 0.4;
          } else {
            // Direct tail chase
            const leadT = Math.min(activeTier.leadTime, dPlayer / 35);
            aimX = player.x + player.vx * (leadT + activeTier.pitBias * 0.35);
            aimZ = player.z + player.vz * (leadT + activeTier.pitBias * 0.35);
          }

          // Offroad pursuit: when player is off paved city grid (countryside or fields) or close, pursue directly
          const inCountryside = player.z < -630 && player.z > -1620 && Math.abs(player.x) > 28;
          const playerOffGrid = Math.abs(player.x % 120) > 18 && Math.abs(player.z % 120) > 18 && Math.abs(player.x) < 420;
          const canGoOffroad = inCountryside || playerOffGrid || dPlayer < 45;

          let wpTarget = { wx: aimX, wz: aimZ };
          if (!canGoOffroad) {
            const roadWp = computeRoadAwareTarget(c.x, c.z, aimX, aimZ, 4.5);
            wpTarget = { wx: roadWp.wx, wz: roadWp.wz };
          }

          const desiredYaw = Math.atan2(wpTarget.wx - c.x, wpTarget.wz - c.z) + Math.max(-0.48, Math.min(0.38, avoidBias));
          let dYaw = desiredYaw - c.yaw;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          const turnRate = (3.1 + activeTier.level * 0.25) * safeDt;
          c.yaw += Math.max(-turnRate, Math.min(turnRate, dYaw));

          const perf = c.softBody.getPerformanceModifiers();
          const chaseMax = Math.min(obstacleSpeedCap, activeTier.chaseSpeed * perf.engineFactor);
          const desiredSpeed = dPlayer < 10 ? 7.5 + activeTier.pitBias * 6.0 : chaseMax;
          const pBrakeRate = desiredSpeed < c.speed * 0.72 ? 8.5 : 3.6 + activeTier.level * 0.25;
          c.speed += (desiredSpeed - c.speed) * Math.min(1, safeDt * pBrakeRate);
        }

        c.vx = Math.sin(c.yaw) * c.speed;
        c.vz = Math.cos(c.yaw) * c.speed;
        c.x += c.vx * safeDt;
        c.z += c.vz * safeDt;
      }

      // Resolve building/world OBB colliders for cruisers
      if (colliders.length > 0 && (c.mode === 'pursue' || c.stunTimer > 0)) {
        const pos = { x: c.x, y: c.y, z: c.z };
        const vel = { x: c.vx, z: c.vz };
        const nodes = buildLocalHitboxNodes(this.cruiserSpec);
        const colRes = resolveMultiNodeOBBCollisions(pos, c.yaw, vel, this.cruiserSpec, nodes, colliders, WORLD_BOUNDS);
        c.x = pos.x;
        c.z = pos.z;
        c.vx = vel.x;
        c.vz = vel.z;
        if (colRes.collided) {
          c.speed *= 0.62;
          if (colRes.impactSpeed > 4.0) {
            const evt = c.softBody.applyImpact(
              { x: 0, y: 0.6, z: this.cruiserSpec.halfL },
              { x: 0, y: 0, z: -1 },
              colRes.impactSpeed * 0.55,
              { x: c.vx, y: 0, z: c.vz },
              5000
            );
            if (evt) {
              c.deformEvents.push(evt);
              if (c.deformEvents.length > 8) c.deformEvents.shift();
            }
            const colLoss = computeCrashHealthLoss(colRes.impactSpeed, this.cruiserSpec.toughness || 1.0, 2.2);
            if (colLoss > 0) {
              c.driverHp = Math.max(0, c.driverHp - colLoss);
              if (c.driverHp <= 0) {
                c.driverAlive = false;
                c.mode = 'disabled';
                c.officerActive = false;
              }
            }
          }
          c.yaw += (i % 2 === 0 ? 1 : -1) * 0.45 * safeDt * 12;
        }
      }

      // Capsule separation against traffic/parked/emergency vehicles so cruisers never clip through cars
      if (vehicleObstacles.length > 0) {
        const cProxy = {
          x: c.x,
          y: c.y,
          z: c.z,
          vx: c.vx,
          vz: c.vz,
          yaw: c.yaw,
          halfW: this.cruiserSpec.halfW,
          halfL: this.cruiserSpec.halfL,
          mass: this.cruiserSpec.mass,
        };
        for (let o = 0; o < vehicleObstacles.length; o++) {
          const obs = vehicleObstacles[o];
          if (obs.id === 9000 + c.id) continue;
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
          const sep = resolveVehicleCapsulePair(cProxy, oProxy, true);
          if (sep.collided) {
            c.x = cProxy.x;
            c.z = cProxy.z;
            if (sep.relVn > 2.2) {
              c.speed *= 0.52;
              c.vx -= sep.nx * sep.relVn * 0.55;
              c.vz -= sep.nz * sep.relVn * 0.55;
              const vehLoss = computeCrashHealthLoss(
                sep.relVn,
                this.cruiserSpec.toughness || 1.0,
                obs.mass / Math.max(400, this.cruiserSpec.mass)
              );
              if (vehLoss > 0) {
                c.driverHp = Math.max(0, c.driverHp - vehLoss);
                if (c.driverHp <= 0) {
                  c.driverAlive = false;
                  c.mode = 'disabled';
                  c.officerActive = false;
                }
              }
            }
          }
        }
      }

      const debris = c.softBody.consumePendingDebris();
      for (let d = 0; d < debris.length; d++) {
        out.debrisEvents.push({ cruiser: c, evt: debris[d] });
      }

      // Police units inside cruisers do NOT shoot from moving cars (only dismounted officers on foot & 6-star tanks fire)
      this.sampleCruiserSlope(c);
    }

    // Separate pairs of cruisers physically
    for (let i = 0; i < this.cruisers.length; i++) {
      const a = this.cruisers[i];
      for (let j = i + 1; j < this.cruisers.length; j++) {
        const b = this.cruisers[j];
        const aP = {
          x: a.x, y: a.y, z: a.z, vx: a.vx, vz: a.vz, yaw: a.yaw,
          halfW: this.cruiserSpec.halfW, halfL: this.cruiserSpec.halfL, mass: this.cruiserSpec.mass,
        };
        const bP = {
          x: b.x, y: b.y, z: b.z, vx: b.vx, vz: b.vz, yaw: b.yaw,
          halfW: this.cruiserSpec.halfW, halfL: this.cruiserSpec.halfL, mass: this.cruiserSpec.mass,
        };
        const sep = resolveVehicleCapsulePair(aP, bP, false);
        if (sep.collided) {
          a.x = aP.x; a.z = aP.z;
          b.x = bP.x; b.z = bP.z;
          if (sep.relVn > 2.2) {
            a.speed *= 0.6;
            b.speed *= 0.6;
          }
        }
      }
    }

    // Wanted level 6 Military Lockdown: deploy & step pursuit tanks along outer roads (outside render range)
    if (this.status === 'chasing' && this.wantedLevel >= 6) {
      for (let ti = 0; ti < this.tankPursuers.length; ti++) {
        const tp = this.tankPursuers[ti];
        if (!tp.active && tp.mode !== 'disabled' && tp.crewAlive) {
          const tankSpawnDist = Math.max(225, cpuRenderDistance + 25) + ti * 38;
          let sx = 0;
          let sz = 0;
          if (player.z < -1600) {
            const bestRoad = CITY2_ROAD_X.reduce(
              (best, rc) => (Math.abs(rc - player.x) < Math.abs(best - player.x) ? rc : best),
              CITY2_ROAD_X[0]
            );
            const signZ = player.z > -1920 ? -1 : 1;
            sz = Math.max(-2160, Math.min(-1680, player.z + signZ * tankSpawnDist));
            sx = bestRoad + (signZ === 1 ? -4.5 : 4.5);
          } else if (player.z < -620) {
            const signZ = player.z > -1080 ? -1 : 1;
            sz = Math.max(NORTH_HWY_Z_END + 20, Math.min(NORTH_HWY_Z_START - 20, player.z + signZ * tankSpawnDist));
            sx = signZ === 1 ? -8.5 : 8.5;
          } else {
            const bestRoad = ROAD_COORDS.reduce(
              (best, rc) => (Math.abs(rc - player.x) < Math.abs(best - player.x) ? rc : best),
              ROAD_COORDS[0]
            );
            const signZ = player.z > 0 ? -1 : 1;
            sz = Math.max(-520, Math.min(520, player.z + signZ * tankSpawnDist));
            sx = bestRoad + (signZ === 1 ? -4.5 : 4.5);
          }
          if (Math.hypot(sx - player.x, sz - player.z) >= Math.max(205, cpuRenderDistance + 12)) {
            tp.x = sx;
            tp.z = sz;
            tp.y = WorldElevation.getGroundHeight(sx, sz, player.y).y;
            tp.yaw = Math.atan2(player.x - sx, player.z - sz);
            tp.vx = 0;
            tp.vz = 0;
            tp.speed = 16;
            tp.pitch = 0;
            tp.roll = 0;
            tp.rollVel = 0;
            tp.rolledOver = false;
            tp.stunTimer = 0;
            tp.wreckTimer = 0;
            tp.recoilBloom = 0;
            tp.mode = 'pursue';
            tp.active = true;
            tp.shellCooldown = 2.0 + ti * 1.1;
            tp.fireCooldown = 0.9 + ti * 0.4;
          }
        }
      }
    }

    for (let ti = 0; ti < this.tankPursuers.length; ti++) {
      const tp = this.tankPursuers[ti];
      if (!tp.active) continue;
      if (tp.stunTimer > 0) tp.stunTimer = Math.max(0, tp.stunTimer - safeDt);
      if (tp.recoilBloom > 0) tp.recoilBloom = Math.max(0, tp.recoilBloom - safeDt * 0.55);

      if (Math.abs(tp.rollVel) > 0.02 || Math.abs(tp.roll) > 0.22) {
        if (Math.abs(tp.roll) >= 0.78) {
          tp.rollVel += Math.sin(tp.roll) * 7.2 * safeDt;
          tp.rollVel *= Math.max(0, 1 - safeDt * 2.5);
        } else {
          tp.rollVel += (-tp.roll * 24 - tp.rollVel * 6.0) * safeDt;
        }
        tp.roll += tp.rollVel * safeDt;
        while (tp.roll > Math.PI) tp.roll -= Math.PI * 2;
        while (tp.roll < -Math.PI) tp.roll += Math.PI * 2;
        tp.rolledOver = Math.abs(tp.roll) > 0.85;
      }

      if (tp.softBody.totaled || tp.rolledOver || !tp.crewAlive) {
        tp.mode = 'disabled';
      }

      const dTankPlayer = Math.hypot(player.x - tp.x, player.z - tp.z);
      if (this.status === 'chasing' && tp.mode !== 'disabled') {
        activePursuerCount++;
        if (dTankPlayer < minPursuerDist) minPursuerDist = dTankPlayer;
        if (dTankPlayer < out.sirenDist) out.sirenDist = dTankPlayer;
      }

      if (tp.mode === 'disabled') {
        tp.speed *= Math.max(0, 1 - safeDt * 2.6);
        tp.x += tp.vx * safeDt;
        tp.z += tp.vz * safeDt;
        tp.vx *= Math.max(0, 1 - safeDt * 3.2);
        tp.vz *= Math.max(0, 1 - safeDt * 3.2);
        tp.wreckTimer += safeDt;
        this.sampleTankSlope(tp);
        if (tp.wreckTimer >= 8.0 && dTankPlayer > unrenderedThreshold) {
          tp.active = false;
          tp.mode = 'pursue';
          tp.crewHp = 140;
          tp.crewAlive = true;
          tp.wreckTimer = 0;
          tp.softBody.repair();
          tp.deformEvents = [];
        }
        continue;
      }

      if (tp.stunTimer > 0) {
        tp.x += tp.vx * safeDt;
        tp.z += tp.vz * safeDt;
        tp.vx *= Math.max(0, 1 - safeDt * 2.6);
        tp.vz *= Math.max(0, 1 - safeDt * 2.6);
      } else {
        const tAvoid = computeTrafficAvoidance(
          tp.x,
          tp.y,
          tp.z,
          tp.yaw,
          this.tankSpec.halfW,
          9800 + tp.id,
          vehicleObstacles,
          -1,
          true
        );
        const aimX = player.x + player.vx * 0.4;
        const aimZ = player.z + player.vz * 0.4;
        const wp = computeRoadAwareTarget(tp.x, tp.z, aimX, aimZ, 4.5);
        const desiredYaw = Math.atan2(wp.wx - tp.x, wp.wz - tp.z) + Math.max(-0.7, Math.min(0.7, tAvoid.avoidBias));
        let dYaw = desiredYaw - tp.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        const turnRate = 1.65 * safeDt;
        tp.yaw += Math.max(-turnRate, Math.min(turnRate, dYaw));

        const perf = tp.softBody.getPerformanceModifiers();
        const desiredSpd = dTankPlayer < 14 ? 4.0 : Math.min(tAvoid.speedCap, 22.5 * perf.engineFactor);
        tp.speed += (desiredSpd - tp.speed) * Math.min(1, safeDt * 2.8);
        tp.vx = Math.sin(tp.yaw) * tp.speed;
        tp.vz = Math.cos(tp.yaw) * tp.speed;
        tp.x += tp.vx * safeDt;
        tp.z += tp.vz * safeDt;
      }

      if (colliders.length > 0) {
        const pos = { x: tp.x, y: tp.y, z: tp.z };
        const vel = { x: tp.vx, z: tp.vz };
        const nodes = buildLocalHitboxNodes(this.tankSpec);
        const colRes = resolveMultiNodeOBBCollisions(pos, tp.yaw, vel, this.tankSpec, nodes, colliders, WORLD_BOUNDS);
        tp.x = pos.x;
        tp.z = pos.z;
        tp.vx = vel.x;
        tp.vz = vel.z;
        if (colRes.collided) {
          tp.speed *= 0.6;
          tp.yaw += (ti % 2 === 0 ? 1 : -1) * 0.35 * safeDt * 10;
        }
      }

      if (vehicleObstacles.length > 0) {
        const tProxy = {
          x: tp.x,
          y: tp.y,
          z: tp.z,
          vx: tp.vx,
          vz: tp.vz,
          yaw: tp.yaw,
          halfW: this.tankSpec.halfW,
          halfL: this.tankSpec.halfL,
          mass: this.tankSpec.mass,
        };
        for (let o = 0; o < vehicleObstacles.length; o++) {
          const obs = vehicleObstacles[o];
          if (obs.id === 9800 + tp.id) continue;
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
          const sep = resolveVehicleCapsulePair(tProxy, oProxy, true);
          if (sep.collided) {
            tp.x = tProxy.x;
            tp.z = tProxy.z;
          }
        }
      }

      // Aim turret toward player & fire 120mm cannon shells
      const targetWorldYaw = Math.atan2(player.x - tp.x, player.z - tp.z);
      let dTurret = targetWorldYaw - tp.yaw - tp.turretYaw;
      while (dTurret > Math.PI) dTurret -= Math.PI * 2;
      while (dTurret < -Math.PI) dTurret += Math.PI * 2;
      tp.turretYaw += Math.max(-1.8 * safeDt, Math.min(1.8 * safeDt, dTurret));
      const flatDist = Math.max(1, Math.hypot(player.x - tp.x, player.z - tp.z));
      const targetBarrelPitch = Math.max(-0.24, Math.min(0.14, -Math.atan2(player.y + 0.85 - (tp.y + 1.85), flatDist)));
      tp.barrelPitch += (targetBarrelPitch - tp.barrelPitch) * Math.min(1, safeDt * 6);

      const pHalfW = player.halfW ?? 0.95;
      const pHalfL = player.halfL ?? 2.25;

      if (this.status === 'chasing' && this.wantedLevel >= 6 && tp.stunTimer <= 0) {
        tp.shellCooldown -= safeDt;
        if (tp.shellCooldown <= 0 && dTankPlayer > 14 && dTankPlayer <= 95 && Math.abs(tp.y - player.y) < 10) {
          const worldTurretYaw = tp.yaw + tp.turretYaw;
          const cosP = Math.cos(-tp.barrelPitch);
          const dirX = Math.sin(worldTurretYaw) * cosP;
          const dirY = Math.sin(-tp.barrelPitch);
          const dirZ = Math.cos(worldTurretYaw) * cosP;
          const sx = tp.x + dirX * 4.4;
          const sy = tp.y + 1.88 + dirY * 2.5;
          const sz = tp.z + dirZ * 4.4;
          const ty = player.y + 0.85;
          const occluded = hasLineOfSightOcclusion(
            sx,
            sy,
            sz,
            player.x,
            ty,
            player.z,
            colliders,
            combatTargets,
            `enemy_tank:${tp.id}`,
            'player:0'
          );
          if (!occluded) {
            tp.shellCooldown = 3.8;
            const aim = computeRealisticAimSpread({
              originX: sx,
              originY: sy,
              originZ: sz,
              targetX: player.x,
              targetY: ty,
              targetZ: player.z,
              shooterSpeed: Math.abs(tp.speed),
              targetVx: player.vx,
              targetVz: player.vz,
              targetHalfW: pHalfW,
              targetHalfL: pHalfL,
              recoilBloom: tp.recoilBloom,
              baseSpreadRad: 0.016,
            });
            tp.recoilBloom = Math.min(1.6, tp.recoilBloom + 0.48);
            out.tankShellSpawns.push({
              x: sx,
              y: sy,
              z: sz,
              dx: aim.dx,
              dy: aim.dy,
              dz: aim.dz,
              shooterKey: `enemy_tank:${tp.id}`,
            });
          } else {
            tp.shellCooldown = 0.65;
          }
        }
      }

      this.sampleTankSlope(tp);
    }

    this.nearestDist = minPursuerDist;

    // Assign & step on-foot arresting officers (do not respawn killed officer for disabled host cruiser)
    const arrestCruisers = this.cruisers
      .filter(
        (c) =>
          c.officerActive &&
          c.driverAlive &&
          c.mode === 'stopped_arrest' &&
          !this.officers.some((deadOff) => !deadOff.alive && deadOff.hostCruiserId === c.id)
      )
      .sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z));

    let anyOfficerEngaged = false;
    let hostCursor = 0;
    for (let o = 0; o < this.officers.length; o++) {
      const off = this.officers[o];
      if (!off.alive) {
        off.active = false;
        off.cruiserId = -1;
        off.speed = 0;
        continue;
      }
      if (off.stunTimer > 0) off.stunTimer = Math.max(0, off.stunTimer - safeDt);
      if (off.recoilBloom > 0) off.recoilBloom = Math.max(0, off.recoilBloom - safeDt * 1.35);

      const host = arrestCruisers[hostCursor++];
      if (!host || this.status !== 'chasing') {
        off.active = false;
        off.cruiserId = -1;
        off.speed = 0;
        continue;
      }

      if (!off.active || off.cruiserId !== host.id) {
        off.active = true;
        off.cruiserId = host.id;
        off.hostCruiserId = host.id;
        const sideX = Math.cos(host.yaw) * (this.cruiserSpec.halfW + 0.9);
        const sideZ = -Math.sin(host.yaw) * (this.cruiserSpec.halfW + 0.9);
        off.x = host.x + sideX;
        off.z = host.z + sideZ;
        off.y = WorldElevation.getGroundHeight(off.x, off.z, host.y).y;
        off.yaw = host.yaw;
        off.swingTimer = 0.25;
      }

      anyOfficerEngaged = true;
      const dx = player.x - off.x;
      const dz = player.z - off.z;
      const distToPlayer = Math.hypot(dx, dz);
      off.yaw = Math.atan2(dx, dz);

      if (distToPlayer > 1.85 && off.stunTimer <= 0) {
        off.speed = 7.0;
        off.x += (dx / Math.max(0.01, distToPlayer)) * off.speed * safeDt;
        off.z += (dz / Math.max(0.01, distToPlayer)) * off.speed * safeDt;
        off.walkCycle += off.speed * safeDt * 4.2;
      } else {
        off.speed = 0;
      }

      if (colliders.length > 0) {
        const pPos = { x: off.x, y: off.y, z: off.z };
        const pVel = { x: Math.sin(off.yaw) * off.speed, z: Math.cos(off.yaw) * off.speed };
        resolveCircleOBBCollisions(pPos, pVel, 0.42, colliders, WORLD_BOUNDS);
        off.x = pPos.x;
        off.z = pPos.z;
      }
      off.y = WorldElevation.getGroundHeight(off.x, off.z, off.y).y;

      // Baton swing strike when close OR sidearm gunfire at Wanted 4-5 within 52m
      if (distToPlayer <= 2.95 && off.stunTimer <= 0) {
        off.swingTimer -= safeDt;
        if (off.swingTimer <= 0) {
          off.swingTimer = 0.65;
          off.hitPulse += 1;
          out.batonHitCount++;
          const dLen = Math.max(0.01, distToPlayer);
          out.batonKnockDir = { x: dx / dLen, z: dz / dLen };
        }
        off.swingPhase = Math.max(0, Math.min(1, off.swingTimer / 0.65));
      } else {
        off.swingPhase = 0;
      }

      if (this.status === 'chasing' && this.wantedLevel >= 4 && distToPlayer > 3.2 && distToPlayer <= 52 && off.stunTimer <= 0) {
        off.fireCooldown -= safeDt;
        if (off.fireCooldown <= 0) {
          const sx = off.x + Math.sin(off.yaw) * 0.55;
          const sy = off.y + 1.32;
          const sz = off.z + Math.cos(off.yaw) * 0.55;
          const ty = player.y + 0.85;
          const occluded = hasLineOfSightOcclusion(
            sx,
            sy,
            sz,
            player.x,
            ty,
            player.z,
            colliders,
            combatTargets,
            `officer:${o}`,
            'player:0'
          );
          if (!occluded) {
            off.fireCooldown = this.wantedLevel >= 5 ? 0.62 : 0.92;
            const aim = computeRealisticAimSpread({
              originX: sx,
              originY: sy,
              originZ: sz,
              targetX: player.x,
              targetY: ty,
              targetZ: player.z,
              shooterSpeed: off.speed,
              targetVx: player.vx,
              targetVz: player.vz,
              targetHalfW: player.halfW ?? 0.95,
              targetHalfL: player.halfL ?? 2.25,
              recoilBloom: off.recoilBloom,
              baseSpreadRad: 0.025,
            });
            off.recoilBloom = Math.min(1.6, off.recoilBloom + 0.36);
            out.bulletSpawns.push({
              x: sx,
              y: sy,
              z: sz,
              dx: aim.dx,
              dy: aim.dy,
              dz: aim.dz,
              shooterKey: `officer:${o}`,
            });
          } else {
            off.fireCooldown = 0.25;
          }
        }
      }
    }

    // Update arrest & escape progress while chasing
    if (this.status === 'chasing') {
      if (player.totaled && minPursuerDist < 42) {
        this.immobilizedTotaledTimer += safeDt;
      } else {
        this.immobilizedTotaledTimer = 0;
      }

      const closeStrike = this.officers.some(
        (off) => off.active && off.alive && off.stunTimer <= 0 && Math.hypot(off.x - player.x, off.z - player.z) <= 3.1
      );

      if (closeStrike) {
        const rate = player.totaled || player.rolledOver ? 0.55 : 0.34;
        this.arrestProgress = Math.min(1, this.arrestProgress + rate * safeDt);
      } else if (anyOfficerEngaged && minPursuerDist <= 17.5) {
        this.arrestProgress = Math.min(0.65, this.arrestProgress + 0.08 * safeDt);
      } else if (this.immobilizedTotaledTimer > 2.2) {
        this.arrestProgress = Math.min(1, this.arrestProgress + 0.45 * safeDt);
      } else {
        this.arrestProgress = Math.max(0, this.arrestProgress - 0.35 * safeDt);
      }

      if (this.arrestProgress >= 1) {
        this.status = 'busted';
        this.bustedReason = player.totaled
          ? 'Vehicle totaled during police pursuit'
          : player.mode === 'walking'
          ? 'Apprehended on foot by Metro Police'
          : 'Boxed in and arrested by Metro Police';
        return out;
      }

      // Check 400m escape threshold
      const validCruisers = this.cruisers.filter((c) => c.mode !== 'disabled');
      const validTanks = this.tankPursuers.filter((t) => t.active && t.mode !== 'disabled');
      const escapedRange =
        (validCruisers.length === 0 && validTanks.length === 0 && pursuingMilitaryCoords.length === 0) || minPursuerDist >= EVADE_ESCAPE_DISTANCE;
      if (escapedRange) {
        this.evadeTimer += safeDt;
        if (this.evadeTimer >= 2.2) {
          this.status = 'evaded';
          this.evadeBannerTimer = 3.0;
          this.wantedLevel = 0;
          this.offenseCount = 0;
          this.evadeTimer = 0;
          this.chaseDuration = 0;
          this.arrestProgress = 0;
          for (let i = 0; i < this.cruisers.length; i++) {
            if (this.cruisers[i].mode !== 'disabled') {
              this.cruisers[i].mode = 'patrol';
              this.cruisers[i].officerActive = false;
            }
          }
          for (let ti = 0; ti < this.tankPursuers.length; ti++) {
            if (this.tankPursuers[ti].mode !== 'disabled') {
              this.tankPursuers[ti].active = false;
              this.tankPursuers[ti].mode = 'pursue';
            }
          }
        }
      } else {
        this.evadeTimer = Math.max(0, this.evadeTimer - safeDt * 0.8);
      }
    } else {
      this.arrestProgress = Math.max(0, this.arrestProgress - safeDt);
    }

    return out;
  }

  resetAfterArrest(): void {
    this.status = 'clear';
    this.wantedLevel = 0;
    this.offenseCount = 0;
    this.speedingCooldown = 0;
    this.baseBreachCooldown = 0;
    this.offenseLabel = null;
    this.bustedReason = null;
    this.arrestProgress = 0;
    this.evadeTimer = 0;
    this.chaseDuration = 0;
    this.evadeBannerTimer = 0;
    this.immobilizedTotaledTimer = 0;
    this.nearestDist = 999;

    for (let i = 0; i < this.cruisers.length; i++) {
      const c = this.cruisers[i];
      c.x = c.homeX;
      c.z = c.homeZ;
      c.y = WorldElevation.getGroundHeight(c.homeX, c.homeZ, 0.25).y;
      c.yaw = c.homeYaw;
      c.vx = 0;
      c.vz = 0;
      c.speed = 12;
      c.pitch = 0;
      c.roll = 0;
      c.rollVel = 0;
      c.rolledOver = false;
      c.stunTimer = 0;
      c.driverHp = 100;
      c.driverAlive = true;
      c.wreckTimer = 0;
      c.mode = 'patrol';
      c.officerActive = false;
      c.softBody.repair();
      c.deformEvents = [];
    }

    for (let ti = 0; ti < this.tankPursuers.length; ti++) {
      const t = this.tankPursuers[ti];
      t.active = false;
      t.mode = 'pursue';
      t.crewHp = 140;
      t.crewAlive = true;
      t.wreckTimer = 0;
      t.recoilBloom = 0;
      t.vx = 0;
      t.vz = 0;
      t.speed = 0;
      t.pitch = 0;
      t.roll = 0;
      t.rollVel = 0;
      t.rolledOver = false;
      t.stunTimer = 0;
      t.softBody.repair();
      t.deformEvents = [];
    }

    for (let o = 0; o < this.officers.length; o++) {
      this.officers[o].active = false;
      this.officers[o].cruiserId = -1;
      this.officers[o].hostCruiserId = -1;
      this.officers[o].alive = true;
      this.officers[o].hp = 100;
      this.officers[o].stunTimer = 0;
      this.officers[o].recoilBloom = 0;
    }
  }

  getVehicleObstacles(): DynamicVehicleObstacle[] {
    this.obstaclesCache.length = 0;
    const cruiserPtw = this.cruiserSpec.defaults.horsepower / Math.max(500, this.cruiserSpec.mass);
    for (let i = 0; i < this.cruisers.length; i++) {
      const c = this.cruisers[i];
      this.obstaclesCache.push({
        id: 9000 + i,
        kind: 'traffic',
        x: c.x,
        y: c.y,
        z: c.z,
        yaw: c.yaw,
        halfW: this.cruiserSpec.halfW,
        halfL: this.cruiserSpec.halfL,
        height: this.cruiserSpec.dims.roofH,
        speed: c.speed,
        mass: this.cruiserSpec.mass,
        powerToWeight: cruiserPtw,
      });
    }
    const tankPtw = this.tankSpec.defaults.horsepower / Math.max(500, this.tankSpec.mass);
    for (let ti = 0; ti < this.tankPursuers.length; ti++) {
      const t = this.tankPursuers[ti];
      if (!t.active) continue;
      this.obstaclesCache.push({
        id: 9800 + t.id,
        kind: 'traffic',
        x: t.x,
        y: t.y,
        z: t.z,
        yaw: t.yaw,
        halfW: this.tankSpec.halfW,
        halfL: this.tankSpec.halfL,
        height: this.tankSpec.dims.roofH,
        speed: t.speed,
        mass: this.tankSpec.mass,
        powerToWeight: tankPtw,
      });
    }
    return this.obstaclesCache;
  }

  getHudState(): PoliceHudState {
    let pursuers = 0;
    for (let i = 0; i < this.cruisers.length; i++) {
      if (this.cruisers[i].mode === 'pursue' || this.cruisers[i].mode === 'stopped_arrest') {
        pursuers++;
      }
    }
    for (let ti = 0; ti < this.tankPursuers.length; ti++) {
      if (this.tankPursuers[ti].active && this.tankPursuers[ti].mode !== 'disabled') {
        pursuers++;
      }
    }
    const lvl = (Math.max(1, Math.min(6, this.wantedLevel || 1)) as 1 | 2 | 3 | 4 | 5 | 6);
    return {
      status: this.status,
      wantedLevel: this.wantedLevel,
      offenseCount: this.offenseCount,
      aggressionLabel: this.wantedLevel > 0 ? WANTED_AGGRESSION[lvl].label : 'Clear',
      activePursuers: pursuers,
      nearestDist: Math.round(this.nearestDist),
      evadeProgress: this.status === 'chasing' ? Math.min(1, Math.max(0, this.evadeTimer / 2.2)) : 0,
      arrestProgress: Math.min(1, Math.max(0, this.arrestProgress)),
      bustedReason: this.bustedReason,
      offenseLabel: this.offenseLabel,
    };
  }
}
