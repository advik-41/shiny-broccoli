import test from 'node:test';
import assert from 'node:assert/strict';
import { CAR_CATALOG, DEFAULT_CONTROL_SETTINGS } from './catalog';
import {
  createInitialVehiclePhysics,
  resetVehiclePhysics,
  stepVehiclePhysics,
  stepWalkingPhysics,
} from './physics';
import { SoftBodyPhysics } from './softBody';

test('vehicle accelerates forward, shifts gears, and brakes smoothly', () => {
  const car = CAR_CATALOG.amg_one;
  const tuning = { carId: car.id, ...car.defaults };
  const phys = createInitialVehiclePhysics();
  const controls = { ...DEFAULT_CONTROL_SETTINGS, throttleDelay: 0.05, brakeDelay: 0.05 };

  for (let i = 0; i < 150; i++) {
    stepVehiclePhysics(
      phys,
      car,
      tuning,
      controls,
      { throttle: true, brake: false, left: false, right: false, handbrake: false, nos: true },
      [],
      1 / 60
    );
  }

  assert.ok(phys.speedMph > 55, `Expected speedMph > 55 after 2.5s NOS accel, got ${phys.speedMph}`);
  assert.ok(phys.gear >= 2, `Expected gear >= 2, got ${phys.gear}`);
  assert.ok(phys.nosFuel < 100, 'Expected NOS fuel to be consumed');

  const topMph = phys.speedMph;

  for (let i = 0; i < 90; i++) {
    stepVehiclePhysics(
      phys,
      car,
      tuning,
      controls,
      { throttle: false, brake: true, left: false, right: false, handbrake: true, nos: false },
      [],
      1 / 60
    );
  }

  assert.ok(phys.speedMph < topMph * 0.5, `Expected braking to cut speed sharply (${phys.speedMph} vs ${topMph})`);

  resetVehiclePhysics(phys, 0, 34, 0);
  assert.equal(phys.speedMph, 0);
  assert.equal(phys.health, 100);
});

test('gravity pulls airborne vehicle smoothly down to ground and applies landing damage', () => {
  const car = CAR_CATALOG.supra_mk5;
  const tuning = { carId: car.id, ...car.defaults };
  const phys = createInitialVehiclePhysics();
  const softBody = new SoftBodyPhysics(car);
  phys.pos.x = 0;
  phys.pos.z = 34;
  phys.pos.y = 10.0;
  phys.velY = 0;
  phys.grounded = false;

  const idle = { throttle: false, brake: false, left: false, right: false, handbrake: false, nos: false };
  for (let i = 0; i < 30; i++) {
    stepVehiclePhysics(phys, car, tuning, DEFAULT_CONTROL_SETTINGS, idle, [], 1 / 60, softBody);
  }
  assert.equal(phys.grounded, false);
  assert.ok(phys.pos.y > 7.5 && phys.pos.y < 9.2, `Expected mid-fall height ~8.77m, got ${phys.pos.y}`);

  for (let i = 0; i < 80; i++) {
    stepVehiclePhysics(phys, car, tuning, DEFAULT_CONTROL_SETTINGS, idle, [], 1 / 60, softBody);
  }
  assert.equal(phys.grounded, true);
  assert.equal(phys.pos.y, 0);
  assert.ok(phys.health < 100, `Expected hard 10m drop to reduce health via softBody, got ${phys.health}`);
});

test('anti-clipping step-up guard blocks ground vehicle from clipping onto raised surfaces', () => {
  const car = CAR_CATALOG.g63_6x6;
  const tuning = { carId: car.id, ...car.defaults };
  const phys = createInitialVehiclePhysics();
  const softBody = new SoftBodyPhysics(car);

  phys.pos.x = 85.4;
  phys.pos.y = 0.05;
  phys.pos.z = 60.0;
  phys.yaw = -Math.PI / 2;
  phys.vel.x = -12;
  phys.vel.z = 0;

  const rampWall = [
    { x: 60 + 25.0, z: 60.4, halfW: 0.4, halfD: 15.6, rotY: 0, label: 'Garage Ramp Wall', minY: 0, maxY: 5.1 },
  ];

  for (let i = 0; i < 20; i++) {
    stepVehiclePhysics(
      phys,
      car,
      tuning,
      DEFAULT_CONTROL_SETTINGS,
      { throttle: true, brake: false, left: false, right: false, handbrake: false, nos: false },
      rampWall,
      1 / 60,
      softBody
    );
  }

  assert.ok(phys.pos.y < 0.35, `Vehicle must stay on ground (< 0.35m) and never clip onto ramp, got y=${phys.pos.y}`);
});

test('walking physics moves player relative to camera yaw and obeys colliders', () => {
  const walker = { pos: { x: 0, y: 0, z: 34 }, velY: 0, yaw: 0, speed: 0, walkCycle: 0 };
  for (let i = 0; i < 30; i++) {
    stepWalkingPhysics(
      walker,
      { throttle: true, brake: false, left: false, right: false, handbrake: false, nos: false },
      0,
      [],
      1 / 60
    );
  }
  assert.ok(walker.pos.z > 36, `Expected walker to advance +Z, got ${walker.pos.z}`);
  assert.ok(walker.walkCycle > 0);
});

test('wet weather grip multiplier reduces cornering lateral damping compared to dry asphalt', () => {
  const car = CAR_CATALOG.supra_mk5;
  const tuning = { carId: car.id, ...car.defaults };
  const dry = createInitialVehiclePhysics();
  const wet = createInitialVehiclePhysics();

  dry.vel.z = 22;
  dry.vel.x = 7.0;
  wet.vel.z = 22;
  wet.vel.x = 7.0;

  const coast = { throttle: false, brake: false, left: false, right: false, handbrake: false, nos: false };
  for (let i = 0; i < 15; i++) {
    stepVehiclePhysics(dry, car, tuning, DEFAULT_CONTROL_SETTINGS, coast, [], 1 / 60, undefined, [], 1.0);
    stepVehiclePhysics(wet, car, tuning, DEFAULT_CONTROL_SETTINGS, coast, [], 1 / 60, undefined, [], 0.68);
  }

  assert.ok(
    Math.abs(wet.vel.x) > Math.abs(dry.vel.x),
    `Expected wet road lateral slip (${wet.vel.x}) > dry (${dry.vel.x})`
  );
});

test('4-wheel contact patch sampling tilts vehicle pitch on flyover ramp', () => {
  const car = CAR_CATALOG.bmw_5;
  const tuning = { carId: car.id, ...car.defaults };
  const phys = createInitialVehiclePhysics();
  // Position mid-way up North EW flyover ramp heading East (+X)
  phys.pos.x = -52;
  phys.pos.z = -120;
  phys.yaw = Math.PI / 2;
  phys.pos.y = 3.2;

  for (let i = 0; i < 20; i++) {
    stepVehiclePhysics(
      phys,
      car,
      tuning,
      DEFAULT_CONTROL_SETTINGS,
      { throttle: true, brake: false, left: false, right: false, handbrake: false, nos: false },
      [],
      1 / 60
    );
  }
  assert.ok(phys.pos.y > 0.5, `Expected car to stay on flyover ramp, got y=${phys.pos.y}`);
  assert.ok(Math.abs(phys.pitch) > 0.02, `Expected non-zero pitch on flyover ramp, got ${phys.pitch}`);
});

test('off-road grass reduces traction and triggers tractionSlip & offroad flag on hard throttle', () => {
  const car = CAR_CATALOG.amg_one;
  const tuning = { carId: car.id, ...car.defaults };
  const phys = createInitialVehiclePhysics();
  // Place in East Park open grass away from sidewalks and roads
  phys.pos.x = 180;
  phys.pos.z = -160;
  phys.pos.y = 0;

  for (let i = 0; i < 20; i++) {
    stepVehiclePhysics(
      phys,
      car,
      tuning,
      DEFAULT_CONTROL_SETTINGS,
      { throttle: true, brake: false, left: false, right: false, handbrake: false, nos: true },
      [],
      1 / 60
    );
  }
  assert.equal(phys.offroad, true);
  assert.ok(phys.tractionSlip > 0.15, `Expected grass tractionSlip > 0.15, got ${phys.tractionSlip}`);
});

test('strong lateral impulse rolls vehicle over and resetVehiclePhysics restores upright', () => {
  const car = CAR_CATALOG.g63_6x6;
  const tuning = { carId: car.id, ...car.defaults };
  const phys = createInitialVehiclePhysics();
  const softBody = new SoftBodyPhysics(car);
  phys.vel.z = 16;
  phys.roll = 0.78;
  phys.rollVel = 4.2;

  const idle = { throttle: false, brake: false, left: false, right: false, handbrake: false, nos: false };
  for (let i = 0; i < 40; i++) {
    stepVehiclePhysics(phys, car, tuning, DEFAULT_CONTROL_SETTINGS, idle, [], 1 / 60, softBody);
  }
  assert.equal(phys.rolledOver, true);
  assert.ok(Math.abs(phys.roll) > 0.85);

  resetVehiclePhysics(phys, 0, 34, 0);
  assert.equal(phys.rolledOver, false);
  assert.equal(phys.roll, 0);
});

test('high-speed flat asphalt steering does not falsely flip car upside down', () => {
  const car = CAR_CATALOG.amg_one;
  const tuning = { carId: car.id, ...car.defaults };
  const phys = createInitialVehiclePhysics();
  const softBody = new SoftBodyPhysics(car);
  phys.vel.z = 38; // ~85 mph on flat civic asphalt

  for (let i = 0; i < 120; i++) {
    stepVehiclePhysics(
      phys,
      car,
      tuning,
      DEFAULT_CONTROL_SETTINGS,
      { throttle: true, brake: false, left: true, right: false, handbrake: false, nos: false },
      [],
      1 / 60,
      softBody
    );
  }

  assert.equal(phys.rolledOver, false, `Expected smooth flat turn not to flip car, roll=${phys.roll}`);
  assert.ok(Math.abs(phys.roll) < 0.35, `Expected realistic lean angle (< 0.35 rad), got ${phys.roll}`);
});

test('totaled vehicle disables throttle drive force and coasts to a stop', () => {
  const car = CAR_CATALOG.supra_mk5;
  const tuning = { carId: car.id, ...car.defaults };
  const phys = createInitialVehiclePhysics();
  const softBody = new SoftBodyPhysics(car);
  softBody.totaled = true;
  phys.vel.z = 12;

  for (let i = 0; i < 180; i++) {
    stepVehiclePhysics(
      phys,
      car,
      tuning,
      DEFAULT_CONTROL_SETTINGS,
      { throttle: true, brake: false, left: false, right: false, handbrake: false, nos: true },
      [],
      1 / 60,
      softBody
    );
  }

  assert.equal(phys.totaled, true);
  assert.ok(phys.speedMph < 10, `Expected totaled car with full throttle to lose speed, got ${phys.speedMph} mph`);
});

test('street kerb climbing depends on vehicle ground clearance (G63 SUV climbs 0.20m kerb, low AMG One is blocked)', () => {
  const lowCar = CAR_CATALOG.amg_one;
  const lowTuning = { carId: lowCar.id, ...lowCar.defaults, rideHeight: 0 };
  const lowPhys = createInitialVehiclePhysics();
  lowPhys.pos.x = 20;
  lowPhys.pos.z = 126.5; // open asphalt street facing 0.20m skyscraper block kerb at z=130.0
  lowPhys.pos.y = 0;
  lowPhys.yaw = 0;
  lowPhys.vel.z = 10;

  for (let i = 0; i < 30; i++) {
    stepVehiclePhysics(
      lowPhys,
      lowCar,
      lowTuning,
      DEFAULT_CONTROL_SETTINGS,
      { throttle: true, brake: false, left: false, right: false, handbrake: false, nos: false },
      [],
      1 / 60
    );
  }
  assert.ok(lowPhys.pos.y < 0.08, `Low ground-clearance supercar must be deflected by 0.20m kerb, got y=${lowPhys.pos.y}`);

  const suvCar = CAR_CATALOG.g63_6x6;
  const suvTuning = { carId: suvCar.id, ...suvCar.defaults };
  const suvPhys = createInitialVehiclePhysics();
  suvPhys.pos.x = 20;
  suvPhys.pos.z = 126.5;
  suvPhys.pos.y = 0;
  suvPhys.yaw = 0;
  suvPhys.vel.z = 10;

  for (let i = 0; i < 30; i++) {
    stepVehiclePhysics(
      suvPhys,
      suvCar,
      suvTuning,
      DEFAULT_CONTROL_SETTINGS,
      { throttle: true, brake: false, left: false, right: false, handbrake: false, nos: false },
      [],
      1 / 60
    );
  }
  assert.ok(suvPhys.pos.y >= 0.18, `High ground-clearance G63 6x6 must climb 0.20m kerb onto sidewalk, got y=${suvPhys.pos.y}`);
});

test('walking physics supports jumping on Space and lands smoothly under gravity', () => {
  const walker = { pos: { x: 0, y: 0, z: 34 }, velY: 0, yaw: 0, speed: 0, walkCycle: 0 };
  stepWalkingPhysics(
    walker,
    { throttle: false, brake: false, left: false, right: false, handbrake: true, jump: true, nos: false },
    0,
    [],
    1 / 60
  );
  assert.ok(walker.velY > 4.0 && walker.pos.y > 0, `Expected walker to jump upward, y=${walker.pos.y}, velY=${walker.velY}`);
  for (let i = 0; i < 90; i++) {
    stepWalkingPhysics(
      walker,
      { throttle: false, brake: false, left: false, right: false, handbrake: false, jump: false, nos: false },
      0,
      [],
      1 / 60
    );
  }
  assert.equal(walker.pos.y, 0);
});

test('proportional steering ramps tighter on sustained hold and flips high-center SUV at speed', () => {
  const suv = CAR_CATALOG.g63_6x6;
  const tuning = { carId: suv.id, ...suv.defaults, rideHeight: 0.18 };

  const shortTap = createInitialVehiclePhysics();
  shortTap.vel.z = 26;
  for (let i = 0; i < 8; i++) {
    stepVehiclePhysics(
      shortTap,
      suv,
      tuning,
      DEFAULT_CONTROL_SETTINGS,
      { throttle: false, brake: false, left: true, right: false, handbrake: false, nos: false },
      [],
      1 / 60
    );
  }

  const longHold = createInitialVehiclePhysics();
  longHold.vel.z = 38;
  for (let i = 0; i < 65; i++) {
    stepVehiclePhysics(
      longHold,
      suv,
      tuning,
      DEFAULT_CONTROL_SETTINGS,
      { throttle: true, brake: false, left: true, right: false, handbrake: false, nos: false },
      [],
      1 / 60
    );
  }

  assert.ok(
    Math.abs(longHold.steerHoldTime) > Math.abs(shortTap.steerHoldTime),
    'Expected steerHoldTime to accumulate on sustained steering input'
  );
  assert.ok(
    longHold.rolledOver || Math.abs(longHold.roll) > 0.65,
    `Expected tall raised SUV holding full lock at high speed to tip/roll, roll=${longHold.roll}`
  );
});

test('high-speed kerb collision pitches low car forward smoothly', () => {
  const lowCar = CAR_CATALOG.amg_one;
  const lowTuning = { carId: lowCar.id, ...lowCar.defaults, rideHeight: 0 };
  const phys = createInitialVehiclePhysics();
  phys.pos.x = 20;
  phys.pos.z = 128.0;
  phys.pos.y = 0;
  phys.yaw = 0;
  phys.vel.z = 28; // > 60 mph striking 0.20m sidewalk kerb at z=130.0

  for (let i = 0; i < 12; i++) {
    stepVehiclePhysics(
      phys,
      lowCar,
      lowTuning,
      DEFAULT_CONTROL_SETTINGS,
      { throttle: true, brake: false, left: false, right: false, handbrake: false, nos: false },
      [],
      1 / 60
    );
  }
  assert.ok(phys.pitch > 0.04 || phys.pitchVel > 0.1, `Expected kerb strike to pitch front forward, pitch=${phys.pitch}, pitchVel=${phys.pitchVel}`);
});

test('fuel depletes during throttle driving and cuts off drive power at 0%', () => {
  const car = CAR_CATALOG.cls63_amg;
  const tuning = { carId: car.id, ...car.defaults };
  const phys = createInitialVehiclePhysics();
  phys.fuel = 0.08;

  for (let i = 0; i < 40; i++) {
    stepVehiclePhysics(
      phys,
      car,
      tuning,
      DEFAULT_CONTROL_SETTINGS,
      { throttle: true, brake: false, left: false, right: false, handbrake: false, nos: false },
      [],
      1 / 30
    );
  }

  assert.equal(phys.fuel, 0);
  assert.equal(phys.outOfFuel, true);

  // With empty tank, engine RPM drops toward 0 even with throttle held
  for (let i = 0; i < 40; i++) {
    stepVehiclePhysics(
      phys,
      car,
      tuning,
      DEFAULT_CONTROL_SETTINGS,
      { throttle: true, brake: false, left: false, right: false, handbrake: false, nos: false },
      [],
      1 / 30
    );
  }
  assert.ok(phys.rpm < 200, `Expected engine stall when outOfFuel=true, got rpm=${phys.rpm}`);
});

test('modular tuning parts wire aero drag, ballistic armor toughness, and twin N2O into vehicle physics', () => {
  const car = CAR_CATALOG.supra_mk5;
  const stockTuning = { carId: car.id, ...car.defaults };
  const taTuning = { ...stockTuning, aeroPart: 'time_attack' as const };

  // 1. Time-Attack aero drag trims high-speed top end vs stock clean aero
  const pStock = createInitialVehiclePhysics();
  const pAero = createInitialVehiclePhysics();
  pStock.vel.z = 62;
  pAero.vel.z = 62;
  const fullGas = { throttle: true, brake: false, left: false, right: false, handbrake: false, nos: false };
  for (let i = 0; i < 90; i++) {
    stepVehiclePhysics(pStock, car, stockTuning, DEFAULT_CONTROL_SETTINGS, fullGas, [], 1 / 60);
    stepVehiclePhysics(pAero, car, taTuning, DEFAULT_CONTROL_SETTINGS, fullGas, [], 1 / 60);
  }
  assert.ok(
    pAero.forwardSpeed < pStock.forwardSpeed,
    `Expected time-attack aero drag to limit top speed (${pAero.forwardSpeed} vs ${pStock.forwardSpeed})`
  );

  // 2. Ballistic armor adds mass (slower launch) but boosts crash toughness significantly vs carbon strip
  const stripTuning = { ...stockTuning, chassisPart: 'carbon_strip' as const };
  const armorTuning = { ...stockTuning, chassisPart: 'ballistic_armor' as const };
  const pStrip = createInitialVehiclePhysics();
  const pArmor = createInitialVehiclePhysics();
  const sbStrip = new SoftBodyPhysics(car);
  const sbArmor = new SoftBodyPhysics(car);
  for (let i = 0; i < 60; i++) {
    stepVehiclePhysics(pStrip, car, stripTuning, DEFAULT_CONTROL_SETTINGS, fullGas, [], 1 / 60, sbStrip);
    stepVehiclePhysics(pArmor, car, armorTuning, DEFAULT_CONTROL_SETTINGS, fullGas, [], 1 / 60, sbArmor);
  }
  assert.ok(
    pStrip.forwardSpeed > pArmor.forwardSpeed,
    `Expected lightweight carbon strip (${pStrip.forwardSpeed}) to out-accelerate +320kg ballistic armor (${pArmor.forwardSpeed})`
  );

  const wall = [{ x: 0, z: 50, halfW: 6, halfD: 1, rotY: 0, label: 'Test Wall', minY: 0, maxY: 4 }];
  pStrip.pos.z = 46;
  pArmor.pos.z = 46;
  pStrip.vel.z = 22;
  pArmor.vel.z = 22;
  for (let i = 0; i < 15; i++) {
    stepVehiclePhysics(pStrip, car, stripTuning, DEFAULT_CONTROL_SETTINGS, fullGas, wall, 1 / 60, sbStrip);
    stepVehiclePhysics(pArmor, car, armorTuning, DEFAULT_CONTROL_SETTINGS, fullGas, wall, 1 / 60, sbArmor);
  }
  assert.ok(
    pArmor.health > pStrip.health,
    `Expected ballistic armor (${pArmor.health}%) to survive crash better than carbon strip (${pStrip.health}%)`
  );

  // 3. Twin N2O rig retains more bottle capacity and pulls harder on NOS
  const nosTuning = { ...stockTuning, coolingNosPart: 'radiator_twin_nos' as const };
  const pStockNos = createInitialVehiclePhysics();
  const pTwinNos = createInitialVehiclePhysics();
  const spray = { throttle: true, brake: false, left: false, right: false, handbrake: false, nos: true };
  for (let i = 0; i < 60; i++) {
    stepVehiclePhysics(pStockNos, car, stockTuning, DEFAULT_CONTROL_SETTINGS, spray, [], 1 / 60);
    stepVehiclePhysics(pTwinNos, car, nosTuning, DEFAULT_CONTROL_SETTINGS, spray, [], 1 / 60);
  }
  assert.ok(pTwinNos.forwardSpeed > pStockNos.forwardSpeed, 'Twin N2O rig should pull harder while spraying');
  assert.ok(pTwinNos.nosFuel > pStockNos.nosFuel, 'Twin N2O bottle capacity should drain slower');
});

import { computeRealisticAimSpread, hasLineOfSightOcclusion } from './combatSystem';
import { buildLocalHitboxNodes, computeCrashHealthLoss } from './softBody';
import { MAX_PROXY_RENDER_DIST } from './trafficAndPeds';
import { computeDerivedTuningStats, getCarScaledPartMetrics, getCompatiblePartsForCar } from './tuningStats';
import { resolveVehicleVsObstacles } from './worldElevation';

test('suspension sliders alter cornering bodyRoll while terrainRoll stays planted and wheels stay on ground', () => {
  const suv = CAR_CATALOG.range_rover;
  const softTune = { carId: suv.id, ...suv.defaults, suspStiffness: 0.55, suspDamping: 0.65, suspTravel: 1.65 };
  const stiffTune = { carId: suv.id, ...suv.defaults, suspStiffness: 1.75, suspDamping: 1.45, suspTravel: 0.75 };

  const pSoft = createInitialVehiclePhysics();
  const pStiff = createInitialVehiclePhysics();
  pSoft.vel.z = 17;
  pStiff.vel.z = 17;

  const steer = { throttle: false, brake: false, left: true, right: false, handbrake: false, nos: false };
  for (let i = 0; i < 40; i++) {
    stepVehiclePhysics(pSoft, suv, softTune, DEFAULT_CONTROL_SETTINGS, steer, [], 1 / 60);
    stepVehiclePhysics(pStiff, suv, stiffTune, DEFAULT_CONTROL_SETTINGS, steer, [], 1 / 60);
  }

  assert.ok(Math.abs(pSoft.bodyRoll) > Math.abs(pStiff.bodyRoll) * 1.25, `Expected soft suspension roll (${pSoft.bodyRoll}) visibly greater than stiff (${pStiff.bodyRoll})`);
  assert.ok(Math.abs(pSoft.terrainRoll) < 0.02, 'Flat tarmac terrainRoll must remain ~0 so all 4 wheels stay grounded');
  assert.equal(pSoft.wheelGroundOffsets[0], 0);
});

test('per-car compatible parts, scaled gains, realistic stock Vmax, and extended fuel range work accurately', () => {
  // Electric Cybertruck cannot fit exhaust parts; G63 cannot fit semi_slicks
  assert.equal(getCompatiblePartsForCar(CAR_CATALOG.tesla_cybertruck, 'exhaust').length, 1); // stock only
  assert.equal(getCompatiblePartsForCar(CAR_CATALOG.g63_6x6, 'tires').some((p) => p.id === 'semi_slick'), false);

  const ravStock = computeDerivedTuningStats(CAR_CATALOG.rav4, CAR_CATALOG.rav4.defaults);
  const supraStock = computeDerivedTuningStats(CAR_CATALOG.supra_mk5, CAR_CATALOG.supra_mk5.defaults);
  assert.ok(ravStock.estTopSpeedMph <= 125 && supraStock.estTopSpeedMph > ravStock.estTopSpeedMph);
  assert.ok(getCarScaledPartMetrics(CAR_CATALOG.g63_6x6, {
    id: 'supercharger',
    category: 'induction',
    name: 'Roots',
    summary: '',
    gains: ['+31%'],
    tradeoffs: [],
    visualHint: '',
    hpMult: 1.31,
    turbosOverride: 0,
    boostBonusBar: 0,
    massDeltaKg: 48,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1.03,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1.24,
    thermalLoadMult: 1.18,
    turboSpoolMult: 1.4,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  }).hpMult > getCarScaledPartMetrics(CAR_CATALOG.chiron_ss, {
    id: 'supercharger',
    category: 'induction',
    name: 'Roots',
    summary: '',
    gains: ['+31%'],
    tradeoffs: [],
    visualHint: '',
    hpMult: 1.31,
    turbosOverride: 0,
    boostBonusBar: 0,
    massDeltaKg: 48,
    massScale: 1,
    toughnessMult: 1,
    aeroDragMult: 1.03,
    downforceBonusG: 0,
    dryGripMult: 1,
    wetGripMult: 1,
    snowGripMult: 1,
    offroadGripMult: 1,
    brakeMult: 1,
    rideHeightDelta: 0,
    rollStiffnessMult: 1,
    fuelBurnMult: 1.24,
    thermalLoadMult: 1.18,
    turboSpoolMult: 1.4,
    nosPowerMult: 1,
    nosCapacityMult: 1,
    armorBulletShield: 0,
  }).hpMult);

  // Fuel lasts significantly longer (~1% over multiple seconds of wide-open driving)
  const phys = createInitialVehiclePhysics();
  for (let i = 0; i < 300; i++) {
    stepVehiclePhysics(
      phys,
      CAR_CATALOG.cls63_amg,
      { carId: 'cls63_amg', ...CAR_CATALOG.cls63_amg.defaults },
      DEFAULT_CONTROL_SETTINGS,
      { throttle: true, brake: false, left: false, right: false, handbrake: false, nos: false },
      [],
      1 / 30
    );
  }
  assert.ok(phys.fuel > 96.5, `Expected fuel to last much longer after 10s WOT, got ${phys.fuel}%`);
});

test('torque aids pushing, tank is virtually immovable vs cars, 180 mph crash is lethal, aim spreads & 350m cap holds', () => {
  assert.equal(MAX_PROXY_RENDER_DIST, 350);

  // 180 mph (80.5 m/s) collision is lethal/catastrophic (~85-100 HP)
  const dmg180 = computeCrashHealthLoss(80.5, 1.0, 1.0);
  assert.ok(dmg180 >= 85, `Expected 180 mph impact damage >= 85, got ${dmg180}`);

  // Tank (45000 kg) barely moves when hit by a normal 1550 kg car
  const tankSpec = CAR_CATALOG.apex_tank;
  const tankNodes = buildLocalHitboxNodes(tankSpec);
  const posTank = { x: 0, y: 0, z: 10 };
  const velTank = { x: 0, z: 0 };
  resolveVehicleVsObstacles(
    posTank,
    0,
    velTank,
    tankSpec,
    tankNodes,
    [
      {
        id: 1,
        kind: 'traffic',
        x: 0,
        y: 0,
        z: 5.5,
        yaw: 0,
        halfW: 0.95,
        halfL: 2.2,
        height: 1.4,
        speed: 35,
        mass: 1550,
        powerToWeight: 0.25,
        torqueNm: 450,
      },
    ],
    tankSpec.defaults.horsepower / tankSpec.mass,
    tankSpec.torqueNm
  );
  assert.ok(Math.abs(posTank.z - 10) < 0.08, `Tank must barely budge from 1550kg car hit, moved ${posTank.z - 10}m`);

  // Realistic aim spread increases with distance, speed & recoil, and buildings block LoS
  const closeSlow = computeRealisticAimSpread({
    originX: 0,
    originY: 1,
    originZ: 0,
    targetX: 0,
    targetY: 1,
    targetZ: 15,
    shooterSpeed: 0,
    targetVx: 0,
    targetVz: 0,
    targetHalfW: 1,
    targetHalfL: 2,
    recoilBloom: 0,
  });
  const farFast = computeRealisticAimSpread({
    originX: 0,
    originY: 1,
    originZ: 0,
    targetX: 0,
    targetY: 1,
    targetZ: 90,
    shooterSpeed: 28,
    targetVx: 22,
    targetVz: 5,
    targetHalfW: 0.4,
    targetHalfL: 0.4,
    recoilBloom: 1.2,
  });
  assert.ok(farFast.spreadRad > closeSlow.spreadRad * 2);

  const wall = [{ x: 0, z: 20, halfW: 6, halfD: 1, rotY: 0, label: 'Wall', minY: 0, maxY: 6 }];
  assert.equal(hasLineOfSightOcclusion(0, 1.2, 0, 0, 1.2, 40, wall, []), true);
  assert.equal(hasLineOfSightOcclusion(0, 1.2, 0, 0, 1.2, 15, wall, []), false);
});



