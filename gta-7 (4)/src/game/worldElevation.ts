import {
  AIRPORT_ZONE,
  CITY2_AIRPORT_ZONE,
  CITY2_GATEWAY_Z,
  CITY2_ROAD_X,
  CITY2_ROAD_Z,
  COUNTRYSIDE_INTERCHANGE_Z,
  CURVED_ROAD_SPECS,
  CarSpec,
  DRAG_STRIP_ZONE,
  FARM_ZONES,
  HIGHWAY_COORD,
  HouseProperty,
  MILITARY_BASE,
  NORTH_HWY_Z_END,
  NORTH_HWY_Z_START,
  OUTER_EAST_AVENUE_X,
  OUTER_NORTH_AVENUE_Z,
  RACETRACK_ZONE,
  ROAD_COORDS,
  SUBURB_HOUSE_BLUEPRINTS,
} from './catalog';
import { HitboxNodeLocal } from './softBody';

export type WorldCollisionBounds =
  | number
  | { minX: number; maxX: number; minZ: number; maxZ: number };

function normalizeCollisionBounds(wb: WorldCollisionBounds): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} {
  if (typeof wb === 'number') {
    return { minX: -wb, maxX: wb, minZ: -wb, maxZ: wb };
  }
  return wb;
}

export interface HillZone {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface SpeedbumpZone {
  x: number;
  z: number;
  dir: 'NS' | 'EW';
  halfW: number;
  halfL: number;
  height: number;
}

export interface FlyoverSpec {
  axis: 'EW' | 'NS';
  centerX: number;
  centerZ: number;
  halfSpan: number;
  flatHalf: number;
  halfW: number;
  height: number;
}

export interface GarageSpec {
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  floorH: number;
  levels: number;
}

export interface WorldCollider {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  rotY: number;
  label: string;
  minY: number;
  maxY: number;
  disabled?: boolean;
  cylinderRadius?: number;
}

export interface GroundHeightSample {
  y: number;
  onBump: boolean;
  onElevated: boolean;
}

export interface SurfaceSample extends GroundHeightSample {
  slopeX: number;
  slopeZ: number;
}

export interface DynamicVehicleObstacle {
  id: number;
  kind: 'traffic' | 'parked';
  x: number;
  y: number;
  z: number;
  yaw: number;
  halfW: number;
  halfL: number;
  height: number;
  speed: number;
  mass: number;
  powerToWeight?: number;
  torqueNm?: number;
}

export interface CollisionOutcome {
  collided: boolean;
  impactSpeed: number;
  label: string;
  worldPoint: { x: number; y: number; z: number };
  worldNormal: { x: number; y: number; z: number };
  hitObstacleIndex?: number;
  pushX?: number;
  pushZ?: number;
}

export interface DrivewayPad {
  x: number;
  z: number;
  y: number;
  cosR: number;
  sinR: number;
  halfW: number;
  halfL: number;
}

export interface SplinePathCache {
  points: Array<{ x: number; z: number }>;
  cumLen: number[];
  totalLen: number;
}

export function sampleSplineAtDist(
  cache: SplinePathCache,
  dist: number,
  laneOff: number,
  dir: 1 | -1
): { x: number; z: number; yaw: number } {
  const d = ((dist % cache.totalLen) + cache.totalLen) % cache.totalLen;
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

function buildHighwayLoopCache(): SplinePathCache {
  const hwR = HIGHWAY_COORD;
  const cornerR = 54;
  const straightEnd = hwR - cornerR; // 391
  const pts: Array<{ x: number; z: number }> = [];

  const addArc = (cx: number, cz: number, startA: number, endA: number, steps = 24) => {
    for (let i = 0; i <= steps; i++) {
      const a = startA + (endA - startA) * (i / steps);
      pts.push({ x: cx + Math.cos(a) * cornerR, z: cz + Math.sin(a) * cornerR });
    }
  };
  const addSeg = (x1: number, z1: number, x2: number, z2: number, steps = 112) => {
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      pts.push({ x: x1 + (x2 - x1) * t, z: z1 + (z2 - z1) * t });
    }
  };

  addArc(straightEnd, straightEnd, 0, Math.PI * 0.5);
  addSeg(straightEnd, hwR, -straightEnd, hwR);
  addArc(-straightEnd, straightEnd, Math.PI * 0.5, Math.PI);
  addSeg(-hwR, straightEnd, -hwR, -straightEnd);
  addArc(-straightEnd, -straightEnd, Math.PI, Math.PI * 1.5);
  addSeg(-straightEnd, -hwR, straightEnd, -hwR);
  addArc(straightEnd, -straightEnd, Math.PI * 1.5, Math.PI * 2);
  addSeg(hwR, -straightEnd, hwR, straightEnd);
  pts.push({ x: pts[0].x, z: pts[0].z });

  const cumLen = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    cumLen.push(total);
  }
  return { points: pts, cumLen, totalLen: Math.max(1, total) };
}

export const HW_LOOP_CACHE: SplinePathCache = buildHighwayLoopCache();

export function sampleHighwayLoopDist(
  dist: number,
  laneBand: number,
  cwDir: 1 | -1
): { x: number; z: number; yaw: number } {
  return sampleSplineAtDist(HW_LOOP_CACHE, dist, laneBand, cwDir);
}

export function findClosestHighwayDist(x: number, z: number): number {
  let bestIdx = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < HW_LOOP_CACHE.points.length - 1; i++) {
    const p = HW_LOOP_CACHE.points[i];
    const d2 = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
    if (d2 < bestD2) {
      bestD2 = d2;
      bestIdx = i;
    }
  }
  return HW_LOOP_CACHE.cumLen[bestIdx] || 0;
}

export type InterchangeId = 'north' | 'south' | 'east' | 'west' | 'countryside' | 'city2_gateway';

export interface UnderHighwayRoundabout {
  id: InterchangeId;
  cx: number;
  cz: number;
  outerR: number;
  islandR: number;
}

export const UNDER_HW_ROUNDABOUTS: UnderHighwayRoundabout[] = [
  { id: 'north', cx: 0, cz: -HIGHWAY_COORD, outerR: 29.0, islandR: 12.1 },
  { id: 'south', cx: 0, cz: HIGHWAY_COORD, outerR: 29.0, islandR: 12.1 },
  { id: 'east', cx: HIGHWAY_COORD, cz: 0, outerR: 29.0, islandR: 12.1 },
  { id: 'west', cx: -HIGHWAY_COORD, cz: 0, outerR: 29.0, islandR: 12.1 },
  { id: 'countryside', cx: 0, cz: COUNTRYSIDE_INTERCHANGE_Z, outerR: 29.0, islandR: 12.1 },
  { id: 'city2_gateway', cx: 0, cz: CITY2_GATEWAY_Z, outerR: 29.0, islandR: 12.1 },
];

export const BELTWAY_BRIDGE_HALF_SPAN = 42.0;
export const BELTWAY_RAMP_END = 165.0;
export const BELTWAY_DECK_HEIGHT = 7.0;

/**
 * Returns the Beltway carriageway elevation at (x, z) when on the highway deck/ramp,
 * or null if outside the Beltway footprint. Evaluates rounded corners strictly along
 * the circular arc (cornerR = 54) matching HW_LOOP_CACHE 1:1 with zero corner holes.
 */
export function evalBeltwayElevation(x: number, z: number): number | null {
  const ax = Math.abs(x);
  const az = Math.abs(z);
  const cornerR = 54;
  const straightEnd = HIGHWAY_COORD - cornerR; // 526

  let onEW = false;
  let onNS = false;
  if (ax <= straightEnd) {
    onEW = az >= HIGHWAY_COORD - 18.2 && az <= HIGHWAY_COORD + 18.2;
  } else if (az <= straightEnd) {
    onNS = ax >= HIGHWAY_COORD - 18.2 && ax <= HIGHWAY_COORD + 18.2;
  } else {
    const rCorner = Math.hypot(ax - straightEnd, az - straightEnd);
    if (Math.abs(rCorner - cornerR) <= 18.2) {
      return 0.25;
    }
    return null;
  }
  if (!onEW && !onNS) return null;

  const along = onEW ? ax : az;
  if (along <= BELTWAY_BRIDGE_HALF_SPAN) {
    return BELTWAY_DECK_HEIGHT;
  }
  if (along <= BELTWAY_RAMP_END) {
    const t = (along - BELTWAY_BRIDGE_HALF_SPAN) / (BELTWAY_RAMP_END - BELTWAY_BRIDGE_HALF_SPAN);
    const s = t * t * (3 - 2 * t);
    return BELTWAY_DECK_HEIGHT * (1 - s) + 0.55 * s;
  }
  if (along <= straightEnd) {
    const spanT = (along - BELTWAY_RAMP_END) / (straightEnd - BELTWAY_RAMP_END);
    return 0.25 + 0.30 * (1 - spanT) + 0.65 * Math.pow(Math.sin(spanT * Math.PI), 2);
  }
  return 0.25;
}

/**
 * Returns elevation of the North Interstate Highway (x = 0, z in [NORTH_HWY_Z_END..NORTH_HWY_Z_START]),
 * including its clear-span overpass bridge over the Countryside Interchange at z = COUNTRYSIDE_INTERCHANGE_Z (-1080)
 * and smooth ground-level transitions at both North Beltway (-609) and City 2 Gateway (-1651) roundabouts.
 */
export function evalNorthHighwayElevation(x: number, z: number): number | null {
  if (Math.abs(x) > 18.2 || z < NORTH_HWY_Z_END || z > NORTH_HWY_Z_START) {
    return null;
  }
  const along = Math.abs(z - COUNTRYSIDE_INTERCHANGE_Z);
  if (along <= BELTWAY_BRIDGE_HALF_SPAN) {
    return BELTWAY_DECK_HEIGHT;
  }
  if (along <= BELTWAY_RAMP_END) {
    const t = (along - BELTWAY_BRIDGE_HALF_SPAN) / (BELTWAY_RAMP_END - BELTWAY_BRIDGE_HALF_SPAN);
    const s = t * t * (3 - 2 * t);
    return BELTWAY_DECK_HEIGHT * (1 - s) + 0.55 * s;
  }
  const distSouth = NORTH_HWY_Z_START - z; // 0 at -609
  const distNorth = z - NORTH_HWY_Z_END;   // 0 at -1651
  const minEndDist = Math.min(distSouth, distNorth);
  if (minEndDist < 60) {
    const endT = Math.max(0, minEndDist / 60);
    const s = endT * endT * (3 - 2 * endT);
    return 0.025 + 0.225 * s;
  }
  if (along <= 245) {
    const rampTail = (along - BELTWAY_RAMP_END) / (245 - BELTWAY_RAMP_END);
    return 0.25 + 0.30 * (1 - rampTail);
  }
  return 0.25;
}

export interface HighwaySlipRampSpec {
  id: string;
  interchangeId: InterchangeId;
  axis: 'NS' | 'EW';
  sideSign: number;
  turnSign: number;
  carriagewaySign: number; // -1 = inner Beltway / West lane, +1 = outer Beltway / East lane
  points: Array<{ x: number; z: number }>;
  elevations: number[];
  width: number;
}

export const HIGHWAY_SLIP_RAMPS: HighwaySlipRampSpec[] = (() => {
  const ramps: HighwaySlipRampSpec[] = [];
  const mergeAlong = 232;
  const hwJoinY = evalBeltwayElevation(mergeAlong, HIGHWAY_COORD) ?? 0.56;

  const sampleCubicWithElev = (
    p0: [number, number],
    p1: [number, number],
    p2: [number, number],
    p3: [number, number],
    y0: number,
    y3: number,
    steps = 22
  ): { points: Array<{ x: number; z: number }>; elevations: number[] } => {
    const points: Array<{ x: number; z: number }> = [];
    const elevations: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const omt = 1 - t;
      const omt2 = omt * omt;
      const t2 = t * t;
      points.push({
        x: omt2 * omt * p0[0] + 3 * omt2 * t * p1[0] + 3 * omt * t2 * p2[0] + t2 * t * p3[0],
        z: omt2 * omt * p0[1] + 3 * omt2 * t * p1[1] + 3 * omt * t2 * p2[1] + t2 * t * p3[1],
      });
      const smooth = t * t * (3 - 2 * t);
      elevations.push(y0 + (y3 - y0) * Math.pow(smooth, 1.15));
    }
    return { points, elevations };
  };

  // North (0, -580) & South (0, 580): Beltway runs EW
  ([-1, 1] as const).forEach((s) => {
    const interchangeId = s === -1 ? 'north' : 'south';
    ([-1, 1] as const).forEach((turn) => {
      ([-1, 1] as const).forEach((cw) => {
        const cityDir = -s;
        const offsetSign = cw === -1 ? cityDir : -cityDir;
        // Start tangentially along outer roundabout apron, stay clear outside Beltway ramp deck (<=165m), merge flush at 232m
        const p0: [number, number] = [turn * 12.5, s * HIGHWAY_COORD + offsetSign * 21.5];
        const p1: [number, number] = [turn * 78.0, s * HIGHWAY_COORD + offsetSign * 30.5];
        const p2: [number, number] = [turn * 186.0, s * HIGHWAY_COORD + offsetSign * 26.5];
        const p3: [number, number] = [turn * mergeAlong, s * HIGHWAY_COORD + offsetSign * 11.2];
        const sampled = sampleCubicWithElev(p0, p1, p2, p3, 0.025, hwJoinY);
        ramps.push({
          id: `slip_${interchangeId}_${turn}_${cw}`,
          interchangeId,
          axis: 'EW',
          sideSign: s,
          turnSign: turn,
          carriagewaySign: cw,
          width: 11.5,
          ...sampled,
        });
      });
    });
  });

  // East (580, 0) & West (-580, 0): Beltway runs NS
  ([-1, 1] as const).forEach((s) => {
    const interchangeId = s === 1 ? 'east' : 'west';
    ([-1, 1] as const).forEach((turn) => {
      ([-1, 1] as const).forEach((cw) => {
        const cityDir = -s;
        const offsetSign = cw === -1 ? cityDir : -cityDir;
        const p0: [number, number] = [s * HIGHWAY_COORD + offsetSign * 21.5, turn * 12.5];
        const p1: [number, number] = [s * HIGHWAY_COORD + offsetSign * 30.5, turn * 78.0];
        const p2: [number, number] = [s * HIGHWAY_COORD + offsetSign * 26.5, turn * 186.0];
        const p3: [number, number] = [s * HIGHWAY_COORD + offsetSign * 11.2, turn * mergeAlong];
        const sampled = sampleCubicWithElev(p0, p1, p2, p3, 0.025, hwJoinY);
        ramps.push({
          id: `slip_${interchangeId}_${turn}_${cw}`,
          interchangeId,
          axis: 'NS',
          sideSign: s,
          turnSign: turn,
          carriagewaySign: cw,
          width: 11.5,
          ...sampled,
        });
      });
    });
  });

  // Countryside Interchange (0, -1080): North Highway runs NS along x = 0
  const countryJoinY = evalNorthHighwayElevation(0, COUNTRYSIDE_INTERCHANGE_Z + mergeAlong) ?? 0.30;
  ([-1, 1] as const).forEach((turn) => {
    ([-1, 1] as const).forEach((cw) => {
      const offsetSign = cw;
      const p0: [number, number] = [offsetSign * 21.5, COUNTRYSIDE_INTERCHANGE_Z + turn * 12.5];
      const p1: [number, number] = [offsetSign * 30.5, COUNTRYSIDE_INTERCHANGE_Z + turn * 78.0];
      const p2: [number, number] = [offsetSign * 26.5, COUNTRYSIDE_INTERCHANGE_Z + turn * 186.0];
      const p3: [number, number] = [offsetSign * 11.2, COUNTRYSIDE_INTERCHANGE_Z + turn * mergeAlong];
      const sampled = sampleCubicWithElev(p0, p1, p2, p3, 0.025, countryJoinY);
      ramps.push({
        id: `slip_countryside_${turn}_${cw}`,
        interchangeId: 'countryside',
        axis: 'NS',
        sideSign: 0,
        turnSign: turn,
        carriagewaySign: cw,
        width: 11.5,
        ...sampled,
      });
    });
  });

  return ramps;
})();

const CITY2_BLOCK_X = [-180, -60, 60, 180];
const CITY2_BLOCK_Z = [-2100, -1980, -1860, -1740];

export function evalCity2SidewalkHeight(x: number, z: number): number | null {
  if (x < -230 || x > 230 || z < -2150 || z > -1690) return null;

  for (let i = 0; i < CITY2_ROAD_X.length; i++) {
    if (Math.abs(x - CITY2_ROAD_X[i]) < 10.0) return null;
  }
  for (let i = 0; i < CITY2_ROAD_Z.length; i++) {
    if (Math.abs(z - CITY2_ROAD_Z[i]) < 10.0) return null;
  }
  if (Math.hypot(x, z - CITY2_GATEWAY_Z) <= 29.0) return null;

  let bx = 9999;
  let bz = 9999;
  for (let i = 0; i < CITY2_BLOCK_X.length; i++) {
    if (Math.abs(x - CITY2_BLOCK_X[i]) <= 50) bx = CITY2_BLOCK_X[i];
  }
  for (let i = 0; i < CITY2_BLOCK_Z.length; i++) {
    if (Math.abs(z - CITY2_BLOCK_Z[i]) <= 50) bz = CITY2_BLOCK_Z[i];
  }
  if (bx === 9999 || bz === 9999) return null;

  // Northbay Fuel Station (-68, -1860): smooth western entry ramp off x = -120 avenue
  if (bx === -60 && bz === -1860 && Math.abs(z + 1860) <= 13 && x >= -110 && x <= -98) {
    const t = (x + 110) / 8.0;
    return Math.min(0.20, 0.03 + Math.max(0, t) * 0.17);
  }

  return 0.20;
}

export function evalCountrysideFuelHeight(x: number, z: number): number | null {
  if (Math.abs(x + 74) <= 19 && Math.abs(z + 1048) <= 16) {
    return 0.20;
  }
  if (Math.abs(x + 74) <= 11 && z <= -1064 && z >= -1075) {
    const t = (z + 1075) / 11.0;
    return Math.min(0.20, 0.03 + Math.max(0, t) * 0.17);
  }
  return null;
}

const CITY_BLOCK_CENTERS = [-300, -180, -60, 60, 180, 300];

export function evalBlockSidewalkHeight(x: number, z: number): number | null {
  const ax = Math.abs(x);
  const az = Math.abs(z);
  if (ax > 350 || az > 350) return null;

  // Exclude grid streets (x or z within ±10 of ROAD_COORDS) and Civic Plaza roundabout (r <= 28.0)
  for (let i = 0; i < ROAD_COORDS.length; i++) {
    const rc = ROAD_COORDS[i];
    if (Math.abs(x - rc) < 10.0 || Math.abs(z - rc) < 10.0) return null;
  }
  const rCenter = Math.hypot(x, z);
  if (rCenter <= 28.0) return null;

  // Identify block index
  let bx = 9999;
  let bz = 9999;
  for (let i = 0; i < CITY_BLOCK_CENTERS.length; i++) {
    if (Math.abs(x - CITY_BLOCK_CENTERS[i]) <= 50) bx = CITY_BLOCK_CENTERS[i];
    if (Math.abs(z - CITY_BLOCK_CENTERS[i]) <= 50) bz = CITY_BLOCK_CENTERS[i];
  }
  if (bx === 9999 || bz === 9999) return null;

  // Full 6x6 city blocks inside [-350..350] use structured concrete sidewalks & portals

  // Garages (60, 60) & (180, -60): interior + 24m N/S entrance aprons stay flush with street
  if ((bx === 60 && bz === 60) || (bx === 180 && bz === -60)) {
    if (Math.abs(x - bx) <= 26 && Math.abs(z - bz) <= 30) return null;
    if (Math.abs(x - bx) <= 12.2 && Math.abs(z - bz) > 30 && Math.abs(z - bz) <= 50) return null;
  }

  // Police Precinct (-180, 60) south courtyard apron (z in [10..44], x in [-206..-154]) stays flush for access
  if (bx === -180 && bz === 60) {
    if (Math.abs(x + 180) <= 26.2 && z >= 10 && z <= 46) return null;
  }

  // Sloped 5.5m asphalt entry ramps onto Open Car Parks, Fuel Stations & Supermarket Lot (0.03 -> 0.20)
  // Central Park Car Park (-60, 180), Harbor Car Park (-180, 180), Eastside Open Lot (300, -180), Westside South Lot (-300, 180)
  if (
    (bx === -60 && bz === 180) ||
    (bx === -180 && bz === 180) ||
    (bx === 300 && bz === -180) ||
    (bx === -300 && bz === 180)
  ) {
    if (Math.abs(x - bx) <= 10.5 && Math.abs(z - bz) >= 40) {
      const distFromEdge = 50 - Math.abs(z - bz);
      return Math.min(0.20, 0.03 + (Math.max(0, distFromEdge) / 8.5) * 0.17);
    }
  }
  // Fuel Stations (-60, -180) & (180, 180) & Supermarket (-180, -60): southern/western street apron ramps
  if (bx === -60 && bz === -180 && Math.abs(x + 68) <= 12 && z <= -130 && z >= -146) {
    const t = (-130 - z) / 8.0;
    return Math.min(0.20, 0.03 + Math.max(0, t) * 0.17);
  }
  if (bx === 180 && bz === 180 && Math.abs(x - 188) <= 12 && z >= 130 && z <= 146) {
    const t = (z - 130) / 8.0;
    return Math.min(0.20, 0.03 + Math.max(0, t) * 0.17);
  }
  if (bx === -180 && bz === -60 && Math.abs(x + 180) <= 14 && z >= -16 && z <= -10) {
    const t = (-10 - z) / 6.0;
    return Math.min(0.20, 0.03 + Math.max(0, t) * 0.17);
  }

  return 0.20;
}

export const WorldElevation = {
  hills: [
    { x: 468, z: -468, radius: 94, height: 7.4 },
    { x: -468, z: -468, radius: 94, height: 7.0 },
    { x: 468, z: 468, radius: 94, height: 7.6 },
    { x: -468, z: 468, radius: 94, height: 6.2 },
    // Countryside rolling hills flanking North Highway (clear of farm lots & highway corridor)
    { x: -360, z: -845, radius: 135, height: 9.5 },
    { x: -525, z: -1080, radius: 145, height: 13.5 },
    { x: -410, z: -1330, radius: 135, height: 10.0 },
    { x: 370, z: -845, radius: 135, height: 9.2 },
    { x: 530, z: -1105, radius: 150, height: 14.2 },
    { x: 400, z: -1350, radius: 135, height: 10.2 },
  ] as HillZone[],

  drivewayPads: [] as DrivewayPad[],

  speedbumps: [
    { x: 0, z: 62, dir: 'NS', halfW: 9.6, halfL: 1.45, height: 0.16 },
    { x: -60, z: 120, dir: 'EW', halfW: 1.45, halfL: 9.6, height: 0.16 },
    { x: 120, z: 58, dir: 'NS', halfW: 9.6, halfL: 1.45, height: 0.16 },
    { x: -120, z: -60, dir: 'NS', halfW: 9.6, halfL: 1.45, height: 0.16 },
    { x: 60, z: 120, dir: 'EW', halfW: 1.45, halfL: 9.6, height: 0.16 },
  ] as SpeedbumpZone[],

  flyovers: [
    { axis: 'EW', centerX: 0, centerZ: -120, halfSpan: 76, flatHalf: 28, halfW: 8.0, height: 6.4 },
    { axis: 'NS', centerX: 120, centerZ: 0, halfSpan: 76, flatHalf: 28, halfW: 8.0, height: 6.4 },
  ] as FlyoverSpec[],

  garages: [
    { cx: 60, cz: 60, halfW: 26, halfD: 30, floorH: 4.2, levels: 3 },
    { cx: 180, cz: -60, halfW: 26, halfD: 30, floorH: 4.2, levels: 3 },
  ] as GarageSpec[],

  getTerrainHeight(x: number, z: number): number {
    let h = 0;
    for (let i = 0; i < this.hills.length; i++) {
      const hl = this.hills[i];
      const d = Math.hypot(x - hl.x, z - hl.z);
      if (d < hl.radius) {
        const t = 1 - d / hl.radius;
        h += hl.height * (0.5 - 0.5 * Math.cos(t * Math.PI));
      }
    }
    return h;
  },

  evalFlyoverHeight(fo: FlyoverSpec, x: number, z: number): number | null {
    const along = fo.axis === 'EW' ? Math.abs(x - fo.centerX) : Math.abs(z - fo.centerZ);
    const across = fo.axis === 'EW' ? Math.abs(z - fo.centerZ) : Math.abs(x - fo.centerX);
    if (across > fo.halfW || along > fo.halfSpan) return null;
    if (along <= fo.flatHalf) return fo.height;
    const rampT = 1 - (along - fo.flatHalf) / (fo.halfSpan - fo.flatHalf);
    return fo.height * (rampT * rampT * (3 - 2 * rampT));
  },

  evalGarageHeight(g: GarageSpec, x: number, z: number, prevY: number): number | null {
    const lx = x - g.cx;
    const lz = z - g.cz;
    if (Math.abs(lx) > g.halfW || Math.abs(lz) > g.halfD) return null;

    const inRamp1 = lx >= 14.1 && lx <= 25.4 && lz >= -17.5 && lz <= 17.5;
    if (inRamp1) {
      const t = Math.max(0, Math.min(1, (lz + 16) / 32));
      const ramp1Y = 0.05 + t * (g.floorH - 0.05);
      if (prevY >= ramp1Y - 1.05 && prevY <= ramp1Y + 2.2) {
        return ramp1Y;
      }
      if (prevY >= g.floorH * 2 - 1.05) {
        return g.floorH * 2;
      }
      return 0.05;
    }

    const inRamp2 = lx <= -14.1 && lx >= -25.4 && lz >= -17.5 && lz <= 17.5;
    if (inRamp2) {
      const t = Math.max(0, Math.min(1, (16 - lz) / 32));
      const ramp2Y = g.floorH + t * g.floorH;
      if (prevY >= ramp2Y - 1.05 && prevY <= ramp2Y + 2.2) {
        return ramp2Y;
      }
      if (prevY >= g.floorH - 1.05 && prevY < g.floorH * 1.45) {
        return g.floorH;
      }
      return 0.05;
    }

    if (prevY >= g.floorH * 2 - 1.05) return g.floorH * 2;
    if (prevY >= g.floorH - 1.05) return g.floorH;
    return 0.05;
  },

  getCurvedRoadElevation(x: number, z: number): number | null {
    let bestY: number | null = null;
    let bestDistSq = Infinity;
    for (let r = 0; r < CURVED_ROAD_SPECS.length; r++) {
      const road = CURVED_ROAD_SPECS[r];
      const maxR = road.width * 0.5 + 0.6;
      const maxRSq = maxR * maxR;
      const pts = road.points;
      const tierY = road.id.endsWith('_spur') ? 0.025 : road.isSuburbLoop ? 0.028 : 0.024;
      for (let i = 0; i < pts.length - 1; i++) {
        const axP = pts[i].x;
        const azP = pts[i].z;
        const bxP = pts[i + 1].x;
        const bzP = pts[i + 1].z;
        const abx = bxP - axP;
        const abz = bzP - azP;
        const abLenSq = abx * abx + abz * abz || 1;
        const t = Math.max(0, Math.min(1, ((x - axP) * abx + (z - azP) * abz) / abLenSq));
        const cx = axP + abx * t;
        const cz = azP + abz * t;
        const dSq = (x - cx) * (x - cx) + (z - cz) * (z - cz);
        if (dSq <= maxRSq && dSq < bestDistSq) {
          bestDistSq = dSq;
          bestY = this.getTerrainHeight(cx, cz) + tierY;
        }
      }
    }
    return bestY;
  },

  getSlipRampElevation(x: number, z: number): number | null {
    let bestY: number | null = null;
    let bestDistSq = Infinity;
    for (let r = 0; r < HIGHWAY_SLIP_RAMPS.length; r++) {
      const ramp = HIGHWAY_SLIP_RAMPS[r];
      const maxR = ramp.width * 0.54;
      const maxRSq = maxR * maxR;
      const pts = ramp.points;
      const elevs = ramp.elevations;
      for (let i = 0; i < pts.length - 1; i++) {
        const axP = pts[i].x;
        const azP = pts[i].z;
        const bxP = pts[i + 1].x;
        const bzP = pts[i + 1].z;
        const abx = bxP - axP;
        const abz = bzP - azP;
        const abLenSq = abx * abx + abz * abz || 1;
        const t = Math.max(0, Math.min(1, ((x - axP) * abx + (z - azP) * abz) / abLenSq));
        const cx = axP + abx * t;
        const cz = azP + abz * t;
        const dSq = (x - cx) * (x - cx) + (z - cz) * (z - cz);
        if (dSq <= maxRSq && dSq < bestDistSq) {
          bestDistSq = dSq;
          bestY = elevs[i] + (elevs[i + 1] - elevs[i]) * t;
        }
      }
    }
    return bestY;
  },

  getGroundHeight(x: number, z: number, prevY = 0): GroundHeightSample {
    let y = this.getTerrainHeight(x, z);
    let onBump = false;
    let onElevated = false;

    // Flat cross-section curved suburban & parkway road height matching visual ribbons 1:1
    if (Math.abs(x) > 350 || Math.abs(z) > 350) {
      const roadH = this.getCurvedRoadElevation(x, z);
      if (roadH !== null) {
        y = roadH;
      }
    }

    // Under-Highway Roundabouts central landscaped islands (0.44m) vs asphalt ring (0.025m)
    for (let i = 0; i < UNDER_HW_ROUNDABOUTS.length; i++) {
      const rb = UNDER_HW_ROUNDABOUTS[i];
      const d = Math.hypot(x - rb.cx, z - rb.cz);
      if (d <= rb.islandR) {
        y = Math.max(y, 0.44);
      } else if (d <= rb.outerR) {
        y = Math.max(y, 0.025);
      }
    }

    // 3D sloped highway slip ramps connecting Under-Highway Roundabouts to raised Beltway & Countryside Bridge
    if (Math.abs(x) >= 390 || Math.abs(z) >= 390) {
      const slipH = this.getSlipRampElevation(x, z);
      if (slipH !== null) {
        y = Math.max(y, slipH);
        if (slipH > 0.3) onElevated = true;
      }
    }

    // Beltway Ring Highway undulating grades, all 4 rounded corner arcs & clear-span elevated decks
    if (z > -635 && (Math.abs(x) >= HIGHWAY_COORD - 74 || Math.abs(z) >= HIGHWAY_COORD - 74)) {
      const beltH = evalBeltwayElevation(x, z);
      if (beltH !== null) {
        const underClearSpan = beltH > 1.8;
        if (!underClearSpan || prevY >= beltH - 1.55) {
          y = Math.max(y, beltH);
          if (beltH > 0.8) onElevated = true;
        }
      }
    }

    // North Interstate Highway (x = 0, z in [-1651..-609]) & Countryside Bridge Overpass
    if (Math.abs(x) <= 20 && z <= NORTH_HWY_Z_START && z >= NORTH_HWY_Z_END) {
      const northH = evalNorthHighwayElevation(x, z);
      if (northH !== null) {
        const underClearSpan = northH > 1.8;
        if (!underClearSpan || prevY >= northH - 1.55) {
          y = Math.max(y, northH);
          if (northH > 0.8) onElevated = true;
        }
      }
    }

    // Solid concrete block sidewalks (0.20m) & Civic Plaza roundabout central island curb (0.44m)
    const sidewalkH = evalBlockSidewalkHeight(x, z) ?? evalCity2SidewalkHeight(x, z) ?? evalCountrysideFuelHeight(x, z);
    if (sidewalkH !== null) {
      y = Math.max(y, sidewalkH);
    } else if (Math.hypot(x, z) <= 12.1) {
      y = Math.max(y, 0.44);
    } else if (
      (Math.abs(z + 120) <= 9.8 && Math.abs(x) >= 11 && Math.abs(x) <= 48) ||
      (Math.abs(x - 120) <= 9.8 && Math.abs(z) >= 11 && Math.abs(z) <= 48)
    ) {
      // Landscaped medians underneath North and East flyovers (strictly inside elevated pier bays)
      y = Math.max(y, 0.18);
    }

    for (let i = 0; i < this.drivewayPads.length; i++) {
      const dp = this.drivewayPads[i];
      const dx = x - dp.x;
      const dz = z - dp.z;
      if (Math.abs(dx) > dp.halfW + dp.halfL || Math.abs(dz) > dp.halfW + dp.halfL) continue;
      const lx = dx * dp.cosR - dz * dp.sinR;
      const lz = dx * dp.sinR + dz * dp.cosR;
      if (Math.abs(lx) <= dp.halfW && Math.abs(lz) <= dp.halfL) {
        if (lz < -dp.halfL + 2.8) {
          const edgeBlend = Math.max(0, Math.min(1, (lz - (-dp.halfL)) / 2.8));
          y = y * (1 - edgeBlend) + dp.y * edgeBlend;
        } else {
          y = dp.y;
        }
      }
    }

    for (let i = 0; i < this.speedbumps.length; i++) {
      const sb = this.speedbumps[i];
      const dx = Math.abs(x - sb.x);
      const dz = Math.abs(z - sb.z);
      if (dx < sb.halfW && dz < sb.halfL) {
        const frac = sb.dir === 'NS' ? dz / sb.halfL : dx / sb.halfW;
        y += sb.height * Math.cos(frac * Math.PI * 0.5);
        onBump = true;
      }
    }

    for (let i = 0; i < this.flyovers.length; i++) {
      const fo = this.flyovers[i];
      const fh = this.evalFlyoverHeight(fo, x, z);
      if (fh !== null) {
        if (prevY >= fh - 0.65) {
          y = Math.max(y, fh);
          onElevated = fh > 0.25;
        }
      }
    }

    for (let i = 0; i < this.garages.length; i++) {
      const gh = this.evalGarageHeight(this.garages[i], x, z, prevY);
      if (gh !== null) {
        y = gh;
        onElevated = gh > 0.4;
      }
    }

    return { y, onBump, onElevated };
  },

  getSurfaceTraction(x: number, z: number, y = 0): { grip: number; surface: 'asphalt' | 'grass' | 'dirt' } {
    // 1. Garages, Flyovers & Elevated Highway Decks
    if (y > 0.55) {
      for (let i = 0; i < this.flyovers.length; i++) {
        if (this.evalFlyoverHeight(this.flyovers[i], x, z) !== null) {
          return { grip: 1.0, surface: 'asphalt' };
        }
      }
      for (let i = 0; i < this.garages.length; i++) {
        const g = this.garages[i];
        if (Math.abs(x - g.cx) <= g.halfW && Math.abs(z - g.cz) <= g.halfD) {
          return { grip: 1.0, surface: 'asphalt' };
        }
      }
    }

    // 1b. Under-flyover medians & Central / East grass parks
    if (y < 1.5) {
      if (
        (Math.abs(z + 120) <= 9.5 && Math.abs(x) >= 11 && Math.abs(x) <= 48) ||
        (Math.abs(x - 120) <= 9.5 && Math.abs(z) >= 11 && Math.abs(z) <= 48)
      ) {
        return { grip: 0.62, surface: 'grass' };
      }
      if (
        ((Math.abs(x + 60) <= 46 && Math.abs(z - 60) <= 46) ||
          (Math.abs(x - 180) <= 46 && Math.abs(z + 180) <= 46)) &&
        Math.hypot(x, z) > 29.0
      ) {
        return { grip: 0.62, surface: 'grass' };
      }
    }

    // 2. Roundabouts (Civic Plaza, 4 Beltway, Countryside Exit & City 2 Gateway) & City Road Grids
    if (Math.hypot(x, z) <= 29.0) {
      return { grip: 1.0, surface: 'asphalt' };
    }
    for (let i = 0; i < UNDER_HW_ROUNDABOUTS.length; i++) {
      const rb = UNDER_HW_ROUNDABOUTS[i];
      const d = Math.hypot(x - rb.cx, z - rb.cz);
      if (d <= rb.outerR) {
        return d <= rb.islandR && y < 1.5
          ? { grip: 0.62, surface: 'grass' }
          : { grip: 1.0, surface: 'asphalt' };
      }
    }

    if (Math.abs(x) <= 376 && Math.abs(z) <= 376) {
      for (let i = 0; i < ROAD_COORDS.length; i++) {
        const rc = ROAD_COORDS[i];
        if (Math.abs(x - rc) <= 10.6 || Math.abs(z - rc) <= 10.6) {
          return { grip: 1.0, surface: 'asphalt' };
        }
      }
    }

    // City 2 Street Grid
    if (x >= -254 && x <= 254 && z >= -2174 && z <= -1666) {
      for (let i = 0; i < CITY2_ROAD_X.length; i++) {
        if (Math.abs(x - CITY2_ROAD_X[i]) <= 10.6) {
          return { grip: 1.0, surface: 'asphalt' };
        }
      }
      for (let i = 0; i < CITY2_ROAD_Z.length; i++) {
        if (Math.abs(z - CITY2_ROAD_Z[i]) <= 10.6) {
          return { grip: 1.0, surface: 'asphalt' };
        }
      }
    }

    // 3. Beltway Ring Highway, North Interstate Highway, Slip Ramps, City 2 Airport, Drag Strip & Racetrack Access
    const ax = Math.abs(x);
    const az = Math.abs(z);
    if (z > -635 && evalBeltwayElevation(x, z) !== null) {
      return { grip: 1.0, surface: 'asphalt' };
    }
    if (evalNorthHighwayElevation(x, z) !== null) {
      return { grip: 1.0, surface: 'asphalt' };
    }
    if ((ax >= 358 && ax <= HIGHWAY_COORD - 26 && az <= 11.2) ||
        (az >= 358 && az <= HIGHWAY_COORD - 26 && ax <= 11.2)) {
      return { grip: 1.0, surface: 'asphalt' };
    }
    // Countryside Fuel Station apron (-74, -1048)
    if (Math.abs(x + 74) <= 21 && z >= -1075 && z <= -1030) {
      return { grip: 0.96, surface: 'asphalt' };
    }
    // Outer North Commercial Avenue (z = -460, x in [-360..360]) & Connector Stems
    if (
      (z > -620 && az >= Math.abs(OUTER_NORTH_AVENUE_Z) - 10.6 && z < 0 && ax <= 370) ||
      (z <= -356 && z >= OUTER_NORTH_AVENUE_Z - 10 &&
        (Math.abs(x + 240) <= 10.5 || Math.abs(x + 120) <= 10.5 || Math.abs(x - 120) <= 10.5 || Math.abs(x - 240) <= 10.5))
    ) {
      return { grip: 1.0, surface: 'asphalt' };
    }
    // Outer East Ring Boulevard (x = 450, z in [-360..360]) & Connector Stems
    if (
      (x >= OUTER_EAST_AVENUE_X - 10.6 && x <= OUTER_EAST_AVENUE_X + 10.6 && az <= 370) ||
      (x >= 356 && x <= OUTER_EAST_AVENUE_X + 10 &&
        (Math.abs(z + 240) <= 10.5 || Math.abs(z + 120) <= 10.5 || Math.abs(z - 120) <= 10.5 || Math.abs(z - 240) <= 10.5))
    ) {
      return { grip: 1.0, surface: 'asphalt' };
    }
    // City 1 Airport Tarmac, Runway, Taxiway, Apron & Terminal Access Road
    if (
      x >= AIRPORT_ZONE.minX &&
      x <= AIRPORT_ZONE.maxX &&
      z >= AIRPORT_ZONE.minZ &&
      z <= AIRPORT_ZONE.maxZ
    ) {
      return { grip: 1.0, surface: 'asphalt' };
    }
    if (Math.abs(x - AIRPORT_ZONE.accessRoadX) <= 10.5 && z >= 356 && z <= AIRPORT_ZONE.minZ + 12) {
      return { grip: 1.0, surface: 'asphalt' };
    }
    // City 2 Airport Tarmac & Terminal Access Road
    if (
      x >= CITY2_AIRPORT_ZONE.minX &&
      x <= CITY2_AIRPORT_ZONE.maxX &&
      z >= CITY2_AIRPORT_ZONE.minZ &&
      z <= CITY2_AIRPORT_ZONE.maxZ
    ) {
      return { grip: 1.0, surface: 'asphalt' };
    }
    if (Math.abs(x - CITY2_AIRPORT_ZONE.accessRoadX) <= 10.5 && z <= -2150 && z >= CITY2_AIRPORT_ZONE.maxZ - 12) {
      return { grip: 1.0, surface: 'asphalt' };
    }
    // Northbay Mile Dragway (high-grip prepped launch surface + return lane + staging entry)
    if (
      x >= DRAG_STRIP_ZONE.minX &&
      x <= DRAG_STRIP_ZONE.maxX &&
      z >= DRAG_STRIP_ZONE.minZ &&
      z <= DRAG_STRIP_ZONE.maxZ
    ) {
      return { grip: 1.08, surface: 'asphalt' };
    }
    // Apex International Circuit connector from x = 240 at z = -1920
    if (x >= 236 && x <= 326 && Math.abs(z - RACETRACK_ZONE.accessZ) <= 11.2) {
      return { grip: 1.0, surface: 'asphalt' };
    }
    // Fort Apex Military Base Tarmac & Gate Road
    if (
      x >= MILITARY_BASE.minX &&
      x <= MILITARY_BASE.maxX &&
      z >= MILITARY_BASE.minZ &&
      z <= MILITARY_BASE.maxZ
    ) {
      return { grip: 0.98, surface: 'asphalt' };
    }
    if (Math.abs(z - MILITARY_BASE.gateZ) <= 9.0 && x >= MILITARY_BASE.maxX - 4 && x <= -355) {
      return { grip: 1.0, surface: 'asphalt' };
    }
    if (ax >= 400 || az >= 400) {
      if (this.getSlipRampElevation(x, z) !== null) {
        return { grip: 1.0, surface: 'asphalt' };
      }
    }

    // 4. Open-Air Car Parks, Fuel Stations, Supermarket Lot, Police Precinct, Outer Sidewalks & City 1/2 Sidewalks
    if (
      (Math.abs(x + 60) <= 42 && Math.abs(z - 180) <= 42) ||
      (Math.abs(x + 180) <= 42 && Math.abs(z - 180) <= 42) ||
      (Math.abs(x - 300) <= 42 && Math.abs(z + 180) <= 42) ||
      (Math.abs(x + 300) <= 42 && Math.abs(z - 180) <= 42) ||
      (Math.abs(x + 180) <= 38 && Math.abs(z - 40) <= 32) ||
      (Math.abs(x + 180) <= 38 && Math.abs(z + 34) <= 16) ||
      (Math.abs(x - 60) <= 28 && Math.abs(z - 60) <= 44) ||
      (Math.abs(x - 180) <= 28 && Math.abs(z + 60) <= 44) ||
      (Math.abs(x - 180) <= 42 && Math.abs(z - (OUTER_NORTH_AVENUE_Z - 48)) <= 36) ||
      evalBlockSidewalkHeight(x, z) !== null ||
      evalCity2SidewalkHeight(x, z) !== null
    ) {
      return { grip: 0.96, surface: 'asphalt' };
    }

    // 5. House Driveways
    for (let i = 0; i < this.drivewayPads.length; i++) {
      const dp = this.drivewayPads[i];
      const dx = x - dp.x;
      const dz = z - dp.z;
      if (Math.abs(dx) > dp.halfW + dp.halfL || Math.abs(dz) > dp.halfW + dp.halfL) continue;
      const lx = dx * dp.cosR - dz * dp.sinR;
      const lz = dx * dp.sinR + dz * dp.cosR;
      if (Math.abs(lx) <= dp.halfW + 0.5 && Math.abs(lz) <= dp.halfL + 1.0) {
        return { grip: 1.0, surface: 'asphalt' };
      }
    }

    // 6. Curved Parkways, Suburbs, Countryside Dirt Roads & City 2 Racetrack
    for (let r = 0; r < CURVED_ROAD_SPECS.length; r++) {
      const road = CURVED_ROAD_SPECS[r];
      const pts = road.points;
      const halfRoadSq = (road.width * 0.54) * (road.width * 0.54);
      for (let i = 0; i < pts.length - 1; i++) {
        const axP = pts[i].x;
        const azP = pts[i].z;
        const bxP = pts[i + 1].x;
        const bzP = pts[i + 1].z;
        const abx = bxP - axP;
        const abz = bzP - azP;
        const abLenSq = abx * abx + abz * abz || 1;
        const t = Math.max(0, Math.min(1, ((x - axP) * abx + (z - azP) * abz) / abLenSq));
        const cx = axP + abx * t;
        const cz = azP + abz * t;
        const distSq = (x - cx) * (x - cx) + (z - cz) * (z - cz);
        if (distSq <= halfRoadSq) {
          if (road.isDirt) return { grip: 0.78, surface: 'dirt' };
          if (road.isRacetrack) return { grip: 1.12, surface: 'asphalt' };
          return { grip: 1.0, surface: 'asphalt' };
        }
      }
    }

    // 7. Countryside Farm Fields (plowed soil/dirt traction)
    if (z < -700 && z > -1550) {
      for (let i = 0; i < FARM_ZONES.length; i++) {
        const f = FARM_ZONES[i];
        if (Math.abs(x - f.cx) <= f.halfW && Math.abs(z - f.cz) <= f.halfD) {
          return f.cropType === 'pasture'
            ? { grip: 0.65, surface: 'grass' }
            : { grip: 0.72, surface: 'dirt' };
        }
      }
    }

    return { grip: 0.62, surface: 'grass' };
  },

  getSurfaceSample(x: number, z: number, prevY = 0): SurfaceSample {
    const center = this.getGroundHeight(x, z, prevY);
    const eps = 1.1;
    const hxP = this.getGroundHeight(x + eps, z, center.y).y;
    const hxM = this.getGroundHeight(x - eps, z, center.y).y;
    const hzP = this.getGroundHeight(x, z + eps, center.y).y;
    const hzM = this.getGroundHeight(x, z - eps, center.y).y;

    const rawSlopeX = Math.abs(hxP - hxM) < 1.35 ? (hxP - hxM) / (eps * 2) : 0;
    const rawSlopeZ = Math.abs(hzP - hzM) < 1.35 ? (hzP - hzM) / (eps * 2) : 0;

    return {
      y: center.y,
      onBump: center.onBump,
      onElevated: center.onElevated,
      slopeX: Math.max(-0.65, Math.min(0.65, rawSlopeX)),
      slopeZ: Math.max(-0.65, Math.min(0.65, rawSlopeZ)),
    };
  },
};

export function computeSuburbHouses(): HouseProperty[] {
  const houses: HouseProperty[] = [];
  WorldElevation.drivewayPads.length = 0;

  SUBURB_HOUSE_BLUEPRINTS.forEach((bp) => {
    const nx = bp.roadTangentX * bp.outwardSign;
    const nz = bp.roadTangentZ * bp.outwardSign;
    const drivewayYaw = Math.atan2(nx, nz);

    // Sample the exact curved road ribbon surface at the lot frontage so driveway is 100% level with the road
    const roadEdgeY =
      WorldElevation.getCurvedRoadElevation(bp.roadX, bp.roadZ) ??
      WorldElevation.getTerrainHeight(bp.roadX, bp.roadZ) + 0.028;
    const drivewayY = roadEdgeY;

    // Pad halfL=8.0 centered at 13.6m puts inner mouth at 5.6m (tucked cleanly under 6.25m road edge, outside 5.39m white shoulder line)
    const drivewayDist = 13.6;
    const drivewayX = bp.roadX + nx * drivewayDist;
    const drivewayZ = bp.roadZ + nz * drivewayDist;

    const houseDist = 27.0;
    const houseX = bp.roadX + nx * houseDist;
    const houseZ = bp.roadZ + nz * houseDist;
    const houseY = drivewayY;

    // 4-bay car display grid (2x2 on the 13.6m wide x 16.0m deep concrete driveway, facing road)
    const rightX = Math.cos(drivewayYaw);
    const rightZ = -Math.sin(drivewayYaw);
    const fwdX = Math.sin(drivewayYaw); // points away from road toward house
    const fwdZ = Math.cos(drivewayYaw);
    const faceRoadYaw = drivewayYaw + Math.PI;

    const slotCoords = [
      { r: -3.2, f: -2.2 },
      { r: 3.2, f: -2.2 },
      { r: -3.2, f: 3.4 },
      { r: 3.2, f: 3.4 },
    ];
    const carSlots = slotCoords.map((sc) => ({
      x: drivewayX + rightX * sc.r + fwdX * sc.f,
      y: drivewayY,
      z: drivewayZ + rightZ * sc.r + fwdZ * sc.f,
      yaw: faceRoadYaw,
    }));

    WorldElevation.drivewayPads.push({
      x: drivewayX,
      z: drivewayZ,
      y: drivewayY,
      cosR: Math.cos(drivewayYaw),
      sinR: Math.sin(drivewayYaw),
      halfW: 6.8,
      halfL: 8.0,
    });

    houses.push({
      id: bp.id,
      name: bp.name,
      district: bp.district,
      style: bp.style,
      houseX,
      houseY,
      houseZ,
      rotY: drivewayYaw,
      drivewayX,
      drivewayY,
      drivewayZ,
      drivewayYaw,
      carSlots,
    });
  });

  return houses;
}

// Initialize driveway pads immediately for pure elevation/physics unit tests
computeSuburbHouses();

function makeEmptyCollision(): CollisionOutcome {
  return {
    collided: false,
    impactSpeed: 0,
    label: '',
    worldPoint: { x: 0, y: 0, z: 0 },
    worldNormal: { x: 0, y: 0, z: 1 },
  };
}

export function resolveCircleOBBCollisions(
  pos: { x: number; y: number; z: number },
  vel: { x: number; z: number },
  radius: number,
  colliders: ReadonlyArray<WorldCollider>,
  worldBounds: WorldCollisionBounds
): CollisionOutcome {
  const res = makeEmptyCollision();
  const wb = normalizeCollisionBounds(worldBounds);
  const minBoundX = wb.minX + radius + 1.0;
  const maxBoundX = wb.maxX - radius - 1.0;
  const minBoundZ = wb.minZ + radius + 1.0;
  const maxBoundZ = wb.maxZ - radius - 1.0;

  if (pos.x > maxBoundX) {
    pos.x = maxBoundX;
    if (vel.x > 0) {
      res.impactSpeed = Math.max(res.impactSpeed, Math.abs(vel.x));
      vel.x *= -0.35;
      res.collided = true;
      res.label = 'Perimeter Barrier';
      res.worldPoint = { x: wb.maxX - 1, y: pos.y + 0.5, z: pos.z };
      res.worldNormal = { x: -1, y: 0, z: 0 };
    }
  } else if (pos.x < minBoundX) {
    pos.x = minBoundX;
    if (vel.x < 0) {
      res.impactSpeed = Math.max(res.impactSpeed, Math.abs(vel.x));
      vel.x *= -0.35;
      res.collided = true;
      res.label = 'Perimeter Barrier';
      res.worldPoint = { x: wb.minX + 1, y: pos.y + 0.5, z: pos.z };
      res.worldNormal = { x: 1, y: 0, z: 0 };
    }
  }
  if (pos.z > maxBoundZ) {
    pos.z = maxBoundZ;
    if (vel.z > 0) {
      res.impactSpeed = Math.max(res.impactSpeed, Math.abs(vel.z));
      vel.z *= -0.35;
      res.collided = true;
      res.label = 'Perimeter Barrier';
      res.worldPoint = { x: pos.x, y: pos.y + 0.5, z: wb.maxZ - 1 };
      res.worldNormal = { x: 0, y: 0, z: -1 };
    }
  } else if (pos.z < minBoundZ) {
    pos.z = minBoundZ;
    if (vel.z < 0) {
      res.impactSpeed = Math.max(res.impactSpeed, Math.abs(vel.z));
      vel.z *= -0.35;
      res.collided = true;
      res.label = 'Perimeter Barrier';
      res.worldPoint = { x: pos.x, y: pos.y + 0.5, z: wb.minZ + 1 };
      res.worldNormal = { x: 0, y: 0, z: 1 };
    }
  }

  const actorBottom = pos.y + 0.1;
  const actorTop = pos.y + 1.8;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.disabled) continue;
    if (actorTop < c.minY || actorBottom > c.maxY) continue;

    const cylR = c.cylinderRadius;
    const maxExtent = (cylR !== undefined ? cylR * 2 : c.halfW + c.halfD) + radius;
    const dx = pos.x - c.x;
    const dz = pos.z - c.z;
    if (Math.abs(dx) > maxExtent || Math.abs(dz) > maxExtent) continue;

    if (cylR !== undefined) {
      const distSq = dx * dx + dz * dz;
      const sumR = cylR + radius;
      if (distSq < sumR * sumR) {
        const dist = Math.sqrt(distSq);
        const nx = dist > 1e-5 ? dx / dist : 1;
        const nz = dist > 1e-5 ? dz / dist : 0;
        const pen = sumR - dist;
        pos.x += nx * pen;
        pos.z += nz * pen;
        const vn = vel.x * nx + vel.z * nz;
        if (vn < 0) {
          const imp = -vn;
          vel.x -= 1.38 * vn * nx;
          vel.z -= 1.38 * vn * nz;
          vel.x *= 0.86;
          vel.z *= 0.86;
          if (imp >= res.impactSpeed) {
            res.collided = true;
            res.impactSpeed = imp;
            res.label = c.label;
            res.worldPoint = { x: c.x + nx * cylR, y: pos.y + 0.5, z: c.z + nz * cylR };
            res.worldNormal = { x: nx, y: 0, z: nz };
          }
        }
      }
      continue;
    }

    let lx = dx;
    let lz = dz;
    if (c.rotY !== 0) {
      // Inverse of Three.js Y rotation: (cosR, -sinR) dot (dx, dz) and (sinR, cosR) dot (dx, dz)
      const cosR = Math.cos(c.rotY);
      const sinR = Math.sin(c.rotY);
      lx = dx * cosR - dz * sinR;
      lz = dx * sinR + dz * cosR;
    }

    const clx = Math.max(-c.halfW, Math.min(c.halfW, lx));
    const clz = Math.max(-c.halfD, Math.min(c.halfD, lz));
    const ox = lx - clx;
    const oz = lz - clz;
    const distSq = ox * ox + oz * oz;

    if (distSq < radius * radius) {
      let nxLocal = 0;
      let nzLocal = 0;
      let pen = 0;

      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        nxLocal = ox / dist;
        nzLocal = oz / dist;
        pen = radius - dist;
      } else {
        const penX = c.halfW - Math.abs(lx);
        const penZ = c.halfD - Math.abs(lz);
        if (penX < penZ) {
          nxLocal = lx >= 0 ? 1 : -1;
          pen = penX + radius;
        } else {
          nzLocal = lz >= 0 ? 1 : -1;
          pen = penZ + radius;
        }
      }

      let nx = nxLocal;
      let nz = nzLocal;
      if (c.rotY !== 0) {
        const cosW = Math.cos(c.rotY);
        const sinW = Math.sin(c.rotY);
        nx = nxLocal * cosW + nzLocal * sinW;
        nz = -nxLocal * sinW + nzLocal * cosW;
      }

      pos.x += nx * pen;
      pos.z += nz * pen;

      const vn = vel.x * nx + vel.z * nz;
      if (vn < 0) {
        const imp = -vn;
        vel.x -= 1.38 * vn * nx;
        vel.z -= 1.38 * vn * nz;
        vel.x *= 0.86;
        vel.z *= 0.86;
        if (imp >= res.impactSpeed) {
          res.collided = true;
          res.impactSpeed = imp;
          res.label = c.label;
          res.worldPoint = { x: pos.x - nx * radius, y: pos.y + 0.5, z: pos.z - nz * radius };
          res.worldNormal = { x: nx, y: 0, z: nz };
        }
      }
    }
  }

  return res;
}

export function resolveMultiNodeOBBCollisions(
  pos: { x: number; y: number; z: number },
  yaw: number,
  vel: { x: number; z: number },
  car: CarSpec,
  nodes: ReadonlyArray<HitboxNodeLocal>,
  colliders: ReadonlyArray<WorldCollider>,
  worldBounds: WorldCollisionBounds
): CollisionOutcome {
  const res = makeEmptyCollision();

  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);

  const extentX = Math.abs(sinY) * car.halfL + Math.abs(cosY) * car.halfW;
  const extentZ = Math.abs(cosY) * car.halfL + Math.abs(sinY) * car.halfW;
  const wb = normalizeCollisionBounds(worldBounds);
  const minBoundX = wb.minX + extentX + 0.85;
  const maxBoundX = wb.maxX - extentX - 0.85;
  const minBoundZ = wb.minZ + extentZ + 0.85;
  const maxBoundZ = wb.maxZ - extentZ - 0.85;

  if (pos.x > maxBoundX) {
    pos.x = maxBoundX;
    if (vel.x > 0) {
      res.impactSpeed = Math.max(res.impactSpeed, Math.abs(vel.x));
      vel.x *= -0.35;
      res.collided = true;
      res.label = 'Perimeter Barrier';
      res.worldPoint = { x: pos.x + extentX, y: pos.y + 0.55, z: pos.z };
      res.worldNormal = { x: -1, y: 0, z: 0 };
    }
  } else if (pos.x < minBoundX) {
    pos.x = minBoundX;
    if (vel.x < 0) {
      res.impactSpeed = Math.max(res.impactSpeed, Math.abs(vel.x));
      vel.x *= -0.35;
      res.collided = true;
      res.label = 'Perimeter Barrier';
      res.worldPoint = { x: pos.x - extentX, y: pos.y + 0.55, z: pos.z };
      res.worldNormal = { x: 1, y: 0, z: 0 };
    }
  }

  if (pos.z > maxBoundZ) {
    pos.z = maxBoundZ;
    if (vel.z > 0) {
      res.impactSpeed = Math.max(res.impactSpeed, Math.abs(vel.z));
      vel.z *= -0.35;
      res.collided = true;
      res.label = 'Perimeter Barrier';
      res.worldPoint = { x: pos.x, y: pos.y + 0.55, z: pos.z + extentZ };
      res.worldNormal = { x: 0, y: 0, z: -1 };
    }
  } else if (pos.z < minBoundZ) {
    pos.z = minBoundZ;
    if (vel.z < 0) {
      res.impactSpeed = Math.max(res.impactSpeed, Math.abs(vel.z));
      vel.z *= -0.35;
      res.collided = true;
      res.label = 'Perimeter Barrier';
      res.worldPoint = { x: pos.x, y: pos.y + 0.55, z: pos.z - extentZ };
      res.worldNormal = { x: 0, y: 0, z: 1 };
    }
  }

  const actorBottom = pos.y + 0.05;
  const actorTop = pos.y + car.dims.roofH;

  // Car local axes in XZ: right = (cosY, -sinY), fwd = (sinY, cosY)
  const carAx0X = cosY;
  const carAx0Z = -sinY;
  const carAx1X = sinY;
  const carAx1Z = cosY;

  for (let iter = 0; iter < 3; iter++) {
    let deepestPen = 0;
    let bestNx = 0;
    let bestNz = 0;
    let bestLabel = '';
    let bestWx = pos.x;
    let bestWy = pos.y + 0.5;
    let bestWz = pos.z;

    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.disabled) continue;
      if (actorTop < c.minY || actorBottom > c.maxY) continue;

      const cylR = c.cylinderRadius;
      const maxExtent = (cylR !== undefined ? cylR * 2 : c.halfW + c.halfD) + car.halfL + 1.0;
      const dxCenter = pos.x - c.x;
      const dzCenter = pos.z - c.z;
      if (Math.abs(dxCenter) > maxExtent || Math.abs(dzCenter) > maxExtent) continue;

      if (cylR !== undefined) {
        // True circular obstacle check against car perimeter nodes + car OBB body
        for (let n = 0; n < nodes.length; n++) {
          const node = nodes[n];
          const wx = pos.x + node.lx * cosY + node.lz * sinY;
          const wz = pos.z - node.lx * sinY + node.lz * cosY;
          const dxN = wx - c.x;
          const dzN = wz - c.z;
          const sumR = cylR + node.radius;
          const dSq = dxN * dxN + dzN * dzN;
          if (dSq < sumR * sumR) {
            const d = Math.sqrt(dSq);
            const pen = sumR - d;
            if (pen > deepestPen) {
              deepestPen = pen;
              bestNx = d > 1e-5 ? dxN / d : 1;
              bestNz = d > 1e-5 ? dzN / d : 0;
              bestLabel = c.label;
              bestWx = wx;
              bestWy = pos.y + node.ly;
              bestWz = wz;
            }
          }
        }
        // Car OBB vs circle check so long flanks cannot clip curved cylinder islands
        const localRight = (c.x - pos.x) * carAx0X + (c.z - pos.z) * carAx0Z;
        const localFwd = (c.x - pos.x) * carAx1X + (c.z - pos.z) * carAx1Z;
        const clRight = Math.max(-car.halfW, Math.min(car.halfW, localRight));
        const clFwd = Math.max(-car.halfL, Math.min(car.halfL, localFwd));
        const closestX = pos.x + clRight * carAx0X + clFwd * carAx1X;
        const closestZ = pos.z + clRight * carAx0Z + clFwd * carAx1Z;
        const odx = closestX - c.x;
        const odz = closestZ - c.z;
        const odSq = odx * odx + odz * odz;
        if (odSq < cylR * cylR) {
          const od = Math.sqrt(odSq);
          const pen = cylR - od;
          if (pen > deepestPen) {
            deepestPen = pen;
            if (od > 1e-5) {
              bestNx = odx / od;
              bestNz = odz / od;
            } else {
              const cd = Math.hypot(dxCenter, dzCenter) || 1;
              bestNx = dxCenter / cd;
              bestNz = dzCenter / cd;
            }
            bestLabel = c.label;
            bestWx = closestX;
            bestWy = pos.y + 0.5;
            bestWz = closestZ;
          }
        }
        continue;
      }

      const cCos = c.rotY !== 0 ? Math.cos(c.rotY) : 1;
      const cSin = c.rotY !== 0 ? Math.sin(c.rotY) : 0;
      let hitThisCollider = false;

      for (let n = 0; n < nodes.length; n++) {
        const node = nodes[n];
        const wx = pos.x + node.lx * cosY + node.lz * sinY;
        const wz = pos.z - node.lx * sinY + node.lz * cosY;

        const dx = wx - c.x;
        const dz = wz - c.z;
        const lx = dx * cCos - dz * cSin;
        const lz = dx * cSin + dz * cCos;

        const clx = Math.max(-c.halfW, Math.min(c.halfW, lx));
        const clz = Math.max(-c.halfD, Math.min(c.halfD, lz));
        const ox = lx - clx;
        const oz = lz - clz;
        const distSq = ox * ox + oz * oz;

        if (distSq < node.radius * node.radius) {
          hitThisCollider = true;
          let nxLocal = 0;
          let nzLocal = 0;
          let pen = 0;

          if (distSq > 1e-6) {
            const dist = Math.sqrt(distSq);
            nxLocal = ox / dist;
            nzLocal = oz / dist;
            pen = node.radius - dist;
          } else {
            const penX = c.halfW - Math.abs(lx);
            const penZ = c.halfD - Math.abs(lz);
            if (penX < penZ) {
              nxLocal = lx >= 0 ? 1 : -1;
              pen = penX + node.radius;
            } else {
              nzLocal = lz >= 0 ? 1 : -1;
              pen = penZ + node.radius;
            }
          }

          if (pen > deepestPen) {
            deepestPen = pen;
            if (c.rotY !== 0) {
              bestNx = nxLocal * cCos + nzLocal * cSin;
              bestNz = -nxLocal * cSin + nzLocal * cCos;
            } else {
              bestNx = nxLocal;
              bestNz = nzLocal;
            }
            bestLabel = c.label;
            bestWx = wx;
            bestWy = pos.y + node.ly;
            bestWz = wz;
          }
        }
      }

      // Exact 2D OBB-vs-OBB Separating Axis Theorem (SAT) check so zero thin poles/walls
      // can ever pass between perimeter spheres or inside the car body
      if (!hitThisCollider) {
        const cCos = c.rotY !== 0 ? Math.cos(c.rotY) : 1;
        const cSin = c.rotY !== 0 ? Math.sin(c.rotY) : 0;
        const cAx0X = cCos;
        const cAx0Z = -cSin;
        const cAx1X = cSin;
        const cAx1Z = cCos;

        let minOverlap = Infinity;
        let satNx = 0;
        let satNz = 0;
        let separated = false;

        const testAxis = (ax: number, az: number) => {
          const distProj = dxCenter * ax + dzCenter * az;
          const rCar =
            car.halfW * Math.abs(carAx0X * ax + carAx0Z * az) +
            car.halfL * Math.abs(carAx1X * ax + carAx1Z * az);
          const rCol =
            c.halfW * Math.abs(cAx0X * ax + cAx0Z * az) +
            c.halfD * Math.abs(cAx1X * ax + cAx1Z * az);
          const overlap = rCar + rCol - Math.abs(distProj);
          if (overlap <= 0) {
            separated = true;
            return;
          }
          if (overlap < minOverlap) {
            minOverlap = overlap;
            const sign = distProj >= 0 ? 1 : -1;
            satNx = ax * sign;
            satNz = az * sign;
          }
        };

        testAxis(carAx0X, carAx0Z);
        if (!separated) testAxis(carAx1X, carAx1Z);
        if (!separated) testAxis(cAx0X, cAx0Z);
        if (!separated) testAxis(cAx1X, cAx1Z);

        if (!separated && minOverlap > deepestPen) {
          deepestPen = minOverlap;
          bestNx = satNx;
          bestNz = satNz;
          bestLabel = c.label;
          bestWx = pos.x - satNx * Math.min(car.halfW, car.halfL);
          bestWy = pos.y + 0.55;
          bestWz = pos.z - satNz * Math.min(car.halfW, car.halfL);
        }
      }
    }

    if (deepestPen <= 0) break;

    pos.x += bestNx * deepestPen;
    pos.z += bestNz * deepestPen;

    const vn = vel.x * bestNx + vel.z * bestNz;
    if (vn < 0) {
      const imp = -vn;
      vel.x -= 1.32 * vn * bestNx;
      vel.z -= 1.32 * vn * bestNz;
      vel.x *= 0.85;
      vel.z *= 0.85;
      if (imp >= res.impactSpeed) {
        res.collided = true;
        res.impactSpeed = imp;
        res.label = bestLabel;
        res.worldPoint = { x: bestWx, y: bestWy, z: bestWz };
        res.worldNormal = { x: bestNx, y: 0, z: bestNz };
      }
    } else if (deepestPen > 0.08 && !res.collided) {
      res.collided = true;
      res.label = bestLabel;
      res.worldPoint = { x: bestWx, y: bestWy, z: bestWz };
      res.worldNormal = { x: bestNx, y: 0, z: bestNz };
    }
  }

  return res;
}

export function resolveVehicleVsObstacles(
  pos: { x: number; y: number; z: number },
  yaw: number,
  vel: { x: number; z: number },
  car: CarSpec,
  nodes: ReadonlyArray<HitboxNodeLocal>,
  obstacles: ReadonlyArray<DynamicVehicleObstacle>,
  playerPowerToWeight = car.defaults.horsepower / Math.max(500, car.mass),
  playerTorqueNm = car.torqueNm
): CollisionOutcome {
  const res = makeEmptyCollision();
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    if (Math.abs(obs.y - pos.y) > Math.max(car.dims.roofH, obs.height) + 0.35) continue;

    const broadDist = car.halfL + obs.halfL + 1.5;
    const dxC = pos.x - obs.x;
    const dzC = pos.z - obs.z;
    if (Math.abs(dxC) > broadDist || Math.abs(dzC) > broadDist) continue;

    const obsSin = Math.sin(obs.yaw);
    const obsCos = Math.cos(obs.yaw);

    let deepestPen = 0;
    let bestNx = 0;
    let bestNz = 0;
    let bestWx = pos.x;
    let bestWy = pos.y + 0.55;
    let bestWz = pos.z;

    for (let n = 0; n < nodes.length; n++) {
      const node = nodes[n];
      const wx = pos.x + node.lx * cosY + node.lz * sinY;
      const wz = pos.z - node.lx * sinY + node.lz * cosY;

      const relX = wx - obs.x;
      const relZ = wz - obs.z;
      const localRight = relX * obsCos - relZ * obsSin;
      const localFwd = relX * obsSin + relZ * obsCos;

      const clX = Math.max(-obs.halfW, Math.min(obs.halfW, localRight));
      const clZ = Math.max(-obs.halfL, Math.min(obs.halfL, localFwd));
      const ox = localRight - clX;
      const oz = localFwd - clZ;
      const distSq = ox * ox + oz * oz;

      if (distSq < node.radius * node.radius) {
        let nxL = 0;
        let nzL = 0;
        let pen = 0;
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          nxL = ox / dist;
          nzL = oz / dist;
          pen = node.radius - dist;
        } else {
          const px = obs.halfW - Math.abs(localRight);
          const pz = obs.halfL - Math.abs(localFwd);
          if (px < pz) {
            nxL = localRight >= 0 ? 1 : -1;
            pen = px + node.radius;
          } else {
            nzL = localFwd >= 0 ? 1 : -1;
            pen = pz + node.radius;
          }
        }

        if (pen > deepestPen) {
          deepestPen = pen;
          bestNx = nxL * obsCos + nzL * obsSin;
          bestNz = -nxL * obsSin + nzL * obsCos;
          bestWx = wx;
          bestWy = pos.y + node.ly;
          bestWz = wz;
        }
      }
    }

    const obsCorners = [
      { lx: obs.halfW * 0.9, lz: obs.halfL * 0.94 },
      { lx: -obs.halfW * 0.9, lz: obs.halfL * 0.94 },
      { lx: obs.halfW * 0.9, lz: -obs.halfL * 0.94 },
      { lx: -obs.halfW * 0.9, lz: -obs.halfL * 0.94 },
    ];
    const cornerR = 0.28;
    for (let c = 0; c < obsCorners.length; c++) {
      const oc = obsCorners[c];
      const wx = obs.x + oc.lx * obsCos + oc.lz * obsSin;
      const wz = obs.z - oc.lx * obsSin + oc.lz * obsCos;

      const relX = wx - pos.x;
      const relZ = wz - pos.z;
      const localRight = relX * cosY - relZ * sinY;
      const localFwd = relX * sinY + relZ * cosY;

      const clX = Math.max(-car.halfW, Math.min(car.halfW, localRight));
      const clZ = Math.max(-car.halfL, Math.min(car.halfL, localFwd));
      const ox = localRight - clX;
      const oz = localFwd - clZ;
      const distSq = ox * ox + oz * oz;

      if (distSq < cornerR * cornerR) {
        let nxL = 0;
        let nzL = 0;
        let pen = 0;
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          nxL = -ox / dist;
          nzL = -oz / dist;
          pen = cornerR - dist;
        } else {
          const px = car.halfW - Math.abs(localRight);
          const pz = car.halfL - Math.abs(localFwd);
          if (px < pz) {
            nxL = localRight >= 0 ? -1 : 1;
            pen = px + cornerR;
          } else {
            nzL = localFwd >= 0 ? -1 : 1;
            pen = pz + cornerR;
          }
        }
        if (pen > deepestPen) {
          deepestPen = pen;
          bestNx = nxL * cosY + nzL * sinY;
          bestNz = -nxL * sinY + nzL * cosY;
          bestWx = wx;
          bestWy = pos.y + 0.55;
          bestWz = wz;
        }
      }
    }

    if (deepestPen > 0) {
      const pPtw = Math.max(0.05, playerPowerToWeight);
      const oPtw = Math.max(0.05, obs.powerToWeight ?? 0.16);
      const pTorqueScale = Math.max(0.55, Math.min(2.8, playerTorqueNm / 520));
      const oTorqueScale = Math.max(0.55, Math.min(2.8, (obs.torqueNm ?? obs.mass * 0.24) / 520));
      const playerStrength =
        car.mass * (0.42 + Math.min(2.0, pPtw * 1.75) + pTorqueScale * 0.65);
      const obsStrength =
        obs.mass * (0.44 + Math.min(2.0, oPtw * 1.6) + oTorqueScale * 0.45);
      const rawShare = obsStrength / Math.max(1, playerStrength + obsStrength);
      let playerRatio: number;
      if (car.mass >= 15000 && obs.mass < 8000) {
        // Tank plows cleanly through cars with virtually zero pushback
        playerRatio = Math.min(0.015, rawShare);
      } else if (obs.mass >= 15000 && car.mass < 8000) {
        playerRatio = Math.max(0.985, rawShare);
      } else {
        const torqueDriveRelief = Math.min(0.32, Math.max(0, (pTorqueScale - 0.85) * 0.16));
        const adjusted = rawShare * (1 - torqueDriveRelief);
        playerRatio =
          obs.kind === 'traffic'
            ? Math.max(0.03, Math.min(0.94, adjusted))
            : Math.max(0.06, Math.min(0.95, adjusted * 1.06));
      }

      pos.x += bestNx * deepestPen * playerRatio;
      pos.z += bestNz * deepestPen * playerRatio;

      const obsVelX = obs.kind === 'traffic' ? obsSin * obs.speed : 0;
      const obsVelZ = obs.kind === 'traffic' ? obsCos * obs.speed : 0;
      const relVn = (vel.x - obsVelX) * bestNx + (vel.z - obsVelZ) * bestNz;

      if (relVn < 0) {
        const imp = -relVn;
        // Reduce excessive elastic bounce-back so higher torque/momentum vehicles hold push-through authority
        const bounceMult = 0.24 + 0.82 * playerRatio;
        const velDamp = 1.0 - 0.14 * playerRatio;
        vel.x -= bounceMult * relVn * bestNx;
        vel.z -= bounceMult * relVn * bestNz;
        vel.x *= velDamp;
        vel.z *= velDamp;
        if (imp >= res.impactSpeed) {
          res.collided = true;
          res.impactSpeed = imp;
          res.label = obs.kind === 'traffic' ? 'Traffic Vehicle' : 'Parked Vehicle';
          res.worldPoint = { x: bestWx, y: bestWy, z: bestWz };
          res.worldNormal = { x: bestNx, y: 0, z: bestNz };
          res.hitObstacleIndex = i;
          res.pushX = -bestNx * deepestPen * (1 - playerRatio);
          res.pushZ = -bestNz * deepestPen * (1 - playerRatio);
        }
      } else if (!res.collided) {
        res.collided = true;
        res.label = obs.kind === 'traffic' ? 'Traffic Vehicle' : 'Parked Vehicle';
        res.worldPoint = { x: bestWx, y: bestWy, z: bestWz };
        res.worldNormal = { x: bestNx, y: 0, z: bestNz };
        res.hitObstacleIndex = i;
        res.pushX = -bestNx * deepestPen * (1 - playerRatio);
        res.pushZ = -bestNz * deepestPen * (1 - playerRatio);
      }
    }
  }

  return res;
}

export function resolveVehicleCapsulePair(
  a: { x: number; y: number; z: number; vx: number; vz: number; yaw: number; halfW: number; halfL: number; mass: number },
  b: { x: number; y: number; z: number; vx: number; vz: number; yaw: number; halfW: number; halfL: number; mass: number },
  bStatic = false
): {
  collided: boolean;
  nx: number;
  nz: number;
  overlap: number;
  relVn: number;
  midX: number;
  midZ: number;
} {
  if (Math.abs(a.y - b.y) > 2.2) {
    return { collided: false, nx: 0, nz: 0, overlap: 0, relVn: 0, midX: 0, midZ: 0 };
  }
  const broad = a.halfL + b.halfL + 1.6;
  if (Math.abs(b.x - a.x) > broad || Math.abs(b.z - a.z) > broad) {
    return { collided: false, nx: 0, nz: 0, overlap: 0, relVn: 0, midX: 0, midZ: 0 };
  }

  const rA = a.halfW * 0.96;
  const rB = b.halfW * 0.96;
  const minSep = rA + rB;
  const offA = Math.max(0.25, a.halfL - a.halfW * 0.82);
  const offB = Math.max(0.25, b.halfL - b.halfW * 0.82);

  const sinA = Math.sin(a.yaw);
  const cosA = Math.cos(a.yaw);
  const sinB = Math.sin(b.yaw);
  const cosB = Math.cos(b.yaw);

  // Closest points between 2D centerline segments P1->Q1 (vehicle a) and P2->Q2 (vehicle b)
  const p1x = a.x - sinA * offA;
  const p1z = a.z - cosA * offA;
  const q1x = a.x + sinA * offA;
  const q1z = a.z + cosA * offA;

  const p2x = b.x - sinB * offB;
  const p2z = b.z - cosB * offB;
  const q2x = b.x + sinB * offB;
  const q2z = b.z + cosB * offB;

  const d1x = q1x - p1x;
  const d1z = q1z - p1z;
  const d2x = q2x - p2x;
  const d2z = q2z - p2z;
  const rx = p1x - p2x;
  const rz = p1z - p2z;

  const aa = d1x * d1x + d1z * d1z;
  const ee = d2x * d2x + d2z * d2z;
  const ff = d2x * rx + d2z * rz;

  let s = 0;
  let t = 0;
  if (aa <= 1e-6 && ee <= 1e-6) {
    s = 0;
    t = 0;
  } else if (aa <= 1e-6) {
    s = 0;
    t = Math.max(0, Math.min(1, ff / ee));
  } else {
    const cc = d1x * rx + d1z * rz;
    if (ee <= 1e-6) {
      t = 0;
      s = Math.max(0, Math.min(1, -cc / aa));
    } else {
      const bb = d1x * d2x + d1z * d2z;
      const denom = aa * ee - bb * bb;
      if (denom !== 0) {
        s = Math.max(0, Math.min(1, (bb * ff - cc * ee) / denom));
      } else {
        s = 0.5;
      }
      t = (bb * s + ff) / ee;
      if (t < 0) {
        t = 0;
        s = Math.max(0, Math.min(1, -cc / aa));
      } else if (t > 1) {
        t = 1;
        s = Math.max(0, Math.min(1, (bb - cc) / aa));
      }
    }
  }

  const c1x = p1x + d1x * s;
  const c1z = p1z + d1z * s;
  const c2x = p2x + d2x * t;
  const c2z = p2z + d2z * t;

  const dx = c2x - c1x;
  const dz = c2z - c1z;
  const dist = Math.hypot(dx, dz);

  if (dist >= minSep) {
    return { collided: false, nx: 0, nz: 0, overlap: 0, relVn: 0, midX: 0, midZ: 0 };
  }

  const overlap = minSep - dist;
  let nx = 1;
  let nz = 0;
  if (dist > 0.001) {
    nx = dx / dist;
    nz = dz / dist;
  } else {
    const cdx = b.x - a.x;
    const cdz = b.z - a.z;
    const clen = Math.hypot(cdx, cdz);
    if (clen > 0.001) {
      nx = cdx / clen;
      nz = cdz / clen;
    } else {
      nx = cosA;
      nz = -sinA;
    }
  }

  const pushDist = overlap + 0.002;
  let shareA = bStatic ? 1.0 : b.mass / Math.max(800, a.mass + b.mass);
  if (!bStatic && a.mass >= 15000 && b.mass < 8000) {
    shareA = Math.min(0.012, shareA);
  } else if (!bStatic && b.mass >= 15000 && a.mass < 8000) {
    shareA = Math.max(0.988, shareA);
  }
  const shareB = bStatic ? 0.0 : 1.0 - shareA;
  a.x -= nx * pushDist * shareA;
  a.z -= nz * pushDist * shareA;
  if (!bStatic) {
    b.x += nx * pushDist * shareB;
    b.z += nz * pushDist * shareB;
  }

  const relVn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  return {
    collided: true,
    nx,
    nz,
    overlap,
    relVn,
    midX: (c1x + c2x) * 0.5,
    midZ: (c1z + c2z) * 0.5,
  };
}

