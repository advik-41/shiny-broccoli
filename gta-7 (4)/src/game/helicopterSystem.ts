import * as THREE from 'three';
import { CombatTargetBox } from './combatSystem';
import { DebrisSystem } from './debris';
import { soundEngine } from './soundEngine';
import { WorldElevation } from './worldElevation';

export interface HelicopterUnit {
  type: 'police' | 'army';
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  mainRotorRot: number;
  tailRotorRot: number;
  health: number;
  maxHealth: number;
  alive: boolean;
  crashing: boolean;
  crashTimer: number;
  fireCooldown: number;
  rocketCooldown: number;
  strobeTimer: number;
}

export interface HelicopterRig {
  root: THREE.Group;
  fuselage: THREE.Mesh;
  tailBoom: THREE.Mesh;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
  skids: THREE.Group;
  searchlight: THREE.SpotLight | null;
  searchlightBeam: THREE.Mesh | null;
  searchlightTarget: THREE.Object3D;
  strobeRed: THREE.Mesh;
  strobeBlue: THREE.Mesh;
  cannonTurret?: THREE.Group;
  rocketPods?: THREE.Mesh[];
}

export interface HelicopterStepOutput {
  bulletSpawns: Array<{
    x: number;
    y: number;
    z: number;
    dx: number;
    dy: number;
    dz: number;
    shooterKey: string;
    isAutocannon?: boolean;
  }>;
  rocketSpawns: Array<{
    x: number;
    y: number;
    z: number;
    dx: number;
    dy: number;
    dz: number;
  }>;
  smokePuffs: Array<{ x: number; y: number; z: number; isFire: boolean }>;
  crashedExplosions: Array<{ x: number; y: number; z: number }>;
  scoutFeedingPlayerPos: boolean;
}

export class HelicopterSystem {
  private units: HelicopterUnit[] = [];
  private rigs: HelicopterRig[] = [];
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Unit 0: Police Aerial Surveillance Helicopter (spawns at Wanted >= 3)
    this.units.push({
      type: 'police',
      active: false,
      x: 0,
      y: 54,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: 0,
      roll: 0,
      speed: 0,
      mainRotorRot: 0,
      tailRotorRot: 0,
      health: 180,
      maxHealth: 180,
      alive: true,
      crashing: false,
      crashTimer: 0,
      fireCooldown: 0,
      rocketCooldown: 0,
      strobeTimer: 0,
    });

    // Unit 1: Army Heavy Attack Gunship (spawns at Wanted >= 5 or 6)
    this.units.push({
      type: 'army',
      active: false,
      x: 0,
      y: 48,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: 0,
      roll: 0,
      speed: 0,
      mainRotorRot: 0,
      tailRotorRot: 0,
      health: 320,
      maxHealth: 320,
      alive: true,
      crashing: false,
      crashTimer: 0,
      fireCooldown: 1.2,
      rocketCooldown: 4.5,
      strobeTimer: 0,
    });

    for (let u = 0; u < this.units.length; u++) {
      const rig = this.buildChopperRig(this.units[u].type);
      this.rigs.push(rig);
      this.scene.add(rig.root);
    }
  }

  private buildChopperRig(type: 'police' | 'army'): HelicopterRig {
    const root = new THREE.Group();
    root.visible = false;

    const isPolice = type === 'police';
    const bodyColor = isPolice ? '#0f172a' : '#2b3327';
    const accentColor = isPolice ? '#f8fafc' : '#1a2217';

    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyColor,
      roughness: 0.38,
      metalness: 0.45,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.42,
      metalness: 0.35,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: '#090d16',
      roughness: 0.65,
      metalness: 0.35,
    });
    const canopyGlass = new THREE.MeshPhysicalMaterial({
      color: isPolice ? '#38bdf8' : '#eab308',
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.72,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.25,
      metalness: 0.85,
    });

    // 1. Sleek Fuselage
    const fuselage = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.2, 5.8), bodyMat);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.25, 2.4, 12), bodyMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0, 3.8);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.2, 2.6), canopyGlass);
    canopy.position.set(0, 0.65, 1.8);
    canopy.rotation.x = -0.22;

    // Tail Boom & Fin
    const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 6.8, 10), accentMat);
    tailBoom.rotation.x = -Math.PI / 2;
    tailBoom.position.set(0, 0.45, -5.8);

    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.9, 1.4), accentMat);
    tailFin.position.set(0, 1.15, -9.2);

    // 2. Main Rotor Assembly
    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 1.65, 0.4);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.75, 10), steelMat);
    const bladeGeo = new THREE.BoxGeometry(11.8, 0.045, 0.38);
    const blade1 = new THREE.Mesh(bladeGeo, darkMat);
    const blade2 = new THREE.Mesh(bladeGeo, darkMat);
    blade2.rotation.y = Math.PI / 2;
    mainRotor.add(mast, blade1, blade2);

    // 3. Tail Rotor
    const tailRotor = new THREE.Group();
    tailRotor.position.set(0.32, 1.35, -9.2);
    const tailBlade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.9, 0.16), darkMat);
    tailRotor.add(tailBlade);

    // 4. Landing Skids
    const skids = new THREE.Group();
    [-0.95, 0.95].forEach((sx) => {
      const runner = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 5.4, 8), steelMat);
      runner.rotation.x = Math.PI / 2;
      runner.position.set(sx, -1.35, 0.4);
      [-1.4, 1.4].forEach((sz) => {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 6), steelMat);
        strut.position.set(sx, -1.0, sz);
        skids.add(strut);
      });
      skids.add(runner);
    });

    // Strobe lights
    const strobeRed = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#ef4444' })
    );
    strobeRed.position.set(-1.1, -1.3, 0);

    const strobeBlue = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#3b82f6' })
    );
    strobeBlue.position.set(1.1, -1.3, 0);

    root.add(fuselage, nose, canopy, tailBoom, tailFin, mainRotor, tailRotor, skids, strobeRed, strobeBlue);

    // 5. Police Searchlight or Army Autocannon/Rockets
    let searchlight: THREE.SpotLight | null = null;
    let searchlightBeam: THREE.Mesh | null = null;
    const searchlightTarget = new THREE.Object3D();
    this.scene.add(searchlightTarget);

    let cannonTurret: THREE.Group | undefined;
    const rocketPods: THREE.Mesh[] = [];

    if (isPolice) {
      searchlight = new THREE.SpotLight('#ffffff', 4.5, 95, 0.42, 0.5, 1.2);
      searchlight.position.set(0, -1.2, 2.2);
      searchlight.target = searchlightTarget;
      root.add(searchlight);

      searchlightBeam = new THREE.Mesh(
        new THREE.ConeGeometry(5.5, 42, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#e0f2fe',
          transparent: true,
          opacity: 0.12,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      searchlightBeam.position.set(0, -21, 12);
      searchlightBeam.rotation.x = Math.PI / 2;
      root.add(searchlightBeam);
    } else {
      // Army Chin 30mm Autocannon Turret
      cannonTurret = new THREE.Group();
      cannonTurret.position.set(0, -0.95, 3.2);
      const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.25, 10), darkMat);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.45, 8), steelMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0, 0.75);
      cannonTurret.add(turretBase, barrel);
      root.add(cannonTurret);

      // Wing stub rocket pods
      [-1.65, 1.65].forEach((rx) => {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.4, 10), darkMat);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(rx, -0.35, 0.6);
        rocketPods.push(pod);
        root.add(pod);
      });
    }

    return {
      root,
      fuselage,
      tailBoom,
      mainRotor,
      tailRotor,
      skids,
      searchlight,
      searchlightBeam,
      searchlightTarget,
      strobeRed,
      strobeBlue,
      cannonTurret,
      rocketPods,
    };
  }

  public step(
    dt: number,
    wantedLevel: number,
    playerPos: { x: number; y: number; z: number; vx: number; vz: number },
    debrisSys?: DebrisSystem
  ): HelicopterStepOutput {
    const safeDt = Math.min(0.08, dt);
    const out: HelicopterStepOutput = {
      bulletSpawns: [],
      rocketSpawns: [],
      smokePuffs: [],
      crashedExplosions: [],
      scoutFeedingPlayerPos: false,
    };

    // Unit 0: Police Helicopter (Wanted >= 3)
    const polUnit = this.units[0];
    const polRig = this.rigs[0];
    if (wantedLevel >= 3 && !polUnit.active && polUnit.alive) {
      polUnit.active = true;
      polUnit.x = playerPos.x + 120;
      polUnit.z = playerPos.z + 120;
      polUnit.y = 55;
      polUnit.health = polUnit.maxHealth;
      polRig.root.visible = true;
    } else if (wantedLevel < 3 && polUnit.active && !polUnit.crashing) {
      polUnit.active = false;
      polRig.root.visible = false;
    }

    // Unit 1: Army Attack Chopper (Wanted >= 5)
    const armUnit = this.units[1];
    const armRig = this.rigs[1];
    if (wantedLevel >= 5 && !armUnit.active && armUnit.alive) {
      armUnit.active = true;
      armUnit.x = playerPos.x - 140;
      armUnit.z = playerPos.z - 140;
      armUnit.y = 48;
      armUnit.health = armUnit.maxHealth;
      armRig.root.visible = true;
    } else if (wantedLevel < 5 && armUnit.active && !armUnit.crashing) {
      armUnit.active = false;
      armRig.root.visible = false;
    }

    for (let u = 0; u < this.units.length; u++) {
      const unit = this.units[u];
      const rig = this.rigs[u];
      if (!unit.active || !rig) continue;

      unit.mainRotorRot += safeDt * 48;
      unit.tailRotorRot += safeDt * 64;
      rig.mainRotor.rotation.y = unit.mainRotorRot;
      rig.tailRotor.rotation.x = unit.tailRotorRot;

      // Strobe beacon flash
      unit.strobeTimer += safeDt * 7;
      const flash = Math.sin(unit.strobeTimer) > 0.85;
      (rig.strobeRed.material as THREE.MeshBasicMaterial).color.set(flash ? '#ff0000' : '#450a0a');
      (rig.strobeBlue.material as THREE.MeshBasicMaterial).color.set(flash ? '#00e5ff' : '#0a2540');

      if (!unit.crashing) {
        // Flight tracking logic around player
        const orbitRadius = unit.type === 'police' ? 38 : 46;
        const orbitAltitude = unit.type === 'police' ? 52 : 44;
        const angle = performance.now() * 0.00065 + (u === 0 ? 0 : Math.PI);
        const targetX = playerPos.x + Math.cos(angle) * orbitRadius;
        const targetZ = playerPos.z + Math.sin(angle) * orbitRadius;
        const groundH = WorldElevation.getGroundHeight(unit.x, unit.z, 0).y;
        const targetY = Math.max(groundH + 28, playerPos.y + orbitAltitude);

        const dx = targetX - unit.x;
        const dz = targetZ - unit.z;
        const dy = targetY - unit.y;

        unit.vx += (dx * 0.85 - unit.vx) * Math.min(1, safeDt * 2.5);
        unit.vz += (dz * 0.85 - unit.vz) * Math.min(1, safeDt * 2.5);
        unit.vy += (dy * 0.95 - unit.vy) * Math.min(1, safeDt * 3.0);

        unit.x += unit.vx * safeDt;
        unit.y += unit.vy * safeDt;
        unit.z += unit.vz * safeDt;

        // Yaw looks directly toward player's position
        const toPlayerX = playerPos.x - unit.x;
        const toPlayerZ = playerPos.z - unit.z;
        const wantYaw = Math.atan2(toPlayerX, toPlayerZ);
        let dYaw = wantYaw - unit.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        unit.yaw += dYaw * Math.min(1, safeDt * 4.0);

        // Bank into turns
        const horizSpd = Math.hypot(unit.vx, unit.vz);
        unit.pitch = Math.max(-0.25, Math.min(0.25, -horizSpd * 0.015));
        unit.roll = Math.max(-0.35, Math.min(0.35, dYaw * 0.45));

        // Police Spotlight Tracking
        if (unit.type === 'police' && rig.searchlight) {
          rig.searchlightTarget.position.set(playerPos.x, playerPos.y + 0.5, playerPos.z);
          out.scoutFeedingPlayerPos = true;
        }

        // Army Gunship Autocannon & Rocket Attacks
        if (unit.type === 'army') {
          unit.fireCooldown -= safeDt;
          unit.rocketCooldown -= safeDt;

          const distToP = Math.hypot(toPlayerX, toPlayerZ, playerPos.y - unit.y);

          // 30mm Rotary Autocannon Burst
          if (unit.fireCooldown <= 0 && distToP < 95) {
            unit.fireCooldown = 0.18 + Math.random() * 0.22;
            const aimDist = Math.max(1, distToP);
            const aimDx = toPlayerX / aimDist + (Math.random() - 0.5) * 0.06;
            const aimDy = (playerPos.y + 0.6 - (unit.y - 1.2)) / aimDist;
            const aimDz = toPlayerZ / aimDist + (Math.random() - 0.5) * 0.06;

            out.bulletSpawns.push({
              x: unit.x,
              y: unit.y - 0.95,
              z: unit.z,
              dx: aimDx,
              dy: aimDy,
              dz: aimDz,
              shooterKey: 'army_chopper:1',
              isAutocannon: true,
            });
            soundEngine.playGunshot(true);
          }

          // Rocket Pod Launch
          if (unit.rocketCooldown <= 0 && distToP < 110) {
            unit.rocketCooldown = 4.2 + Math.random() * 1.5;
            const aimDist = Math.max(1, distToP);
            out.rocketSpawns.push({
              x: unit.x + (Math.random() > 0.5 ? 1.6 : -1.6),
              y: unit.y - 0.35,
              z: unit.z,
              dx: toPlayerX / aimDist,
              dy: (playerPos.y - unit.y) / aimDist,
              dz: toPlayerZ / aimDist,
            });
            soundEngine.playTankCannon();
          }
        }
      } else {
        // Crashing: Tail rotor out, rapid spinning death dive
        unit.crashTimer += safeDt;
        unit.yaw += safeDt * 9.5;
        unit.pitch = Math.max(-0.65, unit.pitch - safeDt * 0.45);
        unit.roll += safeDt * 3.5;
        unit.vy -= 16.5 * safeDt;
        unit.x += unit.vx * safeDt;
        unit.y += unit.vy * safeDt;
        unit.z += unit.vz * safeDt;

        out.smokePuffs.push({
          x: unit.x + (Math.random() - 0.5) * 1.2,
          y: unit.y + 0.4,
          z: unit.z + (Math.random() - 0.5) * 1.2,
          isFire: Math.random() < 0.45,
        });

        const groundH = WorldElevation.getGroundHeight(unit.x, unit.z, 0).y;
        if (unit.y <= groundH + 1.2) {
          unit.y = groundH;
          unit.active = false;
          rig.root.visible = false;
          unit.alive = false;
          out.crashedExplosions.push({ x: unit.x, y: unit.y, z: unit.z });
          soundEngine.playCollision(1.0);

          if (debrisSys) {
            debrisSys.spawn({
              kind: 'part',
              key: 'bumperF',
              worldPos: { x: unit.x, y: unit.y + 1.2, z: unit.z },
              worldVel: { x: (Math.random() - 0.5) * 8, y: 6, z: (Math.random() - 0.5) * 8 },
              angVel: { x: 5, y: 5, z: 5 },
              halfW: 2.5,
              halfL: 4.5,
              wheelR: 0.4,
              paintColor: '#0f172a',
              rimColor: '#64748b',
            });
          }
        }
      }

      // Sync 3D Rig Position & Orientation
      rig.root.position.set(unit.x, unit.y, unit.z);
      rig.root.rotation.set(unit.pitch, unit.yaw, unit.roll, 'YXZ');
    }

    return out;
  }

  public applyDamage(unitType: 'police' | 'army', damage: number): void {
    const unit = this.units.find((u) => u.type === unitType);
    if (!unit || !unit.active || unit.crashing || !unit.alive) return;

    unit.health = Math.max(0, unit.health - damage);
    if (unit.health <= 0) {
      unit.crashing = true;
      soundEngine.playCollision(0.85);
    }
  }

  public populateCombatTargets(targets: CombatTargetBox[]): void {
    for (let u = 0; u < this.units.length; u++) {
      const unit = this.units[u];
      if (!unit.active || !unit.alive) continue;

      targets.push({
        id: 8900 + u,
        kind: 'traffic',
        x: unit.x,
        y: unit.y,
        z: unit.z,
        yaw: unit.yaw,
        halfW: 1.8,
        halfL: 3.5,
        height: 2.8,
      });
    }
  }

  public isAirScoutTracking(): boolean {
    const pol = this.units[0];
    return pol.active && pol.alive && !pol.crashing;
  }
}
