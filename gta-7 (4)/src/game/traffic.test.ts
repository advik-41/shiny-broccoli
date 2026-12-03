import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  CRASH_DESPAWN_SECONDS,
  SLIP_RAMP_CACHES,
  SUBURB_RIGHT_LANE_OFFSET,
  TrafficAndPedManager,
  computeGridIntersectionTurn,
  isFlyoverNoTurnIntersection,
  resolveVehicleCapsulePair,
  sampleOpenSplineAtDist,
  sampleQuadraticBezierTurn,
  shouldYieldRoundaboutLookRight,
} from './trafficAndPeds';
import {
  computeRoadAwareTarget,
  computeTrafficAvoidance,
  isStoppedAtRedLight,
  snapTeleportToRightHandRoad,
} from './roadNav';
import { HIGHWAY_COORD, MILITARY_BASE, OUTER_EAST_AVENUE_X, OUTER_NORTH_AVENUE_Z } from './catalog';
import { ProceduralPBR } from './pbrTextures';
import { HIGHWAY_SLIP_RAMPS, evalBeltwayElevation } from './worldElevation';

test('Traffic constants enforce right-hand suburb lanes and 60s post-crash despawn', () => {
  assert.equal(SUBURB_RIGHT_LANE_OFFSET, 3.1);
  assert.equal(CRASH_DESPAWN_SECONDS, 60.0);
});

test('resolveVehicleCapsulePair separates overlapping parallel vehicles cleanly in one pass', () => {
  const carA = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vz: 0,
    yaw: 0,
    halfW: 0.96,
    halfL: 2.35,
    mass: 1600,
  };
  const carB = {
    x: 0.6,
    y: 0,
    z: 1.5,
    vx: 0,
    vz: 0,
    yaw: 0,
    halfW: 0.96,
    halfL: 2.35,
    mass: 1600,
  };

  // Even at 0 relative velocity, capsule collision must push overlapping cars apart in 1 pass
  const res = resolveVehicleCapsulePair(carA, carB, false);
  assert.equal(res.collided, true);
  assert.ok(res.overlap > 0);
  assert.ok(Math.hypot(carB.x - carA.x, carB.z - carA.z) > Math.hypot(0.6, 1.5));

  const after = resolveVehicleCapsulePair(carA, carB, false);
  assert.equal(after.collided, false);
});

test('computeGridIntersectionTurn produces right-hand lanes for both right and left turns', () => {
  const rightTurn = computeGridIntersectionTurn('NS', 1, 120, true);
  assert.equal(rightTurn.newAxis, 'EW');
  assert.equal(rightTurn.newDir, -1);
  assert.equal(rightTurn.newLaneCoord, 115.5);

  const leftTurn = computeGridIntersectionTurn('NS', 1, 120, false);
  assert.equal(leftTurn.newAxis, 'EW');
  assert.equal(leftTurn.newDir, 1);
  assert.equal(leftTurn.newLaneCoord, 124.5);
});

test('isFlyoverNoTurnIntersection bans turns at both flyover intersections from all approaches', () => {
  assert.equal(isFlyoverNoTurnIntersection('NS', 120, 0), true);
  assert.equal(isFlyoverNoTurnIntersection('EW', 0, 120), true);
  assert.equal(isFlyoverNoTurnIntersection('EW', -120, 0), true);
  assert.equal(isFlyoverNoTurnIntersection('NS', 0, -120), true);
  assert.equal(isFlyoverNoTurnIntersection('NS', 120, 120), false);
  assert.equal(isFlyoverNoTurnIntersection('EW', 120, 0), false);
});

test('roundabout look-right yield, Quadratic Bezier turns, and highway slip-ramp spline sampling work smoothly', () => {
  // Approaching from South (-4.5, 31) while circulating car approaches from right-side West (-21, 5)
  assert.equal(shouldYieldRoundaboutLookRight(-4.5, 31, [{ x: -21, z: 5 }]), true);
  // Car already past entry downstream on East (+21, 5) must NOT block entry
  assert.equal(shouldYieldRoundaboutLookRight(-4.5, 31, [{ x: 21, z: 5 }]), false);

  // Smooth corner Bezier turn from Southbound->Westbound right turn
  const mid = sampleQuadraticBezierTurn(-4.5, 108, -4.5, 115.5, -12, 115.5, 0.5);
  assert.ok(mid.x < -4.5 && mid.x > -12);
  assert.ok(mid.z > 108 && mid.z < 115.5);

  const ramp = HIGHWAY_SLIP_RAMPS[0];
  const cumLen = [0];
  let total = 0;
  for (let i = 1; i < ramp.points.length; i++) {
    total += Math.hypot(ramp.points[i].x - ramp.points[i - 1].x, ramp.points[i].z - ramp.points[i - 1].z);
    cumLen.push(total);
  }
  const s = sampleOpenSplineAtDist({ points: ramp.points, cumLen, totalLen: total }, total * 0.5, 3.0, 1);
  assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z) && Number.isFinite(s.yaw));
});

test('computeTrafficAvoidance holds single-file lane behind traffic when non-emergency and weaves only in emergencies', () => {
  const leadCar = [
    {
      id: 1,
      kind: 'traffic' as const,
      x: 4.5,
      y: 0,
      z: 62,
      yaw: 0,
      halfW: 0.96,
      halfL: 2.35,
      height: 1.5,
      speed: 8,
      mass: 1600,
    },
  ];

  const nonEmerg = computeTrafficAvoidance(4.5, 0, 50, 0, 1.0, 999, leadCar, -1, false);
  const emerg = computeTrafficAvoidance(4.5, 0, 50, 0, 1.0, 999, leadCar, -1, true);
  assert.equal(nonEmerg.avoidBias, 0, 'Non-emergency vehicle must stay single-file behind blocking queue');
  assert.ok(nonEmerg.speedCap < 10, 'Non-emergency vehicle must slow down behind ahead car');
  assert.notEqual(emerg.avoidBias, 0, 'Active emergency vehicle must weave to pass civilian car');
});

test('isStoppedAtRedLight enforces red signals at ±360 perimeter and outer North/East avenues', () => {
  // Approaching z = 360 intersection heading South (+Z, yaw=0) with NS = RED
  assert.equal(isStoppedAtRedLight(-4.5, 342, 0, 'RED', 'GREEN'), true);
  // Outer North Avenue heading East (+X, yaw=PI/2) approaching x=120 with EW = RED
  assert.equal(isStoppedAtRedLight(100, OUTER_NORTH_AVENUE_Z + 4.5, Math.PI / 2, 'GREEN', 'RED'), true);
  // Outer East Avenue heading South (+Z, yaw=0) approaching z=120 with NS = RED
  assert.equal(isStoppedAtRedLight(OUTER_EAST_AVENUE_X - 4.5, 100, 0, 'RED', 'GREEN'), true);
  // Green signal allows proceeding
  assert.equal(isStoppedAtRedLight(-4.5, 342, 0, 'GREEN', 'RED'), false);
});

test('Traffic CPUs make 90-degree turns at road ends instead of U-turning and road-aware police route through Fort Apex gate', () => {
  const scene = new THREE.Scene();
  const pbr = new ProceduralPBR();
  const mgr = new TrafficAndPedManager(scene, pbr, [], true);
  const agents = (mgr as unknown as {
    agents: Array<{
      id: number;
      kind: 'grid' | 'highway' | 'suburb';
      axis: 'NS' | 'EW';
      laneCoord: number;
      dir: 1 | -1;
      x: number;
      y: number;
      z: number;
      yaw: number;
      speed: number;
      stunTimer: number;
      rolledOver: boolean;
      turnCooldown: number;
      lastCrossCoord: number;
      laneShift: number;
      rbState: 'none' | 'orbit';
      turnArc: { active: boolean };
      slipTransition: { active: boolean };
    }>;
  }).agents;

  // Position agent 0 right before South end of grid road x = -120 at z = 345 heading South (+1)
  const a0 = agents[0];
  a0.kind = 'grid';
  a0.axis = 'NS';
  a0.laneCoord = -124.5;
  a0.dir = 1;
  a0.x = -124.5;
  a0.y = 0;
  a0.z = 345;
  a0.yaw = 0;
  a0.speed = 11;
  a0.stunTimer = 0;
  a0.rolledOver = false;
  a0.turnCooldown = 0;
  a0.lastCrossCoord = 240;
  a0.laneShift = 0;
  a0.rbState = 'none';
  a0.turnArc.active = false;
  a0.slipTransition.active = false;

  // Step toward z = 360 dead-end -> must enter turnArc onto EW road z=360, never flip dir = -1 on NS
  for (let i = 0; i < 35; i++) {
    mgr.update(0.05, -200, -200, 12, 160, [{ axis: 'NS', state: 'GREEN' }, { axis: 'EW', state: 'GREEN' }] as never, [], []);
  }
  assert.ok(
    a0.turnArc.active || (a0.axis as string) === 'EW',
    `Expected road-end agent to turn onto z=360 EW street instead of U-turning (axis=${a0.axis}, dir=${a0.dir}, z=${a0.z.toFixed(1)})`
  );

  // Police road-aware navigation entering and exiting Fort Apex uses East Gate (-384, 190)
  const entryWp = computeRoadAwareTarget(-365, 190, MILITARY_BASE.centerX, MILITARY_BASE.centerZ, 4.5);
  assert.ok(entryWp.wx < MILITARY_BASE.gateX, `Expected gate entry waypoint west of gateX, got ${entryWp.wx}`);
  assert.ok(Math.abs(entryWp.wz - MILITARY_BASE.gateZ) < 6);

  const exitWp = computeRoadAwareTarget(-490, 240, -180, 60, 4.5);
  assert.ok(exitWp.wx >= -455 && Math.abs(exitWp.wz - MILITARY_BASE.gateZ) < 12);
});

test('snapTeleportToRightHandRoad places vehicles in right-hand lanes with forward yaw across city and Beltway turns', () => {
  // West of road x = 0 -> Southbound (+Z) right lane is x = -4.5, yaw = 0
  const nsSouth = snapTeleportToRightHandRoad(-6, 150);
  assert.ok(Math.abs(nsSouth.x - (-4.5)) < 0.1);
  assert.ok(Math.abs(nsSouth.yaw) < 0.05);

  // East of road x = 0 -> Northbound (-Z) right lane is x = +4.5, yaw = PI
  const nsNorth = snapTeleportToRightHandRoad(6, 150);
  assert.ok(Math.abs(nsNorth.x - 4.5) < 0.1);
  assert.ok(Math.abs(Math.abs(nsNorth.yaw) - Math.PI) < 0.05);

  // Beltway NE corner click snaps cleanly onto Beltway right-hand lane matching deck height (0.25m, not terrain 0m)
  const hwCorner = snapTeleportToRightHandRoad(HIGHWAY_COORD, -HIGHWAY_COORD);
  const expectedCornerY = evalBeltwayElevation(hwCorner.x, hwCorner.z);
  assert.ok(expectedCornerY !== null && Math.abs(hwCorner.y - expectedCornerY) < 0.04, `Expected Beltway corner snap y=${expectedCornerY}, got ${hwCorner.y}`);
  assert.ok(hwCorner.x > 520 && hwCorner.z < -520);
  // Overpass bridge span just outside 30m roundabout radius snaps to y=7.0m deck
  const hwBridge = snapTeleportToRightHandRoad(35, -HIGHWAY_COORD);
  assert.ok(hwBridge.y >= 6.95, `Expected Beltway overpass bridge snap y >= 6.95, got ${hwBridge.y}`);
  const fwdDot = Math.sin(hwCorner.yaw) * Math.sin(hwCorner.yaw) + Math.cos(hwCorner.yaw) * Math.cos(hwCorner.yaw);
  assert.ok(Math.abs(fwdDot - 1) < 0.001);

  // North Interstate Highway & Countryside bridge snap (outside 30m ground roundabout ring) places cars in right-hand lane at deck height
  const nhSouth = snapTeleportToRightHandRoad(-6, -1200);
  assert.ok(Math.abs(nhSouth.x - -8.5) < 0.2 && Math.abs(nhSouth.yaw) < 0.05);
  const nhBridge = snapTeleportToRightHandRoad(4, -1115);
  assert.ok(nhBridge.y >= 6.95 && Math.abs(nhBridge.x - 8.5) < 0.2, `Expected Countryside North Hwy bridge snap y>=6.95, got ${nhBridge.y}`);

  // Northbay City 2 Grid snap places cars on City 2 right-hand lane
  const c2Snap = snapTeleportToRightHandRoad(116, -1920);
  assert.ok(Math.abs(c2Snap.x - 115.5) < 0.5 && c2Snap.z < -1660);
});

test('Under-Highway Roundabouts and slip ramps route CPUs continuously onto matching Beltway lanes with zero teleports', () => {
  const onRamps = SLIP_RAMP_CACHES.filter((r) => r.isOutboundOnRamp);
  const offRamps = SLIP_RAMP_CACHES.filter((r) => !r.isOutboundOnRamp);
  const beltwayOn = onRamps.filter((r) => r.spec.interchangeId !== 'countryside');
  const beltwayOff = offRamps.filter((r) => r.spec.interchangeId !== 'countryside');
  const countryOn = onRamps.filter((r) => r.spec.interchangeId === 'countryside');
  const countryOff = offRamps.filter((r) => r.spec.interchangeId === 'countryside');
  assert.equal(beltwayOn.length, 8, 'Must have 8 Beltway outbound ON-ramps (2 per interchange)');
  assert.equal(beltwayOff.length, 8, 'Must have 8 Beltway inbound OFF-ramps (2 per interchange)');
  assert.equal(countryOn.length, 2, 'Must have 2 Countryside outbound ON-ramps');
  assert.equal(countryOff.length, 2, 'Must have 2 Countryside inbound OFF-ramps');
  assert.equal(onRamps.length, 10);
  assert.equal(offRamps.length, 10);

  const scene = new THREE.Scene();
  const pbr = new ProceduralPBR();
  const mgr = new TrafficAndPedManager(scene, pbr, [], true);
  const agents = (mgr as unknown as {
    agents: Array<{
      id: number;
      kind: 'grid' | 'highway' | 'suburb';
      axis: 'NS' | 'EW';
      laneCoord: number;
      dir: 1 | -1;
      x: number;
      y: number;
      z: number;
      yaw: number;
      speed: number;
      stunTimer: number;
      hwTransitionCooldown: number;
      rolledOver: boolean;
      turnCooldown: number;
      lastCrossCoord: number;
      laneShift: number;
      rbState: 'none' | 'orbit';
      rbCenterX: number;
      rbCenterZ: number;
      turnArc: { active: boolean };
      slipTransition: { active: boolean; outbound: boolean };
    }>;
  }).agents;

  // Move other agents far away from North interchange (0, -580)
  for (let i = 1; i < agents.length; i++) {
    agents[i].x = 500;
    agents[i].z = 500;
    agents[i].kind = 'highway';
  }

  // Put agent 1 (id % 5 !== 0 -> wants highway) on x=+4.5 northbound at z=-540 heading into North roundabout (0,-580)
  const a = agents[1];
  a.kind = 'grid';
  a.axis = 'NS';
  a.dir = -1;
  a.laneCoord = 4.5;
  a.x = 4.5;
  a.y = 0.02;
  a.z = -542;
  a.yaw = Math.PI;
  a.speed = 11.5;
  a.stunTimer = 0;
  a.hwTransitionCooldown = 0;
  a.rolledOver = false;
  a.turnCooldown = 0;
  a.lastCrossCoord = -360;
  a.laneShift = 0;
  a.rbState = 'none';
  a.turnArc.active = false;
  a.slipTransition.active = false;

  let enteredNorthRb = false;
  let enteredOnRamp = false;
  let joinedHighway = false;
  let maxStepJump = 0;

  for (let step = 0; step < 600; step++) {
    const px = a.x;
    const pz = a.z;
    mgr.update(0.05, 0, -580, 12, 160, [{ axis: 'NS', state: 'GREEN' }, { axis: 'EW', state: 'GREEN' }] as never, [], []);
    const jump = Math.hypot(a.x - px, a.z - pz);
    if (jump > maxStepJump) maxStepJump = jump;
    if ((a.rbState as string) === 'orbit' && Math.hypot(a.rbCenterX, a.rbCenterZ + HIGHWAY_COORD) < 1) enteredNorthRb = true;
    if (a.slipTransition.active && a.slipTransition.outbound) enteredOnRamp = true;
    if ((a.kind as string) === 'highway' && !a.slipTransition.active) {
      joinedHighway = true;
      break;
    }
  }

  assert.equal(enteredNorthRb, true, 'Agent approaching (0, -580) must enter Under-Highway Roundabout orbit');
  assert.equal(enteredOnRamp, true, 'Agent must transition from Under-Highway Roundabout onto outbound slip ramp');
  assert.equal(joinedHighway, true, 'Agent must merge cleanly onto Beltway highway');
  assert.ok(maxStepJump < 4.5, `Expected continuous path with zero teleport jumps, got maxStep=${maxStepJump.toFixed(2)}m`);
});

test('Roadwork zone yields to oncoming open-lane traffic instead of locking head-on', () => {
  const scene = new THREE.Scene();
  const pbr = new ProceduralPBR();
  const mgr = new TrafficAndPedManager(scene, pbr, [], true);
  const agents = (mgr as unknown as {
    agents: Array<{
      id: number;
      kind: 'grid' | 'highway' | 'suburb';
      axis: 'NS' | 'EW';
      laneCoord: number;
      dir: 1 | -1;
      x: number;
      y: number;
      z: number;
      yaw: number;
      speed: number;
      stunTimer: number;
      rolledOver: boolean;
      turnCooldown: number;
      lastCrossCoord: number;
      laneShift: number;
      rbState: 'none' | 'orbit';
      turnArc: { active: boolean };
      slipTransition: { active: boolean };
    }>;
  }).agents;

  for (let i = 2; i < agents.length; i++) {
    agents[i].x = 500;
    agents[i].z = 500;
  }

  const roadworks = [
    {
      name: 'Test Roadwork',
      x: -124.5,
      z: 60,
      radius: 14,
      axis: 'NS' as const,
      roadCoord: -120,
      closedLaneDir: -1 as const,
      minU: 46,
      maxU: 74,
    },
  ];

  // Agent 0 in closed lane (-124.5, heading +Z dir=1) approaching roadwork taper at z=16
  const a0 = agents[0];
  a0.kind = 'grid';
  a0.axis = 'NS';
  a0.dir = 1;
  a0.laneCoord = -124.5;
  a0.x = -124.5;
  a0.y = 0.02;
  a0.z = 16;
  a0.yaw = 0;
  a0.speed = 11;
  a0.stunTimer = 0;
  a0.laneShift = 0;
  a0.rbState = 'none';
  a0.turnArc.active = false;
  a0.slipTransition.active = false;

  // Agent 1 coming from North (-115.5, heading -Z dir=-1) already inside the single open lane corridor
  const a1 = agents[1];
  a1.kind = 'grid';
  a1.axis = 'NS';
  a1.dir = -1;
  a1.laneCoord = -115.5;
  a1.x = -115.5;
  a1.y = 0.02;
  a1.z = 72;
  a1.yaw = Math.PI;
  a1.speed = 11;
  a1.stunTimer = 0;
  a1.laneShift = 0;
  a1.rbState = 'none';
  a1.turnArc.active = false;
  a1.slipTransition.active = false;

  for (let step = 0; step < 30; step++) {
    mgr.update(0.05, 0, 0, 12, 160, [{ axis: 'NS', state: 'GREEN' }, { axis: 'EW', state: 'GREEN' }] as never, [], roadworks);
  }

  assert.ok(
    a0.speed < 2.5 && Math.abs(a0.x - -124.5) < 1.2,
    `Expected closed-lane car to yield behind taper while oncoming car passes (speed=${a0.speed.toFixed(1)}, x=${a0.x.toFixed(1)})`
  );
});

