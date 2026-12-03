import * as THREE from 'three';
import { WorldCollider, WorldElevation } from './worldElevation';

export type ProjectileOwner = 'player_tank' | 'enemy_tank' | 'police' | 'guard' | 'patrol';

export interface CombatTargetBox {
  id: number;
  kind: 'player' | 'traffic' | 'parked' | 'police' | 'emergency' | 'patrol' | 'guard' | 'officer';
  x: number;
  y: number;
  z: number;
  yaw: number;
  halfW: number;
  halfL: number;
  height: number;
}

export interface AimSpreadParams {
  originX: number;
  originY: number;
  originZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  shooterSpeed: number;
  targetVx: number;
  targetVz: number;
  targetHalfW: number;
  targetHalfL: number;
  recoilBloom: number;
  baseSpreadRad?: number;
  rng?: () => number;
}

export function computeRealisticAimSpread(params: AimSpreadParams): {
  dx: number;
  dy: number;
  dz: number;
  spreadRad: number;
} {
  const rx = params.targetX - params.originX;
  const ry = params.targetY - params.originY;
  const rz = params.targetZ - params.originZ;
  const dist = Math.hypot(rx, ry, rz) || 1;
  const ux = rx / dist;
  const uy = ry / dist;
  const uz = rz / dist;

  const flatDist = Math.hypot(rx, rz) || 1;
  const fx = rx / flatDist;
  const fz = rz / flatDist;
  // Closing/receding speed along sightline vs lateral crossing speed
  const closingSpeed = Math.abs(params.targetVx * fx + params.targetVz * fz);
  const lateralSpeed = Math.abs(params.targetVx * -fz + params.targetVz * fx);

  const baseRad = params.baseSpreadRad ?? 0.022;
  const distTerm = Math.min(0.11, dist * 0.00145);
  const shooterTerm = Math.min(0.085, Math.max(0, params.shooterSpeed) * 0.0045);
  const targetVelTerm = Math.min(0.12, Math.hypot(lateralSpeed, closingSpeed * 0.55) * 0.0034);
  const footprint = Math.max(0.7, params.targetHalfW + params.targetHalfL);
  const sizeMult = Math.max(0.72, Math.min(1.42, 2.15 / footprint));
  const recoilTerm = Math.min(0.095, Math.max(0, params.recoilBloom) * 0.032);

  const spreadRad = Math.min(
    0.28,
    Math.max(0.012, (baseRad + distTerm + shooterTerm + targetVelTerm) * sizeMult + recoilTerm)
  );

  const rand = params.rng ?? Math.random;
  // Triangular centered error + slight stochastic jitter
  const yawErr = (rand() - 0.5 + (rand() - 0.5)) * spreadRad;
  const pitchErr = (rand() - 0.5 + (rand() - 0.5)) * spreadRad * 0.48;

  // Perturb direction orthogonally in horizontal (right) and vertical (up) axes
  const hLen = Math.hypot(ux, uz) || 1;
  const rgtX = -uz / hLen;
  const rgtZ = ux / hLen;

  const dxRaw = ux + rgtX * yawErr;
  const dyRaw = uy + pitchErr;
  const dzRaw = uz + rgtZ * yawErr;
  const norm = Math.hypot(dxRaw, dyRaw, dzRaw) || 1;

  return {
    dx: dxRaw / norm,
    dy: dyRaw / norm,
    dz: dzRaw / norm,
    spreadRad,
  };
}

function segmentIntersectsBox(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cz: number,
  rotY: number,
  halfW: number,
  halfD: number,
  minY: number,
  maxY: number
): boolean {
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const rel0x = ox - cx;
  const rel0z = oz - cz;
  const lx0 = rel0x * cosR - rel0z * sinR;
  const lz0 = rel0x * sinR + rel0z * cosR;
  const dlx = dx * cosR - dz * sinR;
  const dlz = dx * sinR + dz * cosR;

  let tMin = 0.015;
  let tMax = 0.985;

  // X slab
  if (Math.abs(dlx) < 1e-6) {
    if (lx0 < -halfW || lx0 > halfW) return false;
  } else {
    const inv = 1 / dlx;
    let a = (-halfW - lx0) * inv;
    let b = (halfW - lx0) * inv;
    if (a > b) {
      const tmp = a;
      a = b;
      b = tmp;
    }
    tMin = Math.max(tMin, a);
    tMax = Math.min(tMax, b);
    if (tMin > tMax) return false;
  }

  // Z slab
  if (Math.abs(dlz) < 1e-6) {
    if (lz0 < -halfD || lz0 > halfD) return false;
  } else {
    const inv = 1 / dlz;
    let a = (-halfD - lz0) * inv;
    let b = (halfD - lz0) * inv;
    if (a > b) {
      const tmp = a;
      a = b;
      b = tmp;
    }
    tMin = Math.max(tMin, a);
    tMax = Math.min(tMax, b);
    if (tMin > tMax) return false;
  }

  // Y slab
  if (Math.abs(dy) < 1e-6) {
    if (oy < minY || oy > maxY) return false;
  } else {
    const inv = 1 / dy;
    let a = (minY - oy) * inv;
    let b = (maxY - oy) * inv;
    if (a > b) {
      const tmp = a;
      a = b;
      b = tmp;
    }
    tMin = Math.max(tMin, a);
    tMax = Math.min(tMax, b);
    if (tMin > tMax) return false;
  }

  return tMin <= tMax;
}

export function hasLineOfSightOcclusion(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  colliders: ReadonlyArray<WorldCollider>,
  targets: ReadonlyArray<CombatTargetBox> = [],
  ignoreShooterKey?: string,
  ignoreTargetKey?: string
): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1.2) return false;

  const minSegX = Math.min(x0, x1);
  const maxSegX = Math.max(x0, x1);
  const minSegY = Math.min(y0, y1);
  const maxSegY = Math.max(y0, y1);
  const minSegZ = Math.min(z0, z1);
  const maxSegZ = Math.max(z0, z1);

  for (let i = 0; i < colliders.length; i++) {
    const col = colliders[i];
    if (col.disabled) continue;
    if (maxSegY < col.minY || minSegY > col.maxY) continue;
    const bound = col.halfW + col.halfD + 0.15;
    if (maxSegX < col.x - bound || minSegX > col.x + bound) continue;
    if (maxSegZ < col.z - bound || minSegZ > col.z + bound) continue;
    if (
      segmentIntersectsBox(
        x0,
        y0,
        z0,
        dx,
        dy,
        dz,
        col.x,
        col.z,
        col.rotY,
        col.halfW,
        col.halfD,
        col.minY,
        col.maxY
      )
    ) {
      return true;
    }
  }

  for (let i = 0; i < targets.length; i++) {
    const tg = targets[i];
    const key = `${tg.kind}:${tg.id}`;
    if (key === ignoreShooterKey || key === ignoreTargetKey) continue;
    if (tg.kind === 'guard' || tg.kind === 'officer') continue;
    if (maxSegY < tg.y || minSegY > tg.y + tg.height) continue;
    const bound = tg.halfW + tg.halfL + 0.15;
    if (maxSegX < tg.x - bound || minSegX > tg.x + bound) continue;
    if (maxSegZ < tg.z - bound || minSegZ > tg.z + bound) continue;
    if (
      segmentIntersectsBox(
        x0,
        y0,
        z0,
        dx,
        dy,
        dz,
        tg.x,
        tg.z,
        tg.yaw,
        tg.halfW,
        tg.halfL,
        tg.y,
        tg.y + tg.height
      )
    ) {
      return true;
    }
  }

  return false;
}

export interface BulletHitEvent {
  owner: ProjectileOwner;
  shooterKey?: string;
  targetKind: CombatTargetBox['kind'];
  targetId: number;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  damage: number;
}

export interface TankExplosionEvent {
  x: number;
  y: number;
  z: number;
  radius: number;
}

interface BulletSlot {
  active: boolean;
  owner: ProjectileOwner;
  shooterKey?: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  damage: number;
  mesh: THREE.Mesh;
}

interface ShellSlot {
  active: boolean;
  owner: ProjectileOwner;
  shooterKey?: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  mesh: THREE.Mesh;
}

interface ShockwaveSlot {
  active: boolean;
  age: number;
  maxAge: number;
  maxRadius: number;
  mesh: THREE.Mesh;
}

export interface CombatStepOutput {
  bulletHits: BulletHitEvent[];
  worldImpactPoints: Array<{ x: number; y: number; z: number }>;
  explosions: TankExplosionEvent[];
}

export class CombatSystem {
  private group = new THREE.Group();
  private bullets: BulletSlot[] = [];
  private shells: ShellSlot[] = [];
  private shockwaves: ShockwaveSlot[] = [];

  private outHits: BulletHitEvent[] = [];
  private outWorldImpacts: Array<{ x: number; y: number; z: number }> = [];
  private outExplosions: TankExplosionEvent[] = [];
  private stepOutput: CombatStepOutput = {
    bulletHits: this.outHits,
    worldImpactPoints: this.outWorldImpacts,
    explosions: this.outExplosions,
  };

  constructor(scene: THREE.Scene) {
    this.group.name = 'CombatProjectiles';

    const bulletGeo = new THREE.BoxGeometry(0.09, 0.09, 1.35);
    const bulletPlayerMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    const bulletEnemyMat = new THREE.MeshBasicMaterial({ color: '#fb923c' });

    for (let i = 0; i < 48; i++) {
      const mat = i < 12 ? bulletPlayerMat : bulletEnemyMat;
      const mesh = new THREE.Mesh(bulletGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.bullets.push({
        active: false,
        owner: 'police',
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 1.1,
        damage: 4,
        mesh,
      });
    }

    const shellGeo = new THREE.SphereGeometry(0.24, 10, 8);
    const shellMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(shellGeo, shellMat);
      mesh.scale.set(0.85, 0.85, 2.6);
      mesh.visible = false;
      this.group.add(mesh);
      this.shells.push({
        active: false,
        owner: 'player_tank',
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 3.5,
        mesh,
      });
    }

    const shockGeo = new THREE.SphereGeometry(1.0, 18, 14);
    for (let i = 0; i < 6; i++) {
      const shockMat = new THREE.MeshBasicMaterial({
        color: '#f97316',
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(shockGeo, shockMat);
      mesh.visible = false;
      this.group.add(mesh);
      this.shockwaves.push({
        active: false,
        age: 0,
        maxAge: 0.45,
        maxRadius: 11.5,
        mesh,
      });
    }

    scene.add(this.group);
  }

  fireBullet(
    owner: ProjectileOwner,
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    speed = 148,
    damage = 4.5,
    shooterKey?: string
  ): void {
    let slot: BulletSlot | null = null;
    for (let i = 0; i < this.bullets.length; i++) {
      if (!this.bullets[i].active) {
        slot = this.bullets[i];
        break;
      }
    }
    if (!slot) slot = this.bullets[0];

    const len = Math.hypot(dx, dy, dz) || 1;
    const nx = dx / len;
    const ny = dy / len;
    const nz = dz / len;

    slot.active = true;
    slot.owner = owner;
    slot.shooterKey = shooterKey;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = nx * speed;
    slot.vy = ny * speed;
    slot.vz = nz * speed;
    slot.age = 0;
    slot.maxAge = 1.05;
    slot.damage = damage;
    slot.mesh.position.set(x, y, z);
    slot.mesh.rotation.order = 'YXZ';
    slot.mesh.rotation.y = Math.atan2(nx, nz);
    slot.mesh.rotation.x = -Math.asin(Math.max(-0.98, Math.min(0.98, ny)));
    slot.mesh.visible = true;
  }

  fireTankShell(
    owner: ProjectileOwner,
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    speed = 118,
    shooterKey?: string
  ): void {
    let slot: ShellSlot | null = null;
    for (let i = 0; i < this.shells.length; i++) {
      if (!this.shells[i].active) {
        slot = this.shells[i];
        break;
      }
    }
    if (!slot) slot = this.shells[0];

    const len = Math.hypot(dx, dy, dz) || 1;
    const nx = dx / len;
    const ny = dy / len;
    const nz = dz / len;

    slot.active = true;
    slot.owner = owner;
    slot.shooterKey = shooterKey;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = nx * speed;
    slot.vy = ny * speed;
    slot.vz = nz * speed;
    slot.age = 0;
    slot.maxAge = 3.2;
    slot.mesh.position.set(x, y, z);
    slot.mesh.rotation.order = 'YXZ';
    slot.mesh.rotation.y = Math.atan2(nx, nz);
    slot.mesh.rotation.x = -Math.asin(Math.max(-0.98, Math.min(0.98, ny)));
    slot.mesh.visible = true;
  }

  spawnShockwave(x: number, y: number, z: number, maxRadius = 11.5): void {
    let slot: ShockwaveSlot | null = null;
    for (let i = 0; i < this.shockwaves.length; i++) {
      if (!this.shockwaves[i].active) {
        slot = this.shockwaves[i];
        break;
      }
    }
    if (!slot) slot = this.shockwaves[0];

    slot.active = true;
    slot.age = 0;
    slot.maxAge = 0.45;
    slot.maxRadius = maxRadius;
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.setScalar(0.8);
    (slot.mesh.material as THREE.MeshBasicMaterial).opacity = 0.78;
    slot.mesh.visible = true;
  }

  private hitTestTargets(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    owner: ProjectileOwner,
    targets: CombatTargetBox[],
    shooterKey?: string
  ): CombatTargetBox | null {
    const mx = (x0 + x1) * 0.5;
    const my = (y0 + y1) * 0.5;
    const mz = (z0 + z1) * 0.5;

    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (shooterKey && `${t.kind}:${t.id}` === shooterKey) continue;
      if (owner === 'player_tank' && t.kind === 'player') continue;

      const checks = 2;
      for (let c = 0; c <= checks; c++) {
        const alpha = c / checks;
        const px = c === 1 ? mx : x0 + (x1 - x0) * alpha;
        const py = c === 1 ? my : y0 + (y1 - y0) * alpha;
        const pz = c === 1 ? mz : z0 + (z1 - z0) * alpha;

        if (py < t.y - 0.15 || py > t.y + t.height + 0.25) continue;
        const dx = px - t.x;
        const dz = pz - t.z;
        const maxR = t.halfW + t.halfL + 0.5;
        if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) continue;

        const cosY = Math.cos(t.yaw);
        const sinY = Math.sin(t.yaw);
        const lx = dx * cosY - dz * sinY;
        const lz = dx * sinY + dz * cosY;
        if (Math.abs(lx) <= t.halfW + 0.2 && Math.abs(lz) <= t.halfL + 0.2) {
          return t;
        }
      }
    }
    return null;
  }

  private hitsWorldCollider(
    x: number,
    y: number,
    z: number,
    colliders: ReadonlyArray<WorldCollider>
  ): boolean {
    for (let i = 0; i < colliders.length; i++) {
      const col = colliders[i];
      if (col.disabled) continue;
      if (y < col.minY || y > col.maxY) continue;
      const dx = x - col.x;
      const dz = z - col.z;
      const bound = col.halfW + col.halfD + 0.2;
      if (Math.abs(dx) > bound || Math.abs(dz) > bound) continue;
      const cosR = Math.cos(col.rotY);
      const sinR = Math.sin(col.rotY);
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      if (Math.abs(lx) <= col.halfW + 0.15 && Math.abs(lz) <= col.halfD + 0.15) {
        return true;
      }
    }
    return false;
  }

  step(
    dt: number,
    targets: CombatTargetBox[],
    colliders: ReadonlyArray<WorldCollider> = []
  ): CombatStepOutput {
    this.outHits.length = 0;
    this.outWorldImpacts.length = 0;
    this.outExplosions.length = 0;

    for (let i = 0; i < this.bullets.length; i++) {
      const b = this.bullets[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.maxAge) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }

      const x0 = b.x;
      const y0 = b.y;
      const z0 = b.z;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.mesh.position.set(b.x, b.y, b.z);

      const hitTarget = this.hitTestTargets(x0, y0, z0, b.x, b.y, b.z, b.owner, targets, b.shooterKey);
      if (hitTarget) {
        const sp = Math.hypot(b.vx, b.vy, b.vz) || 1;
        this.outHits.push({
          owner: b.owner,
          shooterKey: b.shooterKey,
          targetKind: hitTarget.kind,
          targetId: hitTarget.id,
          x: b.x,
          y: b.y,
          z: b.z,
          dx: b.vx / sp,
          dy: b.vy / sp,
          dz: b.vz / sp,
          damage: b.damage,
        });
        b.active = false;
        b.mesh.visible = false;
        continue;
      }

      const g = WorldElevation.getGroundHeight(b.x, b.z, b.y);
      if (b.y <= g.y || this.hitsWorldCollider(b.x, b.y, b.z, colliders)) {
        this.outWorldImpacts.push({ x: b.x, y: Math.max(g.y + 0.08, b.y), z: b.z });
        b.active = false;
        b.mesh.visible = false;
      }
    }

    for (let i = 0; i < this.shells.length; i++) {
      const s = this.shells[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }

      const x0 = s.x;
      const y0 = s.y;
      const z0 = s.z;
      s.vy -= 9.2 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.mesh.position.set(s.x, s.y, s.z);

      const sp = Math.hypot(s.vx, s.vy, s.vz) || 1;
      s.mesh.rotation.y = Math.atan2(s.vx / sp, s.vz / sp);
      s.mesh.rotation.x = -Math.asin(Math.max(-0.98, Math.min(0.98, s.vy / sp)));

      const hitTarget = this.hitTestTargets(x0, y0, z0, s.x, s.y, s.z, s.owner, targets, s.shooterKey);
      const g = WorldElevation.getGroundHeight(s.x, s.z, s.y);
      if (hitTarget || s.y <= g.y + 0.1 || this.hitsWorldCollider(s.x, s.y, s.z, colliders)) {
        const ey = Math.max(g.y + 0.25, s.y);
        this.outExplosions.push({ x: s.x, y: ey, z: s.z, radius: 11.5 });
        this.spawnShockwave(s.x, ey, s.z, 11.5);
        s.active = false;
        s.mesh.visible = false;
      }
    }

    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) continue;
      sw.age += dt;
      if (sw.age >= sw.maxAge) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const p = sw.age / sw.maxAge;
      sw.mesh.scale.setScalar(0.8 + p * sw.maxRadius);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.78 * (1 - p));
    }

    return this.stepOutput;
  }

  clear(): void {
    for (let i = 0; i < this.bullets.length; i++) {
      this.bullets[i].active = false;
      this.bullets[i].mesh.visible = false;
    }
    for (let i = 0; i < this.shells.length; i++) {
      this.shells[i].active = false;
      this.shells[i].mesh.visible = false;
    }
    for (let i = 0; i < this.shockwaves.length; i++) {
      this.shockwaves[i].active = false;
      this.shockwaves[i].mesh.visible = false;
    }
  }
}
