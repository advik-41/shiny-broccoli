import test from 'node:test';
import assert from 'node:assert/strict';
import { CAR_CATALOG } from './catalog';
import { SoftBodyPhysics, buildLocalHitboxNodes } from './softBody';

test('buildLocalHitboxNodes generates 20 perimeter nodes bounded within vehicle footprint', () => {
  const spec = CAR_CATALOG.chiron_ss;
  const nodes = buildLocalHitboxNodes(spec);
  assert.equal(nodes.length, 20);
  for (const node of nodes) {
    assert.ok(Math.abs(node.lx) <= spec.halfW);
    assert.ok(Math.abs(node.lz) <= spec.halfL);
    assert.ok(node.radius > 0 && node.radius <= 0.45);
  }
});

test('SoftBodyPhysics tracks frontal impact zone, mechanical degradation, and repair', () => {
  const spec = CAR_CATALOG.bmw_5;
  const sb = new SoftBodyPhysics(spec);

  const tiny = sb.applyImpact({ x: 0, y: 0.5, z: spec.halfL }, { x: 0, y: 0, z: -1 }, 1.5);
  assert.equal(tiny, null);
  assert.equal(sb.getOverallHealth(), 100);

  const evt = sb.applyImpact(
    { x: spec.halfW * 0.7, y: 0.6, z: spec.halfL * 0.9 },
    { x: -0.3, y: 0, z: -0.95 },
    18.0
  );
  assert.ok(evt !== null);
  assert.ok(evt.strength > 0.1);
  assert.ok(sb.zoneHealth.front < 80);
  assert.ok(sb.zoneHealth.left < 90);
  assert.ok(sb.mechHealth.radiator < 90);
  assert.ok(sb.mechHealth.axleFL < 90);
  assert.ok(sb.getOverallHealth() < 95);

  const mods = sb.getPerformanceModifiers();
  assert.ok(mods.engineFactor < 1.0);
  assert.ok(mods.aeroDragMult > 1.0);
  assert.ok(mods.steeringPull > 0, 'Left front axle damage should pull steering slightly');

  assert.equal(sb.applyLandingImpact(-3.0), null);
  const hardLand = sb.applyLandingImpact(-12.5);
  assert.ok(hardLand !== null);
  assert.ok(sb.mechHealth.axleFR < 100);

  sb.repair();
  assert.equal(sb.getOverallHealth(), 100);
  assert.equal(sb.zoneHealth.front, 100);
  assert.equal(sb.mechHealth.engine, 100);
  const cleanMods = sb.getPerformanceModifiers();
  assert.equal(cleanMods.engineFactor, 1);
  assert.equal(cleanMods.steeringPull, 0);
});

test('SoftBodyPhysics scales damage by impact direction, speed, and obstacle mass', () => {
  const spec = CAR_CATALOG.supra_mk5;

  // 1. Head-on perpendicular impact vs glancing scrape at identical speed
  const headOn = new SoftBodyPhysics(spec);
  const evtHead = headOn.applyImpact(
    { x: 0, y: 0.5, z: spec.halfL },
    { x: 0, y: 0, z: -1 },
    16,
    { x: 0, y: 0, z: 16 },
    6000
  );

  const scrape = new SoftBodyPhysics(spec);
  const evtScrape = scrape.applyImpact(
    { x: spec.halfW, y: 0.5, z: 0 },
    { x: -1, y: 0, z: 0 },
    16,
    { x: 1.5, y: 0, z: 16 }, // Mostly parallel to side wall
    6000
  );

  assert.ok(evtHead && evtScrape);
  assert.ok(
    evtHead.strength > evtScrape.strength,
    `Expected direct frontal crush (${evtHead.strength}) > glancing side scrape (${evtScrape.strength})`
  );

  // 2. Heavy wall vs light road sign post
  const heavyHit = new SoftBodyPhysics(spec);
  const lightHit = new SoftBodyPhysics(spec);
  const evtHeavy = heavyHit.applyImpact({ x: 0, y: 0.5, z: spec.halfL }, { x: 0, y: 0, z: -1 }, 14, { x: 0, y: 0, z: 14 }, 6000);
  const evtLight = lightHit.applyImpact({ x: 0, y: 0.5, z: spec.halfL }, { x: 0, y: 0, z: -1 }, 14, { x: 0, y: 0, z: 14 }, 250);
  assert.ok(evtHeavy && evtLight);
  assert.ok(evtHeavy.strength > evtLight.strength);
});

test('SoftBodyPhysics applies roof & flank crush on rollover', () => {
  const spec = CAR_CATALOG.amg_one;
  const sb = new SoftBodyPhysics(spec);
  assert.equal(sb.applyRoofRollDamage(1, 0.8), null);
  const evt = sb.applyRoofRollDamage(1, 9.5);
  assert.ok(evt !== null);
  assert.ok(sb.zoneHealth.roof < 100);
  assert.ok(sb.zoneHealth.left < 100);
});

test('SoftBodyPhysics detaches wheels & body parts on heavy hits, triggers totaled state, and restores on repair', () => {
  const spec = CAR_CATALOG.bmw_5;
  const sb = new SoftBodyPhysics(spec);

  // Repeated extreme front-left impacts sever FL wheel, bumper, hood and total the chassis
  for (let i = 0; i < 8; i++) {
    sb.applyImpact(
      { x: spec.halfW * 0.88, y: 0.4, z: spec.halfL * 0.85 },
      { x: -0.4, y: 0, z: -0.9 },
      28.0,
      { x: 0, y: 0, z: 28.0 },
      6000
    );
  }

  const debris = sb.consumePendingDebris();
  assert.ok(debris.length >= 1, 'Expected detached wheels or body parts queued as flying debris');
  const anyMissingWheel = sb.missingWheels.some(Boolean);
  assert.ok(anyMissingWheel, 'Expected at least one wheel detached after repeated heavy corner impacts');
  assert.ok(sb.detachedParts.size >= 1, 'Expected at least one exterior part detached');
  assert.equal(sb.totaled, true, 'Expected vehicle to become totaled after extreme damage');

  const mods = sb.getPerformanceModifiers();
  assert.equal(mods.totaled, true);
  assert.ok(mods.missingWheelCount >= 1);
  assert.ok(mods.lateralGripMult < 1.0);
  assert.ok(Math.abs(mods.cornerRollDrop) > 0 || Math.abs(mods.cornerPitchDrop) > 0);

  sb.repair();
  assert.equal(sb.totaled, false);
  assert.equal(sb.missingWheels.some(Boolean), false);
  assert.equal(sb.detachedParts.size, 0);
});

test('SoftBodyPhysics enforces per-car toughness stats and tank soft-body armor durability', () => {
  const fragile = new SoftBodyPhysics(CAR_CATALOG.amg_one);
  const tank = new SoftBodyPhysics(CAR_CATALOG.apex_tank);

  const evtFragile = fragile.applyImpact(
    { x: 0, y: 0.5, z: CAR_CATALOG.amg_one.halfL },
    { x: 0, y: 0, z: -1 },
    16,
    { x: 0, y: 0, z: 16 },
    4000
  );
  const evtTank = tank.applyImpact(
    { x: 0, y: 0.7, z: CAR_CATALOG.apex_tank.halfL },
    { x: 0, y: 0, z: -1 },
    16,
    { x: 0, y: 0, z: 16 },
    4000
  );

  assert.ok(evtFragile && evtTank);
  assert.ok(
    evtFragile.strength > evtTank.strength * 2.0,
    `Expected hypercar crush (${evtFragile.strength}) >> armored tank crush (${evtTank.strength})`
  );
  assert.ok(tank.zoneHealth.front < 100, 'Tank must still receive physical soft-body deformation on heavy collision');
});

test('SoftBodyPhysics tracks redline mechanical wear, breakdown cutoff, and stacked failure alerts', () => {
  const sb = new SoftBodyPhysics(CAR_CATALOG.supra_mk5);
  assert.equal(sb.getMechanicalFailureAlerts().length, 0);

  // Sustained redline throttle with heavy overheating & oil starvation
  for (let i = 0; i < 400; i++) {
    sb.updateRedlineWear(0.25, 0.96, 1.0, 0, 120);
  }
  const alerts = sb.getMechanicalFailureAlerts();
  assert.ok(alerts.some((a) => a.id === 'coolant'), 'Expected coolant/overheat alert after sustained redline');
  assert.ok(alerts.some((a) => a.id === 'oil'), 'Expected low oil alert after sustained redline');

  const mods = sb.getPerformanceModifiers();
  assert.ok(mods.engineFactor < 0.9, `Expected progressive engine power loss, got ${mods.engineFactor}`);
  assert.notEqual(mods.smokeKind, 'none', 'Expected hood smoke/steam on overheating/oil failure');

  sb.mechHealth.oilLevel = 0;
  sb.mechHealth.coolantLevel = 0;
  sb.mechHealth.engineTemp = 132;
  const critMods = sb.getPerformanceModifiers();
  assert.equal(critMods.brokenDown, true, 'Expected critical oil + extreme overheat to trigger breakdown');

  sb.repair();
  assert.equal(sb.getMechanicalFailureAlerts().length, 0);
  assert.equal(sb.getPerformanceModifiers().brokenDown, false);
});


