import * as THREE from 'three';
import { AIRPORT_ZONE, CITY2_AIRPORT_ZONE } from './catalog';
import { CombatTargetBox } from './combatSystem';
import { DebrisSystem } from './debris';
import { soundEngine } from './soundEngine';
import { WorldElevation } from './worldElevation';

export type AirplanePhase =
  | 'gate_boarding'
  | 'pushback'
  | 'taxi_out'
  | 'lineup_takeoff'
  | 'takeoff_roll'
  | 'climb_out'
  | 'cruise'
  | 'approach'
  | 'landing_roll'
  | 'taxi_in'
  | 'gate_arrived'
  | 'crashing'
  | 'wrecked';

export interface AirplaneFlightState {
  id: number;
  callsign: string;
  origin: 'city1' | 'city2';
  dest: 'city1' | 'city2';
  phase: AirplanePhase;
  phaseTimer: number;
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
  health: number;
  maxHealth: number;
  alive: boolean;
  gearDeploy: number; // 0 = retracted, 1 = fully extended
  thrustReversers: boolean;
  fanRotation: number;
  hasEngineFailure: boolean;
  spinRate: number;
  tugAttached: boolean;
  tugOffset: { x: number; z: number; yaw: number };
}

export interface AirplaneRig {
  root: THREE.Group;
  fuselage: THREE.Mesh;
  wings: THREE.Mesh;
  turbofanL: THREE.Mesh;
  turbofanR: THREE.Mesh;
  fanL: THREE.Mesh;
  fanR: THREE.Mesh;
  gearGroup: THREE.Group;
  gearNose: THREE.Mesh;
  gearMainL: THREE.Mesh;
  gearMainR: THREE.Mesh;
  navLightRed: THREE.Mesh;
  navLightGreen: THREE.Mesh;
  strobeWhite: THREE.Mesh;
  beaconRed: THREE.Mesh;
  tugRoot: THREE.Group;
}

export interface AirplaneStepOutput {
  crashedEvents: Array<{ x: number; y: number; z: number; callsign: string }>;
  smokePuffs: Array<{ x: number; y: number; z: number; isFire: boolean }>;
}

export class AirplaneSystem {
  private flights: AirplaneFlightState[] = [];
  private rigs: AirplaneRig[] = [];
  private scene: THREE.Scene;

  // Waypoints for City 1 Airport (Runway 09/27) & City 2 Northbay Airport (Runway 09/27 + 18/36)
  private readonly apt1 = {
    gate1: { x: 135, z: 540, yaw: 0 },
    pushbackSpot: { x: 135, z: 620, yaw: Math.PI / 2 },
    holdShort: { x: 45, z: 620, yaw: Math.PI / 2 },
    runwayThreshold: { x: 45, z: 720, yaw: Math.PI / 2 },
    liftoffSpot: { x: 380, z: 720, yaw: Math.PI / 2 },
    climbWaypoint: { x: 580, z: 680, y: 120, yaw: 0 },
    approachWaypoint: { x: -320, z: 720, y: 75, yaw: Math.PI / 2 },
    touchdownSpot: { x: 60, z: 720, yaw: Math.PI / 2 },
    turnoffSpot: { x: 360, z: 620, yaw: 0 },
  };

  private readonly apt2 = {
    gate1: { x: 220, z: -2240, yaw: Math.PI },
    pushbackSpot: { x: 220, z: -2300, yaw: -Math.PI / 2 },
    holdShort: { x: 460, z: -2300, yaw: -Math.PI / 2 },
    runwayThreshold: { x: 480, z: -2330, yaw: -Math.PI / 2 },
    liftoffSpot: { x: 140, z: -2330, yaw: -Math.PI / 2 },
    climbWaypoint: { x: -80, z: -2280, y: 130, yaw: Math.PI },
    approachWaypoint: { x: 740, z: -2330, y: 75, yaw: -Math.PI / 2 },
    touchdownSpot: { x: 460, z: -2330, yaw: -Math.PI / 2 },
    turnoffSpot: { x: 180, z: -2300, yaw: 0 },
  };

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Flight 1: Starts at City 1 Airport Gate 1
    this.flights.push({
      id: 1,
      callsign: 'APEX-101',
      origin: 'city1',
      dest: 'city2',
      phase: 'gate_boarding',
      phaseTimer: 8.0,
      x: this.apt1.gate1.x,
      y: 0.18,
      z: this.apt1.gate1.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: this.apt1.gate1.yaw,
      pitch: 0,
      roll: 0,
      speed: 0,
      health: 280,
      maxHealth: 280,
      alive: true,
      gearDeploy: 1.0,
      thrustReversers: false,
      fanRotation: 0,
      hasEngineFailure: false,
      spinRate: 0,
      tugAttached: true,
      tugOffset: { x: 0, z: 7.2, yaw: 0 },
    });

    // Flight 2: Starts at Northbay Airport Gate 1
    this.flights.push({
      id: 2,
      callsign: 'NORTHBAY-204',
      origin: 'city2',
      dest: 'city1',
      phase: 'gate_boarding',
      phaseTimer: 24.0, // Staggered schedule so they cross cleanly in mid-flight!
      x: this.apt2.gate1.x,
      y: 0.18,
      z: this.apt2.gate1.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: this.apt2.gate1.yaw,
      pitch: 0,
      roll: 0,
      speed: 0,
      health: 280,
      maxHealth: 280,
      alive: true,
      gearDeploy: 1.0,
      thrustReversers: false,
      fanRotation: 0,
      hasEngineFailure: false,
      spinRate: 0,
      tugAttached: true,
      tugOffset: { x: 0, z: 7.2, yaw: 0 },
    });

    for (let f = 0; f < this.flights.length; f++) {
      const rig = this.buildAirplaneRig(f === 0 ? '#38bdf8' : '#0ea5e9');
      this.rigs.push(rig);
      this.scene.add(rig.root);
    }
  }

  private buildAirplaneRig(airlineAccent: string): AirplaneRig {
    const root = new THREE.Group();

    const whiteMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.28,
      metalness: 0.35,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: airlineAccent,
      roughness: 0.32,
      metalness: 0.42,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.65,
      metalness: 0.35,
    });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.22,
      metalness: 0.78,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#0284c7',
      roughness: 0.1,
      metalness: 0.2,
      clearcoat: 1.0,
    });

    // 1. Aerodynamic Cylindrical Fuselage (Length ~24m, Diameter ~2.8m)
    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 21.0, 16), whiteMat);
    fuselage.rotation.x = Math.PI / 2;
    fuselage.position.y = 2.4;

    const noseRadome = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3.8, 16), whiteMat);
    noseRadome.rotation.x = Math.PI / 2;
    noseRadome.position.set(0, 2.4, 12.4);

    const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.4, 4.2, 16), accentMat);
    tailCone.rotation.x = -Math.PI / 2;
    tailCone.position.set(0, 2.6, -12.6);

    // Cockpit Windshield & Passenger Window Ribbons
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 1.2), glassMat);
    cockpit.position.set(0, 3.25, 10.4);
    cockpit.rotation.x = -0.28;

    [-1.42, 1.42].forEach((wx) => {
      const windows = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 14.5), darkMat);
      windows.position.set(wx, 2.65, 0.5);
      root.add(windows);
    });

    // 2. Swept Aerodynamic Wings with Winglets (Wingspan ~26m)
    const wingGeo = new THREE.BoxGeometry(26.0, 0.24, 4.2);
    const wings = new THREE.Mesh(wingGeo, whiteMat);
    wings.position.set(0, 1.85, 0.2);

    [-13.0, 13.0].forEach((wlx) => {
      const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.45, 1.6), accentMat);
      winglet.position.set(wlx, 2.5, 0.2);
      winglet.rotation.z = Math.sign(wlx) * 0.35;
      root.add(winglet);
    });

    // 3. Tail Fin & Horizontal Stabilizers
    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.8, 3.4), accentMat);
    tailFin.position.set(0, 5.2, -11.4);
    tailFin.rotation.x = -0.32;

    const horizStab = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.16, 2.2), whiteMat);
    horizStab.position.set(0, 2.8, -12.4);

    // 4. Twin High-Bypass Turbofans with Spinning Titanium Fan Blades
    const turbofanGeo = new THREE.CylinderGeometry(0.85, 0.78, 3.4, 14);
    const fanGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.15, 12);

    const turbofanL = new THREE.Mesh(turbofanGeo, whiteMat);
    turbofanL.rotation.x = Math.PI / 2;
    turbofanL.position.set(-4.8, 1.05, 1.6);

    const fanL = new THREE.Mesh(fanGeo, darkMat);
    fanL.rotation.x = Math.PI / 2;
    fanL.position.set(-4.8, 1.05, 3.25);

    const turbofanR = new THREE.Mesh(turbofanGeo, whiteMat);
    turbofanR.rotation.x = Math.PI / 2;
    turbofanR.position.set(4.8, 1.05, 1.6);

    const fanR = new THREE.Mesh(fanGeo, darkMat);
    fanR.rotation.x = Math.PI / 2;
    fanR.position.set(4.8, 1.05, 3.25);

    // 5. Retractable Tricycle Landing Gear (Nose + Dual Main)
    const gearGroup = new THREE.Group();

    const gearNose = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.7, 8), alloyMat);
    gearNose.position.set(0, 0.85, 9.8);
    const noseWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12), darkMat);
    noseWheel.rotation.z = Math.PI / 2;
    noseWheel.position.set(0, -0.65, 0);
    gearNose.add(noseWheel);

    const gearMainL = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.85, 8), alloyMat);
    gearMainL.position.set(-2.6, 0.92, -0.6);
    const mainWheelL = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.36, 14), darkMat);
    mainWheelL.rotation.z = Math.PI / 2;
    mainWheelL.position.set(0, -0.72, 0);
    gearMainL.add(mainWheelL);

    const gearMainR = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.85, 8), alloyMat);
    gearMainR.position.set(2.6, 0.92, -0.6);
    const mainWheelR = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.36, 14), darkMat);
    mainWheelR.rotation.z = Math.PI / 2;
    mainWheelR.position.set(0, -0.72, 0);
    gearMainR.add(mainWheelR);

    gearGroup.add(gearNose, gearMainL, gearMainR);

    // 6. Navigation Lights (Red Port, Green Starboard, Strobe White, Beacon Red)
    const navLightRed = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#ef4444' })
    );
    navLightRed.position.set(-13.1, 1.9, 0.2);

    const navLightGreen = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#22c55e' })
    );
    navLightGreen.position.set(13.1, 1.9, 0.2);

    const strobeWhite = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#f8fafc' })
    );
    strobeWhite.position.set(0, 2.5, -14.6);

    const beaconRed = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#dc2626' })
    );
    beaconRed.position.set(0, 3.9, -1.2);

    root.add(
      fuselage,
      noseRadome,
      tailCone,
      cockpit,
      wings,
      tailFin,
      horizStab,
      turbofanL,
      turbofanR,
      fanL,
      fanR,
      gearGroup,
      navLightRed,
      navLightGreen,
      strobeWhite,
      beaconRed
    );

    // 7. Ground Pushback Airport Tug
    const tugRoot = new THREE.Group();
    const tugBody = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 1.05, 4.2),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35, metalness: 0.4 })
    );
    tugBody.position.y = 0.65;
    const tugCab = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.95, 1.6),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 })
    );
    tugCab.position.set(0, 1.45, 0.4);
    const towbar = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.16, 3.2),
      new THREE.MeshStandardMaterial({ color: '#ef4444', metalness: 0.7 })
    );
    towbar.position.set(0, 0.55, 2.4);
    const tugBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.18, 8),
      new THREE.MeshBasicMaterial({ color: '#f59e0b' })
    );
    tugBeacon.position.set(0, 2.05, 0.4);
    tugRoot.add(tugBody, tugCab, towbar, tugBeacon);
    this.scene.add(tugRoot);

    return {
      root,
      fuselage,
      wings,
      turbofanL,
      turbofanR,
      fanL,
      fanR,
      gearGroup,
      gearNose,
      gearMainL,
      gearMainR,
      navLightRed,
      navLightGreen,
      strobeWhite,
      beaconRed,
      tugRoot,
    };
  }

  public step(dt: number, debrisSys?: DebrisSystem): AirplaneStepOutput {
    const safeDt = Math.min(0.1, dt);
    const out: AirplaneStepOutput = {
      crashedEvents: [],
      smokePuffs: [],
    };

    for (let f = 0; f < this.flights.length; f++) {
      const fl = this.flights[f];
      const rig = this.rigs[f];
      if (!rig) continue;

      fl.fanRotation += fl.speed * safeDt * 18 + 5 * safeDt;
      rig.fanL.rotation.z = fl.fanRotation;
      rig.fanR.rotation.z = fl.fanRotation;

      // Nav Light flash blinking
      const flash = Math.sin(performance.now() * 0.008) > 0.85;
      (rig.strobeWhite.material as THREE.MeshBasicMaterial).color.set(flash ? '#ffffff' : '#334155');
      (rig.beaconRed.material as THREE.MeshBasicMaterial).color.set(flash ? '#ff0000' : '#450a0a');

      // State Machine Transitions
      this.stepFlightStateMachine(fl, safeDt, out);

      // Crashing Mechanical Failure Physics
      if (fl.phase === 'crashing') {
        fl.pitch -= safeDt * 0.65; // Nose down
        fl.roll += fl.spinRate * safeDt;
        fl.vy -= 14.5 * safeDt; // Gravity pull
        fl.y += fl.vy * safeDt;
        fl.x += Math.sin(fl.yaw) * fl.speed * safeDt;
        fl.z += Math.cos(fl.yaw) * fl.speed * safeDt;

        out.smokePuffs.push({
          x: fl.x - Math.sin(fl.yaw) * 4.2 + (Math.random() - 0.5) * 2,
          y: fl.y + 1.8,
          z: fl.z - Math.cos(fl.yaw) * 4.2 + (Math.random() - 0.5) * 2,
          isFire: Math.random() < 0.4,
        });

        const groundH = WorldElevation.getGroundHeight(fl.x, fl.z, 0).y;
        if (fl.y <= groundH + 1.2) {
          fl.y = groundH;
          fl.phase = 'wrecked';
          fl.phaseTimer = 35.0; // Re-dispatch replacement plane after 35s
          fl.alive = false;
          out.crashedEvents.push({ x: fl.x, y: fl.y, z: fl.z, callsign: fl.callsign });
          soundEngine.playCollision(1.0);

          if (debrisSys) {
            debrisSys.spawn({
              kind: 'part',
              key: 'bumperF',
              worldPos: { x: fl.x, y: fl.y + 1.5, z: fl.z },
              worldVel: { x: (Math.random() - 0.5) * 8, y: 6, z: (Math.random() - 0.5) * 8 },
              angVel: { x: 5, y: 5, z: 5 },
              halfW: 4,
              halfL: 10,
              wheelR: 0.5,
              paintColor: '#f8fafc',
              rimColor: '#38bdf8',
            });
          }
        }
      }

      // Sync 3D Rig Position, Rotation & Gear
      rig.root.position.set(fl.x, fl.y, fl.z);
      rig.root.rotation.set(fl.pitch, fl.yaw, fl.roll, 'YXZ');

      // Landing Gear retraction animation
      rig.gearGroup.position.y = (fl.gearDeploy - 1.0) * 1.8;
      rig.gearGroup.scale.set(1, Math.max(0.01, fl.gearDeploy), 1);
      rig.gearGroup.visible = fl.gearDeploy > 0.05;

      // Pushback Tug positioning
      if (fl.tugAttached && fl.phase === 'pushback') {
        rig.tugRoot.visible = true;
        const sinY = Math.sin(fl.yaw);
        const cosY = Math.cos(fl.yaw);
        const tx = fl.x + fl.tugOffset.x * cosY + fl.tugOffset.z * sinY;
        const tz = fl.z - fl.tugOffset.x * sinY + fl.tugOffset.z * cosY;
        rig.tugRoot.position.set(tx, fl.y - 0.15, tz);
        rig.tugRoot.rotation.y = fl.yaw + fl.tugOffset.yaw;
      } else {
        rig.tugRoot.visible = false;
      }
    }

    return out;
  }

  private stepFlightStateMachine(fl: AirplaneFlightState, dt: number, out: AirplaneStepOutput): void {
    const isCity1Start = fl.origin === 'city1';
    const curApt = isCity1Start ? this.apt1 : this.apt2;
    const destApt = isCity1Start ? this.apt2 : this.apt1;

    switch (fl.phase) {
      case 'gate_boarding':
        fl.speed = 0;
        fl.y = 0.18;
        fl.gearDeploy = 1.0;
        fl.tugAttached = true;
        fl.phaseTimer -= dt;
        if (fl.phaseTimer <= 0) {
          fl.phase = 'pushback';
          fl.phaseTimer = 11.0;
        }
        break;

      case 'pushback':
        // Move backwards away from terminal onto taxiway
        fl.speed = -3.8;
        const pbTgt = curApt.pushbackSpot;
        fl.x += (pbTgt.x - fl.x) * Math.min(1, dt * 0.45);
        fl.z += (pbTgt.z - fl.z) * Math.min(1, dt * 0.45);
        fl.yaw += (pbTgt.yaw - fl.yaw) * Math.min(1, dt * 0.35);
        fl.phaseTimer -= dt;
        if (fl.phaseTimer <= 0) {
          fl.tugAttached = false;
          fl.phase = 'taxi_out';
          fl.phaseTimer = 16.0;
        }
        break;

      case 'taxi_out':
        // Taxi along taxiway to runway holding point
        fl.gearDeploy = 1.0;
        fl.speed = 7.5; // ~15 knots
        const hold = curApt.holdShort;
        const dxHold = hold.x - fl.x;
        const dzHold = hold.z - fl.z;
        const dHold = Math.hypot(dxHold, dzHold);
        if (dHold > 4.5) {
          fl.yaw += (Math.atan2(dxHold, dzHold) - fl.yaw) * Math.min(1, dt * 2.2);
          fl.x += Math.sin(fl.yaw) * fl.speed * dt;
          fl.z += Math.cos(fl.yaw) * fl.speed * dt;
        } else {
          fl.phase = 'lineup_takeoff';
          fl.phaseTimer = 5.0;
        }
        break;

      case 'lineup_takeoff':
        // Turn onto runway threshold and align with runway heading
        const rwTgt = curApt.runwayThreshold;
        const dxRw = rwTgt.x - fl.x;
        const dzRw = rwTgt.z - fl.z;
        fl.yaw += (rwTgt.yaw - fl.yaw) * Math.min(1, dt * 2.0);
        fl.x += Math.sin(fl.yaw) * 4.5 * dt;
        fl.z += Math.cos(fl.yaw) * 4.5 * dt;
        fl.phaseTimer -= dt;
        if (fl.phaseTimer <= 0) {
          fl.phase = 'takeoff_roll';
          fl.phaseTimer = 7.5;
        }
        break;

      case 'takeoff_roll':
        // Accelerate down runway from 10 to 65 m/s (~130 knots)
        fl.speed = Math.min(68.0, fl.speed + 12.5 * dt);
        fl.x += Math.sin(fl.yaw) * fl.speed * dt;
        fl.z += Math.cos(fl.yaw) * fl.speed * dt;
        fl.pitch = 0;
        fl.roll = 0;
        fl.phaseTimer -= dt;
        if (fl.phaseTimer <= 0) {
          fl.phase = 'climb_out';
          fl.phaseTimer = 14.0;
        }
        break;

      case 'climb_out':
        // Pitch up +12°, lift off, retract gear, climb to 140m
        fl.speed = 74.0;
        fl.pitch = Math.min(0.21, fl.pitch + 0.12 * dt); // +12 deg pitch
        fl.gearDeploy = Math.max(0, fl.gearDeploy - dt * 0.35); // Retract gear
        const climbWp = curApt.climbWaypoint;
        fl.yaw += (climbWp.yaw - fl.yaw) * Math.min(1, dt * 0.45);
        fl.x += Math.sin(fl.yaw) * fl.speed * dt;
        fl.z += Math.cos(fl.yaw) * fl.speed * dt;
        fl.y += Math.sin(fl.pitch) * fl.speed * dt * 0.72;
        fl.phaseTimer -= dt;
        if (fl.phaseTimer <= 0) {
          fl.phase = 'cruise';
          fl.phaseTimer = 28.0;
        }
        break;

      case 'cruise':
        // Cruise corridor along valley between City 1 and Northbay
        // Flight 1 cruises at altitude 180m, Flight 2 cruises at altitude 245m (Zero path overlap!)
        const cruiseAltitude = fl.id === 1 ? 180 : 245;
        const cruiseX = fl.id === 1 ? 55 : -55;
        fl.gearDeploy = 0;
        fl.speed = 88.0; // ~170 knots cruise
        fl.pitch += (0 - fl.pitch) * Math.min(1, dt * 1.5);
        fl.y += (cruiseAltitude - fl.y) * Math.min(1, dt * 0.85);

        const tgtApp = destApt.approachWaypoint;
        const dxApp = tgtApp.x - fl.x;
        const dzApp = tgtApp.z - fl.z;
        const dApp = Math.hypot(dxApp, dzApp);
        fl.yaw += (Math.atan2(dxApp, dzApp) - fl.yaw) * Math.min(1, dt * 0.55);
        fl.roll = (Math.atan2(dxApp, dzApp) - fl.yaw) * 0.45; // Bank into turn
        fl.x += Math.sin(fl.yaw) * fl.speed * dt;
        fl.z += Math.cos(fl.yaw) * fl.speed * dt;

        if (dApp < 450) {
          fl.phase = 'approach';
          fl.phaseTimer = 16.0;
        }
        break;

      case 'approach':
        // Descent towards destination runway, deploy landing gear, line up
        fl.gearDeploy = Math.min(1.0, fl.gearDeploy + dt * 0.45); // Extend gear
        fl.speed = Math.max(52.0, fl.speed - 12.0 * dt);
        fl.pitch = -0.055; // -3 degree standard glide slope
        const td = destApt.touchdownSpot;
        const dxtd = td.x - fl.x;
        const dztd = td.z - fl.z;
        fl.yaw += (Math.atan2(dxtd, dztd) - fl.yaw) * Math.min(1, dt * 1.8);
        fl.roll += (0 - fl.roll) * Math.min(1, dt * 2.0);
        fl.x += Math.sin(fl.yaw) * fl.speed * dt;
        fl.z += Math.cos(fl.yaw) * fl.speed * dt;
        fl.y = Math.max(0.18, fl.y - 14.5 * dt);

        if (fl.y <= 0.35) {
          fl.y = 0.18;
          fl.phase = 'landing_roll';
          fl.thrustReversers = true;
          fl.phaseTimer = 8.0;
          soundEngine.playCollision(0.45);
        }
        break;

      case 'landing_roll':
        // Touchdown on runway, decelerate to taxi speed
        fl.speed = Math.max(8.0, fl.speed - 22.0 * dt);
        fl.pitch = 0;
        fl.roll = 0;
        fl.x += Math.sin(fl.yaw) * fl.speed * dt;
        fl.z += Math.cos(fl.yaw) * fl.speed * dt;
        fl.phaseTimer -= dt;
        if (fl.phaseTimer <= 0) {
          fl.thrustReversers = false;
          fl.phase = 'taxi_in';
          fl.phaseTimer = 18.0;
        }
        break;

      case 'taxi_in':
        // Turn off runway, taxi to terminal gate
        fl.speed = 6.5;
        const gate = destApt.gate1;
        const dxGate = gate.x - fl.x;
        const dzGate = gate.z - fl.z;
        const dGate = Math.hypot(dxGate, dzGate);
        if (dGate > 5.5) {
          fl.yaw += (Math.atan2(dxGate, dzGate) - fl.yaw) * Math.min(1, dt * 1.8);
          fl.x += Math.sin(fl.yaw) * fl.speed * dt;
          fl.z += Math.cos(fl.yaw) * fl.speed * dt;
        } else {
          fl.phase = 'gate_arrived';
          fl.phaseTimer = 8.0;
        }
        break;

      case 'gate_arrived':
        fl.speed = 0;
        fl.phaseTimer -= dt;
        if (fl.phaseTimer <= 0) {
          // Turn around for next flight in reverse direction!
          fl.origin = fl.origin === 'city1' ? 'city2' : 'city1';
          fl.dest = fl.origin === 'city1' ? 'city2' : 'city1';
          fl.phase = 'gate_boarding';
          fl.phaseTimer = 16.0;
          fl.health = fl.maxHealth;
          fl.alive = true;
        }
        break;

      case 'wrecked':
        fl.speed = 0;
        fl.phaseTimer -= dt;
        if (fl.phaseTimer <= 0) {
          // Re-spawn clean replacement flight at origin gate
          fl.phase = 'gate_boarding';
          fl.phaseTimer = 10.0;
          fl.x = curApt.gate1.x;
          fl.y = 0.18;
          fl.z = curApt.gate1.z;
          fl.yaw = curApt.gate1.yaw;
          fl.pitch = 0;
          fl.roll = 0;
          fl.health = fl.maxHealth;
          fl.alive = true;
          fl.gearDeploy = 1.0;
          fl.hasEngineFailure = false;
          fl.spinRate = 0;
        }
        break;
    }
  }

  public applyDamage(
    flightId: number,
    damage: number,
    hitPoint: { x: number; y: number; z: number }
  ): void {
    const fl = this.flights.find((f) => f.id === flightId);
    if (!fl || !fl.alive || fl.phase === 'crashing' || fl.phase === 'wrecked') return;

    fl.health = Math.max(0, fl.health - damage);
    if (fl.health <= 0 || (fl.health < 90 && Math.random() < 0.25)) {
      fl.phase = 'crashing';
      fl.hasEngineFailure = true;
      fl.spinRate = (Math.random() > 0.5 ? 1 : -1) * (1.2 + Math.random() * 1.8);
      soundEngine.playCollision(0.85);
    }
  }

  public populateCombatTargets(targets: CombatTargetBox[]): void {
    for (let f = 0; f < this.flights.length; f++) {
      const fl = this.flights[f];
      if (!fl.alive || fl.phase === 'wrecked') continue;

      targets.push({
        id: 8800 + fl.id,
        kind: 'traffic',
        x: fl.x,
        y: fl.y + 2.2,
        z: fl.z,
        yaw: fl.yaw,
        halfW: 13.0, // Wingspan radius
        halfL: 12.0, // Fuselage half-length
        height: 5.5,
      });
    }
  }

  public getFlights(): ReadonlyArray<AirplaneFlightState> {
    return this.flights;
  }
}
