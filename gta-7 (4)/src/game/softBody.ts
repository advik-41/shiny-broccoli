import * as THREE from 'three';
import { CarSpec, MechanicalFailureAlert } from './catalog';

export type DamageZoneKey = 'front' | 'rear' | 'left' | 'right' | 'hood' | 'roof';
export type WheelCornerKey = 'wheelFL' | 'wheelFR' | 'wheelRL' | 'wheelRR';
export type DetachPartKey =
  | 'bumperF'
  | 'bumperR'
  | 'hood'
  | 'spoiler'
  | 'fenderFL'
  | 'fenderFR'
  | 'fenderRL'
  | 'fenderRR'
  | 'mirrorL'
  | 'mirrorR'
  | 'headlightL'
  | 'headlightR'
  | 'taillightL'
  | 'taillightR'
  | 'windshield'
  | 'rearGlass';

export const WHEEL_CORNER_KEYS: WheelCornerKey[] = ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR'];

export interface ZoneHealth {
  front: number;
  rear: number;
  left: number;
  right: number;
  hood: number;
  roof: number;
}

export interface MechHealth {
  engine: number;
  radiator: number;
  axleFL: number;
  axleFR: number;
  axleRL: number;
  axleRR: number;
  steering: number;
  oilLevel: number;
  coolantLevel: number;
  engineTemp: number;
  brakes: number;
  transmission: number;
}

export interface HitboxNodeLocal {
  id: string;
  lx: number;
  ly: number;
  lz: number;
  radius: number;
  zone: DamageZoneKey;
}

export interface SoftBodyDeformEvent {
  localPos: { x: number; y: number; z: number };
  localDir: { x: number; y: number; z: number };
  radius: number;
  strength: number;
}

export interface DetachedDebrisEvent {
  kind: 'wheel' | 'part';
  key: WheelCornerKey | DetachPartKey;
  localPos: { x: number; y: number; z: number };
  localImpulse: { x: number; y: number; z: number };
}

export interface SoftBodyPerfModifiers {
  engineFactor: number;
  radiatorFactor: number;
  aeroDragMult: number;
  steeringPull: number;
  frontWobble: number;
  totaled: boolean;
  missingWheelCount: number;
  lateralGripMult: number;
  dragBias: number;
  cornerPitchDrop: number;
  cornerRollDrop: number;
  hubScraping: boolean;
  brakeFactor: number;
  transmissionFactor: number;
  brokenDown: boolean;
  smokeKind: 'none' | 'steam' | 'oil_smoke';
}

export function computeCrashHealthLoss(
  impactSpeedMps: number,
  toughnessMult = 1.0,
  massRatio = 1.0
): number {
  if (impactSpeedMps < 4.5) return 0;
  const vExcess = impactSpeedMps - 4.0;
  // Kinetic escalation above ~28 m/s (63 mph) so 180 mph (80.5 m/s) unarmored impacts deal ~85-100% health loss
  const kineticBoost = vExcess > 24 ? Math.pow((vExcess - 24) / 21, 1.88) * 38 : 0;
  const rawLoss = (vExcess * 1.15 + kineticBoost) * Math.max(0.35, Math.min(1.35, massRatio));
  return rawLoss / Math.max(0.42, toughnessMult);
}

export function buildLocalHitboxNodes(spec: CarSpec): HitboxNodeLocal[] {
  const { halfW, halfL, dims } = spec;
  const midY = (dims.yBot + dims.yBeltF) * 0.55;
  const lowY = dims.yBot + 0.14;
  const roofY = dims.roofH - 0.12;
  const cornerW = halfW * 0.90;
  const cornerL = halfL * 0.92;
  const nodeR = Math.min(0.40, halfW * 0.35);

  const nodes: HitboxNodeLocal[] = [
    { id: 'front_center', lx: 0, ly: midY, lz: halfL * 0.96, radius: nodeR, zone: 'front' },
    { id: 'front_left', lx: cornerW, ly: midY, lz: cornerL, radius: nodeR, zone: 'front' },
    { id: 'front_right', lx: -cornerW, ly: midY, lz: cornerL, radius: nodeR, zone: 'front' },
    { id: 'rear_center', lx: 0, ly: midY, lz: -halfL * 0.96, radius: nodeR, zone: 'rear' },
    { id: 'rear_left', lx: cornerW, ly: midY, lz: -cornerL, radius: nodeR, zone: 'rear' },
    { id: 'rear_right', lx: -cornerW, ly: midY, lz: -cornerL, radius: nodeR, zone: 'rear' },
    { id: 'roof_left', lx: halfW * 0.65, ly: roofY, lz: -halfL * 0.08, radius: nodeR * 0.9, zone: 'roof' },
    { id: 'roof_right', lx: -halfW * 0.65, ly: roofY, lz: -halfL * 0.08, radius: nodeR * 0.9, zone: 'roof' },
  ];

  // 6 evenly-spaced flank nodes per side so zero thin poles/signs can ever slip between nodes
  const flankZFracs = [0.72, 0.43, 0.14, -0.14, -0.43, -0.72];
  flankZFracs.forEach((zf, idx) => {
    const yLvl = idx % 2 === 0 ? midY : lowY;
    nodes.push({ id: `left_${idx}`, lx: halfW * 0.97, ly: yLvl, lz: halfL * zf, radius: nodeR, zone: 'left' });
    nodes.push({ id: `right_${idx}`, lx: -halfW * 0.97, ly: yLvl, lz: halfL * zf, radius: nodeR, zone: 'right' });
  });

  return nodes;
}

export class SoftBodyPhysics {
  public spec: CarSpec;
  public nodes: HitboxNodeLocal[];
  public zoneHealth: ZoneHealth;
  public mechHealth: MechHealth;
  public missingWheels: [boolean, boolean, boolean, boolean] = [false, false, false, false];
  public detachedParts: Set<DetachPartKey> = new Set();
  public totaled = false;
  private pendingDebris: DetachedDebrisEvent[] = [];

  constructor(spec: CarSpec) {
    this.spec = spec;
    this.nodes = buildLocalHitboxNodes(spec);
    this.zoneHealth = { front: 100, rear: 100, left: 100, right: 100, hood: 100, roof: 100 };
    this.mechHealth = {
      engine: 100,
      radiator: 100,
      axleFL: 100,
      axleFR: 100,
      axleRL: 100,
      axleRR: 100,
      steering: 100,
      oilLevel: 100,
      coolantLevel: 100,
      engineTemp: 90,
      brakes: 100,
      transmission: 100,
    };
  }

  setSpec(spec: CarSpec): void {
    this.spec = spec;
    this.nodes = buildLocalHitboxNodes(spec);
    this.repair();
  }

  repair(): void {
    this.zoneHealth = { front: 100, rear: 100, left: 100, right: 100, hood: 100, roof: 100 };
    this.mechHealth = {
      engine: 100,
      radiator: 100,
      axleFL: 100,
      axleFR: 100,
      axleRL: 100,
      axleRR: 100,
      steering: 100,
      oilLevel: 100,
      coolantLevel: 100,
      engineTemp: 90,
      brakes: 100,
      transmission: 100,
    };
    this.missingWheels = [false, false, false, false];
    this.detachedParts.clear();
    this.totaled = false;
    this.pendingDebris.length = 0;
  }

  consumePendingDebris(): DetachedDebrisEvent[] {
    if (this.pendingDebris.length === 0) return [];
    const copy = this.pendingDebris.slice();
    this.pendingDebris.length = 0;
    return copy;
  }

  getMissingWheelCount(): number {
    let c = 0;
    for (let i = 0; i < 4; i++) {
      if (this.missingWheels[i]) c++;
    }
    return c;
  }

  getOverallHealth(): number {
    if (this.totaled) return 0;
    const z = this.zoneHealth;
    const m = this.mechHealth;
    const zoneAvg = (z.front + z.rear + z.left + z.right + z.hood + z.roof) / 6;
    const mechAvg =
      (m.engine + m.radiator + m.axleFL + m.axleFR + m.axleRL + m.axleRR + m.steering) / 7;
    return Math.max(0, Math.min(100, Math.round(zoneAvg * 0.62 + mechAvg * 0.38)));
  }

  private evaluateTotaled(): void {
    if (this.totaled) return;
    const z = this.zoneHealth;
    const m = this.mechHealth;
    const zoneAvg = (z.front + z.rear + z.left + z.right + z.hood + z.roof) / 6;
    const mechAvg =
      (m.engine + m.radiator + m.axleFL + m.axleFR + m.axleRL + m.axleRR + m.steering) / 7;
    const overall = zoneAvg * 0.62 + mechAvg * 0.38;
    const missingCount = this.getMissingWheelCount();
    if (
      overall <= 14 ||
      m.engine <= 12 ||
      missingCount >= 3 ||
      (missingCount >= 2 && overall <= 42)
    ) {
      this.totaled = true;
    }
  }

  updateRedlineWear(
    dt: number,
    rpmRatio: number,
    throttleInput: number,
    brakeInput: number,
    speedMph: number,
    thermalLoadMult = 1.0
  ): void {
    if (this.totaled || dt <= 0) return;
    const m = this.mechHealth;
    const invTough = 1 / Math.max(0.7, Math.pow(this.spec.toughness || 1.0, 0.55));
    const heatMult = Math.max(0.35, Math.min(2.2, thermalLoadMult));
    const redlining = rpmRatio > 0.95 && throttleInput > 0.65;

    if (redlining) {
      const intensity = Math.min(1.8, (rpmRatio - 0.94) * 18);
      m.oilLevel = Math.max(0, m.oilLevel - dt * (0.52 + intensity * 0.65) * invTough * heatMult);
      m.coolantLevel = Math.max(0, m.coolantLevel - dt * (0.42 + intensity * 0.55) * invTough * heatMult);
      m.transmission = Math.max(0, m.transmission - dt * (0.18 + intensity * 0.24) * invTough);
      m.engineTemp = Math.min(138, m.engineTemp + dt * (1.2 + intensity * 1.4) * invTough * heatMult);
    } else if ((m.oilLevel < 30 || m.coolantLevel < 34 || m.radiator < 42) && throttleInput > 0.35) {
      const heatRate =
        ((m.oilLevel < 20 ? 1.1 : 0.30) +
          (m.coolantLevel < 26 ? 1.2 : 0.30) +
          ((100 - m.radiator) / 100) * 1.0) *
        heatMult;
      m.engineTemp = Math.min(138, m.engineTemp + dt * heatRate * Math.max(0.30, rpmRatio));
    } else {
      const coolTarget = m.coolantLevel > 20 && m.radiator > 35 ? 90 : 104;
      const coolRate = heatMult < 1 ? 2.1 / heatMult : 2.1;
      m.engineTemp = Math.max(coolTarget, m.engineTemp - dt * coolRate);
    }

    if (brakeInput > 0.80 && speedMph > 78) {
      m.brakes = Math.max(0, m.brakes - dt * 0.20 * invTough);
    }

    if (m.engineTemp >= 124 || m.oilLevel <= 8) {
      const engineDamageRate = (m.engineTemp >= 130 ? 1.05 : 0.32) + (m.oilLevel <= 5 ? 1.6 : 0.12);
      m.engine = Math.max(0, m.engine - dt * engineDamageRate * invTough * Math.max(0.65, heatMult));
      this.evaluateTotaled();
    }
  }

  getPerformanceModifiers(): SoftBodyPerfModifiers {
    const m = this.mechHealth;
    const z = this.zoneHealth;
    const missingCount = this.getMissingWheelCount();
    const flLost = this.missingWheels[0];
    const frLost = this.missingWheels[1];
    const rlLost = this.missingWheels[2];
    const rrLost = this.missingWheels[3];

    const brokenDown = this.totaled || m.oilLevel <= 4 || m.engineTemp >= 132 || m.engine <= 8;
    const tempDerate =
      m.engineTemp > 106 ? Math.max(0.28, 1 - (m.engineTemp - 106) / 36) : 1.0;
    const oilDerate = m.oilLevel < 28 ? 0.36 + 0.64 * (m.oilLevel / 28) : 1.0;
    const engineFactor = brokenDown
      ? 0
      : Math.max(0.18, (0.38 + 0.62 * (m.engine / 100)) * tempDerate * oilDerate);
    const radiatorFactor = brokenDown ? 0 : 0.62 + 0.38 * (m.radiator / 100);
    const brakeFactor = Math.max(0.28, 0.25 + 0.75 * (m.brakes / 100));
    const transmissionFactor = Math.max(0.32, 0.30 + 0.70 * (m.transmission / 100));
    const aeroDragMult =
      1 +
      (100 - z.front) * 0.009 +
      (100 - z.hood) * 0.006 +
      (this.detachedParts.has('spoiler') ? 0.14 : 0);

    const leftAxleDmg = (100 - m.axleFL) + (flLost ? 65 : 0) + (rlLost ? 28 : 0);
    const rightAxleDmg = (100 - m.axleFR) + (frLost ? 65 : 0) + (rrLost ? 28 : 0);
    const steeringPull = (leftAxleDmg - rightAxleDmg) * 0.0014;
    const frontWobble = Math.max(0, 100 - m.steering) / 100 + (flLost || frLost ? 0.45 : 0);
    const lateralGripMult = Math.max(
      0.28,
      1 -
        missingCount * 0.19 -
        ((100 - m.steering) / 100) * 0.14 -
        ((100 - Math.min(m.axleFL, m.axleFR)) / 100) * 0.08
    );
    const dragBias = missingCount * 2.25;

    // Lost wheels drop that corner of the chassis onto the brake rotor / hub
    const frontDrop = (flLost ? 1 : 0) + (frLost ? 1 : 0);
    const rearDrop = (rlLost ? 1 : 0) + (rrLost ? 1 : 0);
    const leftDrop = (flLost ? 1 : 0) + (rlLost ? 1 : 0);
    const rightDrop = (frLost ? 1 : 0) + (rrLost ? 1 : 0);
    const cornerPitchDrop = (frontDrop - rearDrop) * 0.042;
    const cornerRollDrop = (leftDrop - rightDrop) * 0.068;

    const smokeKind: 'none' | 'steam' | 'oil_smoke' =
      m.oilLevel < 22 || m.engine < 45
        ? 'oil_smoke'
        : m.engineTemp > 106 || m.coolantLevel < 38 || m.radiator < 50
        ? 'steam'
        : 'none';

    return {
      engineFactor,
      radiatorFactor,
      aeroDragMult,
      steeringPull,
      frontWobble,
      totaled: this.totaled,
      missingWheelCount: missingCount,
      lateralGripMult,
      dragBias,
      cornerPitchDrop,
      cornerRollDrop,
      hubScraping: missingCount > 0,
      brakeFactor,
      transmissionFactor,
      brokenDown,
      smokeKind,
    };
  }

  getMechanicalFailureAlerts(): MechanicalFailureAlert[] {
    const m = this.mechHealth;
    const alerts: MechanicalFailureAlert[] = [];

    if (m.oilLevel < 28) {
      alerts.push({
        id: 'oil',
        label: m.oilLevel <= 10 ? 'CRITICAL OIL LOSS' : 'OIL LEVEL LOW',
        detail: `${Math.round(m.oilLevel)}%`,
        severity: m.oilLevel <= 12 ? 'critical' : 'warning',
      });
    }
    if (m.coolantLevel < 32 || m.engineTemp > 113) {
      const crit = m.coolantLevel <= 14 || m.engineTemp >= 124;
      alerts.push({
        id: 'coolant',
        label: m.engineTemp > 116 ? 'ENGINE OVERHEAT' : 'COOLANT LOSS',
        detail: `${Math.round(m.engineTemp)}°C • ${Math.round(m.coolantLevel)}%`,
        severity: crit ? 'critical' : 'warning',
      });
    }
    if (m.axleFL < 55 || this.missingWheels[0]) {
      alerts.push({
        id: 'axle_fl',
        label: this.missingWheels[0] ? 'FL WHEEL SHEARED' : 'FL AXLE DAMAGE',
        detail: `${Math.round(m.axleFL)}%`,
        severity: m.axleFL < 30 || this.missingWheels[0] ? 'critical' : 'warning',
      });
    }
    if (m.axleFR < 55 || this.missingWheels[1]) {
      alerts.push({
        id: 'axle_fr',
        label: this.missingWheels[1] ? 'FR WHEEL SHEARED' : 'FR AXLE DAMAGE',
        detail: `${Math.round(m.axleFR)}%`,
        severity: m.axleFR < 30 || this.missingWheels[1] ? 'critical' : 'warning',
      });
    }
    if (m.axleRL < 55 || this.missingWheels[2]) {
      alerts.push({
        id: 'axle_rl',
        label: this.missingWheels[2] ? 'RL WHEEL SHEARED' : 'RL AXLE DAMAGE',
        detail: `${Math.round(m.axleRL)}%`,
        severity: m.axleRL < 30 || this.missingWheels[2] ? 'critical' : 'warning',
      });
    }
    if (m.axleRR < 55 || this.missingWheels[3]) {
      alerts.push({
        id: 'axle_rr',
        label: this.missingWheels[3] ? 'RR WHEEL SHEARED' : 'RR AXLE DAMAGE',
        detail: `${Math.round(m.axleRR)}%`,
        severity: m.axleRR < 30 || this.missingWheels[3] ? 'critical' : 'warning',
      });
    }
    if (m.brakes < 52) {
      alerts.push({
        id: 'brakes',
        label: 'BRAKE FADE',
        detail: `${Math.round(m.brakes)}%`,
        severity: m.brakes < 30 ? 'critical' : 'warning',
      });
    }
    if (m.transmission < 52) {
      alerts.push({
        id: 'transmission',
        label: 'TRANSMISSION SLIP',
        detail: `${Math.round(m.transmission)}%`,
        severity: m.transmission < 30 ? 'critical' : 'warning',
      });
    }
    if (m.steering < 55) {
      alerts.push({
        id: 'steering',
        label: 'STEERING ALIGNMENT FAULT',
        detail: `${Math.round(m.steering)}%`,
        severity: m.steering < 30 ? 'critical' : 'warning',
      });
    }

    alerts.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'critical' ? -1 : 1));
    return alerts;
  }

  private detachWheelIfNeeded(
    idx: 0 | 1 | 2 | 3,
    axleHealth: number,
    cornerImpactSpeed: number,
    impulseNormal: { x: number; y: number; z: number }
  ): void {
    if (this.missingWheels[idx]) return;
    if (axleHealth > 14 && cornerImpactSpeed < 20.0) return;
    this.missingWheels[idx] = true;
    const isLeft = idx === 0 || idx === 2;
    const isFront = idx === 0 || idx === 1;
    const trackX = isLeft ? this.spec.halfW - 0.14 : -(this.spec.halfW - 0.14);
    const axleZ = isFront ? this.spec.wheelbase * 0.5 : -this.spec.wheelbase * 0.5;
    this.pendingDebris.push({
      kind: 'wheel',
      key: WHEEL_CORNER_KEYS[idx],
      localPos: { x: trackX, y: this.spec.dims.wheelR, z: axleZ },
      localImpulse: {
        x: (isLeft ? 1 : -1) * (3.8 + cornerImpactSpeed * 0.18) + impulseNormal.x * 2.4,
        y: 3.4 + Math.min(4.2, cornerImpactSpeed * 0.18),
        z: impulseNormal.z * 3.0 + (isFront ? 1.5 : -1.5),
      },
    });
  }

  private detachPart(
    key: DetachPartKey,
    localPos: { x: number; y: number; z: number },
    impulse: { x: number; y: number; z: number }
  ): void {
    if (this.detachedParts.has(key)) return;
    this.detachedParts.add(key);
    this.pendingDebris.push({
      kind: 'part',
      key,
      localPos,
      localImpulse: impulse,
    });
  }

  applyImpact(
    localPoint: { x: number; y: number; z: number },
    localNormal: { x: number; y: number; z: number },
    impactSpeed: number,
    localVelocity?: { x: number; y: number; z: number },
    obstacleMass = 5000,
    toughnessMult = 1.0
  ): SoftBodyDeformEvent | null {
    if (impactSpeed < 2.2) return null;

    const normLen = Math.hypot(localNormal.x, localNormal.y, localNormal.z) || 1;
    const nx = localNormal.x / normLen;
    const ny = localNormal.y / normLen;
    const nz = localNormal.z / normLen;

    // Directional angle factor: direct head-on hits concentrate deep structural damage,
    // while glancing scrapes stretch wider along the tangential velocity vector.
    let directness = 1.0;
    let tx = 0;
    let tz = 0;
    if (localVelocity) {
      const vLen = Math.hypot(localVelocity.x, localVelocity.y, localVelocity.z);
      if (vLen > 0.25) {
        const vx = localVelocity.x / vLen;
        const vy = localVelocity.y / vLen;
        const vz = localVelocity.z / vLen;
        directness = Math.min(1, Math.max(0.22, Math.abs(vx * nx + vy * ny + vz * nz)));
        const dotN = vx * nx + vz * nz;
        tx = vx - dotN * nx;
        tz = vz - dotN * nz;
        const tLen = Math.hypot(tx, tz);
        if (tLen > 0.05) {
          tx /= tLen;
          tz /= tLen;
        }
      }
    }

    const scrapeFactor = Math.sqrt(Math.max(0, 1 - directness * directness));
    const effectiveToughness = Math.max(0.45, (this.spec.toughness || 1.0) * toughnessMult);
    const toughnessGate = 1 / Math.max(0.55, Math.pow(effectiveToughness, 0.85));
    const massRatio =
      obstacleMass >= 4000
        ? 1.0
        : Math.max(0.32, Math.min(1.22, (obstacleMass * 2) / (this.spec.mass + obstacleMass)));
    const speedFactor = Math.pow(Math.max(0, impactSpeed - 2.0), 1.18);
    const kineticSurge =
      impactSpeed > 26
        ? Math.pow(impactSpeed - 26, 1.48) * (1.2 + directness * 1.4)
        : 0;
    const sev = Math.min(
      260,
      (speedFactor * (0.68 + directness * 0.88) + kineticSurge) * massRatio * toughnessGate
    );

    // High-speed kinetic shockwave transmits through chassis rails into core systems & cabin zones
    if (sev > 68) {
      const shock = (sev - 68) * 0.36;
      this.mechHealth.engine = Math.max(0, this.mechHealth.engine - shock * (0.52 + directness * 0.45));
      this.mechHealth.radiator = Math.max(0, this.mechHealth.radiator - shock * 0.55);
      this.mechHealth.transmission = Math.max(0, this.mechHealth.transmission - shock * 0.48);
      this.mechHealth.steering = Math.max(0, this.mechHealth.steering - shock * 0.42);
      this.zoneHealth.hood = Math.max(0, this.zoneHealth.hood - shock * 0.35);
      this.zoneHealth.roof = Math.max(0, this.zoneHealth.roof - shock * 0.25);
    }

    const normZ = localPoint.z / Math.max(0.5, this.spec.halfL);
    const normX = localPoint.x / Math.max(0.5, this.spec.halfW);
    const cornerSpeed = impactSpeed * (0.6 + directness * 0.4) * massRatio * Math.pow(toughnessGate, 0.65);

    if (normZ > 0.36) {
      this.zoneHealth.front = Math.max(0, this.zoneHealth.front - sev * (0.88 + directness * 0.38));
      this.zoneHealth.hood = Math.max(0, this.zoneHealth.hood - sev * (0.50 + directness * 0.35));
      if (impactSpeed * directness > 10.5) {
        this.mechHealth.radiator = Math.max(0, this.mechHealth.radiator - sev * (0.30 + directness * 0.24));
        this.mechHealth.engine = Math.max(0, this.mechHealth.engine - sev * (0.18 + directness * 0.20));
        this.mechHealth.coolantLevel = Math.max(
          0,
          this.mechHealth.coolantLevel - sev * (0.32 + directness * 0.30)
        );
        this.mechHealth.oilLevel = Math.max(
          0,
          this.mechHealth.oilLevel - sev * (0.18 + directness * 0.20)
        );
        this.mechHealth.engineTemp = Math.min(138, this.mechHealth.engineTemp + sev * 0.24);
      }
      if (cornerSpeed > 9.5) {
        if (normX > 0.24) {
          this.mechHealth.axleFL = Math.max(0, this.mechHealth.axleFL - sev * 0.52);
          this.mechHealth.steering = Math.max(0, this.mechHealth.steering - sev * 0.42);
          this.mechHealth.brakes = Math.max(0, this.mechHealth.brakes - sev * 0.24);
          this.detachWheelIfNeeded(0, this.mechHealth.axleFL, cornerSpeed, { x: nx, y: ny, z: nz });
        } else if (normX < -0.24) {
          this.mechHealth.axleFR = Math.max(0, this.mechHealth.axleFR - sev * 0.52);
          this.mechHealth.steering = Math.max(0, this.mechHealth.steering - sev * 0.42);
          this.mechHealth.brakes = Math.max(0, this.mechHealth.brakes - sev * 0.24);
          this.detachWheelIfNeeded(1, this.mechHealth.axleFR, cornerSpeed, { x: nx, y: ny, z: nz });
        }
      }
      if (sev > 24) {
        this.mechHealth.transmission = Math.max(0, this.mechHealth.transmission - sev * 0.24);
      }
      if (normZ > 0.52 && (this.zoneHealth.front < 52 || cornerSpeed > 13.5)) {
        this.detachPart(
          'bumperF',
          { x: 0, y: this.spec.dims.yBot + 0.22, z: this.spec.halfL - 0.1 },
          { x: nx * 3.5 + (normX >= 0 ? -2.2 : 2.2), y: 4.2, z: 3.5 }
        );
      }
      if (cornerSpeed > 8.5 || this.zoneHealth.front < 72) {
        if (normX >= -0.18) {
          this.detachPart(
            'headlightL',
            { x: this.spec.halfW * 0.68, y: this.spec.dims.yBeltF - 0.10, z: this.spec.halfL - 0.08 },
            { x: 2.2 + nx * 2.4, y: 3.3, z: 3.6 }
          );
        }
        if (normX <= 0.18) {
          this.detachPart(
            'headlightR',
            { x: -this.spec.halfW * 0.68, y: this.spec.dims.yBeltF - 0.10, z: this.spec.halfL - 0.08 },
            { x: -2.2 + nx * 2.4, y: 3.3, z: 3.6 }
          );
        }
      }
      if ((cornerSpeed > 12.2 || this.zoneHealth.front < 48) && Math.abs(normX) > 0.20) {
        const isL = normX > 0;
        this.detachPart(
          isL ? 'fenderFL' : 'fenderFR',
          { x: (isL ? 1 : -1) * (this.spec.halfW - 0.06), y: this.spec.dims.yBeltF - 0.12, z: this.spec.wheelbase * 0.5 },
          { x: (isL ? 3.4 : -3.4) + nx * 2.0, y: 3.8, z: 2.2 }
        );
      }
      if (this.zoneHealth.hood < 42 || cornerSpeed > 16.5) {
        this.detachPart(
          'hood',
          { x: 0, y: this.spec.dims.yBeltF, z: this.spec.halfL * 0.52 },
          { x: (normX >= 0 ? -1.8 : 1.8), y: 5.8, z: -1.8 }
        );
      }
      if (this.zoneHealth.hood < 35 || this.zoneHealth.roof < 55 || cornerSpeed > 15.0) {
        this.detachPart(
          'windshield',
          { x: 0, y: (this.spec.dims.yBeltF + this.spec.dims.roofH) * 0.52, z: this.spec.halfL * 0.20 },
          { x: nx * 2.0, y: 4.9, z: -2.4 }
        );
      }
    } else if (normZ < -0.36) {
      this.zoneHealth.rear = Math.max(0, this.zoneHealth.rear - sev * (0.88 + directness * 0.38));
      if (sev > 20) {
        this.mechHealth.transmission = Math.max(0, this.mechHealth.transmission - sev * 0.20);
      }
      if (cornerSpeed > 9.5) {
        if (normX > 0.24) {
          this.mechHealth.axleRL = Math.max(0, this.mechHealth.axleRL - sev * 0.48);
          this.mechHealth.brakes = Math.max(0, this.mechHealth.brakes - sev * 0.22);
          this.detachWheelIfNeeded(2, this.mechHealth.axleRL, cornerSpeed, { x: nx, y: ny, z: nz });
        } else if (normX < -0.24) {
          this.mechHealth.axleRR = Math.max(0, this.mechHealth.axleRR - sev * 0.48);
          this.mechHealth.brakes = Math.max(0, this.mechHealth.brakes - sev * 0.22);
          this.detachWheelIfNeeded(3, this.mechHealth.axleRR, cornerSpeed, { x: nx, y: ny, z: nz });
        }
      }
      if (normZ < -0.52 && (this.zoneHealth.rear < 52 || cornerSpeed > 13.5)) {
        this.detachPart(
          'bumperR',
          { x: 0, y: this.spec.dims.yBot + 0.24, z: -this.spec.halfL + 0.12 },
          { x: nx * 3.5, y: 4.0, z: -3.5 }
        );
      }
      if (cornerSpeed > 9.0 || this.zoneHealth.rear < 70) {
        if (normX >= -0.18) {
          this.detachPart(
            'taillightL',
            { x: this.spec.halfW * 0.66, y: this.spec.dims.yBeltR - 0.12, z: -this.spec.halfL + 0.08 },
            { x: 2.0 + nx * 2.4, y: 3.1, z: -3.4 }
          );
        }
        if (normX <= 0.18) {
          this.detachPart(
            'taillightR',
            { x: -this.spec.halfW * 0.66, y: this.spec.dims.yBeltR - 0.12, z: -this.spec.halfL + 0.08 },
            { x: -2.0 + nx * 2.4, y: 3.1, z: -3.4 }
          );
        }
      }
      if ((cornerSpeed > 12.8 || this.zoneHealth.rear < 46) && Math.abs(normX) > 0.20) {
        const isL = normX > 0;
        this.detachPart(
          isL ? 'fenderRL' : 'fenderRR',
          { x: (isL ? 1 : -1) * (this.spec.halfW - 0.06), y: this.spec.dims.yBeltR - 0.12, z: -this.spec.wheelbase * 0.5 },
          { x: (isL ? 3.4 : -3.4) + nx * 2.0, y: 3.6, z: -2.2 }
        );
      }
      if (this.zoneHealth.rear < 46 || (localPoint.y > this.spec.dims.yBeltR && cornerSpeed > 13.0)) {
        this.detachPart(
          'spoiler',
          { x: 0, y: this.spec.dims.yBeltR + 0.24, z: -this.spec.halfL + 0.25 },
          { x: nx * 2.8, y: 5.2, z: -3.2 }
        );
      }
      if (this.zoneHealth.rear < 40 || cornerSpeed > 15.5) {
        this.detachPart(
          'rearGlass',
          { x: 0, y: (this.spec.dims.yBeltR + this.spec.dims.roofH) * 0.54, z: -this.spec.halfL * 0.42 },
          { x: nx * 2.0, y: 4.5, z: -2.8 }
        );
      }
    }

    if (normX > 0.45) {
      this.zoneHealth.left = Math.max(0, this.zoneHealth.left - sev * (0.78 + scrapeFactor * 0.38));
      if ((cornerSpeed > 7.5 || this.zoneHealth.left < 78) && normZ > -0.25) {
        this.detachPart(
          'mirrorL',
          { x: this.spec.halfW + 0.08, y: this.spec.dims.yBeltF + 0.12, z: this.spec.halfL * 0.16 },
          { x: 3.6, y: 3.8, z: -1.4 }
        );
      }
      if ((cornerSpeed > 12.5 || this.zoneHealth.left < 48) && Math.abs(normZ) > 0.25) {
        const isF = normZ >= 0;
        this.detachPart(
          isF ? 'fenderFL' : 'fenderRL',
          { x: this.spec.halfW - 0.06, y: this.spec.dims.yBeltF - 0.10, z: (isF ? 0.5 : -0.5) * this.spec.wheelbase },
          { x: 3.8, y: 3.6, z: isF ? 1.8 : -1.8 }
        );
      }
      if (Math.abs(normZ) <= 0.45 && cornerSpeed > 11.0) {
        this.mechHealth.steering = Math.max(0, this.mechHealth.steering - sev * 0.22);
      }
      if (cornerSpeed > 16.5 && Math.abs(normZ) > 0.18) {
        this.mechHealth.brakes = Math.max(0, this.mechHealth.brakes - sev * 0.20);
        if (normZ >= 0) {
          this.mechHealth.axleFL = Math.max(0, this.mechHealth.axleFL - sev * 0.48);
          this.detachWheelIfNeeded(0, this.mechHealth.axleFL, cornerSpeed, { x: nx, y: ny, z: nz });
        } else {
          this.mechHealth.axleRL = Math.max(0, this.mechHealth.axleRL - sev * 0.48);
          this.detachWheelIfNeeded(2, this.mechHealth.axleRL, cornerSpeed, { x: nx, y: ny, z: nz });
        }
      }
    } else if (normX < -0.45) {
      this.zoneHealth.right = Math.max(0, this.zoneHealth.right - sev * (0.78 + scrapeFactor * 0.38));
      if ((cornerSpeed > 7.5 || this.zoneHealth.right < 78) && normZ > -0.25) {
        this.detachPart(
          'mirrorR',
          { x: -this.spec.halfW - 0.08, y: this.spec.dims.yBeltF + 0.12, z: this.spec.halfL * 0.16 },
          { x: -3.6, y: 3.8, z: -1.4 }
        );
      }
      if ((cornerSpeed > 12.5 || this.zoneHealth.right < 48) && Math.abs(normZ) > 0.25) {
        const isF = normZ >= 0;
        this.detachPart(
          isF ? 'fenderFR' : 'fenderRR',
          { x: -this.spec.halfW + 0.06, y: this.spec.dims.yBeltF - 0.10, z: (isF ? 0.5 : -0.5) * this.spec.wheelbase },
          { x: -3.8, y: 3.6, z: isF ? 1.8 : -1.8 }
        );
      }
      if (Math.abs(normZ) <= 0.45 && cornerSpeed > 11.0) {
        this.mechHealth.steering = Math.max(0, this.mechHealth.steering - sev * 0.22);
      }
      if (cornerSpeed > 16.5 && Math.abs(normZ) > 0.18) {
        this.mechHealth.brakes = Math.max(0, this.mechHealth.brakes - sev * 0.20);
        if (normZ >= 0) {
          this.mechHealth.axleFR = Math.max(0, this.mechHealth.axleFR - sev * 0.48);
          this.detachWheelIfNeeded(1, this.mechHealth.axleFR, cornerSpeed, { x: nx, y: ny, z: nz });
        } else {
          this.mechHealth.axleRR = Math.max(0, this.mechHealth.axleRR - sev * 0.48);
          this.detachWheelIfNeeded(3, this.mechHealth.axleRR, cornerSpeed, { x: nx, y: ny, z: nz });
        }
      }
    }

    if (localPoint.y > this.spec.dims.yBeltF + 0.15) {
      this.zoneHealth.roof = Math.max(0, this.zoneHealth.roof - sev * 0.72);
      if (cornerSpeed > 12.5 || this.zoneHealth.roof < 62) {
        this.detachPart(
          'windshield',
          { x: 0, y: (this.spec.dims.yBeltF + this.spec.dims.roofH) * 0.52, z: this.spec.halfL * 0.20 },
          { x: nx * 2.0, y: 4.5, z: 1.5 }
        );
      }
    }

    this.evaluateTotaled();

    // Blend inward crush with tangential shear scrape based on impact angle
    const dirX = nx * (0.65 + directness * 0.35) + tx * scrapeFactor * 0.48;
    const dirY = ny * 0.75 + 0.14 * directness;
    const dirZ = nz * (0.65 + directness * 0.35) + tz * scrapeFactor * 0.48;
    const dirLen = Math.hypot(dirX, dirY, dirZ) || 1;

    const strength = Math.min(
      0.38,
      (0.04 + (impactSpeed - 2.2) * 0.0135) *
        (0.65 + directness * 0.45) *
        massRatio *
        Math.min(1.15, Math.pow(toughnessGate, 0.72))
    );
    const radius = Math.min(1.9, 0.68 + impactSpeed * 0.026 + scrapeFactor * 0.42);

    return {
      localPos: { ...localPoint },
      localDir: {
        x: dirX / dirLen,
        y: dirY / dirLen,
        z: dirZ / dirLen,
      },
      radius,
      strength,
    };
  }

  applyLandingImpact(verticalSpeed: number): SoftBodyDeformEvent | null {
    const absV = Math.abs(verticalSpeed);
    if (absV < 7.2) return null;
    const sev = Math.min(32, (absV - 6.8) * 1.9);
    this.mechHealth.axleFL = Math.max(0, this.mechHealth.axleFL - sev * 0.75);
    this.mechHealth.axleFR = Math.max(0, this.mechHealth.axleFR - sev * 0.75);
    this.mechHealth.axleRL = Math.max(0, this.mechHealth.axleRL - sev * 0.75);
    this.mechHealth.axleRR = Math.max(0, this.mechHealth.axleRR - sev * 0.75);
    this.zoneHealth.front = Math.max(0, this.zoneHealth.front - sev * 0.38);
    if (absV > 16.5) {
      this.detachWheelIfNeeded(0, this.mechHealth.axleFL, absV, { x: 0.4, y: 1, z: 0 });
    }
    this.evaluateTotaled();
    return {
      localPos: { x: 0, y: this.spec.dims.yBot + 0.1, z: this.spec.halfL * 0.45 },
      localDir: { x: 0, y: 1, z: 0 },
      radius: 1.45,
      strength: Math.min(0.16, (absV - 6.8) * 0.013),
    };
  }

  applyRoofRollDamage(rollSign: number, severitySpeed: number): SoftBodyDeformEvent | null {
    if (severitySpeed < 1.8) return null;
    const sev = Math.min(20, severitySpeed * 1.6);
    this.zoneHealth.roof = Math.max(0, this.zoneHealth.roof - sev);
    this.zoneHealth.hood = Math.max(0, this.zoneHealth.hood - sev * 0.35);
    if (rollSign >= 0) {
      this.zoneHealth.left = Math.max(0, this.zoneHealth.left - sev * 0.45);
    } else {
      this.zoneHealth.right = Math.max(0, this.zoneHealth.right - sev * 0.45);
    }
    if (severitySpeed > 4.8) {
      this.detachPart(
        rollSign >= 0 ? 'mirrorL' : 'mirrorR',
        { x: rollSign * (this.spec.halfW + 0.08), y: this.spec.dims.yBeltF + 0.12, z: this.spec.halfL * 0.16 },
        { x: rollSign * 3.0, y: 3.2, z: -1.0 }
      );
    }
    if (severitySpeed > 6.5) {
      this.detachPart(
        'windshield',
        { x: 0, y: (this.spec.dims.yBeltF + this.spec.dims.roofH) * 0.52, z: this.spec.halfL * 0.20 },
        { x: -rollSign * 2.2, y: 3.8, z: 1.4 }
      );
      this.detachPart(
        'rearGlass',
        { x: 0, y: (this.spec.dims.yBeltR + this.spec.dims.roofH) * 0.54, z: -this.spec.halfL * 0.42 },
        { x: -rollSign * 2.2, y: 3.6, z: -1.8 }
      );
    }
    if (severitySpeed > 8.5) {
      this.detachPart(
        'spoiler',
        { x: 0, y: this.spec.dims.yBeltR + 0.24, z: -this.spec.halfL + 0.25 },
        { x: -rollSign * 2.5, y: 3.4, z: -2.0 }
      );
    }
    this.evaluateTotaled();
    return {
      localPos: {
        x: rollSign * this.spec.halfW * 0.32,
        y: this.spec.dims.roofH,
        z: -0.1,
      },
      localDir: { x: -rollSign * 0.3, y: -1, z: 0 },
      radius: 1.4,
      strength: Math.min(0.18, severitySpeed * 0.017),
    };
  }
}

interface TrackedBodyMesh {
  mesh: THREE.Mesh;
  restLocalPositions: Float32Array;
  restBodyPositions: Float32Array;
  toBodyMat: THREE.Matrix4;
  fromBodyMat: THREE.Matrix4;
}

export class SoftBodyMeshDeformer {
  private tracked: TrackedBodyMesh[] = [];
  private detachable: Map<DetachPartKey, THREE.Object3D[]> = new Map();
  private tmpVec = new THREE.Vector3();

  registerBodyGroup(bodyGroup: THREE.Object3D): void {
    this.tracked = [];
    this.detachable.clear();
    bodyGroup.updateMatrixWorld(true);
    const bodyInv = new THREE.Matrix4().copy(bodyGroup.matrixWorld).invert();

    bodyGroup.traverse((obj) => {
      const partTag = obj.userData.detachPart as DetachPartKey | undefined;
      if (partTag) {
        const list = this.detachable.get(partTag) || [];
        list.push(obj);
        this.detachable.set(partTag, list);
      }

      if ((obj as THREE.Mesh).isMesh && obj.userData.isBodywork) {
        const mesh = obj as THREE.Mesh;
        const posAttr = mesh.geometry?.attributes?.position;
        if (!posAttr) return;
        mesh.geometry = mesh.geometry.clone();
        const clonedPos = mesh.geometry.attributes.position as THREE.BufferAttribute;
        const restLocalPositions = new Float32Array(clonedPos.array as Float32Array);
        const restBodyPositions = new Float32Array(restLocalPositions.length);

        const toBodyMat = new THREE.Matrix4().multiplyMatrices(bodyInv, mesh.matrixWorld);
        const fromBodyMat = new THREE.Matrix4().copy(toBodyMat).invert();

        for (let i = 0; i < restLocalPositions.length; i += 3) {
          this.tmpVec
            .set(restLocalPositions[i], restLocalPositions[i + 1], restLocalPositions[i + 2])
            .applyMatrix4(toBodyMat);
          restBodyPositions[i] = this.tmpVec.x;
          restBodyPositions[i + 1] = this.tmpVec.y;
          restBodyPositions[i + 2] = this.tmpVec.z;
        }

        this.tracked.push({
          mesh,
          restLocalPositions,
          restBodyPositions,
          toBodyMat,
          fromBodyMat,
        });
      }
    });
  }

  syncDetachedParts(detached: ReadonlySet<DetachPartKey>): void {
    this.detachable.forEach((objs, key) => {
      const vis = !detached.has(key);
      for (let i = 0; i < objs.length; i++) {
        objs[i].visible = vis;
      }
    });
  }

  deform(event: SoftBodyDeformEvent, _bodyGroup: THREE.Object3D): void {
    if (!this.tracked.length) return;
    const cx = event.localPos.x;
    const cy = event.localPos.y;
    const cz = event.localPos.z;
    const dxDir = event.localDir.x;
    const dyDir = event.localDir.y;
    const dzDir = event.localDir.z;

    // Coupled Poisson deformation: longitudinal nose/tail crushes flare fenders & doors outward (±X)
    // and buckle hood/roof (+Y); side impacts bow roof edge and shift opposite flank/quarters.
    const coupleR = event.radius * 1.78;
    const coupleRSq = coupleR * coupleR;
    const maxCrumple = 0.38;
    const absDz = Math.abs(dzDir);
    const absDx = Math.abs(dxDir);
    const absDy = Math.abs(dyDir);

    for (let m = 0; m < this.tracked.length; m++) {
      const { mesh, restLocalPositions, restBodyPositions, toBodyMat, fromBodyMat } = this.tracked[m];
      if (!mesh.visible) continue;
      const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      let modified = false;

      for (let i = 0; i < arr.length; i += 3) {
        const rxB = restBodyPositions[i];
        const ryB = restBodyPositions[i + 1];
        const rzB = restBodyPositions[i + 2];

        this.tmpVec.set(arr[i], arr[i + 1], arr[i + 2]).applyMatrix4(toBodyMat);
        const vxB = this.tmpVec.x;
        const vyB = this.tmpVec.y;
        const vzB = this.tmpVec.z;

        const ddx = vxB - cx;
        const ddy = vyB - cy;
        const ddz = vzB - cz;
        const distSq = ddx * ddx + ddy * ddy + ddz * ddz;
        if (distSq >= coupleRSq) continue;

        const dist = Math.sqrt(distSq);
        const crease = 0.86 + 0.28 * Math.sin(rxB * 17.3 + ryB * 11.7 + rzB * 13.1);

        let nxB = vxB;
        let nyB = vyB;
        let nzB = vzB;

        // 1. Primary inward crush within event.radius
        if (dist < event.radius) {
          const w = Math.cos((dist / event.radius) * Math.PI * 0.5);
          const falloff = w * w;
          const mag = event.strength * falloff * crease;
          nxB += dxDir * mag;
          nyB += dyDir * mag * 0.65 + falloff * event.strength * 0.14;
          nzB += dzDir * mag;
        }

        // 2. Coupled interlinked transverse Poisson bulge over wider welded structural shell
        const cw = Math.cos((dist / coupleR) * Math.PI * 0.5);
        const coupleFalloff = cw * cw;
        const coupleMag = event.strength * coupleFalloff * crease;

        if (absDz > 0.38 && Math.abs(rxB) > 0.16) {
          // Head-on / rear impact flares side fenders & doors outward and buckles hood/roof upward
          const outSign = rxB >= 0 ? 1 : -1;
          nxB += outSign * absDz * coupleMag * 0.56;
          if (ryB > 0.36) {
            nyB += absDz * coupleMag * 0.36;
          }
        }
        if (absDx > 0.38) {
          // Side impact bows roof upward, pushes opposite sill outward, and kicks bumper corners
          const sideSign = dxDir >= 0 ? 1 : -1;
          if (ryB > 0.70) {
            nyB += absDx * coupleMag * 0.32;
          }
          if (rxB * sideSign > 0.12) {
            nxB += sideSign * absDx * coupleMag * 0.24;
          }
          if (Math.abs(rzB) > 0.65) {
            nzB += Math.sign(rzB) * absDx * coupleMag * 0.18;
          }
        }
        if (absDy > 0.5 && Math.abs(rxB) > 0.18) {
          const outSign = rxB >= 0 ? 1 : -1;
          nxB += outSign * absDy * coupleMag * 0.34;
        }

        // Clamp total displacement relative to rest pose in unified body space
        const offX = nxB - rxB;
        const offY = nyB - ryB;
        const offZ = nzB - rzB;
        const offLen = Math.hypot(offX, offY, offZ);
        if (offLen > maxCrumple) {
          const s = maxCrumple / offLen;
          nxB = rxB + offX * s;
          nyB = ryB + offY * s;
          nzB = rzB + offZ * s;
        }

        // Convert back to mesh's local space seamlessly so welded seams never diverge
        this.tmpVec.set(nxB, nyB, nzB).applyMatrix4(fromBodyMat);
        arr[i] = this.tmpVec.x;
        arr[i + 1] = this.tmpVec.y;
        arr[i + 2] = this.tmpVec.z;
        modified = true;

        // Avoid unused variable warning on restLocalPositions
        if (restLocalPositions.length < 0) break;
      }

      if (modified) {
        posAttr.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
      }
    }
  }

  reset(): void {
    this.detachable.forEach((objs) => {
      for (let i = 0; i < objs.length; i++) {
        objs[i].visible = true;
      }
    });
    for (let m = 0; m < this.tracked.length; m++) {
      const { mesh, restLocalPositions } = this.tracked[m];
      const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      arr.set(restLocalPositions);
      posAttr.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }
  }
}
