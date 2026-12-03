import test from 'node:test';
import assert from 'node:assert/strict';
import { EmergencySceneManager } from './emergencySystem';

test('EmergencySceneManager spawns police, ambulance, and fire in regular traffic patrol and dispatches to crash blockades', () => {
  const mgr = new EmergencySceneManager();
  assert.equal(mgr.getActiveSceneCount(), 0);
  assert.equal(mgr.getUnits().length, 9);
  assert.ok(mgr.getUnits().every((u) => u.mode === 'patrol' && u.emergencyActive === false));
  assert.equal(mgr.getActiveSirenCoords().length, 0);

  const crashed = [
    {
      id: 7,
      x: -4.5,
      y: 0,
      z: 95,
      axis: 'NS' as const,
      roadCoord: 0,
      kind: 'grid' as const,
      crashDeformTimer: 1.5,
    },
  ];

  mgr.update(0.05, crashed);
  assert.equal(mgr.getActiveSceneCount(), 1);

  const respondingUnits = mgr.getUnits().filter((u) => u.mode === 'responding');
  assert.equal(respondingUnits.length, 3);
  assert.ok(respondingUnits.every((u) => u.emergencyActive === true));
  assert.deepEqual(
    respondingUnits.map((u) => u.kind).sort(),
    ['ambulance', 'fire', 'police']
  );

  // Advance until all 3 emergency units arrive and form the road blockade
  for (let i = 0; i < 420; i++) {
    mgr.update(0.05, crashed);
  }
  const blockingUnits = mgr.getUnits().filter((u) => u.mode === 'blocking');
  assert.equal(blockingUnits.length, 3, 'Expected all 3 emergency units to block the crash scene');
  assert.equal(mgr.getBlockadeZones().length, 1);
  assert.equal(mgr.getVehicleObstacles().length, 9);

  // Crashed CPU despawns after 60s -> remove from crashedAgents -> emergency units depart and resume non-emergency patrol
  mgr.update(0.05, []);
  assert.equal(mgr.getActiveSceneCount(), 0);
  const departing = mgr.getUnits().filter((u) => u.mode === 'departing');
  assert.equal(departing.length, 3, 'Expected police, ambulance, and fire units to leave once crashed CPU despawns');

  for (let i = 0; i < 250; i++) {
    mgr.update(0.05, []);
  }
  const nonPatrol = mgr.getUnits().filter((u) => u.mode !== 'patrol');
  assert.equal(nonPatrol.length, 0, 'Expected all emergency units to resume regular patrol with sirens off');
  assert.equal(mgr.getActiveSirenCoords().length, 0);
});

test('EmergencySceneManager emits active siren coordinates only when responding, avoids obstacles, and applies soft-body deformation', () => {
  const mgr = new EmergencySceneManager();
  const crashed = [
    {
      id: 11,
      x: 115.5,
      y: 0,
      z: 90,
      axis: 'NS' as const,
      roadCoord: 120,
      kind: 'grid' as const,
      crashDeformTimer: 2.0,
    },
  ];

  mgr.update(0.05, crashed);
  const sirens = mgr.getActiveSirenCoords();
  assert.equal(sirens.length, 3);
  assert.ok(sirens.every((s) => s.pursuing === true));

  const u0 = mgr.getUnits()[0];
  const blocker = [
    {
      id: 888,
      kind: 'traffic' as const,
      x: u0.x + Math.sin(u0.yaw) * 4.0,
      y: 0,
      z: u0.z + Math.cos(u0.yaw) * 4.0,
      yaw: u0.yaw,
      halfW: 0.98,
      halfL: 2.4,
      height: 1.5,
      speed: 0,
      mass: 1650,
    },
  ];
  for (let i = 0; i < 40; i++) {
    mgr.update(0.05, crashed, [], blocker);
  }
  const distToBlocker = Math.hypot(u0.x - blocker[0].x, u0.z - blocker[0].z);
  assert.ok(distToBlocker >= 1.75, `Expected emergency unit to avoid overlapping vehicle obstacle, dist=${distToBlocker}`);

  const amb = mgr.getUnits().find((u) => u.kind === 'ambulance')!;
  const beforeHealth = amb.softBody.getOverallHealth();
  mgr.applyUnitImpact(
    9500 + amb.id,
    0.4,
    0,
    18.0,
    { x: amb.x, y: amb.y + 0.6, z: amb.z + amb.halfL },
    { x: 0, y: 0, z: -1 },
    { x: 0, z: -18 },
    1800
  );
  assert.ok(amb.softBody.getOverallHealth() < beforeHealth);
  assert.ok(amb.deformEvents.length >= 1);
});
