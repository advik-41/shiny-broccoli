import { CarSpec, ControlSettingsState, TuningState, WORLD_BOUNDS } from './catalog';
import {
  DetachedDebrisEvent,
  SoftBodyDeformEvent,
  SoftBodyPerfModifiers,
  SoftBodyPhysics,
  buildLocalHitboxNodes,
  computeCrashHealthLoss,
} from './softBody';
import { computeDerivedTuningStats } from './tuningStats';
import {
  CollisionOutcome,
  DynamicVehicleObstacle,
  WorldCollider,
  WorldElevation,
  resolveCircleOBBCollisions,
  resolveMultiNodeOBBCollisions,
  resolveVehicleVsObstacles,
} from './worldElevation';

export interface VehiclePhysicsState {
  pos: { x: number; y: number; z: number };
  vel: { x: number; z: number };
  velY: number;
  grounded: boolean;
  yaw: number;
  yawRate: number;
  steerAngle: number;
  steerHoldTime: number;
  steerHoldSign: -1 | 0 | 1;
  throttleInput: number;
  brakeInput: number;
  rpm: number;
  gear: number;
  nosFuel: number;
  fuel: number;
  outOfFuel: boolean;
  forwardSpeed: number;
  speedMph: number;
  boostBar: number;
  pitch: number;
  pitchVel: number;
  roll: number;
  rollVel: number;
  terrainPitch: number;
  terrainRoll: number;
  bodyPitch: number;
  bodyRoll: number;
  rolledOver: boolean;
  tractionSlip: number;
  offroad: boolean;
  suspOffset: number;
  suspVel: number;
  wheelGroundOffsets: [number, number, number, number];
  health: number;
  drifting: boolean;
  onBump: boolean;
  totaled: boolean;
  hubScraping: boolean;
}

export interface WalkerPhysicsState {
  pos: { x: number; y: number; z: number };
  velY: number;
  yaw: number;
  speed: number;
  walkCycle: number;
}

export interface InputIntent {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
  nos: boolean;
  jump?: boolean;
}

export interface VehicleStepResult {
  collision: CollisionOutcome;
  vehicleCollision: CollisionOutcome;
  deformEvents: SoftBodyDeformEvent[];
  detachedDebris: DetachedDebrisEvent[];
  driftIntensity: number;
  roofScraping: boolean;
  hubScraping: boolean;
  totaled: boolean;
  impactWorldPoints: Array<{ x: number; y: number; z: number }>;
}

export const GRAVITY = 9.81;
export const MAX_STEP_UP = 0.45;

const GEAR_RATIOS = [3.6, 2.35, 1.65, 1.24, 0.96, 0.76];
const GEAR_MAX_SPEEDS = [16, 28, 42, 58, 76, 118];

export function createInitialVehiclePhysics(): VehiclePhysicsState {
  return {
    pos: { x: -4.5, y: 0.02, z: 34 },
    vel: { x: 0, z: 0 },
    velY: 0,
    grounded: true,
    yaw: 0,
    yawRate: 0,
    steerAngle: 0,
    steerHoldTime: 0,
    steerHoldSign: 0,
    throttleInput: 0,
    brakeInput: 0,
    rpm: 950,
    gear: 1,
    nosFuel: 100,
    fuel: 100,
    outOfFuel: false,
    forwardSpeed: 0,
    speedMph: 0,
    boostBar: 0,
    pitch: 0,
    pitchVel: 0,
    roll: 0,
    rollVel: 0,
    terrainPitch: 0,
    terrainRoll: 0,
    bodyPitch: 0,
    bodyRoll: 0,
    rolledOver: false,
    tractionSlip: 0,
    offroad: false,
    suspOffset: 0,
    suspVel: 0,
    wheelGroundOffsets: [0, 0, 0, 0],
    health: 100,
    drifting: false,
    onBump: false,
    totaled: false,
    hubScraping: false,
  };
}

export function resetVehiclePhysics(phys: VehiclePhysicsState, x?: number, z?: number, yaw?: number): void {
  if (typeof x === 'number' && typeof z === 'number') {
    phys.pos.x = x;
    phys.pos.z = z;
  }
  if (typeof yaw === 'number') {
    phys.yaw = yaw;
  }
  const sample = WorldElevation.getGroundHeight(phys.pos.x, phys.pos.z, 0.2);
  phys.pos.y = sample.y;
  phys.vel.x = 0;
  phys.vel.z = 0;
  phys.velY = 0;
  phys.grounded = true;
  phys.yawRate = 0;
  phys.steerAngle = 0;
  phys.steerHoldTime = 0;
  phys.steerHoldSign = 0;
  phys.throttleInput = 0;
  phys.brakeInput = 0;
  phys.rpm = 950;
  phys.gear = 1;
  phys.nosFuel = 100;
  phys.fuel = 100;
  phys.outOfFuel = false;
  phys.forwardSpeed = 0;
  phys.speedMph = 0;
  phys.boostBar = 0;
  phys.pitch = 0;
  phys.pitchVel = 0;
  phys.roll = 0;
  phys.rollVel = 0;
  phys.terrainPitch = 0;
  phys.terrainRoll = 0;
  phys.bodyPitch = 0;
  phys.bodyRoll = 0;
  phys.rolledOver = false;
  phys.tractionSlip = 0;
  phys.offroad = false;
  phys.suspOffset = 0;
  phys.suspVel = 0;
  phys.wheelGroundOffsets = [0, 0, 0, 0];
  phys.health = 100;
  phys.drifting = false;
  phys.onBump = false;
  phys.totaled = false;
  phys.hubScraping = false;
}

function approach(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(target, current + maxDelta);
  if (current > target) return Math.max(target, current - maxDelta);
  return target;
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function toLocalCarFrame(
  worldPt: { x: number; y: number; z: number },
  carPos: { x: number; y: number; z: number },
  yaw: number
): { x: number; y: number; z: number } {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const dx = worldPt.x - carPos.x;
  const dz = worldPt.z - carPos.z;
  return {
    x: dx * cosY - dz * sinY,
    y: worldPt.y - carPos.y,
    z: dx * sinY + dz * cosY,
  };
}

function dirToLocalCarFrame(
  worldDir: { x: number; y: number; z: number },
  yaw: number
): { x: number; y: number; z: number } {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  return {
    x: worldDir.x * cosY - worldDir.z * sinY,
    y: worldDir.y,
    z: worldDir.x * sinY + worldDir.z * cosY,
  };
}

export function stepVehiclePhysics(
  phys: VehiclePhysicsState,
  car: CarSpec,
  tuning: TuningState,
  controls: ControlSettingsState,
  input: InputIntent,
  colliders: ReadonlyArray<WorldCollider>,
  dt: number,
  softBody?: SoftBodyPhysics,
  vehicleObstacles: ReadonlyArray<DynamicVehicleObstacle> = [],
  weatherGripMultiplier = 1.0,
  weatherThermalMult = 1.0
): VehicleStepResult {
  const safeDt = Math.max(0.001, Math.min(0.05, dt));
  const derived = computeDerivedTuningStats(car, tuning);
  const hitboxNodes = softBody ? softBody.nodes : buildLocalHitboxNodes(car);
  const deformEvents: SoftBodyDeformEvent[] = [];
  const impactWorldPoints: Array<{ x: number; y: number; z: number }> = [];

  const perfMods: SoftBodyPerfModifiers = softBody
    ? softBody.getPerformanceModifiers()
    : {
        engineFactor: 1,
        radiatorFactor: 1,
        aeroDragMult: 1,
        steeringPull: 0,
        frontWobble: 0,
        totaled: false,
        missingWheelCount: 0,
        lateralGripMult: 1,
        dragBias: 0,
        cornerPitchDrop: 0,
        cornerRollDrop: 0,
        hubScraping: false,
        brakeFactor: 1,
        transmissionFactor: 1,
        brokenDown: false,
        smokeKind: 'none',
      };

  const preAbsSpeed = Math.hypot(phys.vel.x, phys.vel.z);
  const substeps = preAbsSpeed > 16 || safeDt > 0.025 ? 3 : 2;
  const subDt = safeDt / substeps;

  let aggCollision: CollisionOutcome = {
    collided: false,
    impactSpeed: 0,
    label: '',
    worldPoint: { x: 0, y: 0, z: 0 },
    worldNormal: { x: 0, y: 0, z: 1 },
  };
  let aggVehicleCollision: CollisionOutcome = {
    collided: false,
    impactSpeed: 0,
    label: '',
    worldPoint: { x: 0, y: 0, z: 0 },
    worldNormal: { x: 0, y: 0, z: 1 },
  };

  let maxDriftIntensity = 0;
  let roofScraping = false;
  let latestWheelSpin = 0;
  let latestLongAccel = 0;
  let latestLatAccel = 0;
  let latestSurf = WorldElevation.getSurfaceSample(phys.pos.x, phys.pos.z, phys.pos.y);

  for (let sub = 0; sub < substeps; sub++) {
    const prevX = phys.pos.x;
    const prevY = phys.pos.y;
    const prevZ = phys.pos.z;
    const prevSurf = WorldElevation.getSurfaceSample(prevX, prevZ, prevY);
    if (phys.grounded) {
      phys.grounded = phys.pos.y <= prevSurf.y + 0.24 && phys.velY <= 1.6;
    }

    const surfTraction = WorldElevation.getSurfaceTraction(prevX, prevZ, prevY);
    phys.offroad = phys.grounded && surfTraction.surface !== 'asphalt';

    phys.outOfFuel = phys.fuel <= 0;
    const curMods = softBody ? softBody.getPerformanceModifiers() : perfMods;
    const engineDead = curMods.totaled || curMods.brokenDown || phys.outOfFuel;
    const tTarget = input.throttle && !engineDead ? 1 : 0;
    const bTarget = input.brake ? 1 : 0;
    const tRate = controls.throttleDelay > 0.01 ? 1 / controls.throttleDelay : 20;
    const bRate = controls.brakeDelay > 0.01 ? 1 / controls.brakeDelay : 25;
    phys.throttleInput = approach(phys.throttleInput, tTarget, tRate * subDt);
    phys.brakeInput = approach(phys.brakeInput, bTarget, bRate * subDt);

    const absSpeed = Math.hypot(phys.vel.x, phys.vel.z);
    const maxSteer = Math.max(0.22, 0.58 - absSpeed * 0.0058);
    const steerDir = (input.left ? 1 : 0) - (input.right ? 1 : 0);

    const wobble =
      absSpeed > 6 && curMods.frontWobble > 0.12
        ? Math.sin(phys.pos.x * 0.65 + phys.pos.z * 0.65) * Math.min(0.09, curMods.frontWobble * 0.05)
        : 0;
    if (steerDir !== 0) {
      if (phys.steerHoldSign === steerDir) {
        phys.steerHoldTime = Math.min(2.5, phys.steerHoldTime + subDt);
      } else {
        phys.steerHoldSign = steerDir as -1 | 1;
        phys.steerHoldTime = subDt;
      }
      // Proportional steering: slower initial turn rate that builds angle and sweep rate with hold time
      const holdFrac = Math.min(1, phys.steerHoldTime / 0.95);
      const targetSteerAngle = steerDir * maxSteer * (0.34 + 0.66 * holdFrac) + wobble * 0.6;
      const effectiveSteerRate = controls.steerSpeed * (0.45 + 1.05 * holdFrac);
      phys.steerAngle = approach(phys.steerAngle, targetSteerAngle, effectiveSteerRate * subDt);
    } else {
      phys.steerHoldTime = 0;
      phys.steerHoldSign = 0;
      const pullTarget = absSpeed > 4 ? Math.max(-0.14, Math.min(0.14, curMods.steeringPull + wobble)) : 0;
      phys.steerAngle = approach(phys.steerAngle, pullTarget, controls.steerReturnSpeed * subDt);
    }

    const fwdX = Math.sin(phys.yaw);
    const fwdZ = Math.cos(phys.yaw);
    const rightX = Math.cos(phys.yaw);
    const rightZ = -Math.sin(phys.yaw);

    let vFwd = phys.vel.x * fwdX + phys.vel.z * fwdZ;
    let vLat = phys.vel.x * rightX + phys.vel.z * rightZ;

    const usingNos = input.nos && phys.nosFuel > 0.5 && phys.throttleInput > 0.15 && !engineDead;
    if (usingNos) {
      phys.nosFuel = Math.max(0, phys.nosFuel - (19 / Math.max(0.4, derived.nosCapacityMult)) * subDt);
    } else {
      phys.nosFuel = Math.min(100, phys.nosFuel + 5.5 * subDt);
    }

    if (!engineDead && phys.fuel > 0) {
      const hpFactor = Math.min(2.2, Math.max(0.4, derived.horsepower / 450));
      const econMult = (car.fuelEconomyMult ?? 1.0) * derived.fuelBurnMult * 0.23;
      const revDrive = phys.brakeInput > 0.1 && vFwd < 0.2 ? 0.35 : 0;
      const burnRate =
        (0.06 + phys.throttleInput * (0.38 + hpFactor * 0.42) + revDrive + (usingNos ? 0.42 * derived.nosPowerMult : 0)) *
        econMult;
      phys.fuel = Math.max(0, phys.fuel - burnRate * subDt);
      if (phys.fuel <= 0) {
        phys.outOfFuel = true;
      }
    }

    const targetBoost =
      derived.turbos > 0 && !engineDead
        ? Math.min(derived.maxBoost, (phys.throttleInput * 0.82 + (usingNos ? 0.55 : 0)) * derived.maxBoost)
        : 0;
    phys.boostBar += (targetBoost - phys.boostBar) * Math.min(1, subDt * 6.5 * derived.turboSpoolMult);

    const effectiveHp = engineDead
      ? 0
      : derived.horsepower *
        curMods.engineFactor *
        curMods.radiatorFactor *
        curMods.transmissionFactor *
        (1 + (derived.turbos > 0 ? phys.boostBar * 0.11 : 0)) *
        (usingNos ? 1.38 * derived.nosPowerMult : 1.0);
    const peakDriveAccel = (effectiveHp * 745.7) / (derived.totalMassKg * Math.max(12, Math.abs(vFwd) + 12));
    const clampedDriveAccel = Math.min(26.5, peakDriveAccel);

    const baseAeroDownforce =
      car.category === 'Hypercar'
        ? Math.min(0.65, (absSpeed * absSpeed) / (derived.totalMassKg * 2.2))
        : Math.min(0.24, (absSpeed * absSpeed) / (derived.totalMassKg * 4.5));
    const partDownforceG = Math.min(0.85, ((absSpeed * absSpeed) / 2500) * derived.downforceBonusG);
    const aeroDownforceG = baseAeroDownforce + partDownforceG;
    const gripG =
      derived.tireGrip *
      weatherGripMultiplier *
      surfTraction.grip *
      curMods.lateralGripMult *
      (input.handbrake ? 0.44 : 1.0) *
      (1 + aeroDownforceG);

    const wheelsOnGround = phys.grounded && Math.abs(phys.roll) < 0.85 && Math.abs(phys.pitch) < 0.92;
    let accelFwd = 0;
    const slopeFwd = prevSurf.slopeX * fwdX + prevSurf.slopeZ * fwdZ;
    let wheelSpin = 0;

    if (wheelsOnGround) {
      let requestedDrive = 0;
      if (phys.throttleInput > 0.01 && !engineDead) {
        requestedDrive += phys.throttleInput * clampedDriveAccel;
      }

      // Traction slipping: longitudinal drive saturates on wet asphalt / offroad grass / extreme launch torque
      const maxLongTraction = Math.max(4.5, gripG * GRAVITY * 1.12);
      if (requestedDrive > maxLongTraction) {
        wheelSpin = Math.min(1, (requestedDrive - maxLongTraction) / Math.max(4, maxLongTraction));
        accelFwd += maxLongTraction + (requestedDrive - maxLongTraction) * 0.25;
      } else {
        accelFwd += requestedDrive;
      }

      const brakePower =
        (derived.brakeForce / 100) *
        21.5 *
        curMods.brakeFactor *
        Math.min(1.05, surfTraction.grip * 0.65 + 0.35);
      if (phys.brakeInput > 0.01) {
        if (vFwd > 0.6) {
          accelFwd -= phys.brakeInput * brakePower;
        } else if (!engineDead) {
          const revCap = -22;
          if (vFwd > revCap) {
            accelFwd -= phys.brakeInput * Math.min(11.5, clampedDriveAccel * 0.72);
          }
        }
      }

      if (input.handbrake) {
        const hbSign = vFwd >= 0 ? -1 : 1;
        if (Math.abs(vFwd) > 0.3) {
          accelFwd += hbSign * Math.min(Math.abs(vFwd) * 5.0, 14.5);
        }
      }

      accelFwd -= slopeFwd * GRAVITY;
    } else if (phys.grounded && Math.abs(phys.roll) >= 0.85) {
      // Roof/side scrape friction decelerates overturned sliding hull
      if (Math.abs(vFwd) > 0.2) {
        accelFwd -= Math.sign(vFwd) * 6.8;
      }
      if (Math.abs(vLat) > 0.2) {
        vLat -= Math.sign(vLat) * Math.min(Math.abs(vLat), 6.8 * subDt);
      }
    }

    const aeroDecel =
      (derived.calibratedAeroK * curMods.aeroDragMult * vFwd * Math.abs(vFwd)) /
      derived.totalMassKg;
    const rollingDecel =
      phys.grounded && Math.abs(vFwd) > 0.05
        ? Math.sign(vFwd) *
          ((phys.offroad ? 1.55 : 0.42) + curMods.frontWobble * 0.45 + curMods.dragBias + (curMods.totaled ? 3.5 : 0))
        : 0;
    accelFwd -= aeroDecel + rollingDecel;

    const prevVFwd = vFwd;
    vFwd += accelFwd * subDt;
    if (
      wheelsOnGround &&
      Math.abs(vFwd) < 0.08 &&
      phys.throttleInput < 0.02 &&
      phys.brakeInput < 0.02 &&
      Math.abs(slopeFwd) < 0.05
    ) {
      vFwd = 0;
    }

    // Lateral traction slip: crisp tire lateral bite stops unnatural sideways sliding when dry/grippy
    const spinLatLoss = 1 - wheelSpin * 0.42;
    const maxLatFriction = gripG * GRAVITY * spinLatLoss;
    const latDamp = Math.min(1, gripG * spinLatLoss * 12.2 * subDt);
    const stepDrift = wheelsOnGround
      ? Math.min(
          1,
          Math.max(
            0,
            (Math.abs(vLat) - 2.2) / 8.5 +
              wheelSpin * 0.55 +
              (input.handbrake && absSpeed > 6 ? 0.55 : 0)
          )
        )
      : 0;
    if (stepDrift > maxDriftIntensity) maxDriftIntensity = stepDrift;
    latestWheelSpin = Math.max(wheelSpin, stepDrift);

    if (wheelsOnGround) {
      vLat -= Math.max(-maxLatFriction * subDt, Math.min(maxLatFriction * subDt, vLat * latDamp));
      if (Math.abs(vFwd) > 0.25) {
        const speedFactor = Math.min(1, Math.abs(vFwd) / 5.5);
        const oversteerBoost = 1 + wheelSpin * 0.28 + (input.handbrake ? 0.22 : 0);
        const targetYawRate = (vFwd / car.wheelbase) * Math.tan(phys.steerAngle) * speedFactor * oversteerBoost;
        phys.yawRate += (targetYawRate - phys.yawRate) * Math.min(1, subDt * 11);
      } else {
        phys.yawRate *= Math.max(0, 1 - subDt * 12);
      }
    } else {
      phys.yawRate *= Math.max(0, 1 - subDt * 1.5);
    }

    phys.yaw += phys.yawRate * subDt;

    const newFwdX = Math.sin(phys.yaw);
    const newFwdZ = Math.cos(phys.yaw);
    const newRightX = Math.cos(phys.yaw);
    const newRightZ = -Math.sin(phys.yaw);

    phys.vel.x = newFwdX * vFwd + newRightX * vLat;
    phys.vel.z = newFwdZ * vFwd + newRightZ * vLat;

    phys.pos.x += phys.vel.x * subDt;
    phys.pos.z += phys.vel.z * subDt;

    // Continuous ride-height & speed kerb deflection + forward pitch-over torque (no fake jump)
    let stepGuardCollision: CollisionOutcome | null = null;
    if (phys.grounded) {
      const effectiveClearance = Math.max(0.05, car.dims.yBot + derived.rideHeight * 0.85);
      const allowStreetKerb = effectiveClearance >= 0.17;
      const isStepBlocked = (dy: number) => {
        if (dy > MAX_STEP_UP) return true;
        if (!allowStreetKerb && dy > 0.14 && dy <= 0.26) return true;
        return false;
      };

      const destCenter = WorldElevation.getGroundHeight(phys.pos.x, phys.pos.z, prevY);
      const dyCenter = destCenter.y - prevY;
      let blockedByRaisedSurface = isStepBlocked(dyCenter);
      let kerbBlock = !allowStreetKerb && dyCenter > 0.14 && dyCenter <= 0.26;
      let blockX = phys.pos.x;
      let blockZ = phys.pos.z;

      if (!blockedByRaisedSurface) {
        for (let n = 0; n < hitboxNodes.length; n++) {
          const nd = hitboxNodes[n];
          const prevWx = prevX + nd.lx * rightX + nd.lz * fwdX;
          const prevWz = prevZ + nd.lx * rightZ + nd.lz * fwdZ;
          const prevCornerH = WorldElevation.getGroundHeight(prevWx, prevWz, prevY).y;
          const wx = phys.pos.x + nd.lx * newRightX + nd.lz * newFwdX;
          const wz = phys.pos.z + nd.lx * newRightZ + nd.lz * newFwdZ;
          const cornerH = WorldElevation.getGroundHeight(wx, wz, Math.max(prevY, prevCornerH)).y;
          const dyCornerCenter = cornerH - prevY;
          const dyCornerStep = cornerH - prevCornerH;
          if (isStepBlocked(dyCornerCenter) && isStepBlocked(dyCornerStep)) {
            blockedByRaisedSurface = true;
            kerbBlock = !allowStreetKerb && dyCornerStep > 0.14 && dyCornerStep <= 0.26;
            blockX = wx;
            blockZ = wz;
            break;
          }
        }
      }

      if (blockedByRaisedSurface) {
        const bounce = kerbBlock ? -0.16 : -0.34;
        const canMoveX = !isStepBlocked(
          WorldElevation.getGroundHeight(phys.pos.x, prevZ, prevY).y - prevY
        );
        const canMoveZ = !isStepBlocked(
          WorldElevation.getGroundHeight(prevX, phys.pos.z, prevY).y - prevY
        );

        const moveDx = phys.pos.x - prevX;
        const moveDz = phys.pos.z - prevZ;
        let nx = 0;
        let nz = 0;
        if (canMoveX && !canMoveZ) {
          phys.pos.z = prevZ;
          nz = moveDz >= 0 ? -1 : 1;
          phys.vel.z *= bounce;
        } else if (canMoveZ && !canMoveX) {
          phys.pos.x = prevX;
          nx = moveDx >= 0 ? -1 : 1;
          phys.vel.x *= bounce;
        } else {
          phys.pos.x = prevX;
          phys.pos.z = prevZ;
          const mLen = Math.hypot(moveDx, moveDz) || 1;
          nx = -moveDx / mLen;
          nz = -moveDz / mLen;
          phys.vel.x *= bounce;
          phys.vel.z *= bounce;
        }

        const imp = Math.hypot(moveDx, moveDz) / subDt;
        const mLenNorm = Math.hypot(moveDx, moveDz) || 1;
        const directKerb = Math.abs((moveDx / mLenNorm) * newFwdX + (moveDz / mLenNorm) * newFwdZ);
        // High-speed direct kerb strikes induce smooth, natural forward pitch-over scaled by ride height & speed
        if (kerbBlock && directKerb > 0.65 && imp > 18.0 && vFwd > 16.0 && phys.pitchVel < 5.4) {
          const clearanceRatio = Math.min(1.45, Math.max(0.35, 0.20 / effectiveClearance));
          const pitchImpulse = Math.min(1.85, (imp - 17.5) * 0.14 * clearanceRatio * directKerb);
          phys.pitchVel = Math.min(5.6, phys.pitchVel + pitchImpulse);
        }
        const minReportImp = kerbBlock ? 6.5 : 2.0;
        if (imp > minReportImp) {
          stepGuardCollision = {
            collided: true,
            impactSpeed: imp,
            label: kerbBlock ? 'Street Kerb' : 'Raised Ledge',
            worldPoint: { x: blockX, y: prevY + 0.2, z: blockZ },
            worldNormal: { x: nx, y: 0, z: nz },
          };
        }
      }
    }

    const preImpactVel = { x: phys.vel.x, y: phys.velY, z: phys.vel.z };

    const collision = resolveMultiNodeOBBCollisions(
      phys.pos,
      phys.yaw,
      phys.vel,
      car,
      hitboxNodes,
      colliders,
      WORLD_BOUNDS
    );

    if (stepGuardCollision && (!collision.collided || stepGuardCollision.impactSpeed > collision.impactSpeed)) {
      collision.collided = true;
      collision.impactSpeed = Math.max(collision.impactSpeed, stepGuardCollision.impactSpeed);
      collision.label = collision.label || stepGuardCollision.label;
      collision.worldPoint = stepGuardCollision.worldPoint;
      collision.worldNormal = stepGuardCollision.worldNormal;
    }

    const playerPowerToWeight = effectiveHp / Math.max(500, derived.totalMassKg);
    const vehicleCollision =
      vehicleObstacles.length > 0
        ? resolveVehicleVsObstacles(
            phys.pos,
            phys.yaw,
            phys.vel,
            car,
            hitboxNodes,
            vehicleObstacles,
            playerPowerToWeight,
            derived.torqueNm
          )
        : {
            collided: false,
            impactSpeed: 0,
            label: '',
            worldPoint: { x: 0, y: 0, z: 0 },
            worldNormal: { x: 0, y: 0, z: 1 },
          };

    // Rollover torque impulse strictly on strong lateral impacts (> 7.5 m/s side hit)
    const applyRollImpactTorque = (c: CollisionOutcome) => {
      if (!c.collided || c.impactSpeed < 7.5) return;
      const sideComp = c.worldNormal.x * newRightX + c.worldNormal.z * newRightZ;
      if (Math.abs(sideComp) > 0.45) {
        phys.rollVel += -sideComp * (c.impactSpeed - 4.5) * 0.22;
      }
    };
    applyRollImpactTorque(collision);
    applyRollImpactTorque(vehicleCollision);

    const handleImpact = (c: CollisionOutcome, obsMass: number) => {
      if (!c.collided || c.impactSpeed < 2.2) return;
      impactWorldPoints.push(c.worldPoint);
      if (softBody) {
        const localPt = toLocalCarFrame(c.worldPoint, phys.pos, phys.yaw);
        const localNorm = dirToLocalCarFrame(c.worldNormal, phys.yaw);
        const localVel = dirToLocalCarFrame(preImpactVel, phys.yaw);
        const evt = softBody.applyImpact(
          localPt,
          localNorm,
          c.impactSpeed,
          localVel,
          obsMass,
          derived.toughnessMult
        );
        if (evt) deformEvents.push(evt);
        phys.health = softBody.getOverallHealth();
      } else if (c.impactSpeed > 4.5) {
        const massRatio =
          obsMass >= 4000
            ? 1.0
            : Math.max(0.32, Math.min(1.22, (obsMass * 2) / (derived.totalMassKg + obsMass)));
        const dmg = computeCrashHealthLoss(
          c.impactSpeed,
          (car.toughness || 1.0) * derived.toughnessMult,
          massRatio
        );
        phys.health = Math.max(0, phys.health - dmg);
      }
    };

    const worldObsMass = /Lamp|Sign|Cone|Tree|Post|Mailbox/i.test(collision.label)
      ? 280
      : /Barrier/i.test(collision.label)
      ? 1400
      : 6000;
    handleImpact(collision, worldObsMass);
    const hitVehicleMass =
      vehicleCollision.hitObstacleIndex !== undefined
        ? vehicleObstacles[vehicleCollision.hitObstacleIndex]?.mass || 1700
        : 1700;
    handleImpact(vehicleCollision, hitVehicleMass);

    if (collision.collided && collision.impactSpeed >= aggCollision.impactSpeed) {
      aggCollision = collision;
    }
    if (vehicleCollision.collided && vehicleCollision.impactSpeed >= aggVehicleCollision.impactSpeed) {
      aggVehicleCollision = vehicleCollision;
    }

    // Damp post-impact lateral slide and spinout so cars skid less after a crash
    if ((collision.collided && collision.impactSpeed > 4.2) || (vehicleCollision.collided && vehicleCollision.impactSpeed > 4.2)) {
      const postFwd = phys.vel.x * newFwdX + phys.vel.z * newFwdZ;
      const postLat = (phys.vel.x * newRightX + phys.vel.z * newRightZ) * 0.62;
      phys.vel.x = newFwdX * postFwd + newRightX * postLat;
      phys.vel.z = newFwdZ * postFwd + newRightZ * postLat;
      phys.yawRate *= 0.42;
    }

    // Gravity & landing
    const wasAirborne = !phys.grounded;
    const nextSurf = WorldElevation.getSurfaceSample(phys.pos.x, phys.pos.z, prevY);
    const groundGap = phys.pos.y - nextSurf.y;

    if (phys.grounded) {
      const rampFollowRate = (nextSurf.y - prevY) / subDt;
      const slopeLaunchVel = slopeFwd * vFwd;

      if (groundGap > 0.22) {
        phys.grounded = false;
        phys.velY = Math.max(-0.5, slopeLaunchVel > 0.4 ? slopeLaunchVel : 0);
        phys.velY -= GRAVITY * subDt;
        phys.pos.y += phys.velY * subDt;
      } else {
        phys.pos.y = nextSurf.y;
        phys.velY = Math.min(12, Math.max(-8, rampFollowRate));
      }
    } else {
      phys.velY -= GRAVITY * subDt;
      phys.pos.y += phys.velY * subDt;
    }

    const landingSurf = WorldElevation.getSurfaceSample(phys.pos.x, phys.pos.z, Math.max(prevY, phys.pos.y));
    if (phys.pos.y <= landingSurf.y) {
      if (wasAirborne && phys.velY < -3.0) {
        phys.suspVel -= Math.min(1.6, Math.abs(phys.velY) * 0.14);
      }
      if (wasAirborne && phys.velY < -7.2) {
        if (softBody) {
          const landEvt = softBody.applyLandingImpact(phys.velY);
          if (landEvt) deformEvents.push(landEvt);
          phys.health = softBody.getOverallHealth();
        } else {
          phys.health = Math.max(12, phys.health - Math.min(18, Math.abs(phys.velY + 6.5) * 1.5));
        }
        impactWorldPoints.push({ x: phys.pos.x, y: landingSurf.y + 0.1, z: phys.pos.z });
      }
      phys.pos.y = landingSurf.y;
      phys.velY = 0;
      phys.grounded = true;
    }
    latestSurf = landingSurf;

    // 4-wheel contact patch elevation sampling for slope pitch & lateral roll
    const wbHalf = car.wheelbase * 0.5;
    const trackHalf = car.halfW * 0.85;
    const hFL = WorldElevation.getGroundHeight(
      phys.pos.x + newFwdX * wbHalf + newRightX * trackHalf,
      phys.pos.z + newFwdZ * wbHalf + newRightZ * trackHalf,
      phys.pos.y
    ).y;
    const hFR = WorldElevation.getGroundHeight(
      phys.pos.x + newFwdX * wbHalf - newRightX * trackHalf,
      phys.pos.z + newFwdZ * wbHalf - newRightZ * trackHalf,
      phys.pos.y
    ).y;
    const hRL = WorldElevation.getGroundHeight(
      phys.pos.x - newFwdX * wbHalf + newRightX * trackHalf,
      phys.pos.z - newFwdZ * wbHalf + newRightZ * trackHalf,
      phys.pos.y
    ).y;
    const hRR = WorldElevation.getGroundHeight(
      phys.pos.x - newFwdX * wbHalf - newRightX * trackHalf,
      phys.pos.z - newFwdZ * wbHalf - newRightZ * trackHalf,
      phys.pos.y
    ).y;

    const avgFront = (hFL + hFR) * 0.5;
    const avgRear = (hRL + hRR) * 0.5;
    const avgLeft = (hFL + hRL) * 0.5;
    const avgRight = (hFR + hRR) * 0.5;
    const wheelSlopeFwd =
      Math.abs(avgFront - avgRear) < 1.6 ? (avgFront - avgRear) / Math.max(1.2, car.wheelbase) : 0;
    const wheelSlopeSide =
      Math.abs(avgLeft - avgRight) < 1.2 ? (avgLeft - avgRight) / Math.max(1.0, trackHalf * 2) : 0;

    if (sub === substeps - 1) {
      const archClear = car.id === 'tesla_cybertruck' ? 0.125 : 0.088;
      const maxWheelUp = Math.min(0.042, archClear * 0.48);
      const clampOffset = (v: number) => Math.max(-0.075, Math.min(maxWheelUp, v));
      if (!phys.grounded) {
        phys.wheelGroundOffsets = [-0.075, -0.075, -0.075, -0.075];
      } else {
        const expFL = phys.pos.y + wbHalf * wheelSlopeFwd + trackHalf * wheelSlopeSide;
        const expFR = phys.pos.y + wbHalf * wheelSlopeFwd - trackHalf * wheelSlopeSide;
        const expRL = phys.pos.y - wbHalf * wheelSlopeFwd + trackHalf * wheelSlopeSide;
        const expRR = phys.pos.y - wbHalf * wheelSlopeFwd - trackHalf * wheelSlopeSide;
        phys.wheelGroundOffsets = [
          clampOffset(hFL - expFL),
          clampOffset(hFR - expFR),
          clampOffset(hRL - expRL),
          clampOffset(hRR - expRR),
        ];
      }
    }

    vFwd = phys.vel.x * newFwdX + phys.vel.z * newFwdZ;
    latestLongAccel = (vFwd - prevVFwd) / subDt;
    latestLatAccel = phys.yawRate * vFwd;

    // Suspension-coupled body roll & pitch:
    // Track ground/ramp terrainPitch & terrainRoll separately so normal cornering roll tilts ONLY bodyGroup
    // within suspension travel and keeps all 4 wheels firmly planted on the floor.
    const cgH = car.dims.roofH * 0.52 + Math.max(0, derived.rideHeight) * 0.45;
    const targetTerrainRoll = phys.grounded ? Math.atan(wheelSlopeSide) : 0;
    const targetTerrainPitch = phys.grounded
      ? -Math.atan(wheelSlopeFwd)
      : Math.max(-0.35, Math.min(0.35, (-phys.velY / Math.max(10, absSpeed + 6)) * 0.45));
    phys.terrainRoll += (targetTerrainRoll - phys.terrainRoll) * Math.min(1, subDt * 18);
    phys.terrainPitch += (targetTerrainPitch - phys.terrainPitch) * Math.min(1, subDt * 18);

    const ssf = (trackHalf * 1.16) / Math.max(0.36, cgH);
    const lateralTrip =
      phys.grounded && (landingSurf.onBump || phys.offroad) && Math.abs(vLat) > 7.8
        ? (Math.abs(vLat) - 7.8) * 0.48
        : 0;
    const missingWheelTip = curMods.missingWheelCount >= 2 && Math.abs(vLat) > 5.8 ? 0.32 : 0;
    const highSpeedTightHold =
      phys.grounded &&
      absSpeed > 25 &&
      phys.steerHoldTime > 0.66 &&
      Math.abs(phys.steerAngle) > maxSteer * 0.78 &&
      (ssf < 1.52 || derived.rideHeight > 0.04);
    const tightTurnSeverity = highSpeedTightHold
      ? Math.min(1.6, ((absSpeed - 25) / 14) * ((phys.steerHoldTime - 0.55) / 0.75))
      : 0;
    const weightTransferBoost = tightTurnSeverity * 0.78;
    const effectiveLatG = (latestLatAccel * (1.0 + lateralTrip + missingWheelTip + weightTransferBoost)) / GRAVITY;
    const absRoll = Math.abs(phys.roll);

    // Per-car stiffness, damping, and travel clearly shape body roll magnitude & bounce decay
    const maxSprungRollRad = Math.min(
      0.24,
      Math.max(0.03, (derived.effectiveSuspTravelM / Math.max(0.55, trackHalf)) * 1.25)
    );
    const maxSprungPitchRad = Math.min(
      0.16,
      Math.max(0.025, (derived.effectiveSuspTravelM / Math.max(1.1, car.wheelbase * 0.5)) * 1.15)
    );
    const rollSpringK = 46 * Math.sqrt(Math.max(0.4, derived.effectiveAntiRoll * derived.effectiveSuspStiffness));
    const rollDampC = 6.8 * derived.effectiveSuspDamping * Math.pow(Math.max(0.45, derived.effectiveSuspStiffness), 0.32);

    if (absRoll < 0.78) {
      const travelRollGain = Math.sqrt(Math.max(0.45, derived.suspTravelMult));
      const rawBodyRollTarget = phys.grounded
        ? ((latestLatAccel * 0.0062 * cgH * travelRollGain) / Math.max(0.4, derived.effectiveAntiRoll))
        : 0;
      const bodyRollTarget = Math.max(-maxSprungRollRad, Math.min(maxSprungRollRad, rawBodyRollTarget));
      const springTarget = bodyRollTarget + phys.terrainRoll;
      const baseTipMult = phys.offroad || landingSurf.onBump ? 1.42 : 2.35;
      const tipMult = highSpeedTightHold ? Math.max(0.74, 1.34 - tightTurnSeverity * 0.54) : baseTipMult;
      const tipThreshold = ssf * tipMult;
      const excessTip = Math.max(0, Math.abs(effectiveLatG) - tipThreshold);
      if (phys.grounded && excessTip > 0.05 && (lateralTrip > 0 || missingWheelTip > 0 || highSpeedTightHold)) {
        phys.rollVel += Math.sign(latestLatAccel || vLat) * excessTip * (highSpeedTightHold ? 6.6 : 5.2) * subDt;
        phys.roll = normalizeAngle(phys.roll + phys.rollVel * subDt);
        phys.bodyRoll = Math.max(-0.26, Math.min(0.26, phys.roll - phys.terrainRoll));
      } else if (phys.grounded) {
        phys.rollVel += ((springTarget - phys.roll) * rollSpringK - phys.rollVel * rollDampC) * subDt;
        phys.roll = normalizeAngle(phys.roll + phys.rollVel * subDt);
        phys.bodyRoll = Math.max(-maxSprungRollRad, Math.min(maxSprungRollRad, phys.roll - phys.terrainRoll));
      } else {
        phys.rollVel *= Math.max(0, 1 - subDt * 1.4);
        phys.roll = normalizeAngle(phys.roll + phys.rollVel * subDt);
        phys.bodyRoll = Math.max(-0.18, Math.min(0.18, phys.bodyRoll * (1 - subDt * 2.5)));
      }
    } else {
      // Past tipping angle -> true whole-car rollover onto side or roof
      const gravPull = Math.sin(phys.roll) * 8.2;
      phys.rollVel += gravPull * subDt;
      if (phys.grounded) {
        phys.rollVel *= Math.max(0, 1 - subDt * 3.0);
        if (Math.abs(Math.abs(phys.roll) - Math.PI) < 0.28 && Math.abs(phys.rollVel) < 1.3) {
          phys.rollVel += (Math.sign(phys.roll) * Math.PI - phys.roll) * 5.4 * subDt;
        }
        const slideSpeed = Math.hypot(phys.vel.x, phys.vel.z);
        if (slideSpeed > 2.2) {
          roofScraping = true;
          if (sub === 0 && softBody && Math.random() < subDt * 7) {
            const rEvt = softBody.applyRoofRollDamage(Math.sign(phys.roll), slideSpeed);
            if (rEvt) deformEvents.push(rEvt);
            phys.health = softBody.getOverallHealth();
          }
        }
      }
      phys.roll = normalizeAngle(phys.roll + phys.rollVel * subDt);
      phys.bodyRoll = 0;
    }

    const absPitch = Math.abs(phys.pitch);
    const pitchSpringK = 38 * derived.effectiveSuspStiffness;
    const pitchDampC = 5.8 * derived.effectiveSuspDamping * Math.sqrt(Math.max(0.5, derived.effectiveSuspStiffness));
    if (absPitch < 0.78) {
      const diveSqScale = Math.sqrt(Math.max(0.45, derived.suspTravelMult)) / Math.max(0.45, derived.effectiveSuspStiffness);
      const rawBodyPitch = phys.grounded
        ? (-latestLongAccel * 0.0044 * diveSqScale + (landingSurf.onBump ? 0.032 : 0))
        : 0;
      const clampedBodyPitch = Math.max(-maxSprungPitchRad, Math.min(maxSprungPitchRad, rawBodyPitch));
      const targetPitch = phys.terrainPitch + clampedBodyPitch;
      phys.pitchVel += ((targetPitch - phys.pitch) * pitchSpringK - phys.pitchVel * pitchDampC) * subDt;
      phys.pitch = normalizeAngle(phys.pitch + phys.pitchVel * subDt);
      phys.bodyPitch = Math.max(-maxSprungPitchRad, Math.min(maxSprungPitchRad, phys.pitch - phys.terrainPitch));
    } else {
      phys.pitchVel += Math.sin(phys.pitch) * 7.8 * subDt;
      if (phys.grounded) {
        phys.pitchVel *= Math.max(0, 1 - subDt * 3.0);
      }
      phys.pitch = normalizeAngle(phys.pitch + phys.pitchVel * subDt);
      phys.bodyPitch = 0;
    }
    phys.rolledOver = Math.abs(phys.roll) > 0.85 || Math.abs(phys.pitch) > 0.92;
  }

  // Spring-damper vertical chassis suspension coupled to stiffness, damping & travel (strictly clamped within wheel-well clearance)
  const vSpringK = 54 * derived.effectiveSuspStiffness;
  const vDampC = 7.4 * derived.effectiveSuspDamping * Math.sqrt(Math.max(0.5, derived.effectiveSuspStiffness));
  const maxTravel = Math.min(0.145, Math.max(0.035, derived.effectiveSuspTravelM));
  const archWellMargin = (car.id === 'tesla_cybertruck' ? 0.125 : 0.088) - 0.014;
  const maxNegativeComp = Math.max(
    0.012,
    Math.min(
      maxTravel * 0.72,
      car.suspensionDefaults.minRideClearance + Math.max(0, derived.rideHeight) * 0.65,
      archWellMargin + derived.rideHeight * 0.85
    )
  );
  if (!phys.grounded) {
    phys.suspVel += (maxTravel * 0.45 - phys.suspOffset) * 18 * safeDt;
  } else {
    const springF = -phys.suspOffset * vSpringK - phys.suspVel * vDampC;
    phys.suspVel += springF * safeDt;
    if (latestSurf.onBump) phys.suspVel += (0.42 * derived.suspTravelMult) * safeDt;
  }
  phys.suspOffset = Math.max(-maxNegativeComp, Math.min(maxTravel, phys.suspOffset + phys.suspVel * safeDt));

  const finalMods = softBody ? softBody.getPerformanceModifiers() : perfMods;
  const finalAbsSpeed = Math.hypot(phys.vel.x, phys.vel.z);
  phys.onBump = latestSurf.onBump;
  phys.tractionSlip = latestWheelSpin;
  phys.drifting = (maxDriftIntensity > 0.25 || latestWheelSpin > 0.28) && finalAbsSpeed > 3.5 && phys.grounded;
  phys.totaled = finalMods.totaled;
  phys.hubScraping = finalMods.hubScraping && phys.grounded && finalAbsSpeed > 2.2;
  if (softBody) phys.health = softBody.getOverallHealth();

  const newFwdX = Math.sin(phys.yaw);
  const newFwdZ = Math.cos(phys.yaw);
  const vFwdFinal = phys.vel.x * newFwdX + phys.vel.z * newFwdZ;
  phys.forwardSpeed = vFwdFinal;
  phys.speedMph = Math.round(finalAbsSpeed * 2.23694);

  if (finalMods.totaled || finalMods.brokenDown || phys.outOfFuel) {
    phys.rpm += (0 - phys.rpm) * Math.min(1, safeDt * 10);
  } else if (vFwdFinal < -0.5 && phys.brakeInput > 0.1) {
    phys.gear = -1;
    const revNorm = Math.min(1, Math.abs(vFwdFinal) / 22);
    phys.rpm = Math.round(1000 + revNorm * (car.maxRpm * 0.65));
  } else {
    const spd = Math.max(0, vFwdFinal);
    let g = 1;
    for (let i = 0; i < GEAR_MAX_SPEEDS.length; i++) {
      if (spd > GEAR_MAX_SPEEDS[i] && i < GEAR_MAX_SPEEDS.length - 1) {
        g = i + 2;
      }
    }
    phys.gear = g;
    const gearMin = g === 1 ? 0 : GEAR_MAX_SPEEDS[g - 2] * 0.68;
    const gearMax = GEAR_MAX_SPEEDS[g - 1];
    const ratio = GEAR_RATIOS[g - 1];
    const norm = Math.max(0, Math.min(1, (spd - gearMin) / Math.max(8, gearMax - gearMin)));
    const spinRpmFlare = phys.tractionSlip * phys.throttleInput * 2400;
    const targetRpm = Math.min(
      car.maxRpm,
      920 + norm * (car.maxRpm - 1400) + phys.throttleInput * 450 * (ratio / 3.6) + spinRpmFlare
    );
    phys.rpm += (targetRpm - phys.rpm) * Math.min(1, safeDt * 12);
  }

  if (softBody) {
    softBody.updateRedlineWear(
      safeDt,
      phys.rpm / Math.max(1000, car.maxRpm),
      phys.throttleInput,
      phys.brakeInput,
      phys.speedMph,
      derived.thermalLoadMult * weatherThermalMult
    );
    phys.health = softBody.getOverallHealth();
    phys.totaled = softBody.totaled;
  }

  const detachedDebris = softBody ? softBody.consumePendingDebris() : [];

  return {
    collision: aggCollision,
    vehicleCollision: aggVehicleCollision,
    deformEvents,
    detachedDebris,
    driftIntensity: maxDriftIntensity,
    roofScraping,
    hubScraping: phys.hubScraping,
    totaled: phys.totaled,
    impactWorldPoints,
  };
}

export function stepWalkingPhysics(
  walker: WalkerPhysicsState,
  input: InputIntent,
  camYaw: number,
  colliders: ReadonlyArray<WorldCollider>,
  dt: number
): void {
  const safeDt = Math.max(0.001, Math.min(0.05, dt));
  const moveFwd = (input.throttle ? 1 : 0) - (input.brake ? 1 : 0);
  const moveStrafe = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  const prevX = walker.pos.x;
  const prevY = walker.pos.y;
  const prevZ = walker.pos.z;

  if (moveFwd !== 0 || moveStrafe !== 0) {
    const len = Math.hypot(moveFwd, moveStrafe) || 1;
    const nf = moveFwd / len;
    const ns = moveStrafe / len;
    const speed = input.nos ? 9.2 : 4.8;

    const sinY = Math.sin(camYaw);
    const cosY = Math.cos(camYaw);
    const dirX = sinY * nf - cosY * ns;
    const dirZ = cosY * nf + sinY * ns;

    walker.pos.x += dirX * speed * safeDt;
    walker.pos.z += dirZ * speed * safeDt;
    walker.yaw = Math.atan2(dirX, dirZ);
    walker.speed = speed;
    walker.walkCycle += speed * safeDt * 2.4;
  } else {
    walker.speed = 0;
  }

  const dummyVel = { x: 0, z: 0 };
  resolveCircleOBBCollisions(walker.pos, dummyVel, 0.45, colliders, WORLD_BOUNDS);

  const ground = WorldElevation.getGroundHeight(walker.pos.x, walker.pos.z, prevY);
  if (ground.y - prevY > 0.65) {
    walker.pos.x = prevX;
    walker.pos.z = prevZ;
  } else {
    const onGround = walker.pos.y <= ground.y + 0.08 && walker.velY <= 0.1;
    if (onGround && input.jump) {
      walker.velY = 5.6;
      walker.pos.y = ground.y + 0.06;
    } else if (walker.pos.y > ground.y + 0.05 || walker.velY > 0) {
      walker.velY -= GRAVITY * safeDt;
      walker.pos.y += walker.velY * safeDt;
      if (walker.pos.y <= ground.y) {
        walker.pos.y = ground.y;
        walker.velY = 0;
      }
    } else {
      walker.pos.y = ground.y;
      walker.velY = 0;
    }
  }
}
