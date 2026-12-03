import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AIRPORT_ZONE,
  CAR_CATALOG,
  CAR_LIST,
  CITY2_AIRPORT_ZONE,
  CITY2_GATEWAY_Z,
  COUNTRYSIDE_INTERCHANGE_Z,
  CURVED_ROAD_SPECS,
  DRAG_STRIP_ZONE,
  FUEL_STATIONS,
  HIGHWAY_COORD,
  MILITARY_BASE,
  OUTER_EAST_AVENUE_X,
  OUTER_NORTH_AVENUE_Z,
  RACETRACK_ZONE,
  SUBURB_HOUSE_BLUEPRINTS,
  WORLD_BOUNDS,
  WORLD_HALF,
  getDistrictName,
  pickWeightedTrafficModel,
} from './catalog';
import {
  DynamicVehicleObstacle,
  HIGHWAY_SLIP_RAMPS,
  HW_LOOP_CACHE,
  WorldElevation,
  evalBeltwayElevation,
  evalNorthHighwayElevation,
  resolveCircleOBBCollisions,
  resolveMultiNodeOBBCollisions,
  resolveVehicleVsObstacles,
  sampleHighwayLoopDist,
} from './worldElevation';
import { buildLocalHitboxNodes } from './softBody';

test('catalog contains 17 drivable vehicles (with apex_tank non-spawnable) and weighted picker returns valid IDs', () => {
  assert.equal(CAR_LIST.length, 17);
  assert.equal(CAR_CATALOG.apex_tank.spawnable, false);
  assert.equal(CAR_CATALOG.military_patrol.npcOnly, true);
  assert.equal(CAR_CATALOG.ambulance.npcOnly, true);
  assert.equal(CAR_CATALOG.fire_truck.npcOnly, true);
  for (let i = 0; i < 20; i++) {
    const id = pickWeightedTrafficModel(i / 20);
    assert.ok(CAR_CATALOG[id], `Missing vehicle ${id}`);
  }
});

test('WorldElevation hills, flyovers, and garages evaluate accurately without side-clipping', () => {
  assert.equal(WorldElevation.getTerrainHeight(0, 34), 0);

  const hillPeak = WorldElevation.getTerrainHeight(468, -468);
  assert.ok(hillPeak > 7.0 && hillPeak <= 7.6, `Expected hillPeak ~7.4, got ${hillPeak}`);

  const underFlyover = WorldElevation.getGroundHeight(0, -120, 0.02);
  assert.equal(underFlyover.y, 0);
  assert.equal(underFlyover.onElevated, false);

  const onFlyover = WorldElevation.getGroundHeight(0, -120, 6.2);
  assert.equal(onFlyover.y, 6.4);
  assert.equal(onFlyover.onElevated, true);

  const underBeltwayRb = WorldElevation.getGroundHeight(20, -HIGHWAY_COORD, 0.1);
  assert.ok(underBeltwayRb.y <= 0.05, `Expected ground asphalt ring under Beltway bridge, got y=${underBeltwayRb.y}`);
  const onBeltwayBridge = WorldElevation.getGroundHeight(0, -HIGHWAY_COORD, 6.8);
  assert.equal(onBeltwayBridge.y, 7.0);
  assert.equal(onBeltwayBridge.onElevated, true);

  const garage = WorldElevation.garages[0];
  const rampStart = WorldElevation.evalGarageHeight(garage, garage.cx + 19, garage.cz - 16, 0.05);
  const rampEnd = WorldElevation.evalGarageHeight(garage, garage.cx + 19, garage.cz + 16, 3.8);
  assert.ok(rampStart !== null && rampStart < 0.2);
  assert.ok(rampEnd !== null && Math.abs(rampEnd - 4.2) < 0.05);

  // Deck 2 -> Ramp 2 -> Deck 3 climb
  const ramp2Start = WorldElevation.evalGarageHeight(garage, garage.cx - 19, garage.cz + 16, 4.2);
  const ramp2End = WorldElevation.evalGarageHeight(garage, garage.cx - 19, garage.cz - 16, 8.0);
  assert.ok(ramp2Start !== null && Math.abs(ramp2Start - 4.2) < 0.1);
  assert.ok(ramp2End !== null && Math.abs(ramp2End - 8.4) < 0.1);
  const deck3OverRamp1 = WorldElevation.evalGarageHeight(garage, garage.cx + 19, garage.cz, 8.4);
  assert.equal(deck3OverRamp1, 8.4);

  const sideClipMidRamp = WorldElevation.evalGarageHeight(garage, garage.cx + 19, garage.cz, 0.05);
  assert.equal(sideClipMidRamp, 0.05);
});

test('resolveCircleOBBCollisions respects height bounds, rotated houses, and blocks ground obstacles', () => {
  const colliders = [
    { x: 0, z: 0, halfW: 10, halfD: 10, rotY: 0, label: 'Fountain', minY: -2, maxY: 5 },
    { x: 60, z: 60, halfW: 20, halfD: 1, rotY: 0, label: 'Upper Wall', minY: 4.2, maxY: 6.0 },
    { x: 200, z: 200, halfW: 10, halfD: 4, rotY: Math.PI / 4, label: 'Suburb House', minY: -1, maxY: 12 },
  ];

  const pos1 = { x: 10.5, y: 0, z: 0 };
  const vel1 = { x: -12, z: 0 };
  const res1 = resolveCircleOBBCollisions(pos1, vel1, 1.5, colliders, WORLD_HALF);
  assert.equal(res1.collided, true);
  assert.equal(res1.label, 'Fountain');
  assert.ok(pos1.x >= 11.49);
  assert.ok(vel1.x > 0);

  const pos2 = { x: 60, y: 0.05, z: 60.2 };
  const vel2 = { x: 0, z: 10 };
  const res2 = resolveCircleOBBCollisions(pos2, vel2, 1.4, colliders, WORLD_HALF);
  assert.equal(res2.collided, false);

  // Diagonal approach along rotated halfW=10 wing (+cos45, -sin45) would miss if rotY had wrong sign
  const cos45 = Math.SQRT1_2;
  const posRot = { x: 200 + 8.5 * cos45, y: 0, z: 200 - 8.5 * cos45 };
  const velRot = { x: -5, z: 5 };
  const resRot = resolveCircleOBBCollisions(posRot, velRot, 1.2, colliders, WORLD_HALF);
  assert.equal(resRot.collided, true);
  assert.equal(resRot.label, 'Suburb House');

  assert.equal(getDistrictName(60, 60, 8.4), 'Downtown Garage · Deck 3');
  assert.equal(getDistrictName(0, -120, 6.4), 'North Skyway Flyover');
  assert.equal(getDistrictName(0, 34, 0), 'Civic Plaza');
});

test('multi-node OBB hitbox resolves angled front corner impact and vehicle obstacles', () => {
  const car = CAR_CATALOG.amg_one;
  const nodes = buildLocalHitboxNodes(car);
  const colliders = [
    { x: 0, z: 10, halfW: 4, halfD: 2, rotY: 0, label: 'Barrier', minY: -1, maxY: 4 },
  ];

  const pos = { x: 3.4, y: 0, z: 6.1 };
  const vel = { x: 0, z: 14 };
  const res = resolveMultiNodeOBBCollisions(pos, -0.35, vel, car, nodes, colliders, WORLD_HALF);
  assert.equal(res.collided, true);
  assert.equal(res.label, 'Barrier');
  assert.ok(res.impactSpeed > 10);
  assert.ok(vel.z < 0, 'Expected velocity reflection off barrier');

  const obs: DynamicVehicleObstacle[] = [
    {
      id: 1,
      kind: 'traffic',
      x: 0,
      y: 0,
      z: 10,
      yaw: 0,
      halfW: 0.95,
      halfL: 2.2,
      height: 1.4,
      speed: 4,
      mass: 1500,
    },
  ];
  const pPos = { x: 0.3, y: 0, z: 5.8 };
  const pVel = { x: 0, z: 16 };
  const vRes = resolveVehicleVsObstacles(pPos, 0, pVel, car, nodes, obs);
  assert.equal(vRes.collided, true);
  assert.equal(vRes.hitObstacleIndex, 0);
  assert.ok((vRes.pushZ || 0) > 0, 'Expected forward push onto struck traffic vehicle');
});

test('getSurfaceTraction differentiates paved roads, outer districts, solid sidewalks, and parks; HW_LOOP_CACHE rounds corners', () => {
  assert.equal(WorldElevation.getSurfaceTraction(0, 40, 0).surface, 'asphalt');
  assert.equal(WorldElevation.getSurfaceTraction(0, -HIGHWAY_COORD, 7.0).surface, 'asphalt');
  assert.equal(WorldElevation.getSurfaceTraction(0, OUTER_NORTH_AVENUE_Z, 0).surface, 'asphalt');
  assert.equal(WorldElevation.getSurfaceTraction(OUTER_EAST_AVENUE_X, 0, 0).surface, 'asphalt');
  assert.equal(WorldElevation.getSurfaceTraction(AIRPORT_ZONE.centerX, AIRPORT_ZONE.runwayZ, 0).surface, 'asphalt');
  assert.equal(WorldElevation.getSurfaceTraction(MILITARY_BASE.centerX, MILITARY_BASE.centerZ, 0).surface, 'asphalt');
  assert.ok(HIGHWAY_SLIP_RAMPS.length >= 16);
  const rampPt = HIGHWAY_SLIP_RAMPS[0].points[1];
  assert.equal(WorldElevation.getSurfaceTraction(rampPt.x, rampPt.z, 0).surface, 'asphalt');

  // Solid 0.20m urban block sidewalk vs open grass East Park
  assert.equal(WorldElevation.getGroundHeight(60, -170, 0).y, 0.2);
  assert.equal(WorldElevation.getSurfaceTraction(180, -160, 0).surface, 'grass');
  assert.ok(WorldElevation.getSurfaceTraction(180, -160, 0).grip < 0.7);

  // Verify Beltway corner spline rounds smoothly without hitting outside corner x=580, z=580
  let maxCornerR = 0;
  for (let d = 0; d < HW_LOOP_CACHE.totalLen; d += 12) {
    const s = sampleHighwayLoopDist(d, 6.5, 1);
    const radialCorner = Math.hypot(Math.abs(s.x) - 526, Math.abs(s.z) - 526);
    if (Math.abs(s.x) > 526 && Math.abs(s.z) > 526) {
      maxCornerR = Math.max(maxCornerR, radialCorner);
    }
  }
  assert.ok(maxCornerR < 60, `Expected Beltway corner sample radius < 60m around pivot, got ${maxCornerR}`);

  const car = CAR_CATALOG.amg_one;
  const nodes = buildLocalHitboxNodes(car);
  const poleCollider = [
    { x: 0, z: 10, halfW: 0.25, halfD: 0.25, rotY: 0, label: 'Streetlamp', minY: -1, maxY: 6 },
  ];
  const pos = { x: 0.1, y: 0, z: 8.1 };
  const vel = { x: 0, z: 18 };
  const res = resolveMultiNodeOBBCollisions(pos, 0, vel, car, nodes, poleCollider, WORLD_HALF);
  assert.equal(res.collided, true);
  assert.equal(res.label, 'Streetlamp');
  assert.ok(pos.z <= 8.0, `Expected car to be pushed back out of thin pole, got z=${pos.z}`);

  // Verify highway slip ramps maintain continuous elevation to Beltway join without vertical steps
  for (let i = 0; i < HIGHWAY_SLIP_RAMPS.length; i++) {
    const ramp = HIGHWAY_SLIP_RAMPS[i];
    assert.ok(ramp.elevations.length === ramp.points.length);
    for (let k = 1; k < ramp.elevations.length; k++) {
      const stepY = Math.abs(ramp.elevations[k] - ramp.elevations[k - 1]);
      assert.ok(stepY < 1.2, `Slip ramp ${ramp.id} had steep jump stepY=${stepY}`);
    }
    const endElev = ramp.elevations[ramp.elevations.length - 1];
    assert.ok(endElev >= 0, `Invalid slip ramp end elevation ${endElev}`);
  }
});

test('All 4 Beltway highway corner turns maintain deck elevation without phasing, disabled colliders pass through, and PTW scales vehicle pushing', () => {
  // Sweep entire Beltway loop (all 4 corners + approaches + 7m bridges) on both carriageways
  let cornerSamples = 0;
  let bridgeSamples = 0;
  for (const laneDir of [1, -1] as const) {
    for (const laneOff of [4.5, 7.5, 11.0]) {
      for (let d = 0; d < HW_LOOP_CACHE.totalLen; d += 6) {
        const s = sampleHighwayLoopDist(d, laneOff, laneDir);
        const expectedY = evalBeltwayElevation(s.x, s.z);
        assert.ok(
          expectedY !== null && expectedY >= 0.25,
          `Beltway sample (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) left evalBeltwayElevation footprint`
        );
        const h = WorldElevation.getGroundHeight(s.x, s.z, expectedY);
        assert.ok(
          h.y >= expectedY - 0.02 && h.y <= expectedY + 0.15,
          `Beltway point (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) phased to y=${h.y} vs deck=${expectedY} (dir=${laneDir}, lane=${laneOff})`
        );
        if (Math.abs(s.x) > 526 && Math.abs(s.z) > 526) {
          cornerSamples++;
          assert.ok(Math.abs(h.y - 0.25) < 0.04, `Beltway corner (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) y=${h.y}`);
        }
        if ((Math.abs(s.x) <= 40 && Math.abs(s.z) >= 565) || (Math.abs(s.z) <= 40 && Math.abs(s.x) >= 565)) {
          bridgeSamples++;
          assert.ok(h.y >= 6.95 && h.onElevated, `Beltway overpass (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) y=${h.y}`);
        }
      }
    }
  }
  assert.ok(cornerSamples > 40 && bridgeSamples > 20);

  // Disabled collider (rammed Fort Apex Gate) must not block vehicles or pedestrians
  const gateCollider = [
    { x: -384, z: 190, halfW: 1.0, halfD: 10.5, rotY: 0, label: 'Fort Apex Gate', minY: -1, maxY: 6, disabled: true },
  ];
  const car = CAR_CATALOG.amg_one;
  const nodes = buildLocalHitboxNodes(car);
  const gPos = { x: -383.8, y: 0, z: 190 };
  const gVel = { x: -16, z: 0 };
  const gRes = resolveMultiNodeOBBCollisions(gPos, -Math.PI / 2, gVel, car, nodes, gateCollider, WORLD_HALF);
  assert.equal(gRes.collided, false);

  const pPos = { x: -384, y: 0, z: 190 };
  const pRes = resolveCircleOBBCollisions(pPos, { x: -4, z: 0 }, 0.45, gateCollider, WORLD_HALF);
  assert.equal(pRes.collided, false);

  // Higher power-to-weight vehicle pushes obstacle further than low power-to-weight vehicle of identical mass
  const makeObs = (): DynamicVehicleObstacle[] => [
    {
      id: 2,
      kind: 'traffic',
      x: 0,
      y: 0,
      z: 10,
      yaw: 0,
      halfW: 0.95,
      halfL: 2.2,
      height: 1.4,
      speed: 0,
      mass: 1600,
      powerToWeight: 0.16,
    },
  ];
  const lowPos = { x: 0, y: 0, z: 5.7 };
  const lowVel = { x: 0, z: 16 };
  const resLow = resolveVehicleVsObstacles(lowPos, 0, lowVel, car, nodes, makeObs(), 0.12);

  const highPos = { x: 0, y: 0, z: 5.7 };
  const highVel = { x: 0, z: 16 };
  const resHigh = resolveVehicleVsObstacles(highPos, 0, highVel, car, nodes, makeObs(), 1.15);

  assert.equal(resLow.collided, true);
  assert.equal(resHigh.collided, true);
  assert.ok(
    (resHigh.pushZ || 0) > (resLow.pushZ || 0),
    `Expected high-PTW push (${resHigh.pushZ}) > low-PTW push (${resLow.pushZ})`
  );
});

test('North Interstate Highway, Countryside Interchange/Farms/Dirt Roads, and Northbay City 2 venues evaluate accurately', () => {
  // North Highway overpass clears ground roundabout at (0, -1080) with y=7.0m while roundabout stays grounded
  assert.equal(evalNorthHighwayElevation(0, COUNTRYSIDE_INTERCHANGE_Z), 7.0);
  const onCountryBridge = WorldElevation.getGroundHeight(0, COUNTRYSIDE_INTERCHANGE_Z, 6.8);
  assert.equal(onCountryBridge.y, 7.0);
  assert.equal(onCountryBridge.onElevated, true);
  const underCountryRb = WorldElevation.getGroundHeight(20, COUNTRYSIDE_INTERCHANGE_Z, 0.1);
  assert.ok(underCountryRb.y <= 0.05, `Expected ground roundabout under Countryside bridge, got y=${underCountryRb.y}`);

  // 4 Fuel stations including Countryside & Northbay City 2
  assert.equal(FUEL_STATIONS.length, 4);
  const countryFuel = FUEL_STATIONS.find((f) => f.id === 'fuel_countryside')!;
  const city2Fuel = FUEL_STATIONS.find((f) => f.id === 'fuel_city2')!;
  assert.ok(Math.abs(WorldElevation.getGroundHeight(countryFuel.x, countryFuel.z, 0.2).y - 0.2) < 0.05);
  assert.ok(Math.abs(WorldElevation.getGroundHeight(city2Fuel.x, city2Fuel.z, 0.2).y - 0.2) < 0.05);

  // Countryside rolling hills rise above terrain valley floor outside flat roads/farms, and dirt splines report 'dirt' traction
  const westDirt = CURVED_ROAD_SPECS.find((s) => s.id === 'countryside_west_dirt')!;
  const midDirtPt = westDirt.points[Math.floor(westDirt.points.length * 0.5)];
  const dirtTraction = WorldElevation.getSurfaceTraction(midDirtPt.x, midDirtPt.z, 0);
  assert.equal(dirtTraction.surface, 'dirt');
  assert.ok(dirtTraction.grip < 0.85 && dirtTraction.grip > 0.65);
  assert.ok(WorldElevation.getTerrainHeight(-525, -1080) > 10.0, 'Expected Countryside flanking hill peak elevation > 10m');

  // City 2 Racetrack, Dragway, Airport, and Suburbs
  assert.equal(WorldElevation.getSurfaceTraction(RACETRACK_ZONE.mainStraightX, RACETRACK_ZONE.startFinishZ, 0).surface, 'asphalt');
  assert.ok(WorldElevation.getSurfaceTraction(RACETRACK_ZONE.mainStraightX, RACETRACK_ZONE.startFinishZ, 0).grip >= 1.08);
  assert.equal(WorldElevation.getSurfaceTraction(DRAG_STRIP_ZONE.laneCenterX, DRAG_STRIP_ZONE.startZ - 120, 0).surface, 'asphalt');
  assert.equal(WorldElevation.getSurfaceTraction(CITY2_AIRPORT_ZONE.centerX, CITY2_AIRPORT_ZONE.runwayZ, 0).surface, 'asphalt');

  const city2Homes = SUBURB_HOUSE_BLUEPRINTS.filter((h) => h.id.startsWith('bayview_') || h.id.startsWith('northshore_'));
  assert.equal(city2Homes.length, 6);

  // District labels
  assert.equal(getDistrictName(0, COUNTRYSIDE_INTERCHANGE_Z, 0.1), 'Countryside Exit Roundabout');
  assert.equal(getDistrictName(0, COUNTRYSIDE_INTERCHANGE_Z, 7.0), 'North Interstate Highway');
  assert.equal(getDistrictName(0, CITY2_GATEWAY_Z, 0.1), 'Northbay Gateway');
  assert.equal(getDistrictName(0, -1900, 0.1), 'Northbay City Downtown');
  assert.equal(getDistrictName(RACETRACK_ZONE.mainStraightX, RACETRACK_ZONE.startFinishZ, 0.1), 'Apex International Circuit');
  assert.equal(getDistrictName(DRAG_STRIP_ZONE.laneCenterX, DRAG_STRIP_ZONE.startZ - 50, 0.1), 'Northbay Mile Dragway');
  assert.equal(getDistrictName(CITY2_AIRPORT_ZONE.centerX, CITY2_AIRPORT_ZONE.runwayZ, 0.1), 'Northbay Regional Airport');

  // WORLD_BOUNDS allows City 2 coordinates (z = -2450) without clamping to -680
  const pC2 = { x: 0, y: 0, z: -2450 };
  const vC2 = { x: 0, z: -5 };
  resolveCircleOBBCollisions(pC2, vC2, 1.0, [], WORLD_BOUNDS);
  assert.ok(pC2.z < -2440, `Expected City 2 coordinate z=-2450 preserved by WORLD_BOUNDS, got z=${pC2.z}`);
});

