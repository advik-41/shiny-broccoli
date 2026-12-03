import * as THREE from 'three';
import { ProceduralPBR } from './pbrTextures';
import { DetachedDebrisEvent, DetachPartKey, WheelCornerKey } from './softBody';
import { WorldElevation } from './worldElevation';

export interface DebrisSpawnRequest {
  kind: 'wheel' | 'part';
  key: WheelCornerKey | DetachPartKey;
  worldPos: { x: number; y: number; z: number };
  worldVel: { x: number; y: number; z: number };
  angVel: { x: number; y: number; z: number };
  halfW: number;
  halfL: number;
  wheelR: number;
  paintColor: string;
  rimColor: string;
}

interface ActiveDebris {
  mesh: THREE.Object3D;
  vx: number;
  vy: number;
  vz: number;
  ax: number;
  ay: number;
  az: number;
  groundOffset: number;
  age: number;
  maxAge: number;
}

const MAX_DEBRIS = 28;
const DEBRIS_GRAVITY = 9.81;

export class DebrisSystem {
  private scene: THREE.Scene;
  private pbr: ProceduralPBR;
  private items: ActiveDebris[] = [];
  private tireMat: THREE.MeshStandardMaterial;
  private carbonMat: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene, pbr: ProceduralPBR) {
    this.scene = scene;
    this.pbr = pbr;
    this.tireMat = new THREE.MeshStandardMaterial({
      color: '#18181b',
      map: this.pbr.getTireTread(),
      roughness: 0.85,
    });
    this.carbonMat = new THREE.MeshStandardMaterial({
      color: '#111827',
      map: this.pbr.getCarbonWeave(),
      roughness: 0.48,
      metalness: 0.28,
    });
  }

  spawnFromLocal(
    carPos: { x: number; y: number; z: number },
    carYaw: number,
    carVel: { x: number; z: number },
    evt: DetachedDebrisEvent,
    halfW: number,
    halfL: number,
    wheelR: number,
    paintColor: string,
    rimColor: string
  ): void {
    const sinY = Math.sin(carYaw);
    const cosY = Math.cos(carYaw);
    const lx = evt.localPos.x;
    const ly = evt.localPos.y;
    const lz = evt.localPos.z;

    const wx = carPos.x + lx * cosY + lz * sinY;
    const wz = carPos.z - lx * sinY + lz * cosY;
    const wy = carPos.y + Math.max(0.25, ly);

    const ivx = evt.localImpulse.x * cosY + evt.localImpulse.z * sinY;
    const ivz = -evt.localImpulse.x * sinY + evt.localImpulse.z * cosY;

    this.spawn({
      kind: evt.kind,
      key: evt.key,
      worldPos: { x: wx, y: wy, z: wz },
      worldVel: {
        x: carVel.x * 0.72 + ivx,
        y: Math.max(2.6, evt.localImpulse.y),
        z: carVel.z * 0.72 + ivz,
      },
      angVel: {
        x: (Math.random() - 0.5) * 11,
        y: (Math.random() - 0.5) * 9,
        z: (Math.random() - 0.5) * 11,
      },
      halfW,
      halfL,
      wheelR,
      paintColor,
      rimColor,
    });
  }

  spawn(req: DebrisSpawnRequest): void {
    while (this.items.length >= MAX_DEBRIS) {
      const oldest = this.items.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
      }
    }

    let obj: THREE.Object3D;
    let groundOffset = 0.14;

    if (req.kind === 'wheel') {
      const r = Math.max(0.28, req.wheelR);
      const w = 0.25;
      const grp = new THREE.Group();
      const tireGeo = new THREE.CylinderGeometry(r, r, w, 16);
      tireGeo.rotateZ(Math.PI / 2);
      const tire = new THREE.Mesh(tireGeo, this.tireMat);

      const rimMat = new THREE.MeshStandardMaterial({
        color: req.rimColor || '#94a3b8',
        metalness: 0.78,
        roughness: 0.26,
      });
      const rimGeo = new THREE.CylinderGeometry(r * 0.66, r * 0.66, w * 0.92, 14);
      rimGeo.rotateZ(Math.PI / 2);
      const rim = new THREE.Mesh(rimGeo, rimMat);

      grp.add(tire, rim);
      obj = grp;
      groundOffset = r * 0.65;
    } else if (req.key === 'bumperF' || req.key === 'bumperR') {
      const paintMat = new THREE.MeshPhysicalMaterial({
        color: req.paintColor || '#64748b',
        metalness: 0.35,
        roughness: 0.3,
        clearcoat: 0.55,
      });
      const geo = new THREE.BoxGeometry(req.halfW * 1.82, 0.28, 0.34);
      obj = new THREE.Mesh(geo, paintMat);
      groundOffset = 0.14;
    } else if (req.key === 'hood') {
      const paintMat = new THREE.MeshPhysicalMaterial({
        color: req.paintColor || '#64748b',
        metalness: 0.35,
        roughness: 0.3,
        clearcoat: 0.55,
      });
      const geo = new THREE.BoxGeometry(req.halfW * 1.62, 0.075, Math.max(0.85, req.halfL * 0.54));
      obj = new THREE.Mesh(geo, paintMat);
      groundOffset = 0.08;
    } else if (
      req.key === 'fenderFL' ||
      req.key === 'fenderFR' ||
      req.key === 'fenderRL' ||
      req.key === 'fenderRR'
    ) {
      const paintMat = new THREE.MeshPhysicalMaterial({
        color: req.paintColor || '#64748b',
        metalness: 0.35,
        roughness: 0.3,
        clearcoat: 0.55,
      });
      const grp = new THREE.Group();
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.34, Math.max(0.68, req.wheelR * 2.15)),
        paintMat
      );
      const archTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.17, 0.08, Math.max(0.58, req.wheelR * 1.95)),
        this.carbonMat
      );
      archTrim.position.y = -0.14;
      grp.add(panel, archTrim);
      obj = grp;
      groundOffset = 0.14;
    } else if (req.key === 'mirrorL' || req.key === 'mirrorR') {
      const paintMat = new THREE.MeshPhysicalMaterial({
        color: req.paintColor || '#64748b',
        metalness: 0.35,
        roughness: 0.3,
        clearcoat: 0.55,
      });
      const grp = new THREE.Group();
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.06), this.carbonMat);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.11), paintMat);
      cap.position.set(0.06, 0.02, 0);
      grp.add(stalk, cap);
      obj = grp;
      groundOffset = 0.06;
    } else if (req.key === 'headlightL' || req.key === 'headlightR') {
      const lensMat = new THREE.MeshPhysicalMaterial({
        color: '#e0f2fe',
        emissive: '#bae6fd',
        emissiveIntensity: 0.35,
        roughness: 0.12,
        metalness: 0.1,
        transparent: true,
        opacity: 0.85,
      });
      const grp = new THREE.Group();
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.14), this.carbonMat);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.09, 0.06), lensMat);
      lens.position.z = 0.06;
      grp.add(housing, lens);
      obj = grp;
      groundOffset = 0.07;
    } else if (req.key === 'taillightL' || req.key === 'taillightR') {
      const redMat = new THREE.MeshPhysicalMaterial({
        color: '#b91c1c',
        emissive: '#dc2626',
        emissiveIntensity: 0.4,
        roughness: 0.18,
      });
      const grp = new THREE.Group();
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.11), this.carbonMat);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.08, 0.06), redMat);
      bar.position.z = -0.04;
      grp.add(housing, bar);
      obj = grp;
      groundOffset = 0.06;
    } else if (req.key === 'windshield' || req.key === 'rearGlass') {
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: '#7dd3fc',
        roughness: 0.08,
        metalness: 0.15,
        transparent: true,
        opacity: 0.56,
        clearcoat: 1.0,
      });
      const grp = new THREE.Group();
      const paneLen = req.key === 'windshield' ? Math.max(0.75, req.halfL * 0.38) : Math.max(0.62, req.halfL * 0.32);
      const pane = new THREE.Mesh(
        new THREE.BoxGeometry(req.halfW * 1.48, 0.025, paneLen),
        glassMat
      );
      const frit = new THREE.Mesh(
        new THREE.BoxGeometry(req.halfW * 1.52, 0.02, 0.07),
        this.carbonMat
      );
      frit.position.z = paneLen * 0.45;
      grp.add(pane, frit);
      obj = grp;
      groundOffset = 0.05;
    } else {
      // Spoiler / aero element
      const geo = new THREE.BoxGeometry(req.halfW * 1.72, 0.06, 0.26);
      obj = new THREE.Mesh(geo, this.carbonMat);
      groundOffset = 0.08;
    }

    obj.position.set(req.worldPos.x, req.worldPos.y, req.worldPos.z);
    obj.rotation.set(Math.random() * 0.5, Math.random() * Math.PI, Math.random() * 0.5);
    this.scene.add(obj);

    this.items.push({
      mesh: obj,
      vx: req.worldVel.x,
      vy: req.worldVel.y,
      vz: req.worldVel.z,
      ax: req.angVel.x,
      ay: req.angVel.y,
      az: req.angVel.z,
      groundOffset,
      age: 0,
      maxAge: 9.5,
    });
  }

  update(dt: number): void {
    const safeDt = Math.min(0.05, dt);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.age += safeDt;
      if (item.age >= item.maxAge) {
        this.scene.remove(item.mesh);
        this.items.splice(i, 1);
        continue;
      }

      item.vy -= DEBRIS_GRAVITY * safeDt;
      item.mesh.position.x += item.vx * safeDt;
      item.mesh.position.y += item.vy * safeDt;
      item.mesh.position.z += item.vz * safeDt;

      item.mesh.rotation.x += item.ax * safeDt;
      item.mesh.rotation.y += item.ay * safeDt;
      item.mesh.rotation.z += item.az * safeDt;

      const gY = WorldElevation.getGroundHeight(
        item.mesh.position.x,
        item.mesh.position.z,
        item.mesh.position.y + 0.35
      ).y;
      const floorY = gY + item.groundOffset;
      if (item.mesh.position.y <= floorY) {
        item.mesh.position.y = floorY;
        if (item.vy < -1.2) {
          item.vy = -item.vy * 0.42;
        } else {
          item.vy = 0;
        }
        item.vx *= Math.max(0, 1 - safeDt * 2.8);
        item.vz *= Math.max(0, 1 - safeDt * 2.8);
        item.ax *= Math.max(0, 1 - safeDt * 3.4);
        item.ay *= Math.max(0, 1 - safeDt * 3.4);
        item.az *= Math.max(0, 1 - safeDt * 3.4);
      }

      const remaining = item.maxAge - item.age;
      if (remaining < 1.2) {
        item.mesh.scale.setScalar(Math.max(0.05, remaining / 1.2));
      }
    }
  }

  clear(): void {
    for (let i = 0; i < this.items.length; i++) {
      this.scene.remove(this.items[i].mesh);
    }
    this.items.length = 0;
  }
}
