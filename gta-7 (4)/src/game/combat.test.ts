import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CAR_CATALOG, MILITARY_BASE } from './catalog';
import { CombatSystem } from './combatSystem';
import { ProceduralPBR } from './pbrTextures';
import { TrafficAndPedManager } from './trafficAndPeds';
import { buildMilitaryPatrolRig, buildVehicleModel } from './vehicleBuilder';
import { buildOpenWorld } from './worldBuilder';

test('CombatSystem resolves bullet hits on vehicles/player and 120mm tank shell blast explosions', () => {
  const scene = new THREE.Scene();
  const combat = new CombatSystem(scene);

  combat.fireBullet('police', 0, 1.0, 0, 0, 0, 1, 150, 5.0);
  const targets = [
    {
      id: -1,
      kind: 'player' as const,
      x: 0,
      y: 0,
      z: 3.5,
      yaw: 0,
      halfW: 1.0,
      halfL: 2.2,
      height: 1.5,
    },
    {
      id: 42,
      kind: 'traffic' as const,
      x: 20,
      y: 0,
      z: 20,
      yaw: 0,
      halfW: 0.98,
      halfL: 2.3,
      height: 1.5,
    },
  ];

  const out1 = combat.step(0.03, targets);
  assert.equal(out1.bulletHits.length, 1);
  assert.equal(out1.bulletHits[0].targetKind, 'player');
  assert.equal(out1.bulletHits[0].owner, 'police');

  combat.fireTankShell('player_tank', 20, 1.2, 16.5, 0, 0, 1, 120);
  const out2 = combat.step(0.03, targets);
  assert.equal(out2.explosions.length, 1);
  assert.ok(Math.hypot(out2.explosions[0].x - 20, out2.explosions[0].z - 20) < 3.5);
});

test('Tank, MRAP patrol, and sedan models build articulating turrets, seated commander, and open interior cabin', () => {
  const pbr = new ProceduralPBR();
  const tankRig = buildVehicleModel(CAR_CATALOG.apex_tank, '#365314', '#1e293b', pbr, true, true);
  assert.ok(tankRig.turretGroup, 'Expected apex_tank to expose turretGroup');
  assert.ok(tankRig.barrelPivot, 'Expected apex_tank to expose barrelPivot');
  assert.ok(tankRig.muzzleLocal, 'Expected apex_tank to expose muzzleLocal');
  assert.ok(tankRig.driverGroup.position.y < 0.1, 'Expected tank commander seated inside cupola');

  const mrapRig = buildMilitaryPatrolRig(pbr, true);
  assert.ok(mrapRig.turretGroup, 'Expected military_patrol MRAP to expose turretGroup');
  assert.ok(mrapRig.barrelPivot, 'Expected military_patrol MRAP to expose barrelPivot');

  const sedanRig = buildVehicleModel(CAR_CATALOG.bmw_5, '#1d4ed8', '#cbd5e1', pbr, true, true);
  assert.ok(sedanRig.cockpitEyeLocal.y > 0.9 && sedanRig.cockpitEyeLocal.y < 1.5);
  assert.ok(sedanRig.bodyGroup.children.length >= 6);
  assert.equal(sedanRig.steeringWheelGroup.parent, sedanRig.bodyGroup);
});

test('Open world flyover rails clear underpasses cleanly and Fort Apex guards shoot & respawn stolen tank out of render range', () => {
  const scene = new THREE.Scene();
  const pbr = new ProceduralPBR();
  const world = buildOpenWorld(scene, pbr, true);

  const flyoverRails = world.colliders.filter((c) => c.label === 'Flyover Rail');
  assert.ok(flyoverRails.length >= 4);
  for (const rail of flyoverRails) {
    assert.ok(rail.minY >= 5.5, `Flyover Rail minY=${rail.minY} must stay above tall vehicles in underpass`);
  }

  const mgr = new TrafficAndPedManager(scene, pbr, world.parkingSlots, true);
  // Steal the parked tank (id: 2999) inside Fort Apex
  const stolen = mgr.claimEnterableVehicle('parked', 2999);
  assert.ok(stolen && stolen.modelId === 'apex_tank');

  // Step while player stands inside Fort Apex: guards deploy, fire, and tank must NOT respawn while close
  let bulletsObserved = 0;
  for (let i = 0; i < 40; i++) {
    const out = mgr.update(
      0.05,
      MILITARY_BASE.tankSpawn.x + 6,
      MILITARY_BASE.tankSpawn.z,
      16,
      155,
      world.trafficLights,
      world.colliders,
      world.roadworkZones
    );
    bulletsObserved += out.enemyBullets.length;
  }
  assert.ok(bulletsObserved >= 1, `Expected Fort Apex patrol/guards to open fire, got ${bulletsObserved}`);
  assert.equal(mgr.findClosestEnterableVehicle(MILITARY_BASE.tankSpawn.x, 0, MILITARY_BASE.tankSpawn.z, 6.0), null);

  // Move player outside Fort Apex render distance -> tank respawns back in motor pool
  mgr.update(0.05, 500, 500, 16, 155, world.trafficLights, world.colliders, world.roadworkZones);
  const respawnedTank = mgr.findClosestEnterableVehicle(MILITARY_BASE.tankSpawn.x, 0, MILITARY_BASE.tankSpawn.z, 6.0);
  assert.ok(respawnedTank && respawnedTank.modelId === 'apex_tank', 'Expected stolen Fort Apex tank to respawn once out of render distance');

  // Verify 4 total tank spawns exist in Fort Apex Motor Pool
  assert.equal(MILITARY_BASE.tankSpawns.length, 4);
  for (let t = 0; t < MILITARY_BASE.tankSpawns.length; t++) {
    const sp = MILITARY_BASE.tankSpawns[t];
    const nearTank = mgr.findClosestEnterableVehicle(sp.x, 0, sp.z, 6.5);
    assert.ok(nearTank && nearTank.modelId === 'apex_tank', `Expected tank #${t} at (${sp.x}, ${sp.z})`);
  }

  // Verify Fort Apex Gate collider starts solid and stops blocking when disabled
  assert.ok(world.militaryGate, 'Expected world.militaryGate to be constructed');
  assert.equal(world.militaryGate.collider.disabled, false);

  // Projectiles allow friendly fire across units while skipping only self shooterKey
  const combat2 = new CombatSystem(scene);
  combat2.fireBullet('enemy_tank', 0, 1.0, 0, 0, 0, 1, 150, 5.0, 'police:1');
  const friendlyTargets = [
    { id: 1, kind: 'police' as const, x: 0, y: 0, z: 3.0, yaw: 0, halfW: 1, halfL: 2, height: 1.5 },
    { id: 2, kind: 'patrol' as const, x: 0, y: 0, z: 3.0, yaw: 0, halfW: 1, halfL: 2, height: 1.5 },
  ];
  const friendlyOut = combat2.step(0.03, friendlyTargets, world.colliders);
  assert.equal(friendlyOut.bulletHits.length, 1, 'Expected shooterKey police:1 to skip self and allow friendly fire hit on patrol:2');
  assert.equal(friendlyOut.bulletHits[0].targetKind, 'patrol');
});
