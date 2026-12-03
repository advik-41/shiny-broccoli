import {
  AIRPORT_ZONE,
  CITY2_AIRPORT_ZONE,
  CITY2_GATEWAY_Z,
  CITY2_ROAD_X,
  CITY2_ROAD_Z,
  COUNTRYSIDE_INTERCHANGE_Z,
  CURVED_ROAD_SPECS,
  DRAG_STRIP_ZONE,
  HIGHWAY_COORD,
  MILITARY_BASE,
  NORTH_HWY_Z_END,
  NORTH_HWY_Z_START,
  OUTER_EAST_AVENUE_X,
  OUTER_NORTH_AVENUE_Z,
  ROAD_COORDS,
} from './catalog';
import {
  DynamicVehicleObstacle,
  HW_LOOP_CACHE,
  UNDER_HW_ROUNDABOUTS,
  WorldElevation,
  evalNorthHighwayElevation,
  findClosestHighwayDist,
  sampleHighwayLoopDist,
} from './worldElevation';

export interface RoadAwareWaypoint {
  wx: number;
  wz: number;
  onRoad: boolean;
  isBeltway: boolean;
}

export interface TrafficAvoidanceResult {
  avoidBias: number;
  speedCap: number;
}

export type SignalLightState = 'GREEN' | 'YELLOW' | 'RED';

export function nearestRoadCoord(val: number): number {
  let best = ROAD_COORDS[0];
  let bestD = Infinity;
  for (let i = 0; i < ROAD_COORDS.length; i++) {
    const d = Math.abs(ROAD_COORDS[i] - val);
    if (d < bestD) {
      bestD = d;
      best = ROAD_COORDS[i];
    }
  }
  return best;
}

export function nearestCity2X(val: number): number {
  let best = CITY2_ROAD_X[0];
  let bestD = Infinity;
  for (let i = 0; i < CITY2_ROAD_X.length; i++) {
    const d = Math.abs(CITY2_ROAD_X[i] - val);
    if (d < bestD) {
      bestD = d;
      best = CITY2_ROAD_X[i];
    }
  }
  return best;
}

export function nearestCity2Z(val: number): number {
  let best = CITY2_ROAD_Z[0];
  let bestD = Infinity;
  for (let i = 0; i < CITY2_ROAD_Z.length; i++) {
    const d = Math.abs(CITY2_ROAD_Z[i] - val);
    if (d < bestD) {
      bestD = d;
      best = CITY2_ROAD_Z[i];
    }
  }
  return best;
}

function getRightLaneShift(moveDirX: number, moveDirZ: number, laneMag = 4.5): { rx: number; rz: number } {
  const len = Math.hypot(moveDirX, moveDirZ) || 1;
  const fx = moveDirX / len;
  const fz = moveDirZ / len;
  // Right-hand side of travel direction (fx, fz): screen-right vector is (-fz, fx)
  return { rx: -fz * laneMag, rz: fx * laneMag };
}

function clampToGridCoord(v: number): number {
  return Math.max(ROAD_COORDS[0], Math.min(ROAD_COORDS[ROAD_COORDS.length - 1], v));
}

function clampToCity2X(v: number): number {
  return Math.max(CITY2_ROAD_X[0], Math.min(CITY2_ROAD_X[CITY2_ROAD_X.length - 1], v));
}

function clampToCity2Z(v: number): number {
  return Math.max(CITY2_ROAD_Z[0], Math.min(CITY2_ROAD_Z[CITY2_ROAD_Z.length - 1], v));
}

export function extractSignalPhases(
  lights?: ReadonlyArray<{ axis: 'NS' | 'EW'; state: SignalLightState }>
): { nsState: SignalLightState; ewState: SignalLightState } | null {
  if (!lights || lights.length === 0) return null;
  let nsState: SignalLightState = 'GREEN';
  let ewState: SignalLightState = 'GREEN';
  let sawNs = false;
  let sawEw = false;
  for (let i = 0; i < lights.length; i++) {
    if (lights[i].axis === 'NS' && !sawNs) {
      nsState = lights[i].state;
      sawNs = true;
    } else if (lights[i].axis === 'EW' && !sawEw) {
      ewState = lights[i].state;
      sawEw = true;
    }
    if (sawNs && sawEw) break;
  }
  return { nsState, ewState };
}

export function isStoppedAtRedLight(
  x: number,
  z: number,
  yaw: number,
  nsState: SignalLightState,
  ewState: SignalLightState
): boolean {
  const fwdX = Math.sin(yaw);
  const fwdZ = Math.cos(yaw);
  const isNS = Math.abs(fwdZ) >= Math.abs(fwdX);
  const axisState = isNS ? nsState : ewState;
  if (axisState === 'GREEN') return false;

  if (Math.hypot(x, z) < 34) return false;
  const dir = isNS ? (fwdZ >= 0 ? 1 : -1) : fwdX >= 0 ? 1 : -1;
  const posAlong = isNS ? z : x;

  // Outer North Avenue (z = -460, signals at x in {-120, 0, 120})
  if (!isNS && Math.abs(z - OUTER_NORTH_AVENUE_Z) < 10.5) {
    const outerCross = [-120, 0, 120];
    for (let i = 0; i < outerCross.length; i++) {
      const distToStop = (outerCross[i] - dir * 13.5 - posAlong) * dir;
      if (distToStop > 0 && distToStop < (axisState === 'RED' ? 16.5 : 12.5)) {
        if (axisState === 'YELLOW' && distToStop < 3.0) continue;
        return true;
      }
    }
    return false;
  }

  // Outer East Avenue (x = 450, signals at z in {-120, 0, 120})
  if (isNS && Math.abs(x - OUTER_EAST_AVENUE_X) < 10.5) {
    const outerCross = [-120, 0, 120];
    for (let i = 0; i < outerCross.length; i++) {
      const distToStop = (outerCross[i] - dir * 13.5 - posAlong) * dir;
      if (distToStop > 0 && distToStop < (axisState === 'RED' ? 16.5 : 12.5)) {
        if (axisState === 'YELLOW' && distToStop < 3.0) continue;
        return true;
      }
    }
    return false;
  }

  // Northbay City (City 2) Grid Traffic Signals
  if (z <= -1660 && z >= -2175 && Math.abs(x) <= 255) {
    if (Math.hypot(x, z - CITY2_GATEWAY_Z) < 34) return false;
    const baseRoad = isNS ? nearestCity2X(x) : nearestCity2Z(z);
    const crossLaneOffset = Math.abs((isNS ? x : z) - baseRoad);
    if (crossLaneOffset > 8.5) return false;
    const crossArr = isNS ? CITY2_ROAD_Z : CITY2_ROAD_X;
    for (let i = 0; i < crossArr.length; i++) {
      const rc = crossArr[i];
      if ((isNS && baseRoad === 0 && rc === CITY2_GATEWAY_Z) || (!isNS && baseRoad === CITY2_GATEWAY_Z && rc === 0)) {
        continue;
      }
      const distToStop = (rc - dir * 13.5 - posAlong) * dir;
      if (distToStop > 0 && distToStop < (axisState === 'RED' ? 16.5 : 12.5)) {
        if (axisState === 'YELLOW' && distToStop < 3.0) continue;
        return true;
      }
    }
    return false;
  }

  const baseRoad = nearestRoadCoord(isNS ? x : z);
  const crossLaneOffset = Math.abs((isNS ? x : z) - baseRoad);
  if (crossLaneOffset > 8.5) return false;

  for (let i = 0; i < ROAD_COORDS.length; i++) {
    const rc = ROAD_COORDS[i];
    if (baseRoad === 0 && rc === 0) continue;
    if ((isNS && baseRoad === 120 && rc === 0) || (!isNS && baseRoad === -120 && rc === 0)) continue;
    const distToStop = (rc - dir * 13.5 - posAlong) * dir;
    if (distToStop > 0 && distToStop < (axisState === 'RED' ? 16.5 : 12.5)) {
      if (axisState === 'YELLOW' && distToStop < 3.0) continue;
      return true;
    }
  }
  return false;
}

/**
 * Computes a road-disciplined intermediate waypoint along right-hand lanes of the
 * grid streets (City 1 & City 2), outer North/East avenues, Airport/Base access roads,
 * North Interstate Highway, Countryside Interchange, Under-Highway Roundabouts, and Beltway expressway.
 */
export function computeRoadAwareTarget(
  curX: number,
  curZ: number,
  goalX: number,
  goalZ: number,
  laneOffset = 4.5
): RoadAwareWaypoint {
  const directDist = Math.hypot(goalX - curX, goalZ - curZ);
  const absCurMax = Math.max(Math.abs(curX), Math.abs(curZ));
  const absGoalMax = Math.max(Math.abs(goalX), Math.abs(goalZ));
  const curOnBeltway = curZ >= -625 && absCurMax > HIGHWAY_COORD - 28;
  const goalOnBeltway = goalZ >= -625 && absGoalMax > HIGHWAY_COORD - 28;

  // 0. North Interstate Highway, Countryside Valley & Northbay City (City 2) Routing
  if (curZ < -615 || goalZ < -615) {
    // A) Cross-region transition between City 1 / Beltway (z >= -615) and North Highway / Countryside / City 2 (z < -615)
    if (curZ >= -615 && goalZ < -615) {
      const distNorthInt = Math.hypot(curX, curZ + HIGHWAY_COORD);
      if (distNorthInt > 38) {
        if (curOnBeltway) {
          const curHwD = findClosestHighwayDist(curX, curZ);
          const goalHwD = findClosestHighwayDist(0, -HIGHWAY_COORD);
          const halfHw = HW_LOOP_CACHE.totalLen * 0.5;
          let cwDelta = (goalHwD - curHwD + HW_LOOP_CACHE.totalLen) % HW_LOOP_CACHE.totalLen;
          if (cwDelta > halfHw) cwDelta -= HW_LOOP_CACHE.totalLen;
          const cwDir: 1 | -1 = cwDelta >= 0 ? 1 : -1;
          const lookProbe = sampleHighwayLoopDist(curHwD + cwDir * 34, 7.6, cwDir);
          return { wx: lookProbe.x, wz: lookProbe.z, onRoad: true, isBeltway: true };
        }
        if (curZ > -375) {
          return computeGridWaypoint(curX, curZ, 0, -360, laneOffset);
        }
        return { wx: laneOffset, wz: -HIGHWAY_COORD + 12, onRoad: true, isBeltway: false };
      }
      return { wx: 8.5, wz: -655, onRoad: true, isBeltway: true };
    }

    if (curZ < -615 && goalZ >= -615) {
      if (curZ < -1655 && Math.hypot(curX, curZ - CITY2_GATEWAY_Z) > 40) {
        return computeCity2GridWaypoint(curX, curZ, 0, CITY2_GATEWAY_Z, laneOffset);
      }
      if (curZ >= -1600 && curZ <= -635 && Math.abs(curX) > 28) {
        return { wx: 0, wz: COUNTRYSIDE_INTERCHANGE_Z, onRoad: true, isBeltway: false };
      }
      if (Math.hypot(curX, curZ + HIGHWAY_COORD) > 36) {
        return {
          wx: -8.5,
          wz: Math.min(-HIGHWAY_COORD, curZ + 55),
          onRoad: true,
          isBeltway: true,
        };
      }
      const shift = getRightLaneShift(goalX - curX, goalZ - curZ, laneOffset);
      return { wx: goalX + shift.rx, wz: goalZ + shift.rz, onRoad: true, isBeltway: false };
    }

    // B) North Interstate Highway corridor (x in [-28..28], z in [-1665..-615])
    if (Math.abs(curX) <= 28 && curZ >= -1665 && curZ <= -615) {
      if (goalZ >= -1590 && goalZ <= -635 && Math.abs(goalX) > 34) {
        if (Math.abs(curZ - COUNTRYSIDE_INTERCHANGE_Z) > 36) {
          const dirZ = COUNTRYSIDE_INTERCHANGE_Z >= curZ ? 1 : -1;
          return {
            wx: dirZ === 1 ? -8.5 : 8.5,
            wz: curZ + dirZ * Math.min(55, Math.abs(COUNTRYSIDE_INTERCHANGE_Z - curZ) + 4),
            onRoad: true,
            isBeltway: true,
          };
        }
        return { wx: goalX, wz: goalZ, onRoad: true, isBeltway: false };
      }
      if (goalZ < -1600 && Math.abs(curZ - CITY2_GATEWAY_Z) > 36) {
        return {
          wx: 8.5,
          wz: Math.max(CITY2_GATEWAY_Z, curZ - 60),
          onRoad: true,
          isBeltway: true,
        };
      }
      if (Math.abs(goalX) <= 32) {
        const dirZ = goalZ >= curZ ? 1 : -1;
        return {
          wx: dirZ === 1 ? -8.5 : 8.5,
          wz: directDist < 22 ? goalZ : curZ + dirZ * Math.min(60, Math.abs(goalZ - curZ)),
          onRoad: true,
          isBeltway: true,
        };
      }
    }

    // C) Countryside off-highway (z in [-1600..-615])
    if (curZ >= -1600 && goalZ >= -1600) {
      if (Math.abs(goalX) <= 28 && Math.abs(curX) > 32) {
        return { wx: 0, wz: COUNTRYSIDE_INTERCHANGE_Z, onRoad: true, isBeltway: false };
      }
      return { wx: goalX, wz: goalZ, onRoad: true, isBeltway: false };
    }
    if (curZ >= -1600 && goalZ < -1600) {
      return { wx: 0, wz: Math.abs(curX) > 32 ? COUNTRYSIDE_INTERCHANGE_Z : CITY2_GATEWAY_Z, onRoad: true, isBeltway: false };
    }

    // D) Inside Northbay City (City 2)
    if (curZ < -1600 && Math.hypot(curX, curZ - CITY2_GATEWAY_Z) > 38 && goalZ >= -1600) {
      return computeCity2GridWaypoint(curX, curZ, 0, CITY2_GATEWAY_Z, laneOffset);
    }

    let effGoalX = goalX;
    let effGoalZ = goalZ;
    if (goalX >= CITY2_AIRPORT_ZONE.minX && goalX <= CITY2_AIRPORT_ZONE.maxX && goalZ <= CITY2_AIRPORT_ZONE.maxZ && curZ > -2175) {
      effGoalX = CITY2_AIRPORT_ZONE.accessRoadX;
      effGoalZ = -2160;
    } else if (goalX >= DRAG_STRIP_ZONE.minX && goalX <= DRAG_STRIP_ZONE.maxX && goalZ <= DRAG_STRIP_ZONE.maxZ && curZ > -2175) {
      effGoalX = -240;
      effGoalZ = -2160;
    } else if (goalX > 255 && curX <= 252) {
      effGoalX = 240;
      effGoalZ = -1920;
    } else if (goalX < -255 && curX >= -252) {
      effGoalX = -240;
      effGoalZ = Math.max(-2160, Math.min(-1680, nearestCity2Z(goalZ)));
    }

    if (Math.abs(curX) <= 258 && curZ >= -2178 && curZ <= -1662) {
      if (directDist < 24) {
        const shift = getRightLaneShift(goalX - curX, goalZ - curZ, laneOffset);
        return { wx: goalX + shift.rx, wz: goalZ + shift.rz, onRoad: true, isBeltway: false };
      }
      return computeCity2GridWaypoint(curX, curZ, effGoalX, effGoalZ, laneOffset);
    }
    return { wx: goalX, wz: goalZ, onRoad: false, isBeltway: false };
  }

  // 1. Both on Beltway Perimeter Highway
  if (curOnBeltway && goalOnBeltway) {
    const onNorthCur = curZ < -HIGHWAY_COORD + 35;
    const onSouthCur = curZ > HIGHWAY_COORD - 35;
    const onEastCur = curX > HIGHWAY_COORD - 35;
    const onWestCur = curX < -HIGHWAY_COORD + 35;

    const onNorthGoal = goalZ < -HIGHWAY_COORD + 35;
    const onSouthGoal = goalZ > HIGHWAY_COORD - 35;
    const onEastGoal = goalX > HIGHWAY_COORD - 35;
    const onWestGoal = goalX < -HIGHWAY_COORD + 35;

    const sameSide =
      (onNorthCur && onNorthGoal) ||
      (onSouthCur && onSouthGoal) ||
      (onEastCur && onEastGoal) ||
      (onWestCur && onWestGoal);

    if (sameSide) {
      const dx = goalX - curX;
      const dz = goalZ - curZ;
      const shift = getRightLaneShift(dx, dz, 6.5);
      return {
        wx: goalX + shift.rx,
        wz: goalZ + shift.rz,
        onRoad: true,
        isBeltway: true,
      };
    }

    // Follow curved Beltway carriageway in right-hand lane smoothly around corners instead of cutting diagonally
    const curHwD = findClosestHighwayDist(curX, curZ);
    const goalHwD = findClosestHighwayDist(goalX, goalZ);
    const halfHw = HW_LOOP_CACHE.totalLen * 0.5;
    let cwDelta = (goalHwD - curHwD + HW_LOOP_CACHE.totalLen) % HW_LOOP_CACHE.totalLen;
    if (cwDelta > halfHw) cwDelta -= HW_LOOP_CACHE.totalLen;
    const cwDir: 1 | -1 = cwDelta >= 0 ? 1 : -1;
    const lookProbe = sampleHighwayLoopDist(curHwD + cwDir * 34, 7.6, cwDir);
    return {
      wx: lookProbe.x,
      wz: lookProbe.z,
      onRoad: true,
      isBeltway: true,
    };
  }

  // 2. Transition between City Grid and Beltway exclusively through the 4 x=0 / z=0 Under-Highway Roundabouts
  if (curOnBeltway !== goalOnBeltway) {
    const interchanges: Array<[number, number]> = [
      [0, -HIGHWAY_COORD],
      [0, HIGHWAY_COORD],
      [HIGHWAY_COORD, 0],
      [-HIGHWAY_COORD, 0],
    ];
    let bestInt = interchanges[0];
    let bestD = Infinity;
    for (let i = 0; i < interchanges.length; i++) {
      const [ix, iz] = interchanges[i];
      const d = Math.hypot(ix - curX, iz - curZ) + Math.hypot(goalX - ix, goalZ - iz);
      if (d < bestD) {
        bestD = d;
        bestInt = interchanges[i];
      }
    }
    const [ix, iz] = bestInt;
    const distToInt = Math.hypot(ix - curX, iz - curZ);
    if (distToInt > 36) {
      if (!curOnBeltway) {
        return computeGridWaypoint(curX, curZ, ix === 0 ? 0 : Math.sign(ix) * 360, iz === 0 ? 0 : Math.sign(iz) * 360, laneOffset);
      }
      const shift = getRightLaneShift(ix - curX, iz - curZ, 6.5);
      return { wx: ix + shift.rx, wz: iz + shift.rz, onRoad: true, isBeltway: true };
    }
    const shift = getRightLaneShift(goalX - curX, goalZ - curZ, laneOffset);
    return { wx: goalX + shift.rx, wz: goalZ + shift.rz, onRoad: true, isBeltway: false };
  }

  // 3. Outer North Commercial Avenue (z = OUTER_NORTH_AVENUE_Z = -460)
  if (Math.abs(curZ - OUTER_NORTH_AVENUE_Z) < 16 && Math.abs(curX) < 358) {
    if (goalZ < -395 && Math.abs(goalX) < 360) {
      const dirX = goalX >= curX ? 1 : -1;
      return {
        wx: directDist < 16 ? goalX : curX + dirX * Math.min(48, Math.abs(goalX - curX) + 8),
        wz: OUTER_NORTH_AVENUE_Z + (dirX === 1 ? laneOffset : -laneOffset),
        onRoad: true,
        isBeltway: false,
      };
    }
    const connX = Math.abs(curX) < 60 ? 0 : curX > 0 ? 120 : -120;
    if (Math.abs(curX - connX) > 12) {
      const dirX = connX >= curX ? 1 : -1;
      return {
        wx: connX,
        wz: OUTER_NORTH_AVENUE_Z + (dirX === 1 ? laneOffset : -laneOffset),
        onRoad: true,
        isBeltway: false,
      };
    }
    return {
      wx: connX - laneOffset,
      wz: -360,
      onRoad: true,
      isBeltway: false,
    };
  }

  // 4. Outer East Ring Boulevard (x = OUTER_EAST_AVENUE_X = 450)
  if (Math.abs(curX - OUTER_EAST_AVENUE_X) < 16 && Math.abs(curZ) < 358) {
    if (goalX > 395 && Math.abs(goalZ) < 360) {
      const dirZ = goalZ >= curZ ? 1 : -1;
      return {
        wx: OUTER_EAST_AVENUE_X + (dirZ === 1 ? -laneOffset : laneOffset),
        wz: directDist < 16 ? goalZ : curZ + dirZ * Math.min(48, Math.abs(goalZ - curZ) + 8),
        onRoad: true,
        isBeltway: false,
      };
    }
    const connZ = Math.abs(curZ) < 60 ? 0 : curZ > 0 ? 120 : -120;
    if (Math.abs(curZ - connZ) > 12) {
      const dirZ = connZ >= curZ ? 1 : -1;
      return {
        wx: OUTER_EAST_AVENUE_X + (dirZ === 1 ? -laneOffset : laneOffset),
        wz: connZ,
        onRoad: true,
        isBeltway: false,
      };
    }
    return {
      wx: 360,
      wz: connZ - laneOffset,
      onRoad: true,
      isBeltway: false,
    };
  }

  // 5. Airport / Fort Apex Military Base gateway & internal base corridors (entry AND exit)
  if (
    goalX >= AIRPORT_ZONE.minX &&
    goalX <= AIRPORT_ZONE.maxX &&
    goalZ >= AIRPORT_ZONE.minZ &&
    curZ < 370
  ) {
    return computeGridWaypoint(curX, curZ, AIRPORT_ZONE.accessRoadX, 360, laneOffset);
  }

  const goalInBase =
    goalX >= MILITARY_BASE.minX &&
    goalX <= MILITARY_BASE.maxX &&
    goalZ >= MILITARY_BASE.minZ &&
    goalZ <= MILITARY_BASE.maxZ;
  const curInBase =
    curX >= MILITARY_BASE.minX - 6 &&
    curX <= MILITARY_BASE.maxX + 4 &&
    curZ >= MILITARY_BASE.minZ - 4 &&
    curZ <= MILITARY_BASE.maxZ + 4;

  if (goalInBase) {
    if (curX > -355) {
      return computeGridWaypoint(curX, curZ, -360, MILITARY_BASE.gateZ, laneOffset);
    }
    if (curX > MILITARY_BASE.gateX - 10) {
      return {
        wx: MILITARY_BASE.gateX - 14,
        wz: MILITARY_BASE.gateZ - 2.0,
        onRoad: true,
        isBeltway: false,
      };
    }
    // Inside Fort Apex navigating to target: use N-S main aisle x = -450 to clear barracks/armory
    if (Math.abs(goalZ - curZ) > 26 && (curZ < 168 || goalZ < 168) && Math.abs(curX + 450) > 12) {
      return {
        wx: -450,
        wz: curZ < 168 ? curZ : MILITARY_BASE.gateZ,
        onRoad: true,
        isBeltway: false,
      };
    }
    if (Math.abs(goalZ - curZ) > 22 && Math.abs(curX + 450) <= 14) {
      return {
        wx: -450,
        wz: goalZ,
        onRoad: true,
        isBeltway: false,
      };
    }
    return { wx: goalX, wz: goalZ, onRoad: true, isBeltway: false };
  }

  if (curInBase && !goalInBase) {
    // Route cleanly out through Fort Apex N-S spine (-450, 190) -> East Gate (-384, 190) -> (-356, 190)
    if (curZ < 168 && curX > -445) {
      return { wx: -450, wz: curZ, onRoad: true, isBeltway: false };
    }
    if (curX < -442 && Math.abs(curZ - MILITARY_BASE.gateZ) > 16) {
      return { wx: -450, wz: MILITARY_BASE.gateZ + 2.0, onRoad: true, isBeltway: false };
    }
    return {
      wx: -356,
      wz: MILITARY_BASE.gateZ + 2.5,
      onRoad: true,
      isBeltway: false,
    };
  }

  // 6. Direct sightline along same grid corridor or short terminal approach (< 26m)
  const nearCurX = nearestRoadCoord(curX);
  const nearCurZ = nearestRoadCoord(curZ);
  const onSameNS = Math.abs(curX - nearCurX) < 11 && Math.abs(goalX - nearCurX) < 12;
  const onSameEW = Math.abs(curZ - nearCurZ) < 11 && Math.abs(goalZ - nearCurZ) < 12;

  if (onSameNS) {
    const dirZ = goalZ >= curZ ? 1 : -1;
    const targetLaneX = nearCurX + (dirZ === 1 ? -laneOffset : laneOffset);
    return {
      wx: targetLaneX,
      wz: directDist < 16 ? goalZ : curZ + dirZ * Math.min(48, Math.abs(goalZ - curZ)),
      onRoad: true,
      isBeltway: false,
    };
  }

  if (onSameEW) {
    const dirX = goalX >= curX ? 1 : -1;
    const targetLaneZ = nearCurZ + (dirX === 1 ? laneOffset : -laneOffset);
    return {
      wx: directDist < 16 ? goalX : curX + dirX * Math.min(48, Math.abs(goalX - curX)),
      wz: targetLaneZ,
      onRoad: true,
      isBeltway: false,
    };
  }

  if (directDist < 26 && Math.abs(curX - nearCurX) > 11 && Math.abs(curZ - nearCurZ) > 11) {
    return { wx: goalX, wz: goalZ, onRoad: false, isBeltway: false };
  }

  // 7. Outer highway connector avenues along x=0 or z=0 (|u| in 360..580)
  if (Math.abs(curX) < 14 && Math.abs(curZ) > 365) {
    const dirZ = goalZ >= curZ ? 1 : -1;
    return {
      wx: dirZ === 1 ? -laneOffset : laneOffset,
      wz: curZ + dirZ * Math.min(55, Math.abs(goalZ - curZ) + 12),
      onRoad: true,
      isBeltway: false,
    };
  }
  if (Math.abs(curZ) < 14 && Math.abs(curX) > 365) {
    const dirX = goalX >= curX ? 1 : -1;
    return {
      wx: curX + dirX * Math.min(55, Math.abs(goalX - curX) + 12),
      wz: dirX === 1 ? laneOffset : -laneOffset,
      onRoad: true,
      isBeltway: false,
    };
  }

  return computeGridWaypoint(curX, curZ, goalX, goalZ, laneOffset);
}

function computeGridWaypoint(
  curX: number,
  curZ: number,
  goalX: number,
  goalZ: number,
  laneOffset: number
): RoadAwareWaypoint {
  const nearX = nearestRoadCoord(curX);
  const nearZ = nearestRoadCoord(curZ);
  const distToNS = Math.abs(curX - nearX);
  const distToEW = Math.abs(curZ - nearZ);

  const clampedGoalX = clampToGridCoord(goalX);
  const clampedGoalZ = clampToGridCoord(goalZ);
  const remX = Math.abs(clampedGoalX - curX);
  const remZ = Math.abs(clampedGoalZ - curZ);

  if (distToNS > 12 && distToEW > 12) {
    if (distToNS <= distToEW) {
      const dirZ = clampedGoalZ >= curZ ? 1 : -1;
      return {
        wx: nearX + (dirZ === 1 ? -laneOffset : laneOffset),
        wz: curZ + dirZ * 14,
        onRoad: false,
        isBeltway: false,
      };
    }
    const dirX = clampedGoalX >= curX ? 1 : -1;
    return {
      wx: curX + dirX * 14,
      wz: nearZ + (dirX === 1 ? laneOffset : -laneOffset),
      onRoad: false,
      isBeltway: false,
    };
  }

  const atIntersection = distToNS < 13.5 && distToEW < 13.5;
  if (atIntersection) {
    if (remX >= remZ && remX > 10) {
      const dirX = clampedGoalX >= nearX ? 1 : -1;
      const targetCrossX = nearestRoadCoord(nearX + dirX * 120);
      return {
        wx: Math.abs(targetCrossX - nearX) > 10 ? targetCrossX : nearX + dirX * 45,
        wz: nearZ + (dirX === 1 ? laneOffset : -laneOffset),
        onRoad: true,
        isBeltway: false,
      };
    }
    const dirZ = clampedGoalZ >= nearZ ? 1 : -1;
    const targetCrossZ = nearestRoadCoord(nearZ + dirZ * 120);
    return {
      wx: nearX + (dirZ === 1 ? -laneOffset : laneOffset),
      wz: Math.abs(targetCrossZ - nearZ) > 10 ? targetCrossZ : nearZ + dirZ * 45,
      onRoad: true,
      isBeltway: false,
    };
  }

  if (distToNS <= distToEW) {
    const dirZ = clampedGoalZ >= curZ ? 1 : -1;
    let crossZ = nearZ;
    if ((crossZ - curZ) * dirZ < 8) {
      crossZ = clampToGridCoord(nearZ + dirZ * 120);
    }
    return {
      wx: nearX + (dirZ === 1 ? -laneOffset : laneOffset),
      wz: crossZ,
      onRoad: true,
      isBeltway: false,
    };
  }

  const dirX = clampedGoalX >= curX ? 1 : -1;
  let crossX = nearX;
  if ((crossX - curX) * dirX < 8) {
    crossX = clampToGridCoord(nearX + dirX * 120);
  }
  return {
    wx: crossX,
    wz: nearZ + (dirX === 1 ? laneOffset : -laneOffset),
    onRoad: true,
    isBeltway: false,
  };
}

function computeCity2GridWaypoint(
  curX: number,
  curZ: number,
  goalX: number,
  goalZ: number,
  laneOffset: number
): RoadAwareWaypoint {
  const nearX = nearestCity2X(curX);
  const nearZ = nearestCity2Z(curZ);
  const distToNS = Math.abs(curX - nearX);
  const distToEW = Math.abs(curZ - nearZ);

  const clampedGoalX = clampToCity2X(goalX);
  const clampedGoalZ = clampToCity2Z(goalZ);
  const remX = Math.abs(clampedGoalX - curX);
  const remZ = Math.abs(clampedGoalZ - curZ);

  if (distToNS > 12 && distToEW > 12) {
    if (distToNS <= distToEW) {
      const dirZ = clampedGoalZ >= curZ ? 1 : -1;
      return {
        wx: nearX + (dirZ === 1 ? -laneOffset : laneOffset),
        wz: curZ + dirZ * 14,
        onRoad: false,
        isBeltway: false,
      };
    }
    const dirX = clampedGoalX >= curX ? 1 : -1;
    return {
      wx: curX + dirX * 14,
      wz: nearZ + (dirX === 1 ? laneOffset : -laneOffset),
      onRoad: false,
      isBeltway: false,
    };
  }

  const atIntersection = distToNS < 13.5 && distToEW < 13.5;
  if (atIntersection) {
    if (remX >= remZ && remX > 10) {
      const dirX = clampedGoalX >= nearX ? 1 : -1;
      const targetCrossX = nearestCity2X(nearX + dirX * 120);
      return {
        wx: Math.abs(targetCrossX - nearX) > 10 ? targetCrossX : nearX + dirX * 45,
        wz: nearZ + (dirX === 1 ? laneOffset : -laneOffset),
        onRoad: true,
        isBeltway: false,
      };
    }
    const dirZ = clampedGoalZ >= nearZ ? 1 : -1;
    const targetCrossZ = nearestCity2Z(nearZ + dirZ * 120);
    return {
      wx: nearX + (dirZ === 1 ? -laneOffset : laneOffset),
      wz: Math.abs(targetCrossZ - nearZ) > 10 ? targetCrossZ : nearZ + dirZ * 45,
      onRoad: true,
      isBeltway: false,
    };
  }

  if (distToNS <= distToEW) {
    const dirZ = clampedGoalZ >= curZ ? 1 : -1;
    let crossZ = nearZ;
    if ((crossZ - curZ) * dirZ < 8) {
      crossZ = clampToCity2Z(nearZ + dirZ * 120);
    }
    return {
      wx: nearX + (dirZ === 1 ? -laneOffset : laneOffset),
      wz: crossZ,
      onRoad: true,
      isBeltway: false,
    };
  }

  const dirX = clampedGoalX >= curX ? 1 : -1;
  let crossX = nearX;
  if ((crossX - curX) * dirX < 8) {
    crossX = clampToCity2X(nearX + dirX * 120);
  }
  return {
    wx: crossX,
    wz: nearZ + (dirX === 1 ? laneOffset : -laneOffset),
    onRoad: true,
    isBeltway: false,
  };
}

/**
 * Forward lookahead + lateral avoidance for emergency & patrol vehicles.
 * When `emergencyPriority` is false (non-emergency routine patrol), the unit keeps
 * strictly inside its lane (`avoidBias = 0`) and slows smoothly behind civilian cars
 * without weaving, overtaking, or pushing through queues.
 */
export function computeTrafficAvoidance(
  x: number,
  y: number,
  z: number,
  yaw: number,
  halfW: number,
  selfObstacleId: number,
  vehicleObstacles: ReadonlyArray<DynamicVehicleObstacle>,
  ignoreObstacleId = -1,
  emergencyPriority = true
): TrafficAvoidanceResult {
  let avoidBias = 0;
  let speedCap = 999;
  if (vehicleObstacles.length === 0) return { avoidBias, speedCap };

  const fwdX = Math.sin(yaw);
  const fwdZ = Math.cos(yaw);
  // Right-hand side vector in (+Z fwd, -X right) frame: (-fwdZ, fwdX)
  const rightX = -fwdZ;
  const rightZ = fwdX;

  for (let o = 0; o < vehicleObstacles.length; o++) {
    const obs = vehicleObstacles[o];
    if (obs.id === selfObstacleId || obs.id === ignoreObstacleId) continue;
    if (Math.abs(obs.y - y) > 2.2) continue;

    const dx = obs.x - x;
    const dz = obs.z - z;
    if (Math.abs(dx) > 34 || Math.abs(dz) > 34) continue;

    const ahead = dx * fwdX + dz * fwdZ;
    if (ahead <= 0.35 || ahead > 31) continue;

    // side > 0 means obstacle sits to our RIGHT; side < 0 means obstacle sits to our LEFT
    const side = dx * rightX + dz * rightZ;
    const clearance = halfW + obs.halfW + (emergencyPriority ? 1.35 : 0.95);
    if (Math.abs(side) < clearance) {
      if (emergencyPriority) {
        // Favor passing slightly RIGHT toward right shoulder unless civilian already yielded right (side > 0.45)
        // Never swerve sharply across yellow lines into oncoming traffic (clamp -0.45..+0.38)
        const passDir = side > 0.45 ? 1 : -1;
        const urgency = (28 - Math.min(28, ahead)) / 28;
        avoidBias += passDir * urgency * (passDir < 0 ? 0.52 : 0.42);

        if (ahead < 22.0 && Math.abs(side) < clearance * 0.94) {
          const safeDist = Math.max(0, ahead - (obs.halfL + 4.4));
          const kinCap = Math.sqrt(2 * 8.2 * safeDist);
          if (ahead < obs.halfL + 4.6) {
            speedCap = 0;
          } else {
            speedCap = Math.min(speedCap, Math.max(0, Math.min(kinCap, obs.speed * 0.92 + 0.8)));
          }
        }
      } else {
        // Non-emergency patrol: remain strictly in right-hand lane behind civilians and brake cleanly
        if (ahead < 21.0) {
          const safeDist = Math.max(0, ahead - (obs.halfL + 4.8));
          const kinCap = Math.sqrt(2 * 7.8 * safeDist);
          if (ahead < obs.halfL + 5.0) {
            speedCap = 0;
          } else {
            speedCap = Math.min(speedCap, Math.max(0, Math.min(kinCap, obs.speed * 0.88)));
          }
        }
      }
    }
  }

  return {
    avoidBias: emergencyPriority ? Math.max(-0.48, Math.min(0.38, avoidBias)) : 0,
    speedCap,
  };
}

/**
 * Snaps any world/map teleport target (x, z) onto the nearest paved road's right-hand
 * travel lane with matching forward orientation (`yaw`) and continuous ground height (`y`).
 */
export function snapTeleportToRightHandRoad(
  x: number,
  z: number
): { x: number; z: number; yaw: number; y: number } {
  // 1. Civic Plaza roundabout
  if (Math.hypot(x, z) < 33) {
    const ang = Math.atan2(z, x);
    const r = 21.5;
    const sx = Math.cos(ang) * r;
    const sz = Math.sin(ang) * r;
    const yaw = Math.atan2(Math.sin(ang), -Math.cos(ang));
    const y = WorldElevation.getGroundHeight(sx, sz, 0.25).y;
    return { x: sx, z: sz, yaw, y };
  }

  // 2. Under-Highway roundabouts (strictly ground-level interchange rings)
  for (let i = 0; i < UNDER_HW_ROUNDABOUTS.length; i++) {
    const rb = UNDER_HW_ROUNDABOUTS[i];
    const dx = x - rb.cx;
    const dz = z - rb.cz;
    const dist = Math.hypot(dx, dz);
    if (dist < 30 && dist > 3) {
      const ang = Math.atan2(dz, dx);
      const r = 20.5;
      const sx = rb.cx + Math.cos(ang) * r;
      const sz = rb.cz + Math.sin(ang) * r;
      const yaw = Math.atan2(Math.sin(ang), -Math.cos(ang));
      const y = WorldElevation.getGroundHeight(sx, sz, 0.1).y;
      return { x: sx, z: sz, yaw, y };
    }
  }

  let bestDistSq = Infinity;
  let best = { x, z, yaw: 0, prevHint: 0.25 };

  const consider = (cx: number, cz: number, yaw: number, prevHint = 0.25) => {
    const dSq = (cx - x) * (cx - x) + (cz - z) * (cz - z);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = { x: cx, z: cz, yaw, prevHint };
    }
  };

  // 3. City Grid NS/EW streets + central x=0/z=0 Beltway connectors
  for (let i = 0; i < ROAD_COORDS.length; i++) {
    const rc = ROAD_COORDS[i];
    const span = rc === 0 ? 520 : 360;

    // NS street x = rc (exclude Civic Plaza core & Under-HW roundabouts)
    let pz = Math.max(-span, Math.min(span, z));
    if (rc === 0 && Math.abs(pz) < 30) pz = pz >= 0 ? 34 : -34;
    const nsDir: 1 | -1 = x <= rc ? 1 : -1;
    const nsLaneX = rc + (nsDir === 1 ? -4.5 : 4.5);
    const nsYaw = nsDir === 1 ? 0 : Math.PI;
    const nsFlyover = rc === 120 && Math.abs(pz) < 76;
    consider(nsLaneX, pz, nsYaw, nsFlyover ? 8.0 : 0.25);

    // EW street z = rc
    let px = Math.max(-span, Math.min(span, x));
    if (rc === 0 && Math.abs(px) < 30) px = px >= 0 ? 34 : -34;
    const ewDir: 1 | -1 = z >= rc ? 1 : -1;
    const ewLaneZ = rc + (ewDir === 1 ? 4.5 : -4.5);
    const ewYaw = ewDir === 1 ? Math.PI / 2 : -Math.PI / 2;
    const ewFlyover = rc === -120 && Math.abs(px) < 76;
    consider(px, ewLaneZ, ewYaw, ewFlyover ? 8.0 : 0.25);
  }

  // 4. Outer North Avenue & connector stems
  {
    const px = Math.max(-355, Math.min(355, x));
    const dir: 1 | -1 = z >= OUTER_NORTH_AVENUE_Z ? 1 : -1;
    consider(px, OUTER_NORTH_AVENUE_Z + (dir === 1 ? 4.5 : -4.5), dir === 1 ? Math.PI / 2 : -Math.PI / 2);
    const northStems = [-240, -120, 120, 240];
    for (let i = 0; i < northStems.length; i++) {
      const sx = northStems[i];
      const pz = Math.max(OUTER_NORTH_AVENUE_Z, Math.min(-360, z));
      const sDir: 1 | -1 = x <= sx ? 1 : -1;
      consider(sx + (sDir === 1 ? -4.5 : 4.5), pz, sDir === 1 ? 0 : Math.PI);
    }
  }

  // 5. Outer East Avenue & connector stems
  {
    const pz = Math.max(-355, Math.min(355, z));
    const dir: 1 | -1 = x <= OUTER_EAST_AVENUE_X ? 1 : -1;
    consider(OUTER_EAST_AVENUE_X + (dir === 1 ? -4.5 : 4.5), pz, dir === 1 ? 0 : Math.PI);
    const eastStems = [-240, -120, 120, 240];
    for (let i = 0; i < eastStems.length; i++) {
      const sz = eastStems[i];
      const px = Math.max(360, Math.min(OUTER_EAST_AVENUE_X, x));
      const eDir: 1 | -1 = z >= sz ? 1 : -1;
      consider(px, sz + (eDir === 1 ? 4.5 : -4.5), eDir === 1 ? Math.PI / 2 : -Math.PI / 2);
    }
  }

  // 6. Airport access road & apron/runway
  if (z > 350 && x > 30 && x < 370) {
    if (z <= AIRPORT_ZONE.minZ + 12) {
      const dir: 1 | -1 = x <= AIRPORT_ZONE.accessRoadX ? 1 : -1;
      consider(
        AIRPORT_ZONE.accessRoadX + (dir === 1 ? -4.5 : 4.5),
        Math.max(360, Math.min(AIRPORT_ZONE.minZ + 10, z)),
        dir === 1 ? 0 : Math.PI
      );
    } else {
      const apZ = Math.max(AIRPORT_ZONE.minZ + 18, Math.min(AIRPORT_ZONE.runwayZ, z));
      const apX = Math.max(AIRPORT_ZONE.minX + 24, Math.min(AIRPORT_ZONE.maxX - 24, x));
      consider(apX, apZ, Math.PI / 2);
    }
  }

  // 7. Fort Apex Gate Approach Road & Internal Spine
  if (x <= -364 && Math.abs(z - MILITARY_BASE.gateZ) <= 14) {
    if (x >= MILITARY_BASE.gateX - 2) {
      const sx = Math.max(MILITARY_BASE.gateX + 4, Math.min(-368, x));
      const sz = MILITARY_BASE.gateZ - 4.5;
      return {
        x: sx,
        z: sz,
        yaw: -Math.PI / 2,
        y: WorldElevation.getGroundHeight(sx, sz, 0.25).y,
      };
    }
  }
  if (x <= -355 && z >= MILITARY_BASE.minZ && z <= MILITARY_BASE.maxZ) {
    if (x >= MILITARY_BASE.gateX - 2) {
      const px = Math.max(MILITARY_BASE.gateX + 4, Math.min(-360, x));
      consider(px, MILITARY_BASE.gateZ - 4.5, -Math.PI / 2);
    } else {
      const pz = Math.max(MILITARY_BASE.minZ + 32, Math.min(MILITARY_BASE.maxZ - 28, z));
      const dir: 1 | -1 = x <= -450 ? 1 : -1;
      consider(-450 + (dir === 1 ? -4.5 : 4.5), pz, dir === 1 ? 0 : Math.PI);
    }
  }

  // 8. Beltway Ring Highway (inner & outer right-hand carriageways, City 1 only)
  if (z >= -630 && (Math.abs(x) > 475 || Math.abs(z) > 475)) {
    const hwDist = findClosestHighwayDist(x, z);
    const sCw = sampleHighwayLoopDist(hwDist, 7.5, 1);
    const sCcw = sampleHighwayLoopDist(hwDist, 7.5, -1);
    consider(sCw.x, sCw.z, sCw.yaw, 7.5);
    consider(sCcw.x, sCcw.z, sCcw.yaw, 7.5);
  }

  // 8B. North Interstate Highway (x = 0, z in [NORTH_HWY_Z_END..NORTH_HWY_Z_START])
  if (z <= -595 && z >= -1668 && Math.abs(x) <= 70) {
    const hz = Math.max(NORTH_HWY_Z_END + 2, Math.min(NORTH_HWY_Z_START - 2, z));
    const dir: 1 | -1 = x <= 0 ? 1 : -1;
    const hx = dir === 1 ? -8.5 : 8.5;
    const hElev = evalNorthHighwayElevation(hx, hz) ?? 0.25;
    consider(hx, hz, dir === 1 ? 0 : Math.PI, hElev);
  }

  // 8C. Northbay City (City 2) Grid Streets
  if (z <= -1640) {
    for (let i = 0; i < CITY2_ROAD_X.length; i++) {
      const rx = CITY2_ROAD_X[i];
      let pz = Math.max(CITY2_ROAD_Z[0], Math.min(CITY2_ROAD_Z[CITY2_ROAD_Z.length - 1], z));
      if (rx === 0 && Math.abs(pz - CITY2_GATEWAY_Z) < 30) pz = CITY2_GATEWAY_Z - 34;
      const nsDir: 1 | -1 = x <= rx ? 1 : -1;
      consider(rx + (nsDir === 1 ? -4.5 : 4.5), pz, nsDir === 1 ? 0 : Math.PI, 0.25);
    }
    for (let i = 0; i < CITY2_ROAD_Z.length; i++) {
      const rz = CITY2_ROAD_Z[i];
      let px = Math.max(CITY2_ROAD_X[0], Math.min(CITY2_ROAD_X[CITY2_ROAD_X.length - 1], x));
      if (rz === CITY2_GATEWAY_Z && Math.abs(px) < 30) px = px >= 0 ? 34 : -34;
      const ewDir: 1 | -1 = z >= rz ? 1 : -1;
      consider(px, rz + (ewDir === 1 ? 4.5 : -4.5), ewDir === 1 ? Math.PI / 2 : -Math.PI / 2, 0.25);
    }

    // Northbay Regional Airport (access road + runway/apron)
    if (z <= -2150 && x >= 10 && x <= 340) {
      if (z >= CITY2_AIRPORT_ZONE.maxZ - 12) {
        const dir: 1 | -1 = x <= CITY2_AIRPORT_ZONE.accessRoadX ? 1 : -1;
        consider(
          CITY2_AIRPORT_ZONE.accessRoadX + (dir === 1 ? -4.5 : 4.5),
          Math.max(CITY2_AIRPORT_ZONE.maxZ - 10, Math.min(-2160, z)),
          dir === 1 ? 0 : Math.PI,
          0.25
        );
      } else {
        const apX = Math.max(CITY2_AIRPORT_ZONE.minX + 24, Math.min(CITY2_AIRPORT_ZONE.maxX - 24, x));
        const apZ = Math.max(CITY2_AIRPORT_ZONE.runwayZ, Math.min(CITY2_AIRPORT_ZONE.maxZ - 16, z));
        consider(apX, apZ, Math.PI / 2, 0.25);
      }
    }

    // Northbay Mile Dragway (staging/strip lane & return lane)
    if (x <= -120 && x >= -320 && z <= -2140 && z >= DRAG_STRIP_ZONE.minZ - 20) {
      const dz = Math.max(DRAG_STRIP_ZONE.shutdownEndZ + 15, Math.min(DRAG_STRIP_ZONE.startZ - 4, z));
      if (x <= DRAG_STRIP_ZONE.returnLaneX + 12) {
        consider(DRAG_STRIP_ZONE.returnLaneX, dz, 0, 0.25);
      } else {
        const laneOff = x <= DRAG_STRIP_ZONE.laneCenterX ? -3.5 : 3.5;
        consider(DRAG_STRIP_ZONE.laneCenterX + laneOff, dz, Math.PI, 0.25);
      }
    }
  }

  // 9. Curved Parkways, Dirt Loops, Racetrack & Suburban Loops (3.1m right-hand lane)
  for (let r = 0; r < CURVED_ROAD_SPECS.length; r++) {
    const pts = CURVED_ROAD_SPECS[r].points;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i].x;
      const az = pts[i].z;
      const bx = pts[i + 1].x;
      const bz = pts[i + 1].z;
      const abx = bx - ax;
      const abz = bz - az;
      const abLenSq = abx * abx + abz * abz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / abLenSq));
      const px = ax + abx * t;
      const pz = az + abz * t;
      const len = Math.sqrt(abLenSq);
      const txFwd = abx / len;
      const tzFwd = abz / len;
      const rxFwd = -tzFwd;
      const rzFwd = txFwd;
      const sideDot = (x - px) * rxFwd + (z - pz) * rzFwd;
      const dir: 1 | -1 = sideDot >= 0 ? 1 : -1;
      const tx = txFwd * dir;
      const tz = tzFwd * dir;
      const rx = -tz;
      const rz = tx;
      consider(px + rx * 3.1, pz + rz * 3.1, Math.atan2(tx, tz), 6.0);
    }
  }

  const y = WorldElevation.getGroundHeight(best.x, best.z, best.prevHint).y;
  return { x: best.x, z: best.z, yaw: best.yaw, y };
}

export interface GpsRouteOutput {
  points: Array<{ x: number; z: number }>;
  totalDistM: number;
  nextTurnDistM: number;
  nextTurnType: 'straight' | 'left' | 'right' | 'u_turn' | 'arrived';
  instruction: string;
}

export function computeGpsNavigationRoute(
  startX: number,
  startZ: number,
  playerYaw: number,
  goalX: number,
  goalZ: number,
  goalLabel?: string
): GpsRouteOutput {
  const directDist = Math.hypot(goalX - startX, goalZ - startZ);
  if (directDist < 18) {
    return {
      points: [{ x: startX, z: startZ }, { x: goalX, z: goalZ }],
      totalDistM: directDist,
      nextTurnDistM: directDist,
      nextTurnType: 'arrived',
      instruction: `Arriving at ${goalLabel || 'Destination'}`,
    };
  }

  const pts: Array<{ x: number; z: number }> = [{ x: startX, z: startZ }];

  const getRegion = (z: number): 'city1' | 'countryside' | 'city2' => {
    if (z > -580) return 'city1';
    if (z > -1640) return 'countryside';
    return 'city2';
  };

  const startRegion = getRegion(startZ);
  const goalRegion = getRegion(goalZ);

  if (startRegion === 'city1' && goalRegion === 'city1') {
    const sNearX = nearestRoadCoord(startX);
    const sNearZ = nearestRoadCoord(startZ);
    const gNearX = nearestRoadCoord(goalX);
    const gNearZ = nearestRoadCoord(goalZ);

    if (Math.abs(startX - sNearX) < Math.abs(startZ - sNearZ)) {
      pts.push({ x: sNearX, z: startZ });
      pts.push({ x: sNearX, z: gNearZ });
      pts.push({ x: gNearX, z: gNearZ });
    } else {
      pts.push({ x: startX, z: sNearZ });
      pts.push({ x: gNearX, z: sNearZ });
      pts.push({ x: gNearX, z: gNearZ });
    }
  } else if (startRegion === 'city2' && goalRegion === 'city2') {
    const sNearX = nearestCity2X(startX);
    const sNearZ = nearestCity2Z(startZ);
    const gNearX = nearestCity2X(goalX);
    const gNearZ = nearestCity2Z(goalZ);

    pts.push({ x: sNearX, z: startZ });
    pts.push({ x: sNearX, z: gNearZ });
    pts.push({ x: gNearX, z: gNearZ });
  } else {
    // Inter-city or Countryside corridor along North Interstate Highway (x = 0)
    if (startRegion === 'city1') {
      const sNearX = nearestRoadCoord(startX);
      pts.push({ x: sNearX, z: startZ });
      pts.push({ x: sNearX, z: -480 });
      pts.push({ x: 0, z: -480 });
      pts.push({ x: 0, z: -540 });
    } else if (startRegion === 'city2') {
      const sNearX = nearestCity2X(startX);
      pts.push({ x: sNearX, z: startZ });
      pts.push({ x: sNearX, z: -1680 });
      pts.push({ x: 0, z: -1680 });
    } else {
      // Starting in countryside
      pts.push({ x: 0, z: Math.max(-1620, Math.min(-620, startZ)) });
    }

    if (goalRegion === 'countryside') {
      pts.push({ x: 0, z: -1080 }); // Countryside interchange
      if (Math.abs(goalX) > 45) {
        pts.push({ x: goalX > 0 ? 120 : -120, z: -1080 });
      }
    } else if (goalRegion === 'city2') {
      pts.push({ x: 0, z: -1080 });
      pts.push({ x: 0, z: -1680 }); // Gateway roundabout
      const gNearX = nearestCity2X(goalX);
      const gNearZ = nearestCity2Z(goalZ);
      pts.push({ x: gNearX, z: -1680 });
      pts.push({ x: gNearX, z: gNearZ });
    } else {
      // Goal is City 1
      pts.push({ x: 0, z: -1080 });
      pts.push({ x: 0, z: -540 });
      pts.push({ x: 0, z: -480 });
      const gNearX = nearestRoadCoord(goalX);
      const gNearZ = nearestRoadCoord(goalZ);
      pts.push({ x: gNearX, z: -480 });
      pts.push({ x: gNearX, z: gNearZ });
    }
  }

  pts.push({ x: goalX, z: goalZ });

  // Clean redundant co-linear points
  const cleaned: Array<{ x: number; z: number }> = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = cleaned[cleaned.length - 1];
    const cur = pts[i];
    if (Math.hypot(cur.x - prev.x, cur.z - prev.z) > 4) {
      cleaned.push(cur);
    }
  }

  let totalDistM = 0;
  for (let i = 0; i < cleaned.length - 1; i++) {
    totalDistM += Math.hypot(cleaned[i + 1].x - cleaned[i].x, cleaned[i + 1].z - cleaned[i].z);
  }

  // Calculate first leg maneuver
  let nextTurnDistM = Math.hypot(cleaned[1].x - startX, cleaned[1].z - startZ);
  let nextLegYaw = Math.atan2(cleaned[1].x - startX, cleaned[1].z - startZ);
  let yawDiff = nextLegYaw - playerYaw;
  while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
  while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

  let nextTurnType: GpsRouteOutput['nextTurnType'] = 'straight';
  let instruction = `Continue ${Math.round(totalDistM)}m to ${goalLabel || 'Waypoint'}`;

  if (Math.abs(yawDiff) > 2.35) {
    nextTurnType = 'u_turn';
    instruction = `Make a U-Turn toward ${goalLabel || 'Waypoint'}`;
  } else if (yawDiff > 0.45) {
    nextTurnType = 'right';
    instruction = `Turn Right in ${Math.round(nextTurnDistM)}m`;
  } else if (yawDiff < -0.45) {
    nextTurnType = 'left';
    instruction = `Turn Left in ${Math.round(nextTurnDistM)}m`;
  } else {
    nextTurnType = 'straight';
    instruction = `Continue straight for ${Math.round(nextTurnDistM)}m`;
  }

  return {
    points: cleaned,
    totalDistM,
    nextTurnDistM,
    nextTurnType,
    instruction,
  };
}

