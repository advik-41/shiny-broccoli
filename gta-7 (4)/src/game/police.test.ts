import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EVADE_ESCAPE_DISTANCE,
  PRECINCT_CENTER,
  PoliceSystem,
  WANTED_AGGRESSION,
  computeCivilianPoliceYield,
} from './policeSystem';
import { MILITARY_BASE } from './catalog';

test('PoliceSystem right-hand cruiser spawns, higher speed limits, and civilian yield', () => {
  const sys = new PoliceSystem();
  const cruisers = sys.getCruisers();
  assert.equal(cruisers.length, 12);
  assert.equal(sys.status, 'clear');

  // Verify fixed right-hand-lane patrol coordinates
  assert.equal(cruisers[1].x, -115.5);
  assert.equal(cruisers[4].z, -124.5);
  assert.equal(cruisers[7].x, -244.5);

  // 78 mph in the city beside cruiser #2 must NOT trigger speeding (limit raised to 82 mph)
  const c2 = cruisers[2];
  sys.update(0.05, {
    x: c2.x + 12,
    y: 0,
    z: c2.z,
    vx: 0,
    vz: 34,
    speedMph: 78,
    mode: 'driving',
    totaled: false,
    rolledOver: false,
  });
  assert.equal(sys.status, 'clear');

  // 115 mph on the Beltway beside cruiser #5 must NOT trigger speeding (highway limit 118 mph)
  const c5 = cruisers[5];
  sys.update(0.05, {
    x: c5.x,
    y: 0,
    z: c5.z,
    vx: 51,
    vz: 0,
    speedMph: 115,
    mode: 'driving',
    totaled: false,
    rolledOver: false,
  });
  assert.equal(sys.status, 'clear');

  // Single 86 mph speeding pass is below 3-offense threshold so police stay clear
  sys.update(0.05, {
    x: c2.x + 12,
    y: 0,
    z: c2.z,
    vx: 0,
    vz: 38,
    speedMph: 86,
    mode: 'driving',
    totaled: false,
    rolledOver: false,
  });
  assert.equal(sys.status, 'clear');

  // Repeating offenses triggers 1-star pursuit with slower chase speeds
  sys.reportOffense('collision', c2.x + 12, c2.z);
  sys.reportOffense('collision', c2.x + 12, c2.z);
  assert.equal(sys.status, 'chasing');
  assert.ok(sys.wantedLevel >= 1);
  assert.equal(WANTED_AGGRESSION[1].chaseSpeed, 15.0);
  const hud = sys.getHudState();
  assert.ok(hud.activePursuers >= 1);

  const yieldClose = computeCivilianPoliceYield(
    c2.x + 10,
    c2.z,
    0,
    sys.getPursuingCruiserCoords()
  );
  assert.ok(yieldClose.speedFactor < 0.75, 'Expected civilian car near pursuing cruiser to slow down');
  assert.ok(yieldClose.pullRightOffset > 0.5, 'Expected civilian car near pursuing cruiser to pull right');
});

test('Police escalation depends on offense count across 5 aggression tiers, and totaling car triggers BUSTED', () => {
  const sys = new PoliceSystem();
  const c2 = sys.getCruisers()[2];
  // Requires 3 offenses for 1-star wanted level
  sys.reportOffense('speeding', c2.x + 10, c2.z);
  sys.reportOffense('collision', c2.x + 10, c2.z);
  assert.equal(sys.wantedLevel, 0);
  sys.reportOffense('collision', c2.x + 10, c2.z);
  assert.equal(sys.wantedLevel, 1);
  const initialPursuers = sys.getHudState().activePursuers;

  // Time alone without additional offenses must NOT auto-escalate wanted level
  for (let i = 0; i < 120; i++) {
    sys.update(0.05, {
      x: 40,
      y: 0,
      z: 40,
      vx: 15,
      vz: 15,
      speedMph: 65,
      mode: 'driving',
      totaled: false,
      rolledOver: false,
    });
  }
  assert.equal(sys.wantedLevel, 1, 'Expected wanted level to stay at 1 without new offenses');

  // Repeating offenses escalates exponentially (3 -> 8 -> 17 -> 32 -> 55 -> 90)
  for (let k = 0; k < 16; k++) {
    sys.reportOffense('collision', 40, 40);
  }
  assert.equal(sys.status, 'chasing');
  assert.ok(sys.wantedLevel >= 3, `Expected wantedLevel >= 3 after 19 offenses, got ${sys.wantedLevel}`);
  assert.ok(WANTED_AGGRESSION[5].chaseSpeed > WANTED_AGGRESSION[1].chaseSpeed);
  assert.ok(
    sys.getHudState().activePursuers > initialPursuers,
    `Expected more police pursuers (${sys.getHudState().activePursuers}) than initial (${initialPursuers})`
  );

  // Totaling vehicle during chase immediately busts player
  sys.update(0.05, {
    x: 40,
    y: 0,
    z: 40,
    vx: 0,
    vz: 0,
    speedMph: 0,
    mode: 'driving',
    totaled: true,
    rolledOver: false,
  });
  assert.equal(sys.status, 'busted');
  assert.ok(sys.bustedReason?.includes('totaled'));
});

test('Police officer exits cruiser on stop, strikes player, arrests to busted, and resetAfterArrest clears chase', () => {
  const sys = new PoliceSystem();
  const c0 = sys.getCruisers()[0];
  sys.reportOffense('rammed_police', c0.x + 8, c0.z);
  sys.reportOffense('rammed_police', c0.x + 8, c0.z);
  assert.equal(sys.status, 'chasing');

  let totalBatonHits = 0;
  for (let i = 0; i < 160 && sys.status === 'chasing'; i++) {
    const out = sys.update(0.05, {
      x: c0.x + 6,
      y: 0,
      z: c0.z,
      vx: 0,
      vz: 0,
      speedMph: 0,
      mode: 'walking',
      totaled: false,
      rolledOver: false,
    });
    totalBatonHits += out.batonHitCount;
  }

  assert.ok(totalBatonHits >= 1, `Expected arresting officer to deliver baton strikes, got ${totalBatonHits}`);
  assert.equal(sys.status, 'busted');
  assert.ok(sys.bustedReason && sys.bustedReason.length > 0);

  sys.resetAfterArrest();
  assert.equal(sys.status, 'clear');
  assert.equal(sys.wantedLevel, 0);
  assert.equal(sys.arrestProgress, 0);
  assert.ok(Math.hypot(PRECINCT_CENTER.x - (-180), PRECINCT_CENTER.z - 60) < 1);
});

test('Player evades police pursuit only by staying >= 400m away from all pursuers', () => {
  assert.equal(EVADE_ESCAPE_DISTANCE, 400);
  const sys = new PoliceSystem();
  const c0 = sys.getCruisers()[0];
  sys.reportOffense('speeding', c0.x + 10, c0.z);
  sys.reportOffense('collision', c0.x + 10, c0.z);
  sys.reportOffense('collision', c0.x + 10, c0.z);
  assert.equal(sys.status, 'chasing');

  // At 260m away, still within 400m chase radius -> must NOT evade
  for (let i = 0; i < 65; i++) {
    sys.update(0.05, {
      x: c0.x - 260,
      y: 0,
      z: c0.z,
      vx: 0,
      vz: 0,
      speedMph: 60,
      mode: 'driving',
      totaled: false,
      rolledOver: false,
    });
  }
  assert.equal(sys.status, 'chasing');

  // Move past 400m from every cruiser on the map
  const farX = 1150;
  const farZ = 1150;
  for (let i = 0; i < 65 && sys.status === 'chasing'; i++) {
    sys.update(0.05, {
      x: farX,
      y: 0,
      z: farZ,
      vx: 0,
      vz: 0,
      speedMph: 70,
      mode: 'driving',
      totaled: false,
      rolledOver: false,
    });
  }

  assert.equal(sys.status, 'evaded');
});

test('Highway patrol cruisers follow curved Beltway loop corners and steer/separate around vehicle obstacles', () => {
  const sys = new PoliceSystem();
  const c5 = sys.getCruisers()[5]; // Beltway North patrol

  // Advance Beltway patrol cruiser continuously for 45s — must remain near Beltway loop (never hit straight-line wall)
  for (let i = 0; i < 900; i++) {
    sys.update(0.05, {
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vz: 0,
      speedMph: 0,
      mode: 'driving',
      totaled: false,
      rolledOver: false,
    });
  }
  const radialMax = Math.max(Math.abs(c5.x), Math.abs(c5.z));
  assert.ok(radialMax >= 560 && radialMax <= 600, `Expected highway cruiser on Beltway loop [560..600], got ${radialMax}`);

  // Place stationary traffic obstacle directly ahead of patrolling cruiser #1
  const c1 = sys.getCruisers()[1];
  const obs = [
    {
      id: 777,
      kind: 'traffic' as const,
      x: c1.x + Math.sin(c1.yaw) * 4.5,
      y: 0,
      z: c1.z + Math.cos(c1.yaw) * 4.5,
      yaw: c1.yaw,
      halfW: 0.98,
      halfL: 2.4,
      height: 1.5,
      speed: 0,
      mass: 1650,
    },
  ];
  for (let i = 0; i < 40; i++) {
    sys.update(
      0.05,
      { x: 0, y: 0, z: 0, vx: 0, vz: 0, speedMph: 0, mode: 'driving', totaled: false, rolledOver: false },
      [],
      obs
    );
  }
  const distToObs = Math.hypot(c1.x - obs[0].x, c1.z - obs[0].z);
  assert.ok(distToObs >= 1.75, `Expected cruiser not to overlap or plow through vehicle obstacle, dist=${distToObs}`);
});

test('Fort Apex Military Base breach dispatches police and patrolling cruisers obey red lights', () => {
  const sys = new PoliceSystem();
  const c1 = sys.getCruisers()[1]; // NS cruiser with patrolDir = -1 heading North (-Z) toward z=0 red light
  c1.z = 21.5;

  for (let i = 0; i < 40; i++) {
    sys.update(
      0.05,
      { x: 0, y: 0, z: -200, vx: 0, vz: 0, speedMph: 0, mode: 'driving', totaled: false, rolledOver: false },
      [],
      [],
      [
        { axis: 'NS', state: 'RED' },
        { axis: 'EW', state: 'GREEN' },
      ]
    );
  }
  assert.ok(c1.speed < 2.0 && c1.z > 12.0, `Patrolling cruiser must stop before NS red light, speed=${c1.speed}, z=${c1.z}`);

  const breached = sys.reportBaseBreach(MILITARY_BASE.centerX, MILITARY_BASE.centerZ);
  assert.equal(breached, true);
  assert.equal(sys.status, 'chasing');
  assert.ok(sys.wantedLevel >= 2);
  assert.equal(sys.offenseLabel, 'Military Base Trespassing');
});

test('Cruiser occupants never shoot from moving police cars while dismounted officers fire on foot and cruisers absorb blast damage', () => {
  const sys = new PoliceSystem();
  const c0 = sys.getCruisers()[0];
  for (let i = 0; i < 16; i++) {
    sys.reportOffense('rammed_police', c0.x + 12, c0.z);
  }
  assert.ok(sys.wantedLevel >= 4, `Expected wantedLevel >= 4, got ${sys.wantedLevel}`);

  let bulletsFromCruisers = 0;
  for (let step = 0; step < 30; step++) {
    const out = sys.update(0.05, {
      x: c0.x + 28,
      y: 0,
      z: c0.z,
      vx: 0,
      vz: 24,
      speedMph: 45,
      mode: 'driving',
      totaled: false,
      rolledOver: false,
    });
    bulletsFromCruisers += out.bulletSpawns.length;
  }
  assert.equal(bulletsFromCruisers, 0, 'Police officers must not shoot from inside cruisers');

  const blastHit = sys.applyExplosionToCruisers({ x: c0.x + 2, y: 0, z: c0.z + 2 }, 11.5);
  assert.ok(blastHit.hitCount >= 1);
  assert.equal(c0.softBody.totaled, true);

  sys.triggerExternalBusted('Apprehended by Fort Apex Security');
  assert.equal(sys.status, 'busted');
  assert.equal(sys.bustedReason, 'Apprehended by Fort Apex Security');
});

test('Wanted Level 6 Military Lockdown requires heavy escalation, deploys road-following tanks, fires 120mm shells, and routes via Fort Apex gate', () => {
  const sys = new PoliceSystem();
  const c0 = sys.getCruisers()[0];

  // Even 30 rammed_police offenses (60 weight) stays at 5 stars — 6 stars (>=90) is exponentially hard to trigger
  for (let i = 0; i < 30; i++) {
    sys.reportOffense('rammed_police', c0.x + 8, c0.z);
  }
  assert.equal(sys.wantedLevel, 5);
  assert.equal(sys.getTankPursuers().every((t) => !t.active), true);

  // Reach >= 90 offense weight -> 6-Star Military Lockdown deploys tanks
  for (let i = 0; i < 15; i++) {
    sys.reportOffense('rammed_police', c0.x + 8, c0.z);
  }
  assert.equal(sys.wantedLevel, 6);
  assert.equal(WANTED_AGGRESSION[6].label, 'Military Lockdown');

  // Tanks must spawn outside active render distance (no near pop-in) and close in to fire 120mm shells
  let shellsFired = 0;
  let checkedSpawnDist = false;
  for (let step = 0; step < 360; step++) {
    const out = sys.update(0.05, {
      x: 0,
      y: 0,
      z: 40,
      vx: 0,
      vz: 0,
      speedMph: 25,
      mode: 'driving',
      totaled: false,
      rolledOver: false,
    });
    if (!checkedSpawnDist) {
      checkedSpawnDist = true;
      for (const tp of sys.getTankPursuers()) {
        if (tp.active) {
          assert.ok(Math.hypot(tp.x - 0, tp.z - 40) >= 190, '6-star tank must spawn outside active render distance');
        }
      }
    }
    shellsFired += out.tankShellSpawns.length;
  }
  const activeTanks = sys.getTankPursuers().filter((t) => t.active);
  assert.equal(activeTanks.length, 2, 'Expected 2 pursuit tanks active at Wanted Level 6');
  assert.ok(shellsFired >= 1, `Expected 6-star pursuit tanks to fire 120mm shells once in range, got ${shellsFired}`);
  assert.ok(sys.getVehicleObstacles().some((o) => o.id >= 9800));

  // Evade past 400m clears tank pursuers cleanly
  for (let step = 0; step < 65 && sys.status === 'chasing'; step++) {
    sys.update(0.05, {
      x: 1180,
      y: 0,
      z: 1180,
      vx: 0,
      vz: 0,
      speedMph: 70,
      mode: 'driving',
      totaled: false,
      rolledOver: false,
    });
  }
  assert.equal(sys.status, 'evaded');
  assert.equal(sys.getTankPursuers().every((t) => !t.active), true);

  sys.resetAfterArrest();
  assert.equal(sys.getTankPursuers().every((t) => !t.active && t.mode === 'pursue'), true);
});

test('Dead-driver or totaled police cruisers stop as wrecks, despawn when unrendered, and officer run-overs scale with vehicle mass', () => {
  const sys = new PoliceSystem();
  const c0 = sys.getCruisers()[0];
  sys.reportOffense('collision', c0.x + 8, c0.z);

  // Kill specific cruiser driver via lethal bullet damage
  for (let i = 0; i < 12; i++) {
    sys.applyBulletDamageToCruiser(0, { x: c0.x, y: c0.y + 0.9, z: c0.z }, { x: 0, y: 0, z: 1 }, 12);
  }
  assert.equal(c0.driverAlive, false);
  assert.equal(c0.mode, 'disabled');

  const wreckX = c0.x;
  const wreckZ = c0.z;
  // While player remains close (< 180m), wreck stays stopped on scene
  for (let i = 0; i < 40; i++) {
    sys.update(0.05, {
      x: wreckX + 20,
      y: 0,
      z: wreckZ,
      vx: 0,
      vz: 0,
      speedMph: 0,
      mode: 'driving',
      totaled: false,
      rolledOver: false,
    });
  }
  assert.equal(c0.mode, 'disabled');
  assert.ok(Math.hypot(c0.x - wreckX, c0.z - wreckZ) < 1.5, 'Disabled wreck must remain stopped in place');

  // Move far out of render range + wait wreckTimer >= 8s -> wreck despawns cleanly to reserve pool
  for (let i = 0; i < 180; i++) {
    sys.update(0.05, {
      x: wreckX + 420,
      y: 0,
      z: wreckZ + 420,
      vx: 0,
      vz: 0,
      speedMph: 0,
      mode: 'driving',
      totaled: false,
      rolledOver: false,
    });
  }
  assert.equal(c0.driverAlive, true);
  assert.equal(c0.mode, 'patrol');

  // Verify mass-scaled officer run-over damage
  const officers = sys.getOfficers();
  officers[0].active = true;
  officers[0].alive = true;
  officers[0].hp = 100;
  officers[0].stunTimer = 0;
  officers[0].x = 50;
  officers[0].y = 0;
  officers[0].z = 50;
  const lightHit = sys.checkOfficerRunOvers(50, 0, 50, 0, 8.0, 0.9, 2.0, 0, 1000);
  assert.equal(lightHit.hit, true);
  const hpAfterLight = officers[0].hp;

  officers[1].active = true;
  officers[1].alive = true;
  officers[1].hp = 100;
  officers[1].stunTimer = 0;
  officers[1].x = 80;
  officers[1].y = 0;
  officers[1].z = 80;
  const heavyHit = sys.checkOfficerRunOvers(80, 0, 80, 0, 8.0, 1.4, 3.0, 0, 6500);
  assert.equal(heavyHit.hit, true);
  assert.ok(officers[1].hp < hpAfterLight, `Expected heavier vehicle (6500kg) to deal more run-over damage (hp=${officers[1].hp} vs light hp=${hpAfterLight})`);
});
