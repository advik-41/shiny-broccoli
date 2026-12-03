import * as THREE from 'three';
import {
  AIRPORT_ZONE,
  CITY2_AIRPORT_ZONE,
  CITY2_GATEWAY_Z,
  CITY2_ROAD_X,
  CITY2_ROAD_Z,
  COUNTRYSIDE_INTERCHANGE_Z,
  CURVED_ROAD_SPECS,
  DRAG_STRIP_ZONE,
  FARM_ZONES,
  HIGHWAY_COORD,
  HouseProperty,
  MILITARY_BASE,
  NORTH_HWY_Z_END,
  NORTH_HWY_Z_START,
  OUTER_EAST_AVENUE_X,
  OUTER_NORTH_AVENUE_Z,
  RACETRACK_ZONE,
  ROAD_COORDS,
  ROAD_WIDTH,
  SUBURB_HOUSE_BLUEPRINTS,
  WORLD_BOUNDS,
} from './catalog';
import { ProceduralPBR } from './pbrTextures';
import {
  BELTWAY_DECK_HEIGHT,
  GarageSpec,
  HIGHWAY_SLIP_RAMPS,
  UNDER_HW_ROUNDABOUTS,
  WorldCollider,
  WorldElevation,
  computeSuburbHouses,
  evalBeltwayElevation,
  evalNorthHighwayElevation,
} from './worldElevation';

export interface TrafficLightNode {
  x: number;
  z: number;
  axis: 'NS' | 'EW';
  redLamp: THREE.Mesh;
  yelLamp: THREE.Mesh;
  grnLamp: THREE.Mesh;
  state: 'GREEN' | 'YELLOW' | 'RED';
}

export interface ParkingSlotMeta {
  x: number;
  y: number;
  z: number;
  yaw: number;
  zone: string;
}

export interface CurvedRoadPolyline {
  points: Array<{ x: number; z: number }>;
  width: number;
}

export interface RoadworkZoneMeta {
  name: string;
  x: number;
  z: number;
  radius: number;
  axis: 'NS' | 'EW';
  roadCoord: number;
  closedLaneDir: 1 | -1;
  minU: number;
  maxU: number;
}

export interface StreetLampCoord {
  x: number;
  y: number;
  z: number;
  groundY: number;
}

export interface BuiltWorldData {
  colliders: WorldCollider[];
  trafficLights: TrafficLightNode[];
  streetLampLights: THREE.Mesh[];
  streetLampCoords: StreetLampCoord[];
  streetLampPoolMat: THREE.MeshBasicMaterial;
  roadworkBeacons: THREE.Mesh[];
  roadworkZones: RoadworkZoneMeta[];
  curvedRoadPolylines: CurvedRoadPolyline[];
  parkingSlots: ParkingSlotMeta[];
  skyscrapers: THREE.MeshStandardMaterial[];
  wetSurfaceMaterials: THREE.MeshStandardMaterial[];
  houses: HouseProperty[];
  houseBeacons: Map<string, THREE.MeshBasicMaterial>;
  militaryGate?: {
    collider: WorldCollider;
    leftPivot: THREE.Group;
    rightPivot: THREE.Group;
    center: { x: number; z: number };
  };
}

function createHeadlessFlatTexture(r: number, g: number, b: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSignTexture(
  kind: 'speed45' | 'speed70' | 'stop' | 'curve' | 'flyover' | 'roadworks'
): THREE.Texture {
  if (typeof document === 'undefined') {
    return createHeadlessFlatTexture(200, 200, 200);
  }
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  if (kind === 'stop') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    const r = 56;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const x = 64 + Math.cos(a) * r;
      const y = 64 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('STOP', 64, 66);
  } else if (kind === 'speed45' || kind === 'speed70') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 7;
    ctx.strokeRect(6, 6, 116, 116);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SPEED', 64, 28);
    ctx.fillText('LIMIT', 64, 48);
    ctx.font = '900 48px sans-serif';
    ctx.fillText(kind === 'speed70' ? '70' : '45', 64, 96);
  } else if (kind === 'roadworks') {
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 112, 112);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ROAD', 64, 48);
    ctx.fillText('WORK', 64, 74);
    ctx.fillText('AHEAD', 64, 98);
  } else if (kind === 'flyover') {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 112, 112);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BRIDGE', 64, 52);
    ctx.fillText('RAMP', 64, 82);
  } else {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 112, 112);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(46, 26);
    ctx.lineTo(86, 64);
    ctx.lineTo(46, 102);
    ctx.lineTo(30, 102);
    ctx.lineTo(70, 64);
    ctx.lineTo(30, 26);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGarageBadgeTexture(): THREE.Texture {
  if (typeof document === 'undefined') {
    return createHeadlessFlatTexture(3, 105, 161);
  }
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0369a1';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 112, 112);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 72px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('P', 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildOpenWorld(
  scene: THREE.Scene,
  pbr: ProceduralPBR,
  isSoftwareGl: boolean
): BuiltWorldData {
  const colliders: WorldCollider[] = [];
  const trafficLights: TrafficLightNode[] = [];
  const streetLampLights: THREE.Mesh[] = [];
  const streetLampCoords: StreetLampCoord[] = [];
  const roadworkBeacons: THREE.Mesh[] = [];
  const roadworkZones: RoadworkZoneMeta[] = [];
  const curvedRoadPolylines: CurvedRoadPolyline[] = [];
  const parkingSlots: ParkingSlotMeta[] = [];
  const wetSurfaceMaterials: THREE.MeshStandardMaterial[] = [];

  const addWorldCollider = (
    x: number,
    z: number,
    halfW: number,
    halfD: number,
    rotY = 0,
    label = 'Structure',
    minY = -2,
    maxY = 40,
    cylinderRadius?: number
  ) => {
    colliders.push({ x, z, halfW, halfD, rotY, label, minY, maxY, cylinderRadius });
  };

  const buildingMats: THREE.MeshStandardMaterial[] = [];
  const bColors = ['#1e293b', '#0f172a', '#334155', '#1e3a5f'];
  const litColors = ['#38bdf8', '#fde68a', '#bae6fd', '#e0f2fe'];
  for (let i = 0; i < bColors.length; i++) {
    const tex = pbr.getBuildingFacade(bColors[i], litColors[i], `facade_${i}`);
    buildingMats.push(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.34,
        metalness: 0.45,
        emissive: new THREE.Color('#0c192c'),
        emissiveIntensity: 0.35,
      })
    );
  }
  const getBuildingMaterial = (idx: number) => buildingMats[idx % buildingMats.length];

  const roadMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: pbr.getAsphalt(),
    roughness: 0.78,
    metalness: 0.08,
  });
  const plainRoadMat = new THREE.MeshStandardMaterial({
    color: '#242e3d',
    roughness: 0.80,
    metalness: 0.08,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: pbr.getConcrete(),
    roughness: 0.80,
  });
  wetSurfaceMaterials.push(roadMat, plainRoadMat, sidewalkMat);

  const lineMat = new THREE.MeshBasicMaterial({
    color: '#facc15',
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const whiteLineMat = new THREE.MeshBasicMaterial({
    color: '#e2e8f0',
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const crosswalkMat = new THREE.MeshBasicMaterial({
    color: '#f1f5f9',
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const curbMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.68 });
  const grassMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: pbr.getGrass(),
    roughness: 0.88,
  });
  const barrierMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.55, roughness: 0.42 });
  const roadSkirtMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.88 });
  const poleMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.7, roughness: 0.32 });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });

  const dirtRoadMat = new THREE.MeshStandardMaterial({
    color: '#7c5836',
    roughness: 0.94,
    metalness: 0.02,
  });
  const trackRoadMat = new THREE.MeshStandardMaterial({
    color: '#1e2530',
    roughness: 0.72,
    metalness: 0.08,
  });
  wetSurfaceMaterials.push(trackRoadMat);

  const buildCurvedRoadRibbon = (
    points: Array<{ x: number; z: number }>,
    width: number,
    mat: THREE.Material,
    centerLineMat: THREE.Material | null,
    shoulderLines = false,
    yTierOffset = 0.026,
    withApronSkirt = false,
    elevations?: number[]
  ) => {
    const halfW = width * 0.5;
    const pos: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const skirtPos: number[] = [];
    const skirtIdx: number[] = [];
    const soffitPos: number[] = [];
    const soffitIdx: number[] = [];
    const linePos: number[] = [];
    const lineIdx: number[] = [];
    const edgePosL: number[] = [];
    const edgePosR: number[] = [];
    const laneDivPosL: number[] = [];
    const laneDivPosR: number[] = [];
    const isMultiLane = width >= 26;
    let accumLen = 0;
    let maxElev = 0;
    if (elevations) {
      for (let k = 0; k < elevations.length; k++) {
        if (elevations[k] > maxElev) maxElev = elevations[k];
      }
    }
    const buildElevatedGirder = maxElev > 0.35;

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (i > 0) {
        accumLen += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
      }
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(points.length - 1, i + 1)];
      let tx = next.x - prev.x;
      let tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      const nx = -tz;
      const nz = tx;

      const lx = p.x + nx * halfW;
      const lz = p.z + nz * halfW;
      const rx = p.x - nx * halfW;
      const rz = p.z - nz * halfW;
      const elevVal = elevations && i < elevations.length ? elevations[i] : null;
      const centerT = elevVal !== null ? elevVal : WorldElevation.getTerrainHeight(p.x, p.z) + yTierOffset;
      const ly = centerT;
      const ry = centerT;
      const my = centerT;
      const cy = my + 0.016;

      pos.push(lx, ly, lz, p.x, my, p.z, rx, ry, rz);
      uvs.push(0, accumLen * 0.08, 0.5, accumLen * 0.08, 1, accumLen * 0.08);
      linePos.push(p.x + nx * 0.16, cy, p.z + nz * 0.16, p.x - nx * 0.16, cy, p.z - nz * 0.16);

      const minDistToPts = (qx: number, qz: number, pts: ReadonlyArray<{ x: number; z: number }>) => {
        let bestSq = Infinity;
        for (let k = 0; k < pts.length - 1; k++) {
          const ax = pts[k].x;
          const az = pts[k].z;
          const dx = pts[k + 1].x - ax;
          const dz = pts[k + 1].z - az;
          const lenSq = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((qx - ax) * dx + (qz - az) * dz) / lenSq));
          const cx = ax + dx * t;
          const cz = az + dz * t;
          const dSq = (qx - cx) * (qx - cx) + (qz - cz) * (qz - cz);
          if (dSq < bestSq) bestSq = dSq;
        }
        return Math.sqrt(bestSq);
      };
      const isPierBlocked = (qx: number, qz: number): boolean => {
        if (Math.hypot(qx, qz) < 30.5) return true;
        if (UNDER_HW_ROUNDABOUTS.some((rb) => Math.hypot(qx - rb.cx, qz - rb.cz) <= rb.outerR + 2.8)) return true;
        if (Math.abs(qz) <= 372 && ROAD_COORDS.some((rc) => Math.abs(qx - rc) < 10.8)) return true;
        if (Math.abs(qx) <= 372 && ROAD_COORDS.some((rc) => Math.abs(qz - rc) < 10.8)) return true;
        if ((Math.abs(qx) < 10.8 && Math.abs(qz) < HIGHWAY_COORD) || (Math.abs(qz) < 10.8 && Math.abs(qx) < HIGHWAY_COORD)) {
          return true;
        }
        // Keep Countryside Interchange & City 2 avenues clear of piers
        if (Math.abs(qz - COUNTRYSIDE_INTERCHANGE_Z) < 12.0 && Math.abs(qx) < 120) return true;
        if (qz <= -1660 && qz >= -2180 && (CITY2_ROAD_X.some((rx) => Math.abs(qx - rx) < 10.8) || CITY2_ROAD_Z.some((rz) => Math.abs(qz - rz) < 10.8))) {
          return true;
        }
        if (CURVED_ROAD_SPECS.some((spec) => minDistToPts(qx, qz, spec.points) < spec.width * 0.5 + 1.1)) return true;
        return false;
      };

      if (buildElevatedGirder) {
        const botY = Math.max(-0.08, my - 0.36);
        soffitPos.push(lx, my, lz, lx, botY, lz, rx, botY, rz, rx, my, rz);
        // Periodic support columns where elevated well above terrain
        if (my > 1.3 && i % 4 === 2) {
          const terrainY = WorldElevation.getTerrainHeight(p.x, p.z);
          const colH = my - 0.32 - terrainY;
          if (colH > 0.7) {
            const pierOff = width >= 24 ? halfW - 1.2 : 0;
            if (pierOff > 0) {
              [-pierOff, pierOff].forEach((po) => {
                const px = p.x + nx * po;
                const pz = p.z + nz * po;
                if (!isPierBlocked(px, pz)) {
                  const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, colH, 10), barrierMat);
                  pier.position.set(px, terrainY + colH * 0.5, pz);
                  scene.add(pier);
                  addWorldCollider(px, pz, 0.7, 0.7, 0, 'Bridge Support Pier', terrainY - 0.5, my - 0.4);
                }
              });
            } else {
              if (!isPierBlocked(p.x, p.z)) {
                const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.56, colH, 10), barrierMat);
                pier.position.set(p.x, terrainY + colH * 0.5, p.z);
                scene.add(pier);
              }
            }
          }
        }
      }

      if (withApronSkirt && !buildElevatedGirder) {
        const sLx = p.x + nx * (halfW + 0.55);
        const sLz = p.z + nz * (halfW + 0.55);
        const sRx = p.x - nx * (halfW + 0.55);
        const sRz = p.z - nz * (halfW + 0.55);
        skirtPos.push(
          lx, ly, lz,
          sLx, ly - 1.05, sLz,
          rx, ry, rz,
          sRx, ry - 1.05, sRz
        );
      }

      if (shoulderLines) {
        const edgeOff = halfW - 1.0;
        const eLx = p.x + nx * edgeOff;
        const eLz = p.z + nz * edgeOff;
        const eRx = p.x - nx * edgeOff;
        const eRz = p.z - nz * edgeOff;
        const eLy = ly + 0.016;
        const eRy = ry + 0.016;
        edgePosL.push(eLx + nx * 0.14, eLy, eLz + nz * 0.14, eLx - nx * 0.14, eLy, eLz - nz * 0.14);
        edgePosR.push(eRx + nx * 0.14, eRy, eRz + nz * 0.14, eRx - nx * 0.14, eRy, eRz - nz * 0.14);
      }

      if (isMultiLane) {
        const divOff = halfW * 0.5;
        const dLx = p.x + nx * divOff;
        const dLz = p.z + nz * divOff;
        const dRx = p.x - nx * divOff;
        const dRz = p.z - nz * divOff;
        const dLy = (ly + my) * 0.5 + 0.016;
        const dRy = (ry + my) * 0.5 + 0.016;
        laneDivPosL.push(dLx + nx * 0.14, dLy, dLz + nz * 0.14, dLx - nx * 0.14, dLy, dLz - nz * 0.14);
        laneDivPosR.push(dRx + nx * 0.14, dRy, dRz + nz * 0.14, dRx - nx * 0.14, dRy, dRz - nz * 0.14);
      }

      if (i < points.length - 1) {
        const rb = i * 3;
        const lb = i * 2;
        indices.push(rb, rb + 3, rb + 1, rb + 1, rb + 3, rb + 4);
        indices.push(rb + 1, rb + 4, rb + 2, rb + 2, rb + 4, rb + 5);
        if (isMultiLane || i % 2 === 0) lineIdx.push(lb, lb + 2, lb + 1, lb + 1, lb + 2, lb + 3);
        if (withApronSkirt) {
          const sb = i * 4;
          skirtIdx.push(sb, sb + 1, sb + 4, sb + 1, sb + 5, sb + 4);
          skirtIdx.push(sb + 2, sb + 6, sb + 3, sb + 3, sb + 6, sb + 7);
        }
        if (buildElevatedGirder) {
          const gb = i * 4;
          // Left side, bottom soffit, right side
          soffitIdx.push(gb, gb + 1, gb + 4, gb + 1, gb + 5, gb + 4);
          soffitIdx.push(gb + 1, gb + 2, gb + 5, gb + 2, gb + 6, gb + 5);
          soffitIdx.push(gb + 2, gb + 3, gb + 6, gb + 3, gb + 7, gb + 6);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const roadMesh = new THREE.Mesh(geo, mat);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    if (buildElevatedGirder && soffitPos.length > 0) {
      const gGeo = new THREE.BufferGeometry();
      gGeo.setAttribute('position', new THREE.Float32BufferAttribute(soffitPos, 3));
      gGeo.setIndex(soffitIdx);
      gGeo.computeVertexNormals();
      const gMesh = new THREE.Mesh(gGeo, barrierMat);
      gMesh.receiveShadow = true;
      scene.add(gMesh);
    }

    if (withApronSkirt && skirtPos.length > 0) {
      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
      sGeo.setIndex(skirtIdx);
      sGeo.computeVertexNormals();
      const sMesh = new THREE.Mesh(sGeo, roadSkirtMat);
      sMesh.receiveShadow = true;
      scene.add(sMesh);
    }

    if (centerLineMat) {
      const lGeo = new THREE.BufferGeometry();
      lGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
      lGeo.setIndex(lineIdx);
      lGeo.computeVertexNormals();
      scene.add(new THREE.Mesh(lGeo, centerLineMat));
    }

    const stripFullIdx: number[] = [];
    const dashIdx: number[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const lb = i * 2;
      stripFullIdx.push(lb, lb + 2, lb + 1, lb + 1, lb + 2, lb + 3);
      if (i % 2 === 0) {
        dashIdx.push(lb, lb + 2, lb + 1, lb + 1, lb + 2, lb + 3);
      }
    }

    if (shoulderLines) {
      [edgePosL, edgePosR].forEach((ep) => {
        const eGeo = new THREE.BufferGeometry();
        eGeo.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3));
        eGeo.setIndex(stripFullIdx);
        eGeo.computeVertexNormals();
        scene.add(new THREE.Mesh(eGeo, whiteLineMat));
      });
    }

    if (isMultiLane) {
      [laneDivPosL, laneDivPosR].forEach((dp) => {
        const dGeo = new THREE.BufferGeometry();
        dGeo.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3));
        dGeo.setIndex(dashIdx);
        dGeo.computeVertexNormals();
        scene.add(new THREE.Mesh(dGeo, whiteLineMat));
      });
    }

    curvedRoadPolylines.push({ points, width });
  };

  // High-resolution terrain mesh: smoothly feather-depress grass under grid, beltway, outer city, airport, base, slip-ramps & driveways
  const distToSeg2D = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => {
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
    return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
  };

  const terrainGeo = new THREE.PlaneGeometry(1480, 3560, 260, 620);
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(0, 0, -1020);
  const tPos = terrainGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i);
    const vz = tPos.getZ(i);
    const ty = WorldElevation.getTerrainHeight(vx, vz);

    let depress = 0;
    const absX = Math.abs(vx);
    const absZ = Math.abs(vz);
    if ((absX <= 240 || absZ <= 240) && absX <= 376 && absZ <= 376) {
      depress = 0.65;
    } else if (ROAD_COORDS.some((rc) => Math.abs(vx - rc) <= 16 || Math.abs(vz - rc) <= 16) && absX <= 376 && absZ <= 376) {
      depress = 0.65;
    } else if (vz > -635 && evalBeltwayElevation(vx, vz) !== null) {
      depress = 0.65;
    } else if (evalNorthHighwayElevation(vx, vz) !== null) {
      depress = 0.65;
    } else if ((absX <= 582 && absZ <= 14) || (absZ <= 582 && absX <= 14)) {
      depress = 0.65;
    } else if (UNDER_HW_ROUNDABOUTS.some((rb) => Math.hypot(vx - rb.cx, vz - rb.cz) <= rb.outerR + 4)) {
      depress = 0.65;
    } else if (
      (vx >= AIRPORT_ZONE.minX - 6 && vx <= AIRPORT_ZONE.maxX + 6 && vz >= AIRPORT_ZONE.minZ - 6 && vz <= AIRPORT_ZONE.maxZ + 6) ||
      (Math.abs(vx - AIRPORT_ZONE.accessRoadX) <= 14 && vz >= 358 && vz <= AIRPORT_ZONE.minZ + 6) ||
      (vx >= MILITARY_BASE.minX - 6 && vx <= MILITARY_BASE.maxX + 6 && vz >= MILITARY_BASE.minZ - 6 && vz <= MILITARY_BASE.maxZ + 6) ||
      (Math.abs(vz - MILITARY_BASE.gateZ) <= 12 && vx >= MILITARY_BASE.maxX - 4 && vx <= -356) ||
      (vz > -620 && Math.abs(vz - OUTER_NORTH_AVENUE_Z) <= 68 && absX <= 368 && vz < -358) ||
      (Math.abs(vx - OUTER_EAST_AVENUE_X) <= 68 && absZ <= 368 && vx > 358) ||
      // Countryside Fuel Station & City 2 Grid / Airport 2 / Drag Strip / Racetrack Access
      (Math.abs(vx + 72) <= 28 && Math.abs(vz + 1056) <= 24) ||
      (absX <= 254 && vz >= -2174 && vz <= -1666) ||
      (vx >= CITY2_AIRPORT_ZONE.minX - 6 && vx <= CITY2_AIRPORT_ZONE.maxX + 6 && vz >= CITY2_AIRPORT_ZONE.minZ - 6 && vz <= CITY2_AIRPORT_ZONE.maxZ + 6) ||
      (Math.abs(vx - CITY2_AIRPORT_ZONE.accessRoadX) <= 14 && vz <= -2150 && vz >= CITY2_AIRPORT_ZONE.maxZ - 6) ||
      (vx >= DRAG_STRIP_ZONE.minX - 6 && vx <= DRAG_STRIP_ZONE.maxX + 6 && vz >= DRAG_STRIP_ZONE.minZ - 6 && vz <= DRAG_STRIP_ZONE.maxZ + 6) ||
      (vx >= 236 && vx <= 326 && Math.abs(vz - RACETRACK_ZONE.accessZ) <= 14)
    ) {
      depress = 0.65;
    }

    if (depress < 0.85) {
      const roadRibbons = [...CURVED_ROAD_SPECS, ...HIGHWAY_SLIP_RAMPS];
      for (let s = 0; s < roadRibbons.length; s++) {
        const sp = roadRibbons[s];
        const innerR = sp.width * 0.5 + 2.2;
        const outerR = innerR + 8.5;
        for (let p = 0; p < sp.points.length - 1; p++) {
          const a = sp.points[p];
          const b = sp.points[p + 1];
          const d = distToSeg2D(vx, vz, a.x, a.z, b.x, b.z);
          if (d <= innerR) {
            depress = Math.max(depress, 0.85);
            break;
          } else if (d < outerR) {
            const blend = 0.5 * (1 + Math.cos(((d - innerR) / (outerR - innerR)) * Math.PI));
            depress = Math.max(depress, 0.85 * blend);
          }
        }
        if (depress >= 0.849) break;
      }
    }

    let finalY = ty - depress;
    let padBlend = 0;
    let padTargetY = finalY;
    for (let d = 0; d < WorldElevation.drivewayPads.length; d++) {
      const pad = WorldElevation.drivewayPads[d];
      const dx = vx - pad.x;
      const dz = vz - pad.z;
      const lx = dx * pad.cosR - dz * pad.sinR;
      const lz = dx * pad.sinR + dz * pad.cosR;
      const ox = Math.max(0, Math.abs(lx) - pad.halfW);
      const oz = Math.max(0, Math.abs(lz) - pad.halfL);
      const boxDist = Math.hypot(ox, oz);
      if (boxDist <= 2.0) {
        padBlend = 1;
        padTargetY = pad.y - 0.06;
        break;
      } else if (boxDist < 11.0) {
        const blend = 0.5 * (1 + Math.cos(((boxDist - 2.0) / 9.0) * Math.PI));
        if (blend > padBlend) {
          padBlend = blend;
          padTargetY = pad.y - 0.06;
        }
      }
    }
    if (padBlend > 0) {
      finalY = finalY * (1 - padBlend) + padTargetY * padBlend;
    }

    tPos.setY(i, finalY);
  }
  terrainGeo.computeVertexNormals();
  const ground = new THREE.Mesh(terrainGeo, grassMat);
  ground.receiveShadow = true;
  scene.add(ground);

  // Disjoint urban base slabs covering strictly non-hill blocks (zero overlap with 4 hillside suburban quadrants |x|>235 && |z|>235)
  const urbanBaseMat = new THREE.MeshStandardMaterial({ color: '#1b2433', roughness: 0.92 });
  [
    { x: 0, z: 0, w: 760, d: 470 },
    { x: 0, z: -307.5, w: 470, d: 145 },
    { x: 0, z: 307.5, w: 470, d: 145 },
  ].forEach((b) => {
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.d), urbanBaseMat);
    slab.rotation.x = -Math.PI / 2;
    slab.position.set(b.x, 0.008, b.z);
    slab.receiveShadow = true;
    scene.add(slab);
  });

  // Helper: check if (x, z) lies underneath the North or East flyover piers (excluding central cross-street)
  const isUnderNorthFlyoverSpan = (x: number, z: number) =>
    Math.abs(z - -120) < 12 && Math.abs(x) < 76 && Math.abs(x) > 10.5;
  const isUnderEastFlyoverSpan = (x: number, z: number) =>
    Math.abs(x - 120) < 12 && Math.abs(z) < 76 && Math.abs(z) > 10.5;

  // Grid Roads — disjoint non-overlapping segments between 20x20 intersections (zero ground road overlap or Z-fighting!)
  const dashTransforms: Array<{ x: number; z: number; rotY: number }> = [];
  const baseSpans = [
    [-372, -250],
    [-230, -130],
    [-110, -10],
    [10, 110],
    [130, 230],
    [250, 372],
  ];
  const makeAxisSpans = (isRoundaboutAxis: boolean, isFlyoverAxis: boolean) => {
    const out: Array<[number, number]> = [];
    for (let i = 0; i < baseSpans.length; i++) {
      let [a, b] = baseSpans[i];
      if (isRoundaboutAxis) {
        if (a === -110 && b === -10) b = -27.5;
        if (a === 10 && b === 110) a = 27.5;
      }
      if (isFlyoverAxis) {
        if (a === -110 && b === -10) b = -76;
        if (a === 10 && b === 110) a = 76;
      }
      if (b - a > 1) out.push([a, b]);
    }
    return out;
  };

  ROAD_COORDS.forEach((coord) => {
    // Disjoint NS segments along x = coord
    makeAxisSpans(coord === 0, coord === 120).forEach(([zStart, zEnd]) => {
      const len = zEnd - zStart;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, len), roadMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(coord, 0.024, (zStart + zEnd) * 0.5);
      m.receiveShadow = true;
      scene.add(m);
    });

    // Disjoint EW segments along z = coord
    makeAxisSpans(coord === 0, coord === -120).forEach(([xStart, xEnd]) => {
      const len = xEnd - xStart;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, ROAD_WIDTH), roadMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set((xStart + xEnd) * 0.5, 0.024, coord);
      m.receiveShadow = true;
      scene.add(m);
    });

    for (let d = -356; d <= 356; d += 18) {
      const nearCross = ROAD_COORDS.some((rc) => Math.abs(d - rc) < 15);
      const nearRoundabout = coord === 0 && Math.abs(d) < 34;
      if (!nearCross && !nearRoundabout) {
        if (!(coord === 120 && Math.abs(d) < 78)) {
          dashTransforms.push({ x: coord, z: d, rotY: 0 });
        }
        if (!(coord === -120 && Math.abs(d) < 78)) {
          dashTransforms.push({ x: d, z: coord, rotY: Math.PI / 2 });
        }
      }
    }
  });

  // Disjoint 20x20 asphalt intersection squares (excluding roundabout & under-flyover crossings)
  ROAD_COORDS.forEach((ix) => {
    ROAD_COORDS.forEach((iz) => {
      if ((ix === 0 && iz === 0) || (ix === 120 && iz === 0) || (ix === 0 && iz === -120)) return;
      const crossPad = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_WIDTH), plainRoadMat);
      crossPad.rotation.x = -Math.PI / 2;
      crossPad.position.set(ix, 0.024, iz);
      crossPad.receiveShadow = true;
      scene.add(crossPad);
    });
  });

  // Landscaped medians under elevated flyover pier bays (|u| in [12..48], avoiding low ramp toes)
  [
    { x: -30, z: -120, w: 36, d: 19 },
    { x: 30, z: -120, w: 36, d: 19 },
    { x: 120, z: -30, w: 19, d: 36 },
    { x: 120, z: 30, w: 19, d: 36 },
  ].forEach((med) => {
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(med.w, 0.18, med.d), grassMat);
    lawn.position.set(med.x, 0.09, med.z);
    lawn.receiveShadow = true;
    const kerb = new THREE.Mesh(new THREE.BoxGeometry(med.w + 0.6, 0.14, med.d + 0.6), curbMat);
    kerb.position.set(med.x, 0.07, med.z);
    scene.add(kerb, lawn);
  });

  const dashInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.32, 6.5), lineMat, dashTransforms.length);
  const dashDummy = new THREE.Object3D();
  dashTransforms.forEach((tr, idx) => {
    dashDummy.position.set(tr.x, 0.042, tr.z);
    dashDummy.rotation.set(-Math.PI / 2, 0, tr.rotY);
    dashDummy.updateMatrix();
    dashInst.setMatrixAt(idx, dashDummy.matrix);
  });
  dashInst.instanceMatrix.needsUpdate = true;
  dashInst.computeBoundingSphere();
  scene.add(dashInst);

  // Divided Beltway Highway Loop (30m wide, elevated bridges over roundabouts matching evalBeltwayElevation 1:1)
  const hwLoopPts: Array<{ x: number; z: number }> = [];
  const hwR = HIGHWAY_COORD;
  const cornerR = 54;
  const straightEnd = hwR - cornerR; // 526
  const addArc = (cx: number, cz: number, startA: number, endA: number, steps = 24) => {
    for (let i = 0; i <= steps; i++) {
      const a = startA + (endA - startA) * (i / steps);
      hwLoopPts.push({ x: cx + Math.cos(a) * cornerR, z: cz + Math.sin(a) * cornerR });
    }
  };
  const addSeg = (x1: number, z1: number, x2: number, z2: number, steps = 128) => {
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      hwLoopPts.push({ x: x1 + (x2 - x1) * t, z: z1 + (z2 - z1) * t });
    }
  };
  addArc(straightEnd, straightEnd, 0, Math.PI * 0.5);
  addSeg(straightEnd, hwR, -straightEnd, hwR);
  addArc(-straightEnd, straightEnd, Math.PI * 0.5, Math.PI);
  addSeg(-hwR, straightEnd, -hwR, -straightEnd);
  addArc(-straightEnd, -straightEnd, Math.PI, Math.PI * 1.5);
  addSeg(-straightEnd, -hwR, straightEnd, -hwR);
  addArc(straightEnd, -straightEnd, Math.PI * 1.5, Math.PI * 2);
  addSeg(hwR, -straightEnd, hwR, straightEnd);
  hwLoopPts.push(hwLoopPts[0]);
  const hwElevations = hwLoopPts.map((p) => evalBeltwayElevation(p.x, p.z) ?? 0.25);
  buildCurvedRoadRibbon(hwLoopPts, 30, plainRoadMat, lineMat, true, 0.020, false, hwElevations);

  // Highway Jersey Median Dividers & Outer/Inner Guardrails extruded continuously along evalBeltwayElevation (zero floating/stepped boxes)
  const medianIntervals = [
    { a: -straightEnd, b: -244 },
    { a: -162, b: 162 },
    { a: 244, b: straightEnd },
  ];
  const outerGuardIntervals = [
    { a: -straightEnd, b: -244 },
    { a: 244, b: straightEnd },
  ];
  const guardrailRailMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.75, roughness: 0.28 });

  const addGuardrailBeam = (cx: number, cz: number, lenX: number, lenZ: number, rotY = 0, elevY = 0.25) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(lenX, 0.55, lenZ), barrierMat);
    base.position.set(cx, elevY + 0.275, cz);
    base.rotation.y = rotY;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(lenX, 0.34, lenZ * 0.72), guardrailRailMat);
    rail.position.set(cx, elevY + 0.72, cz);
    rail.rotation.y = rotY;
    scene.add(base, rail);
    addWorldCollider(cx, cz, lenX * 0.5, lenZ * 0.5, rotY, 'Highway Guardrail', elevY - 0.3, elevY + 1.8);
  };

  const addSlopedBarrierRibbon = (
    axis: 'EW' | 'NS',
    fixedCoord: number,
    aStart: number,
    bEnd: number,
    halfThick: number,
    yBaseOffset: number,
    yTopOffset: number,
    mat: THREE.Material,
    colliderLabel: string,
    colliderPad: number,
    addColliders: boolean,
    elevSampler?: (x: number, z: number) => number | null
  ) => {
    const totalLen = Math.abs(bEnd - aStart);
    const steps = Math.max(4, Math.ceil(totalLen / 10));
    const positions: number[] = [];
    const indices: number[] = [];
    const sampleElev = elevSampler
      ? elevSampler
      : (ex: number, ez: number) => evalBeltwayElevation(ex, ez);

    for (let k = 0; k <= steps; k++) {
      const u = aStart + (bEnd - aStart) * (k / steps);
      const wx = axis === 'EW' ? u : fixedCoord;
      const wz = axis === 'EW' ? fixedCoord : u;
      // Always sample elevation along highway centerline so outer rails match deck grade
      const elevSampleX = elevSampler ? (axis === 'EW' ? u : 0) : (axis === 'EW' ? u : Math.sign(fixedCoord) * hwR);
      const elevSampleZ = elevSampler ? (axis === 'EW' ? 0 : u) : (axis === 'EW' ? Math.sign(fixedCoord) * hwR : u);
      const elev = sampleElev(elevSampleX, elevSampleZ) ?? 0.25;
      const yb = elev + yBaseOffset;
      const yt = elev + yTopOffset;

      if (axis === 'EW') {
        positions.push(
          wx, yb, wz - halfThick,
          wx, yb, wz + halfThick,
          wx, yt, wz + halfThick,
          wx, yt, wz - halfThick
        );
      } else {
        positions.push(
          wx - halfThick, yb, wz,
          wx + halfThick, yb, wz,
          wx + halfThick, yt, wz,
          wx - halfThick, yt, wz
        );
      }

      if (k < steps) {
        const b = k * 4;
        const n = (k + 1) * 4;
        // Left side wall (0-3-n+3-n+0), Top (3-2-n+2-n+3), Right side wall (2-1-n+1-n+2)
        indices.push(
          b, b + 3, n, b + 3, n + 3, n,
          b + 3, b + 2, n + 3, b + 2, n + 2, n + 3,
          b + 2, b + 1, n + 2, b + 1, n + 1, n + 2
        );
      }
    }

    // End caps
    indices.push(0, 1, 2, 0, 2, 3);
    const last = steps * 4;
    indices.push(last, last + 2, last + 1, last, last + 3, last + 2);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = !isSoftwareGl;
    scene.add(mesh);

    if (addColliders) {
      const colSteps = Math.max(1, Math.ceil(totalLen / 28));
      const cStepLen = totalLen / colSteps;
      for (let c = 0; c < colSteps; c++) {
        const ca = aStart + c * cStepLen;
        const cb = ca + cStepLen;
        const cmid = (ca + cb) * 0.5;
        const ex = elevSampler ? (axis === 'EW' ? cmid : 0) : (axis === 'EW' ? cmid : Math.sign(fixedCoord) * hwR);
        const ez = elevSampler ? (axis === 'EW' ? 0 : cmid) : (axis === 'EW' ? Math.sign(fixedCoord) * hwR : cmid);
        const eA = sampleElev(axis === 'EW' ? ca : ex, axis === 'EW' ? ez : ca) ?? 0.25;
        const eB = sampleElev(axis === 'EW' ? cb : ex, axis === 'EW' ? ez : cb) ?? 0.25;
        const minE = Math.min(eA, eB, sampleElev(ex, ez) ?? 0.25);
        const maxE = Math.max(eA, eB, sampleElev(ex, ez) ?? 0.25);
        if (axis === 'EW') {
          addWorldCollider(cmid, fixedCoord, cStepLen * 0.5, colliderPad, 0, colliderLabel, minE - 0.35, maxE + 1.8);
        } else {
          addWorldCollider(fixedCoord, cmid, colliderPad, cStepLen * 0.5, 0, colliderLabel, minE - 0.35, maxE + 1.8);
        }
      }
    }
  };

  medianIntervals.forEach((seg) => {
    [-hwR, hwR].forEach((hz) => {
      addSlopedBarrierRibbon('EW', hz, seg.a, seg.b, 0.375, -0.18, 0.92, barrierMat, 'Highway Median', 0.45, true);
    });
    [-hwR, hwR].forEach((hx) => {
      addSlopedBarrierRibbon('NS', hx, seg.a, seg.b, 0.375, -0.18, 0.92, barrierMat, 'Highway Median', 0.45, true);
    });
    if (Math.abs((seg.a + seg.b) * 0.5) > 240) {
      [-(hwR - 15.8), hwR - 15.8].forEach((hz) => {
        addSlopedBarrierRibbon('EW', hz, seg.a, seg.b, 0.325, -0.12, 0.55, barrierMat, 'Highway Guardrail', 0.38, true);
        addSlopedBarrierRibbon('EW', hz, seg.a, seg.b, 0.23, 0.55, 0.89, guardrailRailMat, 'Highway Guardrail', 0.38, false);
      });
      [-(hwR - 15.8), hwR - 15.8].forEach((hx) => {
        addSlopedBarrierRibbon('NS', hx, seg.a, seg.b, 0.325, -0.12, 0.55, barrierMat, 'Highway Guardrail', 0.38, true);
        addSlopedBarrierRibbon('NS', hx, seg.a, seg.b, 0.23, 0.55, 0.89, guardrailRailMat, 'Highway Guardrail', 0.38, false);
      });
    }
  });

  // Outer edge guardrails outside slip-ramp merge zones
  outerGuardIntervals.forEach((seg) => {
    [-(hwR + 15.8), hwR + 15.8].forEach((hz) => {
      addSlopedBarrierRibbon('EW', hz, seg.a, seg.b, 0.325, -0.12, 0.55, barrierMat, 'Highway Guardrail', 0.38, true);
      addSlopedBarrierRibbon('EW', hz, seg.a, seg.b, 0.23, 0.55, 0.89, guardrailRailMat, 'Highway Guardrail', 0.38, false);
    });
    [-(hwR + 15.8), hwR + 15.8].forEach((hx) => {
      addSlopedBarrierRibbon('NS', hx, seg.a, seg.b, 0.325, -0.12, 0.55, barrierMat, 'Highway Guardrail', 0.38, true);
      addSlopedBarrierRibbon('NS', hx, seg.a, seg.b, 0.23, 0.55, 0.89, guardrailRailMat, 'Highway Guardrail', 0.38, false);
    });
  });

  // Raised overpass bridge parapets over the 4 roundabouts (y = BELTWAY_DECK_HEIGHT = 7.0)
  [
    { cx: 0, cz: -hwR, ew: true },
    { cx: 0, cz: hwR, ew: true },
    { cx: hwR, cz: 0, ew: false },
    { cx: -hwR, cz: 0, ew: false },
  ].forEach((br) => {
    [-14.8, 14.8].forEach((off) => {
      const px = br.ew ? br.cx : br.cx + off;
      const pz = br.ew ? br.cz + off : br.cz;
      const pMesh = new THREE.Mesh(new THREE.BoxGeometry(br.ew ? 84 : 0.6, 1.1, br.ew ? 0.6 : 84), barrierMat);
      pMesh.position.set(px, 7.0 + 0.55, pz);
      scene.add(pMesh);
      addWorldCollider(px, pz, br.ew ? 42 : 0.4, br.ew ? 0.4 : 42, 0, 'Beltway Bridge Parapet', 6.4, 8.6);
    });
  });

  // Segmented curved corner guardrails matching corner centers (±526, ±526)
  const cornerCenters: Array<{ cx: number; cz: number; a0: number }> = [
    { cx: straightEnd, cz: straightEnd, a0: 0 },
    { cx: -straightEnd, cz: straightEnd, a0: Math.PI * 0.5 },
    { cx: -straightEnd, cz: -straightEnd, a0: Math.PI },
    { cx: straightEnd, cz: -straightEnd, a0: Math.PI * 1.5 },
  ];
  cornerCenters.forEach((cc) => {
    const segCount = 10;
    const stepA = (Math.PI * 0.5) / segCount;
    for (let s = 0; s < segCount; s++) {
      const aMid = cc.a0 + (s + 0.5) * stepA;
      const rOut = cornerR + 15.8;
      const segLenOut = rOut * stepA * 1.06;
      addGuardrailBeam(cc.cx + Math.cos(aMid) * rOut, cc.cz + Math.sin(aMid) * rOut, 0.65, segLenOut, -aMid);

      if (s < 2 || s > 7) {
        const rIn = cornerR - 15.8;
        const segLenIn = rIn * stepA * 1.06;
        addGuardrailBeam(cc.cx + Math.cos(aMid) * rIn, cc.cz + Math.sin(aMid) * rIn, 0.65, segLenIn, -aMid);
      }
    }
  });

  // North Interstate Highway (x = 0, z in [-1651..-609]): Divided ribbon, median divider, outer guardrails & Countryside Overpass
  const northHwPts: Array<{ x: number; z: number }> = [];
  const northSteps = 132;
  for (let i = 0; i <= northSteps; i++) {
    const z = NORTH_HWY_Z_START + (NORTH_HWY_Z_END - NORTH_HWY_Z_START) * (i / northSteps);
    northHwPts.push({ x: 0, z });
  }
  const northHwElevs = northHwPts.map((p) => evalNorthHighwayElevation(p.x, p.z) ?? 0.25);
  buildCurvedRoadRibbon(northHwPts, 30, plainRoadMat, lineMat, true, 0.020, false, northHwElevs);

  // North Highway Center Median Barrier (between roundabouts) & Outer Guardrails outside Countryside slip ramps
  addSlopedBarrierRibbon('NS', 0, -1622, -638, 0.375, -0.18, 0.92, barrierMat, 'Highway Median', 0.45, true, evalNorthHighwayElevation);
  [
    [-1622, COUNTRYSIDE_INTERCHANGE_Z - 242],
    [COUNTRYSIDE_INTERCHANGE_Z + 242, -638],
  ].forEach(([za, zb]) => {
    [-15.8, 15.8].forEach((bx) => {
      addSlopedBarrierRibbon('NS', bx, za, zb, 0.325, -0.12, 0.55, barrierMat, 'Highway Guardrail', 0.38, true, evalNorthHighwayElevation);
      addSlopedBarrierRibbon('NS', bx, za, zb, 0.23, 0.55, 0.89, guardrailRailMat, 'Highway Guardrail', 0.38, false, evalNorthHighwayElevation);
    });
  });

  // Raised overpass bridge parapets over Countryside Interchange (0, -1080)
  [-14.8, 14.8].forEach((off) => {
    const pMesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.1, 84), barrierMat);
    pMesh.position.set(off, BELTWAY_DECK_HEIGHT + 0.55, COUNTRYSIDE_INTERCHANGE_Z);
    scene.add(pMesh);
    addWorldCollider(off, COUNTRYSIDE_INTERCHANGE_Z, 0.4, 42, 0, 'Countryside Bridge Parapet', 6.4, 8.6);
  });

  CURVED_ROAD_SPECS.forEach((spec) => {
    if (spec.isDirt) {
      const elevs = spec.points.map((pt) => {
        const base = WorldElevation.getTerrainHeight(pt.x, pt.z);
        const absX = Math.abs(pt.x);
        if (Math.abs(pt.z - COUNTRYSIDE_INTERCHANGE_Z) < 12 && absX < 38) {
          const blend = Math.max(0, Math.min(1, (38 - absX) / 10));
          return base + 0.024 + blend * 0.024;
        }
        return base + 0.024;
      });
      buildCurvedRoadRibbon(spec.points, spec.width, dirtRoadMat, null, false, 0.024, true, elevs);
      return;
    }
    const matToUse = spec.isRacetrack ? trackRoadMat : spec.id.includes('belt') ? plainRoadMat : roadMat;
    const centerMat = spec.isRacetrack ? null : spec.isSuburbLoop ? lineMat : whiteLineMat;
    const tierY = spec.isRacetrack ? 0.032 : spec.id.endsWith('_spur') ? 0.025 : spec.isSuburbLoop ? 0.028 : 0.024;
    buildCurvedRoadRibbon(spec.points, spec.width, matToUse, centerMat, true, tierY, true);
  });

  // Full Cardinal Arterial Connectors from Inner Grid (±360) all the way to the 4 Under-Highway Roundabouts (±551)
  const connLen = HIGHWAY_COORD - 28 - 360; // 192m
  const connMid = (360 + HIGHWAY_COORD - 28) * 0.5; // 456m
  [1, -1].forEach((s) => {
    const connNS = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, connLen), roadMat);
    connNS.rotation.x = -Math.PI / 2;
    connNS.position.set(0, 0.024, s * connMid);
    connNS.receiveShadow = true;
    scene.add(connNS);

    const connEW = new THREE.Mesh(new THREE.PlaneGeometry(connLen, ROAD_WIDTH), roadMat);
    connEW.rotation.x = -Math.PI / 2;
    connEW.position.set(s * connMid, 0.024, 0);
    connEW.receiveShadow = true;
    scene.add(connEW);

    for (let u = 376; u <= HIGHWAY_COORD - 34; u += 18) {
      dashTransforms.push({ x: 0, z: s * u, rotY: 0 });
      dashTransforms.push({ x: s * u, z: 0, rotY: Math.PI / 2 });
    }
  });

  // 4 Under-Highway Roundabouts directly underneath Beltway clear-span bridges
  UNDER_HW_ROUNDABOUTS.forEach((rb) => {
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(rb.outerR, rb.outerR, 0.05, 48), plainRoadMat);
    outer.position.set(rb.cx, 0.022, rb.cz);
    outer.receiveShadow = true;
    const ringLine = new THREE.Mesh(new THREE.RingGeometry(20.2, 20.55, 48), whiteLineMat);
    ringLine.rotation.x = -Math.PI / 2;
    ringLine.position.set(rb.cx, 0.056, rb.cz);
    const island = new THREE.Mesh(new THREE.CylinderGeometry(rb.islandR, rb.islandR + 0.4, 0.44, 36), curbMat);
    island.position.set(rb.cx, 0.22, rb.cz);
    const planter = new THREE.Mesh(new THREE.CylinderGeometry(rb.islandR - 1.1, rb.islandR - 1.1, 0.48, 36), grassMat);
    planter.position.set(rb.cx, 0.24, rb.cz);
    scene.add(outer, ringLine, island, planter);
    addWorldCollider(rb.cx, rb.cz, rb.islandR, rb.islandR, 0, 'Interchange Island', 0, 2.2, rb.islandR - 0.35);
  });

  // 16 Elevated Tangential Slip-Ramps connecting Under-Highway Roundabouts smoothly onto Beltway
  HIGHWAY_SLIP_RAMPS.forEach((ramp) => {
    buildCurvedRoadRibbon(ramp.points, ramp.width, plainRoadMat, lineMat, false, 0.026, true, ramp.elevations);
  });

  // Highway Overhead Gantries mounted atop Beltway & Countryside clear-span bridge parapets (leaves ground roundabouts unobstructed)
  const gantryMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.45 });
  const gantryPillars = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.7, roughness: 0.3 });
  [
    { x: 0, z: -HIGHWAY_COORD, rotY: 0 },
    { x: 0, z: HIGHWAY_COORD, rotY: 0 },
    { x: HIGHWAY_COORD, z: 0, rotY: Math.PI / 2 },
    { x: -HIGHWAY_COORD, z: 0, rotY: Math.PI / 2 },
    { x: 0, z: COUNTRYSIDE_INTERCHANGE_Z, rotY: Math.PI / 2 },
  ].forEach((g) => {
    const grp = new THREE.Group();
    grp.position.set(g.x, BELTWAY_DECK_HEIGHT, g.z);
    grp.rotation.y = g.rotY;
    [-14.8, 14.8].forEach((px) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 7.6, 10), gantryPillars);
      leg.position.set(px, 3.8, 0);
      grp.add(leg);
      const wx = g.rotY === 0 ? g.x + px : g.x;
      const wz = g.rotY === 0 ? g.z : g.z + px;
      addWorldCollider(wx, wz, 0.45, 0.45, 0, 'Highway Gantry Post', BELTWAY_DECK_HEIGHT - 0.2, BELTWAY_DECK_HEIGHT + 7.6);
    });
    const truss = new THREE.Mesh(new THREE.BoxGeometry(30.6, 0.65, 0.65), gantryPillars);
    truss.position.set(0, 7.4, 0);
    const board = new THREE.Mesh(new THREE.BoxGeometry(14, 2.6, 0.35), gantryMat);
    board.position.set(0, 7.4, 0.35);
    grp.add(truss, board);
    scene.add(grp);
  });

  // Elevated Flyover Skyways (closed 0.38m-thick solid box girders + clean fascia parapets, zero paper-thin Z-fighting)
  WorldElevation.flyovers.forEach((fo) => {
    const steps = 48;
    const deckPos: number[] = [];
    const deckIdx: number[] = [];
    const girderPos: number[] = [];
    const girderIdx: number[] = [];
    const centerLinePos: number[] = [];
    const centerLineIdx: number[] = [];
    const isEW = fo.axis === 'EW';
    const hw = fo.halfW;
    const thickness = 0.38;

    for (let i = 0; i <= steps; i++) {
      const u = -fo.halfSpan + fo.halfSpan * 2 * (i / steps);
      const wx = isEW ? fo.centerX + u : fo.centerX;
      const wz = isEW ? fo.centerZ : fo.centerZ + u;
      const h = WorldElevation.evalFlyoverHeight(fo, wx, wz) || 0;
      const hDeck = Math.max(0.024, h);
      const hBot = Math.max(-0.08, h - thickness);

      const xL = isEW ? wx : wx - hw;
      const zL = isEW ? wz - hw : wz;
      const xR = isEW ? wx : wx + hw;
      const zR = isEW ? wz + hw : wz;

      // Top asphalt riding surface (2 verts per step)
      deckPos.push(xL, hDeck, zL, xR, hDeck, zR);

      // 6-vertex concrete box-girder soffit & outer parapet fascia per step:
      // 0: bottom-L, 1: bottom-R, 2: outer-top-L, 3: inner-top-L, 4: inner-top-R, 5: outer-top-R
      const parTop = h + 0.92;
      const xOL = isEW ? xL : xL - 0.36;
      const zOL = isEW ? zL - 0.36 : zL;
      const xOR = isEW ? xR : xR + 0.36;
      const zOR = isEW ? zR + 0.36 : zR;
      girderPos.push(
        xOL, hBot, zOL,
        xOR, hBot, zOR,
        xOL, parTop, zOL,
        xL, parTop, zL,
        xR, parTop, zR,
        xOR, parTop, zOR
      );

      centerLinePos.push(
        isEW ? wx : wx - 0.16,
        h + 0.032,
        isEW ? wz - 0.16 : wz,
        isEW ? wx : wx + 0.16,
        h + 0.032,
        isEW ? wz + 0.16 : wz
      );

      if (i < steps) {
        const b = i * 2;
        if (isEW) {
          deckIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
          if (i % 2 === 0) centerLineIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        } else {
          deckIdx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
          if (i % 2 === 0) centerLineIdx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
        }

        const g0 = i * 6;
        const g1 = (i + 1) * 6;
        // Concrete underside soffit (0 -> 1)
        girderIdx.push(g0, g1, g0 + 1, g0 + 1, g1, g1 + 1);
        // Left fascia wall (0 -> 2 -> 3 -> L deck edge)
        girderIdx.push(g0, g0 + 2, g1, g0 + 2, g1 + 2, g1);
        girderIdx.push(g0 + 2, g0 + 3, g1 + 2, g0 + 3, g1 + 3, g1 + 2);
        // Right fascia wall (1 -> 5 -> 4 -> R deck edge)
        girderIdx.push(g0 + 1, g1 + 1, g0 + 5, g0 + 5, g1 + 1, g1 + 5);
        girderIdx.push(g0 + 5, g1 + 5, g0 + 4, g0 + 4, g1 + 5, g1 + 4);
      }
    }

    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckPos, 3));
    deckGeo.setIndex(deckIdx);
    deckGeo.computeVertexNormals();
    const deckMesh = new THREE.Mesh(deckGeo, plainRoadMat);
    deckMesh.castShadow = !isSoftwareGl;
    deckMesh.receiveShadow = true;
    scene.add(deckMesh);

    const clGeo = new THREE.BufferGeometry();
    clGeo.setAttribute('position', new THREE.Float32BufferAttribute(centerLinePos, 3));
    clGeo.setIndex(centerLineIdx);
    scene.add(new THREE.Mesh(clGeo, lineMat));

    const girderGeo = new THREE.BufferGeometry();
    girderGeo.setAttribute('position', new THREE.Float32BufferAttribute(girderPos, 3));
    girderGeo.setIndex(girderIdx);
    girderGeo.computeVertexNormals();
    const girderMat = barrierMat.clone();
    girderMat.side = THREE.DoubleSide;
    const girderMesh = new THREE.Mesh(girderGeo, girderMat);
    girderMesh.castShadow = !isSoftwareGl;
    girderMesh.receiveShadow = true;
    scene.add(girderMesh);

    const railMinY = fo.height - 0.35;
    if (isEW) {
      addWorldCollider(fo.centerX, fo.centerZ - hw - 0.35, fo.flatHalf, 0.45, 0, 'Flyover Rail', railMinY, fo.height + 2.5);
      addWorldCollider(fo.centerX, fo.centerZ + hw + 0.35, fo.flatHalf, 0.45, 0, 'Flyover Rail', railMinY, fo.height + 2.5);
    } else {
      addWorldCollider(fo.centerX - hw - 0.35, fo.centerZ, 0.45, fo.flatHalf, 0, 'Flyover Rail', railMinY, fo.height + 2.5);
      addWorldCollider(fo.centerX + hw + 0.35, fo.centerZ, 0.45, fo.flatHalf, 0, 'Flyover Rail', railMinY, fo.height + 2.5);
    }

    const rampSegs = [
      { uStart: fo.flatHalf, uEnd: fo.flatHalf + 18 },
      { uStart: fo.flatHalf + 18, uEnd: fo.halfSpan - 11 },
    ];
    [-1, 1].forEach((dirSign) => {
      rampSegs.forEach((seg) => {
        const uMid = dirSign * (seg.uStart + seg.uEnd) * 0.5;
        const segHalf = (seg.uEnd - seg.uStart) * 0.5;
        const hAtStart =
          WorldElevation.evalFlyoverHeight(
            fo,
            isEW ? fo.centerX + seg.uStart : fo.centerX,
            isEW ? fo.centerZ : fo.centerZ + seg.uStart
          ) || fo.height;
        const hAtEnd =
          WorldElevation.evalFlyoverHeight(
            fo,
            isEW ? fo.centerX + seg.uEnd : fo.centerX,
            isEW ? fo.centerZ : fo.centerZ + seg.uEnd
          ) || 0.4;
        const rampMinY = Math.max(0, Math.min(hAtStart, hAtEnd) - 0.45);
        [-hw - 0.35, hw + 0.35].forEach((sideOff) => {
          const wx = isEW ? fo.centerX + uMid : fo.centerX + sideOff;
          const wz = isEW ? fo.centerZ + sideOff : fo.centerZ + uMid;
          addWorldCollider(
            wx,
            wz,
            isEW ? segHalf : 0.45,
            isEW ? 0.45 : segHalf,
            0,
            'Flyover Ramp Wall',
            rampMinY,
            hAtStart + 2.0
          );
        });
      });
    });

    [-42, -28, -16, 16, 28, 42].forEach((u) => {
      const bx = isEW ? fo.centerX + u : fo.centerX;
      const bz = isEW ? fo.centerZ : fo.centerZ + u;
      const hAtU = WorldElevation.evalFlyoverHeight(fo, bx, bz) || fo.height;
      const colH = Math.max(0.8, hAtU - 0.18);

      // Full-width cross-head cap beam directly attached to box-girder soffit
      const capLen = hw * 2 + 0.4;
      const capBeam = new THREE.Mesh(
        new THREE.BoxGeometry(isEW ? 1.5 : capLen, 0.55, isEW ? capLen : 1.5),
        curbMat
      );
      capBeam.position.set(bx, hAtU - 0.40, bz);
      capBeam.castShadow = !isSoftwareGl;
      capBeam.receiveShadow = true;
      scene.add(capBeam);

      [-hw + 1.2, hw - 1.2].forEach((off) => {
        const px = isEW ? fo.centerX + u : fo.centerX + off;
        const pz = isEW ? fo.centerZ + off : fo.centerZ + u;
        const footing = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 2.1), curbMat);
        footing.position.set(px, 0.225, pz);
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.82, colH, 12), curbMat);
        pier.position.set(px, colH * 0.5, pz);
        pier.castShadow = !isSoftwareGl;
        scene.add(footing, pier);
        addWorldCollider(px, pz, 0.92, 0.92, 0, 'Flyover Pier', 0, Math.max(1.2, hAtU - 0.45));
      });
    });
  });

  // Speedbumps
  const sbYellowMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.65 });
  const sbDarkMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.72 });
  WorldElevation.speedbumps.forEach((sb) => {
    const isNS = sb.dir === 'NS';
    const totalLen = isNS ? sb.halfW * 2 : sb.halfL * 2;
    const widthDepth = isNS ? sb.halfL * 2 : sb.halfW * 2;
    const segCount = 12;
    const segLen = totalLen / segCount;
    for (let s = 0; s < segCount; s++) {
      const offset = -totalLen * 0.5 + segLen * (s + 0.5);
      const geo = isNS
        ? new THREE.BoxGeometry(segLen, sb.height, widthDepth * 0.75)
        : new THREE.BoxGeometry(widthDepth * 0.75, sb.height, segLen);
      const segMesh = new THREE.Mesh(geo, s % 2 === 0 ? sbYellowMat : sbDarkMat);
      segMesh.position.set(
        isNS ? sb.x + offset : sb.x,
        sb.height * 0.5 + 0.015,
        isNS ? sb.z : sb.z + offset
      );
      segMesh.receiveShadow = true;
      scene.add(segMesh);
    }
  });

  // Multi-Storey Garages — clean non-overlapping slabs, road-level aprons, zero Z-fighting
  const garageBadgeMat = new THREE.MeshBasicMaterial({ map: createGarageBadgeTexture() });
  const buildMultiStoreyGarage = (g: GarageSpec, label: string) => {
    const concreteMat = sidewalkMat;
    const wallMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.72 });
    const neonMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 1.4 });
    const { cx, cz, halfW, halfD, floorH, levels } = g;

    // Ground apron connecting adjacent N/S city streets (z = cz ± 50) directly into garage entrances (flush 24m width)
    [-1, 1].forEach((dirZ) => {
      const apron = new THREE.Mesh(new THREE.BoxGeometry(24, 0.04, 21), plainRoadMat);
      apron.position.set(cx, 0.02, cz + dirZ * (halfD + 10));
      apron.receiveShadow = true;
      scene.add(apron);

      // Flanking 0.20m concrete sidewalk tabs beside the 24m apron (x in [-halfW .. -12] and [+12 .. +halfW])
      [-1, 1].forEach((dirX) => {
        const tabW = halfW - 12;
        if (tabW > 0.4) {
          const tab = new THREE.Mesh(new THREE.BoxGeometry(tabW, 0.20, 20), concreteMat);
          tab.position.set(cx + dirX * (12 + tabW * 0.5), 0.10, cz + dirZ * (halfD + 10));
          tab.receiveShadow = true;
          scene.add(tab);
        }
      });
    });

    // Perimeter 0.20m sidewalk border outside garage footprint (cut SW corner cleanly around Civic Plaza roundabout r=28 for Garage 1)
    const sideStripW = 50 - halfW;
    if (sideStripW > 0.5) {
      [-1, 1].forEach((sx) => {
        const xIn = cx + sx * halfW;
        const xOut = cx + sx * 50;
        const minX = Math.min(xIn, xOut);
        const maxX = Math.max(xIn, xOut);
        const minZ = cz - 50;
        const maxZ = cz + 50;
        if (cx === 60 && cz === 60 && sx === -1) {
          // minX=10, maxX=34, minZ=10, maxZ=110: rbR=28 exits via left (x=10) at z=26.153 and bottom (z=10) at x=26.153
          const rbR = 28.0;
          const zAtMinX = Math.sqrt(rbR * rbR - minX * minX);
          const xAtMinZ = Math.sqrt(rbR * rbR - minZ * minZ);
          const angMinX = Math.atan2(zAtMinX, minX);
          const angMinZ = Math.atan2(minZ, xAtMinZ);
          const shape = new THREE.Shape();
          shape.moveTo(minX, zAtMinX);
          shape.lineTo(minX, maxZ);
          shape.lineTo(maxX, maxZ);
          shape.lineTo(maxX, minZ);
          shape.lineTo(xAtMinZ, minZ);
          for (let k = 1; k <= 16; k++) {
            const a = angMinZ + (angMinX - angMinZ) * (k / 16);
            shape.lineTo(Math.cos(a) * rbR, Math.sin(a) * rbR);
          }
          shape.closePath();
          const sGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.20, bevelEnabled: false });
          sGeo.rotateX(Math.PI / 2);
          const sStrip = new THREE.Mesh(sGeo, concreteMat);
          sStrip.position.set(0, 0.20, 0);
          sStrip.receiveShadow = true;
          scene.add(sStrip);

          // Continuous curved roundabout kerb along Garage 1 SW corner
          const kAngB = Math.atan2(10.0, Math.sqrt(rbR * rbR - 100));
          const kAngA = Math.atan2(Math.sqrt(rbR * rbR - 100), 10.0);
          const kerbShape = new THREE.Shape();
          const kOut = rbR + 0.55;
          const kIn = rbR - 0.05;
          kerbShape.moveTo(Math.cos(kAngA) * kOut, Math.sin(kAngA) * kOut);
          for (let k = 1; k <= 28; k++) {
            const a = kAngA + (kAngB - kAngA) * (k / 28);
            kerbShape.lineTo(Math.cos(a) * kOut, Math.sin(a) * kOut);
          }
          for (let k = 0; k <= 28; k++) {
            const a = kAngB + (kAngA - kAngB) * (k / 28);
            kerbShape.lineTo(Math.cos(a) * kIn, Math.sin(a) * kIn);
          }
          kerbShape.closePath();
          const kerbGeo = new THREE.ExtrudeGeometry(kerbShape, { depth: 0.24, bevelEnabled: false });
          kerbGeo.rotateX(Math.PI / 2);
          const kerbMesh = new THREE.Mesh(kerbGeo, curbMat);
          kerbMesh.position.set(0, 0.24, 0);
          kerbMesh.receiveShadow = true;
          scene.add(kerbMesh);
        } else {
          const sStrip = new THREE.Mesh(new THREE.BoxGeometry(sideStripW, 0.20, 100), concreteMat);
          sStrip.position.set(cx + sx * (halfW + sideStripW * 0.5), 0.10, cz);
          sStrip.receiveShadow = true;
          scene.add(sStrip);
        }
      });
    }

    for (let lv = 0; lv < levels; lv++) {
      const fy = lv * floorH;
      if (lv === 0) {
        // Ground floor top sits cleanly at y = 0.05 matching evalGarageHeight
        const floor = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 0.08, halfD * 2), concreteMat);
        floor.position.set(cx, 0.01, cz);
        floor.receiveShadow = true;
        scene.add(floor);
      } else {
        // Center main deck spanning x in [-14.6, +14.6]
        const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(29.2, 0.30, halfD * 2), concreteMat);
        mainDeck.position.set(cx, fy - 0.15, cz);
        mainDeck.receiveShadow = true;
        mainDeck.castShadow = !isSoftwareGl;
        scene.add(mainDeck);

        // End landings flanking the ramp bays (z in [-30..-16] and [16..30]), zero overlap with mainDeck
        [-halfW + 5.7, halfW - 5.7].forEach((rx) => {
          [-halfD + 7.0, halfD - 7.0].forEach((rz) => {
            const land = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.30, 14.0), concreteMat);
            land.position.set(cx + rx, fy - 0.15, cz + rz);
            land.receiveShadow = true;
            scene.add(land);
          });
        });

        // Deck 3 covers the unused Ramp 1 shaft cleanly & guards the open Ramp 2 stairwell
        if (lv === 2) {
          const deck3EastCover = new THREE.Mesh(new THREE.BoxGeometry(halfW - 14.6, 0.30, 32.0), concreteMat);
          deck3EastCover.position.set(cx + (14.6 + halfW) * 0.5, fy - 0.15, cz);
          deck3EastCover.receiveShadow = true;
          scene.add(deck3EastCover);

          const wellRail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.95, 32.0), wallMat);
          wellRail.position.set(cx - 14.3, fy + 0.475, cz);
          scene.add(wellRail);
          addWorldCollider(cx - 14.3, cz, 0.4, 16.0, 0, `${label} Stairwell Rail`, fy + 0.05, fy + 1.2);
        }
      }

      // Columns (omitted from central entry aisle & ramp turn-in bays at |pz| > 15)
      [-14.2, 0, 14.2].forEach((px) => {
        [-7, 7].forEach((pz) => {
          if (Math.abs(px) < 4 && Math.abs(pz) < 12) return;
          if (lv < levels - 1) {
            const col = new THREE.Mesh(new THREE.BoxGeometry(0.7, floorH - 0.25, 0.7), wallMat);
            col.position.set(cx + px, fy + floorH * 0.5, cz + pz);
            scene.add(col);
            addWorldCollider(cx + px, cz + pz, 0.45, 0.45, 0, `${label} Column`, fy + 0.1, fy + floorH - 0.35);
          }
        });
      });

      // Parking bay markings
      [-9.5, 9.5].forEach((sx) => {
        for (let sz = -18; sz <= 18; sz += 6) {
          const line = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 0.16), whiteLineMat);
          line.rotation.x = -Math.PI / 2;
          line.position.set(cx + sx, fy + (lv === 0 ? 0.065 : 0.025), cz + sz);
          scene.add(line);
          if (sz < 16) {
            parkingSlots.push({
              x: cx + sx,
              y: fy + 0.05,
              z: cz + sz + 3,
              yaw: sx > 0 ? -Math.PI / 2 : Math.PI / 2,
              zone: label,
            });
          }
        }
      });

      // Parapet walls on upper decks (plus ground-floor side walls with wide open 20m N/S entry portals!)
      const wallH = 1.15;
      if (lv > 0) {
        const nW = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, wallH, 0.5), wallMat);
        nW.position.set(cx, fy + wallH * 0.5, cz + halfD - 0.25);
        const sW = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, wallH, 0.5), wallMat);
        sW.position.set(cx, fy + wallH * 0.5, cz - halfD + 0.25);
        const eW = new THREE.Mesh(new THREE.BoxGeometry(0.5, wallH, halfD * 2), wallMat);
        eW.position.set(cx + halfW - 0.25, fy + wallH * 0.5, cz);
        const wW = new THREE.Mesh(new THREE.BoxGeometry(0.5, wallH, halfD * 2), wallMat);
        wW.position.set(cx - halfW + 0.25, fy + wallH * 0.5, cz);
        scene.add(nW, sW, eW, wW);

        addWorldCollider(cx, cz + halfD - 0.25, halfW, 0.45, 0, `${label} Wall`, fy + 0.05, fy + wallH + 1);
        addWorldCollider(cx, cz - halfD + 0.25, halfW, 0.45, 0, `${label} Wall`, fy + 0.05, fy + wallH + 1);
        addWorldCollider(cx + halfW - 0.25, cz, 0.45, halfD, 0, `${label} Wall`, fy + 0.05, fy + wallH + 1);
        addWorldCollider(cx - halfW + 0.25, cz, 0.45, halfD, 0, `${label} Wall`, fy + 0.05, fy + wallH + 1);
      } else {
        const eW = new THREE.Mesh(new THREE.BoxGeometry(0.5, wallH, halfD * 2), wallMat);
        eW.position.set(cx + halfW - 0.25, wallH * 0.5, cz);
        const wW = new THREE.Mesh(new THREE.BoxGeometry(0.5, wallH, halfD * 2), wallMat);
        wW.position.set(cx - halfW + 0.25, wallH * 0.5, cz);
        scene.add(eW, wW);
        addWorldCollider(cx + halfW - 0.25, cz, 0.45, halfD, 0, `${label} Wall`, 0, wallH + 1);
        addWorldCollider(cx - halfW + 0.25, cz, 0.45, halfD, 0, `${label} Wall`, 0, wallH + 1);

        [-1, 1].forEach((dirZ) => {
          [-18, 18].forEach((dx) => {
            const wing = new THREE.Mesh(new THREE.BoxGeometry(15.5, wallH, 0.5), wallMat);
            wing.position.set(cx + dx, wallH * 0.5, cz + dirZ * (halfD - 0.25));
            scene.add(wing);
            addWorldCollider(cx + dx, cz + dirZ * (halfD - 0.25), 7.75, 0.45, 0, `${label} Wall`, 0, wallH + 1);
          });
          const badge = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 0.35), garageBadgeMat);
          badge.position.set(cx, floorH - 1.2, cz + dirZ * (halfD + 0.1));
          scene.add(badge);
        });
      }
    }

    // Ramp 1 (Ground 0.05 -> Floor 1 4.20)
    const rampLen = 32;
    const ramp1H = floorH - 0.05;
    const ramp1Angle = Math.atan2(ramp1H, rampLen);
    const ramp1Hyp = Math.hypot(rampLen, ramp1H);
    const ramp1 = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.26, ramp1Hyp), concreteMat);
    ramp1.position.set(cx + 19.65, 0.05 + ramp1H * 0.5 - 0.13, cz);
    ramp1.rotation.x = -ramp1Angle;
    ramp1.receiveShadow = true;
    scene.add(ramp1);

    const r1InnerWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, floorH + 0.6, 31.2), wallMat);
    r1InnerWall.position.set(cx + 14.3, (floorH + 0.6) * 0.5, cz + 0.4);
    const r1OuterWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, floorH + 0.6, 31.2), wallMat);
    r1OuterWall.position.set(cx + 25.0, (floorH + 0.6) * 0.5, cz + 0.4);
    scene.add(r1InnerWall, r1OuterWall);
    addWorldCollider(cx + 14.3, cz + 0.4, 0.4, 15.6, 0, `${label} Ramp Wall`, 0, floorH + 0.9);
    addWorldCollider(cx + 25.0, cz + 0.4, 0.4, 15.6, 0, `${label} Ramp Wall`, 0, floorH + 0.9);

    // Ramp 2 (Floor 1 4.20 -> Roof 8.40)
    const ramp2Angle = Math.atan2(floorH, rampLen);
    const ramp2Hyp = Math.hypot(rampLen, floorH);
    const ramp2 = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.26, ramp2Hyp), concreteMat);
    ramp2.position.set(cx - 19.65, floorH * 1.5 - 0.13, cz);
    ramp2.rotation.x = ramp2Angle;
    ramp2.receiveShadow = true;
    scene.add(ramp2);

    const r2InnerWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, floorH + 0.6, 31.2), wallMat);
    r2InnerWall.position.set(cx - 14.3, floorH + (floorH + 0.6) * 0.5, cz - 0.4);
    const r2OuterWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, floorH + 0.6, 31.2), wallMat);
    r2OuterWall.position.set(cx - 25.0, floorH + (floorH + 0.6) * 0.5, cz - 0.4);
    scene.add(r2InnerWall, r2OuterWall);
    addWorldCollider(cx - 14.3, cz - 0.4, 0.4, 15.6, 0, `${label} Upper Ramp Wall`, floorH - 0.2, floorH * 2 + 0.9);
    addWorldCollider(cx - 25.0, cz - 0.4, 0.4, 15.6, 0, `${label} Upper Ramp Wall`, floorH - 0.2, floorH * 2 + 0.9);

    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.8, 4.2, 0.8), wallMat);
    pylon.position.set(cx, levels * floorH + 1.8, cz - halfD + 1.2);
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 0.5), neonMat);
    signBox.position.set(cx, levels * floorH + 3.8, cz - halfD + 1.2);
    scene.add(pylon, signBox);
  };

  const addSlopedLotApron = (cx: number, cz: number, width: number, span: number, axis: 'NS' | 'EW', dirSign: 1 | -1) => {
    const rise = 0.175;
    const hyp = Math.hypot(span, rise);
    const ang = Math.atan2(rise, span);
    const geo = axis === 'NS' ? new THREE.BoxGeometry(width, 0.12, hyp) : new THREE.BoxGeometry(hyp, 0.12, width);
    const m = new THREE.Mesh(geo, plainRoadMat);
    m.position.set(cx, 0.025 + rise * 0.5 - 0.055, cz);
    if (axis === 'NS') m.rotation.x = dirSign * ang;
    else m.rotation.z = -dirSign * ang;
    m.receiveShadow = true;
    scene.add(m);
  };

  const buildOpenAirCarPark = (bx: number, bz: number, label: string) => {
    const lot = new THREE.Mesh(new THREE.BoxGeometry(82, 0.08, 82), plainRoadMat);
    lot.position.set(bx, 0.17, bz);
    lot.receiveShadow = true;
    scene.add(lot);
    addSlopedLotApron(bx, bz - 45.5, 18, 9.0, 'NS', 1);
    addSlopedLotApron(bx, bz + 45.5, 18, 9.0, 'NS', -1);

    for (let x = -28; x <= 28; x += 28) {
      for (let z = -28; z <= 28; z += 7) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 0.18), whiteLineMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(bx + x, 0.22, bz + z);
        scene.add(stripe);
        if (z < 26) {
          parkingSlots.push({
            x: bx + x,
            y: 0.20,
            z: bz + z + 3.5,
            yaw: x >= 0 ? -Math.PI / 2 : Math.PI / 2,
            zone: label,
          });
        }
      }
    }

    const booth = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 3.2, 4.2),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.35 })
    );
    booth.position.set(bx - 32, 1.80, bz - 32);
    scene.add(booth);
    addWorldCollider(bx - 32, bz - 32, 2.3, 2.3, 0, `${label} Booth`);
  };

  const buildFuelStation = (fx: number, fz: number, label: string, openNorthTowardDirtRoad = false) => {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(38, 0.08, 32), plainRoadMat);
    pad.position.set(fx, 0.17, fz);
    pad.receiveShadow = true;
    scene.add(pad);
    if (openNorthTowardDirtRoad) {
      // Single clean entry apron between north pad edge (fz-16) and dirt road shoulder (z=-1075)
      addSlopedLotApron(fx, fz - 21.5, 22, 11.0, 'NS', -1);
    } else {
      // Connect Fuel Station to East/West avenue curb seamlessly
      addSlopedLotApron(fx, fz - 25.0, 22, 18.0, 'NS', 1);
      addSlopedLotApron(fx - 29.0, fz, 22, 20.0, 'EW', 1);
    }

    const canopyMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 });
    const trimAccent = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#991b1b', emissiveIntensity: 0.6 });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(22, 0.9, 14), canopyMat);
    canopy.position.set(fx, 5.4, fz);
    canopy.castShadow = !isSoftwareGl;
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(22.2, 0.35, 14.2), trimAccent);
    fascia.position.set(fx, 5.1, fz);
    scene.add(canopy, fascia);

    const evAccent = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.9 });
    const bayMark = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 10),
      new THREE.MeshBasicMaterial({ color: '#10b981', transparent: true, opacity: 0.22 })
    );
    bayMark.rotation.x = -Math.PI / 2;
    bayMark.position.set(fx, 0.22, fz);
    scene.add(bayMark);

    [-7, 7].forEach((px) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 5.0, 10), canopyMat);
      col.position.set(fx + px, 2.7, fz);
      scene.add(col);
      addWorldCollider(fx + px, fz, 0.5, 0.5, 0, `${label} Pillar`);
    });

    [-4, 4].forEach((px, idx) => {
      const pump = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.9), idx === 0 ? trimAccent : evAccent);
      pump.position.set(fx + px, 1.15, fz);
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.55, 0.96),
        new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: '#38bdf8', emissiveIntensity: 0.8 })
      );
      screen.position.set(fx + px, 1.45, fz);
      scene.add(pump, screen);
      addWorldCollider(fx + px, fz, 0.7, 0.7, 0, `${label} Pump`);
    });

    const shopZ = openNorthTowardDirtRoad ? fz + 14 : fz - 14;
    const shop = new THREE.Mesh(new THREE.BoxGeometry(18, 4.6, 10), getBuildingMaterial(0));
    shop.position.set(fx, 2.50, shopZ);
    shop.castShadow = !isSoftwareGl;
    scene.add(shop);
    addWorldCollider(fx, shopZ, 9.2, 5.2, 0, `${label} Store`);
  };

  const buildSupermarket = (bx: number, bz: number) => {
    const hall = new THREE.Mesh(
      new THREE.BoxGeometry(58, 9.5, 42),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5 })
    );
    hall.position.set(bx, 4.95, bz - 12);
    hall.castShadow = !isSoftwareGl;
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(24, 2.4, 0.8),
      new THREE.MeshStandardMaterial({ color: '#a855f7', emissive: '#7e22ce', emissiveIntensity: 1.2 })
    );
    sign.position.set(bx, 8.6, bz + 9.2);
    scene.add(hall, sign);
    addWorldCollider(bx, bz - 12, 29.5, 21.5, 0, 'Metro Supermarket');

    const lot = new THREE.Mesh(new THREE.BoxGeometry(74, 0.08, 30), plainRoadMat);
    lot.position.set(bx, 0.17, bz + 26);
    scene.add(lot);
    addSlopedLotApron(bx, bz + 45.5, 22, 9.0, 'NS', -1);
    for (let x = -28; x <= 28; x += 8) {
      parkingSlots.push({ x: bx + x, y: 0.20, z: bz + 26, yaw: 0, zone: 'Metro Supermarket Lot' });
    }
  };

  const buildHospital = (bx: number, bz: number) => {
    const mainWing = new THREE.Mesh(
      new THREE.BoxGeometry(52, 22, 36),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35 })
    );
    mainWing.position.set(bx, 11.2, bz);
    mainWing.castShadow = !isSoftwareGl;
    const crossMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 1.2 });
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(2.2, 7.5, 0.6), crossMat);
    crossV.position.set(bx, 16, bz - 18.2);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(7.5, 2.2, 0.6), crossMat);
    crossH.position.set(bx, 16, bz - 18.2);
    scene.add(mainWing, crossV, crossH);
    addWorldCollider(bx, bz, 26.5, 18.5, 0, 'St. Jude Hospital');
  };

  const buildApexHQ = (hx: number, hz: number) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(36, 14, 28), getBuildingMaterial(2));
    base.position.set(hx, 7.2, hz);
    base.castShadow = !isSoftwareGl;
    const glassFront = new THREE.Mesh(
      new THREE.BoxGeometry(26, 8.5, 0.8),
      new THREE.MeshPhysicalMaterial({ color: '#38bdf8', roughness: 0.1, metalness: 0.3, clearcoat: 1 })
    );
    glassFront.position.set(hx, 4.8, hz + 14.1);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(18, 2.2, 0.8),
      new THREE.MeshStandardMaterial({ color: '#f43f5e', emissive: '#e11d48', emissiveIntensity: 1.3 })
    );
    sign.position.set(hx, 12.2, hz + 14.3);
    scene.add(base, glassFront, sign);
    addWorldCollider(hx, hz, 18.5, 14.5, 0, 'APEX Tuning HQ');
  };

  const buildPolicePrecinct = (px: number, pz: number) => {
    // U-shaped 0.20m sidewalk wings wrapping the flush ground courtyard apron
    const westWing = new THREE.Mesh(new THREE.BoxGeometry(24, 0.20, 32), sidewalkMat);
    westWing.position.set(px - 38, 0.10, pz - 34);
    const eastWing = new THREE.Mesh(new THREE.BoxGeometry(24, 0.20, 32), sidewalkMat);
    eastWing.position.set(px + 38, 0.10, pz - 34);
    const northDeck = new THREE.Mesh(new THREE.BoxGeometry(100, 0.20, 68), sidewalkMat);
    northDeck.position.set(px, 0.10, pz + 16);
    westWing.receiveShadow = true;
    eastWing.receiveShadow = true;
    northDeck.receiveShadow = true;
    scene.add(westWing, eastWing, northDeck);

    // Granite courtyard apron extending south to Westside avenue (z = pz - 50)
    const apron = new THREE.Mesh(new THREE.BoxGeometry(52, 0.04, 32), plainRoadMat);
    apron.position.set(px, 0.02, pz - 34);
    apron.receiveShadow = true;
    scene.add(apron);

    const stoneMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.62 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.52 });
    const policeBlueMat = new THREE.MeshStandardMaterial({
      color: '#3b82f6',
      emissive: '#2563eb',
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });

    // Main precinct wing + command tower
    const mainHall = new THREE.Mesh(new THREE.BoxGeometry(48, 12.5, 28), stoneMat);
    mainHall.position.set(px, 6.4, pz + 10);
    mainHall.castShadow = !isSoftwareGl;
    mainHall.receiveShadow = true;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(20, 9, 18), getBuildingMaterial(3));
    tower.position.set(px, 17.0, pz + 12);
    tower.castShadow = !isSoftwareGl;

    // Glass entrance lobby + blue Police fascia
    const lobbyGlass = new THREE.Mesh(
      new THREE.BoxGeometry(22, 6.2, 0.8),
      new THREE.MeshPhysicalMaterial({
        color: '#60a5fa',
        emissive: '#1e40af',
        emissiveIntensity: 0.6,
        roughness: 0.14,
        metalness: 0.2,
        clearcoat: 0.9,
      })
    );
    lobbyGlass.position.set(px, 3.6, pz - 4.1);

    // Canvas POLICE sign board
    let signTex: THREE.Texture;
    if (typeof document === 'undefined') {
      signTex = createHeadlessFlatTexture(9, 21, 47);
    } else {
      const signCanvas = document.createElement('canvas');
      signCanvas.width = 512;
      signCanvas.height = 128;
      const sCtx = signCanvas.getContext('2d')!;
      sCtx.fillStyle = '#09152f';
      sCtx.fillRect(0, 0, 512, 128);
      sCtx.strokeStyle = '#60a5fa';
      sCtx.lineWidth = 8;
      sCtx.strokeRect(6, 6, 500, 116);
      sCtx.fillStyle = '#f8fafc';
      sCtx.font = '900 58px sans-serif';
      sCtx.textAlign = 'center';
      sCtx.textBaseline = 'middle';
      sCtx.fillText('METRO POLICE', 256, 66);
      signTex = new THREE.CanvasTexture(signCanvas);
      signTex.colorSpace = THREE.SRGBColorSpace;
    }
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(22, 3.4, 0.6), signMat);
    signBoard.position.set(px, 10.6, pz - 4.4);
    const roofBeaconBar = new THREE.Mesh(new THREE.BoxGeometry(26, 0.45, 0.5), policeBlueMat);
    roofBeaconBar.position.set(px, 12.9, pz - 4.1);

    // Covered sally-port bay canopy beside courtyard
    const sallyRoof = new THREE.Mesh(new THREE.BoxGeometry(18, 0.65, 14), trimMat);
    sallyRoof.position.set(px + 28, 4.6, pz - 16);
    [-1, 1].forEach((sx) => {
      [-1, 1].forEach((sz) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 4.4, 10), trimMat);
        col.position.set(px + 28 + sx * 7.8, 2.3, pz - 16 + sz * 5.8);
        scene.add(col);
        addWorldCollider(px + 28 + sx * 7.8, pz - 16 + sz * 5.8, 0.42, 0.42, 0, 'Precinct Canopy Column');
      });
    });

    // Rooftop Helipad H circle
    const heliRing = new THREE.Mesh(new THREE.RingGeometry(4.8, 5.6, 28), policeBlueMat);
    heliRing.rotation.x = -Math.PI / 2;
    heliRing.position.set(px, 21.56, pz + 12);

    // Security bollards lining lobby front
    for (let bxOff = -12; bxOff <= 12; bxOff += 6) {
      const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 1.1, 10), poleMat);
      bol.position.set(px + bxOff, 0.72, pz - 16);
      scene.add(bol);
      addWorldCollider(px + bxOff, pz - 16, 0.34, 0.34, 0, 'Precinct Bollard');
    }

    scene.add(mainHall, tower, lobbyGlass, signBoard, roofBeaconBar, sallyRoof, heliRing);
    addWorldCollider(px, pz + 10, 24.4, 14.4, 0, 'Metro Police Precinct');
  };

  const buildParkBlock = (bx: number, bz: number) => {
    const pond = new THREE.Mesh(
      new THREE.CylinderGeometry(14, 14, 0.16, 28),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.15, metalness: 0.35 })
    );
    pond.position.set(bx, 0.30, bz);
    scene.add(pond);

    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 });
    const offsets = [
      [-28, -28], [-28, 28], [28, -28], [28, 28],
      [-32, 0], [32, 0], [0, -32], [0, 32],
    ];
    offsets.forEach(([ox, oz]) => {
      const tx = bx + ox;
      const tz = bz + oz;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 3.2, 8), trunkMat);
      trunk.position.set(tx, 1.85, tz);
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5.2, 8), leafMat);
      canopy.position.set(tx, 5.0, tz);
      canopy.castShadow = !isSoftwareGl;
      scene.add(trunk, canopy);
      addWorldCollider(tx, tz, 0.7, 0.7, 0, 'Park Tree');
    });
  };

  // 12 Claimable Suburban Residences with 4-Bay Concrete Driveways & Hillside Stone Plinths
  const houses = computeSuburbHouses();
  const houseBeacons = new Map<string, THREE.MeshBasicMaterial>();
  const buildSuburbanNeighborhood = () => {
    const plinthMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.88 });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.78 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.72 });
    const garageDoorMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.35, roughness: 0.42 });
    const windowGlowMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#f59e0b',
      emissiveIntensity: 0.65,
      roughness: 0.25,
    });
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 });

    houses.forEach((h, idx) => {
      const bp = SUBURB_HOUSE_BLUEPRINTS[idx];
      const roofMat = new THREE.MeshStandardMaterial({ color: bp.accentHex, roughness: 0.72 });
      const rotY = h.rotY;
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);

      // 4-bay concrete driveway pad graded cleanly level with road edge + seamless grass slope aprons
      const padH = 0.16;
      const padMesh = new THREE.Mesh(new THREE.BoxGeometry(13.6, padH, 16.0), sidewalkMat);
      padMesh.position.set(h.drivewayX, h.drivewayY - padH * 0.5, h.drivewayZ);
      padMesh.rotation.y = rotY;
      padMesh.receiveShadow = true;

      // Sloped turf aprons on left, right, and front edges so zero vertical drop walls exist
      const apronMat = grassMat;
      const apronL = new THREE.Mesh(new THREE.BoxGeometry(1.2, padH * 0.8, 16.2), apronMat);
      apronL.position.set(h.drivewayX - cosR * 7.4, h.drivewayY - padH * 0.6, h.drivewayZ + sinR * 7.4);
      apronL.rotation.y = rotY;
      const apronR = new THREE.Mesh(new THREE.BoxGeometry(1.2, padH * 0.8, 16.2), apronMat);
      apronR.position.set(h.drivewayX + cosR * 7.4, h.drivewayY - padH * 0.6, h.drivewayZ - sinR * 7.4);
      apronR.rotation.y = rotY;

      const apronFront = new THREE.Mesh(new THREE.BoxGeometry(14.0, padH * 0.8, 1.2), apronMat);
      apronFront.position.set(h.drivewayX - sinR * 8.4, h.drivewayY - padH * 0.6, h.drivewayZ - cosR * 8.4);
      apronFront.rotation.y = rotY;

      scene.add(padMesh, apronL, apronR, apronFront);

      // Paint 4 subtle bay borders on the driveway
      h.carSlots.forEach((slot) => {
        const bayLine = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5.0), whiteLineMat);
        bayLine.rotation.x = -Math.PI / 2;
        bayLine.rotation.z = -slot.yaw;
        bayLine.position.set(slot.x, slot.y + 0.02, slot.z);
        bayLine.scale.set(0.06, 1, 1);
        const bayTop = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.14), whiteLineMat);
        bayTop.rotation.x = -Math.PI / 2;
        bayTop.rotation.z = -slot.yaw;
        bayTop.position.set(slot.x - Math.sin(slot.yaw) * 2.4, slot.y + 0.02, slot.z - Math.cos(slot.yaw) * 2.4);
        scene.add(bayLine, bayTop);
      });

      // Glowing Property Claim Beacon post on driveway corner
      const beaconMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
      houseBeacons.set(h.id, beaconMat);
      const bX = h.drivewayX - cosR * 7.2 - sinR * 5.8;
      const bZ = h.drivewayZ + sinR * 7.2 - cosR * 5.8;
      const bPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.2, 8), poleMat);
      bPost.position.set(bX, h.drivewayY + 1.1, bZ);
      const bOrb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), beaconMat);
      bOrb.position.set(bX, h.drivewayY + 2.35, bZ);
      scene.add(bPost, bOrb);
      addWorldCollider(bX, bZ, 0.35, 0.35, 0, 'Property Sign', h.drivewayY - 1, h.drivewayY + 2.6);

      // Deep stone hillside plinth under house (sample all 4 rotated corners so zero corner floats)
      const hw = 6.2;
      const hd = 5.0;
      let minCornerY = h.houseY;
      [
        [-hw, -hd],
        [hw, -hd],
        [-hw, hd],
        [hw, hd],
      ].forEach(([lx, lz]) => {
        const wx = h.houseX + lx * cosR + lz * sinR;
        const wz = h.houseZ - lx * sinR + lz * cosR;
        const cy = WorldElevation.getTerrainHeight(wx, wz);
        if (cy < minCornerY) minCornerY = cy;
      });
      const baseTop = h.houseY + 0.32;
      const baseBot = minCornerY - 2.2;
      const plinthH = baseTop - baseBot;

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(12.4, plinthH, 10.0), plinthMat);
      plinth.position.set(h.houseX, baseBot + plinthH * 0.5, h.houseZ);
      plinth.rotation.y = rotY;
      plinth.receiveShadow = true;

      const houseGrp = new THREE.Group();
      houseGrp.position.set(h.houseX, baseTop, h.houseZ);
      houseGrp.rotation.y = rotY;

      const isCoastalModern = h.id.startsWith('bayview_') || h.id.startsWith('northshore_');
      if (isCoastalModern) {
        // Contemporary Coastal Suburbs (Bayview Terraces & Northshore Dunes): cantilevered flat decks, glass curtain walls & cedar louvers
        const stuccoMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 });
        const cedarMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.72 });
        const charcoalRoofMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.48, metalness: 0.35 });
        const coastalGlassMat = new THREE.MeshPhysicalMaterial({
          color: '#38bdf8',
          emissive: '#0c4a6e',
          emissiveIntensity: 0.55,
          roughness: 0.12,
          metalness: 0.22,
          clearcoat: 0.9,
        });

        const lowerWing = new THREE.Mesh(new THREE.BoxGeometry(12.6, 3.3, 9.8), stuccoMat);
        lowerWing.position.set(0, 1.65, 0);
        lowerWing.castShadow = !isSoftwareGl;
        lowerWing.receiveShadow = true;

        const upperCantilever = new THREE.Mesh(new THREE.BoxGeometry(9.2, 3.0, 7.6), cedarMat);
        upperCantilever.position.set(1.4, 4.8, -0.6);
        upperCantilever.castShadow = !isSoftwareGl;

        const lowerOverhang = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.38, 11.2), charcoalRoofMat);
        lowerOverhang.position.set(0, 3.35, -0.3);
        const upperRoof = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.36, 9.0), roofMat);
        upperRoof.position.set(1.4, 6.45, -0.6);

        // Modern frosted-slat double garage door & entry portal
        const gDoor = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.5, 0.18), coastalGlassMat);
        gDoor.position.set(-2.6, 1.35, -4.92);
        const entryPortal = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.8, 0.20), cedarMat);
        entryPortal.position.set(3.4, 1.45, -4.92);

        // Wrap-around glass window ribbon + balcony glass rail
        const upperGlass = new THREE.Mesh(new THREE.BoxGeometry(7.6, 2.1, 7.8), coastalGlassMat);
        upperGlass.position.set(1.4, 4.85, -0.6);
        const balconyRail = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.9, 0.14), coastalGlassMat);
        balconyRail.position.set(-3.6, 3.9, -4.7);

        houseGrp.add(lowerWing, upperCantilever, lowerOverhang, upperRoof, gDoor, entryPortal, upperGlass, balconyRail);
        scene.add(plinth, houseGrp);
        addWorldCollider(h.houseX, h.houseZ, 6.4, 5.2, rotY, h.name, baseBot, baseTop + 9);

        // Coastal Palm Trees flanking modern villas
        const palmLeafMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.72 });
        [-8.6, 8.6].forEach((txOff) => {
          const tx = h.houseX + txOff * cosR;
          const tz = h.houseZ - txOff * sinR;
          const ty = WorldElevation.getTerrainHeight(tx, tz);
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 5.4, 8), trunkMat);
          trunk.position.set(tx, ty + 2.7, tz);
          const crown = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.8, 7), palmLeafMat);
          crown.position.set(tx, ty + 5.7, tz);
          crown.rotation.z = Math.PI;
          scene.add(trunk, crown);
          addWorldCollider(tx, tz, 0.55, 0.55, 0, 'Coastal Palm', ty - 1, ty + 6.5);
        });
      } else {
        const mainBody = new THREE.Mesh(new THREE.BoxGeometry(12.0, 5.4, 9.6), wallMat);
        mainBody.position.set(0, 2.7, 0);
        mainBody.castShadow = !isSoftwareGl;
        mainBody.receiveShadow = true;

        const roof = new THREE.Mesh(new THREE.ConeGeometry(8.8, 3.4, 4), roofMat);
        roof.position.set(0, 7.1, 0);
        roof.rotation.y = Math.PI / 4;

        // Double garage door & porch facing the driveway (-Z in local house frame)
        const gDoor = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.6, 0.16), garageDoorMat);
        gDoor.position.set(-2.4, 1.35, -4.82);
        const entryDoor = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.3, 0.18), trimMat);
        entryDoor.position.set(3.2, 1.2, -4.82);
        const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.24, 1.6), roofMat);
        porchRoof.position.set(3.2, 2.8, -5.4);

        // Warm windows front & back
        [-2.4, 3.2].forEach((wx) => {
          const wFront = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.2, 0.14), windowGlowMat);
          wFront.position.set(wx, 3.9, -4.82);
          const wBack = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 0.14), windowGlowMat);
          wBack.position.set(wx, 2.9, 4.82);
          houseGrp.add(wFront, wBack);
        });

        houseGrp.add(mainBody, roof, gDoor, entryDoor, porchRoof);
        scene.add(plinth, houseGrp);
        addWorldCollider(h.houseX, h.houseZ, 6.2, 5.0, rotY, h.name, baseBot, baseTop + 10);

        // Flanking yard pine trees with solid trunk colliders
        [-8.6, 8.6].forEach((txOff) => {
          const tx = h.houseX + txOff * cosR;
          const tz = h.houseZ - txOff * sinR;
          const ty = WorldElevation.getTerrainHeight(tx, tz);
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 3.0, 8), trunkMat);
          trunk.position.set(tx, ty + 1.5, tz);
          const canopy = new THREE.Mesh(new THREE.ConeGeometry(2.4, 5.0, 8), leafMat);
          canopy.position.set(tx, ty + 4.4, tz);
          scene.add(trunk, canopy);
          addWorldCollider(tx, tz, 0.65, 0.65, 0, 'Suburban Pine', ty - 1, ty + 6);
        });
      }
    });
  };
  buildSuburbanNeighborhood();

  const buildSkyscraperBlock = (bx: number, bz: number) => {
    const seed = Math.abs(bx * 7 + bz * 13);
    const isOuterRing = Math.abs(bx) === 300 || Math.abs(bz) === 300;
    const subOffsets = [
      [-23, -23],
      [23, -23],
      [-23, 23],
      [23, 23],
    ];
    subOffsets.forEach(([ox, oz], idx) => {
      const h = isOuterRing
        ? 9 + ((seed + idx * 11) % 10)
        : 24 + ((seed + idx * 17) % 44);
      const w = 28 + ((seed + idx * 5) % 8);
      const d = 28 + ((seed + idx * 9) % 8);
      const x = bx + ox;
      const z = bz + oz;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), getBuildingMaterial(seed + idx));
      tower.position.set(x, h * 0.5 + 0.24, z);
      tower.castShadow = !isSoftwareGl;
      tower.receiveShadow = true;
      scene.add(tower);

      const crown = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.65, 3.4, d * 0.65),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4, metalness: 0.6 })
      );
      crown.position.set(x, h + 1.9, z);
      scene.add(crown);
      addWorldCollider(x, z, w * 0.5 + 0.2, d * 0.5 + 0.2, 0, 'Skyscraper');
    });
  };

  const blockCenters = [-300, -180, -60, 60, 180, 300];
  const blockSize = 100;
  blockCenters.forEach((bx) => {
    blockCenters.forEach((bz) => {
      const isCenterQuad = Math.abs(bx) === 60 && Math.abs(bz) === 60;
      const isPark = (bx === -60 && bz === 60) || (bx === 180 && bz === -180);
      const isSuburbHill = Math.abs(bx) === 300 && Math.abs(bz) === 300;
      const isGarageBlock = (bx === 60 && bz === 60) || (bx === 180 && bz === -60);

      if (isCenterQuad && !isGarageBlock) {
        const signX = Math.sign(bx);
        const signZ = Math.sign(bz);
        const rbR = 28.0;
        const innerEdge = 10.0;
        const outerEdge = 110.0;
        const arcStart = Math.sqrt(rbR * rbR - innerEdge * innerEdge);
        const angA = Math.atan2(signZ * arcStart, signX * innerEdge);
        const angB = Math.atan2(signZ * innerEdge, signX * arcStart);

        let deltaAng = angA - angB;
        while (deltaAng > Math.PI) deltaAng -= Math.PI * 2;
        while (deltaAng < -Math.PI) deltaAng += Math.PI * 2;

        const shape = new THREE.Shape();
        shape.moveTo(signX * innerEdge, signZ * arcStart);
        shape.lineTo(signX * innerEdge, signZ * outerEdge);
        shape.lineTo(signX * outerEdge, signZ * outerEdge);
        shape.lineTo(signX * outerEdge, signZ * innerEdge);
        shape.lineTo(signX * arcStart, signZ * innerEdge);
        const arcSteps = 36;
        for (let k = 1; k <= arcSteps; k++) {
          const a = angB + deltaAng * (k / arcSteps);
          shape.lineTo(Math.cos(a) * rbR, Math.sin(a) * rbR);
        }
        shape.closePath();

        const extGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.20, bevelEnabled: false });
        extGeo.rotateX(Math.PI / 2);
        const slab = new THREE.Mesh(extGeo, sidewalkMat);
        slab.position.set(0, 0.20, 0);
        slab.receiveShadow = true;
        scene.add(slab);

        if (isPark) {
          const parkRbR = rbR + 5.0;
          const pIn = innerEdge + 5.0;
          const pOut = outerEdge - 5.0;
          const pArcStart = Math.sqrt(parkRbR * parkRbR - pIn * pIn);
          const pAngA = Math.atan2(signZ * pArcStart, signX * pIn);
          const pAngB = Math.atan2(signZ * pIn, signX * pArcStart);
          let pDelta = pAngA - pAngB;
          while (pDelta > Math.PI) pDelta -= Math.PI * 2;
          while (pDelta < -Math.PI) pDelta += Math.PI * 2;

          const parkShape = new THREE.Shape();
          parkShape.moveTo(signX * pIn, signZ * pArcStart);
          parkShape.lineTo(signX * pIn, signZ * pOut);
          parkShape.lineTo(signX * pOut, signZ * pOut);
          parkShape.lineTo(signX * pOut, signZ * pIn);
          parkShape.lineTo(signX * pArcStart, signZ * pIn);
          for (let k = 1; k <= arcSteps; k++) {
            const a = pAngB + pDelta * (k / arcSteps);
            parkShape.lineTo(Math.cos(a) * parkRbR, Math.sin(a) * parkRbR);
          }
          parkShape.closePath();

          const parkGeo = new THREE.ExtrudeGeometry(parkShape, { depth: 0.04, bevelEnabled: false });
          parkGeo.rotateX(Math.PI / 2);
          const parkLawn = new THREE.Mesh(parkGeo, grassMat);
          parkLawn.position.set(0, 0.24, 0);
          parkLawn.receiveShadow = true;
          scene.add(parkLawn);
        }

        const kerbOuterR = rbR + 0.55;
        const kerbInnerR = rbR - 0.05;
        const kerbShape = new THREE.Shape();
        kerbShape.moveTo(Math.cos(angA) * kerbOuterR, Math.sin(angA) * kerbOuterR);
        for (let k = 1; k <= arcSteps; k++) {
          const a = angA - deltaAng * (k / arcSteps);
          kerbShape.lineTo(Math.cos(a) * kerbOuterR, Math.sin(a) * kerbOuterR);
        }
        for (let k = 0; k <= arcSteps; k++) {
          const a = angB + deltaAng * (k / arcSteps);
          kerbShape.lineTo(Math.cos(a) * kerbInnerR, Math.sin(a) * kerbInnerR);
        }
        kerbShape.closePath();

        const kerbGeo = new THREE.ExtrudeGeometry(kerbShape, { depth: 0.24, bevelEnabled: false });
        kerbGeo.rotateX(Math.PI / 2);
        const kerbMesh = new THREE.Mesh(kerbGeo, curbMat);
        kerbMesh.position.set(0, 0.24, 0);
        kerbMesh.receiveShadow = true;
        scene.add(kerbMesh);
      } else if (!isSuburbHill && !isGarageBlock && !(bx === -180 && bz === 60)) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(blockSize, 0.20, blockSize), isPark ? grassMat : sidewalkMat);
        slab.position.set(bx, 0.10, bz);
        slab.receiveShadow = true;
        scene.add(slab);
      }

      if (isPark) {
        buildParkBlock(bx, bz);
      } else if (bx === 60 && bz === 60) {
        buildMultiStoreyGarage(WorldElevation.garages[0], 'Downtown Multi-Storey Garage');
      } else if (bx === 180 && bz === -60) {
        buildMultiStoreyGarage(WorldElevation.garages[1], 'Eastside Parking Garage');
      } else if (bx === -60 && bz === 180) {
        buildOpenAirCarPark(bx, bz, 'Central Park Car Park');
      } else if (bx === -180 && bz === 180) {
        buildOpenAirCarPark(bx, bz, 'Harbor Open Car Park');
      } else if (bx === -60 && bz === -180) {
        buildFuelStation(-68, -168, 'Fuel Station North');
      } else if (bx === 180 && bz === 180) {
        buildFuelStation(188, 168, 'Fuel Station South');
      } else if (bx === -180 && bz === -60) {
        buildSupermarket(bx, bz);
      } else if (bx === -180 && bz === 60) {
        buildPolicePrecinct(bx, bz);
      } else if (bx === 180 && bz === 60) {
        buildHospital(bx, bz);
      } else if (bx === 60 && bz === -60) {
        buildApexHQ(46, -46);
      } else if (isSuburbHill) {
        // Handled by expanded winding suburban road loops & claimable houses above
      } else {
        buildSkyscraperBlock(bx, bz);
      }
    });
  });

  // Civic Plaza Roundabout
  const rbOuter = new THREE.Mesh(new THREE.CylinderGeometry(28.05, 28.05, 0.055, 64), plainRoadMat);
  rbOuter.position.set(0, 0.030, 0);
  rbOuter.receiveShadow = true;
  scene.add(rbOuter);

  const rbOuterLine = new THREE.Mesh(new THREE.RingGeometry(25.6, 26.0, 64), whiteLineMat);
  rbOuterLine.rotation.x = -Math.PI / 2;
  rbOuterLine.position.set(0, 0.066, 0);
  scene.add(rbOuterLine);

  for (let a = 0; a < 32; a++) {
    const seg = new THREE.Mesh(
      new THREE.RingGeometry(18.85, 19.15, 4, 1, (a / 32) * Math.PI * 2, (Math.PI * 2) / 64),
      whiteLineMat
    );
    seg.rotation.x = -Math.PI / 2;
    seg.position.set(0, 0.066, 0);
    scene.add(seg);
  }

  const rbInnerLine = new THREE.Mesh(new THREE.RingGeometry(12.9, 13.3, 64), whiteLineMat);
  rbInnerLine.rotation.x = -Math.PI / 2;
  rbInnerLine.position.set(0, 0.066, 0);
  scene.add(rbInnerLine);

  const rbIsland = new THREE.Mesh(new THREE.CylinderGeometry(12.1, 12.6, 0.44, 48), curbMat);
  rbIsland.position.set(0, 0.22, 0);
  rbIsland.receiveShadow = true;
  scene.add(rbIsland);

  const rbPlanter = new THREE.Mesh(new THREE.CylinderGeometry(10.8, 10.8, 0.48, 48), grassMat);
  rbPlanter.position.set(0, 0.24, 0);
  scene.add(rbPlanter);

  const rbWater = new THREE.Mesh(
    new THREE.CylinderGeometry(9.2, 9.2, 0.54, 40),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.42, roughness: 0.14, metalness: 0.35 })
  );
  rbWater.position.set(0, 0.26, 0);
  scene.add(rbWater);

  const rbPedestal = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 1.8, 16), curbMat);
  rbPedestal.position.set(0, 1.1, 0);
  const rbSpire = new THREE.Mesh(
    new THREE.ConeGeometry(1.4, 7.5, 4),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.85, roughness: 0.15 })
  );
  rbSpire.position.set(0, 5.6, 0);
  scene.add(rbPedestal, rbSpire);
  addWorldCollider(0, 0, 12.1, 12.1, 0, 'Civic Plaza Fountain', -2, 40, 11.9);

  [-30.5, 30.5].forEach((arm) => {
    const yieldNS = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 0.65), whiteLineMat);
    yieldNS.rotation.x = -Math.PI / 2;
    yieldNS.position.set(arm > 0 ? 4.8 : -4.8, 0.04, arm);
    scene.add(yieldNS);

    const yieldEW = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 8.5), whiteLineMat);
    yieldEW.rotation.x = -Math.PI / 2;
    yieldEW.position.set(arm, 0.04, arm > 0 ? -4.8 : 4.8);
    scene.add(yieldEW);

    for (let s = -7.5; s <= 7.5; s += 2.5) {
      const cwA = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 3.0), crosswalkMat);
      cwA.rotation.x = -Math.PI / 2;
      cwA.position.set(s, 0.04, arm + Math.sign(arm) * 3.2);
      scene.add(cwA);

      const cwB = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.3), crosswalkMat);
      cwB.rotation.x = -Math.PI / 2;
      cwB.position.set(arm + Math.sign(arm) * 3.2, 0.04, s);
      scene.add(cwB);
    }
  });

  const minDistToSegs = (qx: number, qz: number, pts: ReadonlyArray<{ x: number; z: number }>) => {
    let bestSq = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i].x;
      const az = pts[i].z;
      const dx = pts[i + 1].x - ax;
      const dz = pts[i + 1].z - az;
      const lenSq = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((qx - ax) * dx + (qz - az) * dz) / lenSq));
      const cx = ax + dx * t;
      const cz = az + dz * t;
      const dSq = (qx - cx) * (qx - cx) + (qz - cz) * (qz - cz);
      if (dSq < bestSq) bestSq = dSq;
    }
    return Math.sqrt(bestSq);
  };

  const isExcludedLampPos = (px: number, pz: number): boolean => {
    if (Math.hypot(px, pz) < 31.5) return true;
    if (UNDER_HW_ROUNDABOUTS.some((rb) => Math.hypot(px - rb.cx, pz - rb.cz) <= rb.outerR + 2.5)) return true;
    // Grid intersection boxes & avenue asphalt
    if (ROAD_COORDS.some((rx) => Math.abs(px - rx) < 13.0) && ROAD_COORDS.some((rz) => Math.abs(pz - rz) < 13.0)) {
      return true;
    }
    if (Math.abs(pz) <= 372 && ROAD_COORDS.some((rx) => Math.abs(px - rx) < 9.5)) return true;
    if (Math.abs(px) <= 372 && ROAD_COORDS.some((rz) => Math.abs(pz - rz) < 9.5)) return true;
    // Central Beltway cardinal connectors
    if (Math.abs(px) < 9.5 && Math.abs(pz) <= HIGHWAY_COORD + 10) return true;
    if (Math.abs(pz) < 9.5 && Math.abs(px) <= HIGHWAY_COORD + 10) return true;
    // Outer North & Outer East avenues + stems
    if (Math.abs(pz - OUTER_NORTH_AVENUE_Z) < 9.5 && Math.abs(px) <= 372) return true;
    if (Math.abs(px - OUTER_EAST_AVENUE_X) < 9.5 && Math.abs(pz) <= 372) return true;
    if (pz >= OUTER_NORTH_AVENUE_Z - 12 && pz <= -355 && [-240, -120, 120, 240].some((cx) => Math.abs(px - cx) < 9.5)) {
      return true;
    }
    if (px >= 355 && px <= OUTER_EAST_AVENUE_X + 12 && [-240, -120, 120, 240].some((cz) => Math.abs(pz - cz) < 9.5)) {
      return true;
    }
    // Beltway highway deck
    const maxAbs = Math.max(Math.abs(px), Math.abs(pz));
    if (maxAbs >= HIGHWAY_COORD - 15.5 && maxAbs <= HIGHWAY_COORD + 15.5) return true;
    // Curved roads & elevated slip ramps
    if (CURVED_ROAD_SPECS.some((spec) => minDistToSegs(px, pz, spec.points) < spec.width * 0.5 + 0.95)) return true;
    if (HIGHWAY_SLIP_RAMPS.some((ramp) => minDistToSegs(px, pz, ramp.points) < ramp.width * 0.5 + 1.2)) return true;
    return false;
  };

  // Streetlamps on BOTH sides of grid avenues + Beltway Highway — ALL with real physical pole hitboxes!
  const addStreetLamp = (px: number, pz: number, armDirX: number, armDirZ: number) => {
    if (isExcludedLampPos(px, pz)) return;
    const terrainY = WorldElevation.getTerrainHeight(px, pz);
    const nearBeltway =
      Math.abs(Math.max(Math.abs(px), Math.abs(pz)) - HIGHWAY_COORD) < 22;
    const baseY = nearBeltway ? Math.max(terrainY, evalBeltwayElevation(px, pz) ?? 0) : terrainY;
    const armLen = Math.hypot(armDirX, armDirZ) || 1;
    const ux = armDirX / armLen;
    const uz = armDirZ / armLen;
    const armYaw = Math.atan2(ux, uz);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 6.4, 8), poleMat);
    post.position.set(px, baseY + 3.2, pz);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2.0), poleMat);
    arm.position.set(px + ux * 0.9, baseY + 6.3, pz + uz * 0.9);
    arm.rotation.y = armYaw;
    const bulbX = px + ux * 1.65;
    const bulbY = baseY + 6.22;
    const bulbZ = pz + uz * 1.65;
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.68), lampGlowMat);
    bulb.position.set(bulbX, bulbY, bulbZ);
    bulb.rotation.y = armYaw;
    scene.add(post, arm, bulb);
    streetLampLights.push(bulb);
    streetLampCoords.push({ x: bulbX, y: bulbY, z: bulbZ, groundY: baseY });
    addWorldCollider(px, pz, 0.28, 0.28, 0, 'Streetlamp', baseY, baseY + 6.4);
  };

  ROAD_COORDS.forEach((rc) => {
    for (let d = -330; d <= 330; d += 60) {
      if (Math.abs(d) < 35 && rc === 0) continue;
      if (ROAD_COORDS.some((cross) => Math.abs(d - cross) < 16)) continue;

      // NS Streetlamps (skip East flyover span on x=120 & North flyover crossing at z=-120)
      if (!(rc === 120 && Math.abs(d) < 82) && !isUnderNorthFlyoverSpan(rc + 10.8, d)) {
        addStreetLamp(rc + 10.8, d, -1, 0);
        addStreetLamp(rc - 10.8, d, 1, 0);
      }

      // EW Streetlamps (skip North flyover span on z=-120 & East flyover crossing at x=120)
      if (!(rc === -120 && Math.abs(d) < 82) && !isUnderEastFlyoverSpan(d, rc + 10.8)) {
        addStreetLamp(d, rc + 10.8, 0, -1);
        addStreetLamp(d, rc - 10.8, 0, 1);
      }
    }
  });

  // Beltway Highway Streetlamps (outer edges every 90m, set outside outer guardrail)
  for (let d = -360; d <= 360; d += 90) {
    if (ROAD_COORDS.some((rc) => Math.abs(d - rc) < 18)) continue;
    addStreetLamp(d, HIGHWAY_COORD + 17.0, 0, -1);
    addStreetLamp(d, -HIGHWAY_COORD - 17.0, 0, 1);
    addStreetLamp(HIGHWAY_COORD + 17.0, d, -1, 0);
    addStreetLamp(-HIGHWAY_COORD - 17.0, d, 1, 0);
  }

  // Road Signs (Speed Limit, Stop, Curve Chevron, Flyover Ramp, Roadworks Ahead) with pole hitboxes
  const signMaterials = {
    speed45: new THREE.MeshStandardMaterial({ map: createSignTexture('speed45'), roughness: 0.4 }),
    speed70: new THREE.MeshStandardMaterial({ map: createSignTexture('speed70'), roughness: 0.4 }),
    stop: new THREE.MeshStandardMaterial({ map: createSignTexture('stop'), roughness: 0.4 }),
    curve: new THREE.MeshStandardMaterial({ map: createSignTexture('curve'), roughness: 0.4 }),
    flyover: new THREE.MeshStandardMaterial({ map: createSignTexture('flyover'), roughness: 0.4 }),
    roadworks: new THREE.MeshStandardMaterial({ map: createSignTexture('roadworks'), roughness: 0.4 }),
  };

  const addRoadSign = (
    x: number,
    z: number,
    rotY: number,
    kind: keyof typeof signMaterials,
    scale = 1.0
  ) => {
    const baseY = WorldElevation.getTerrainHeight(x, z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 3.2, 8), poleMat);
    post.position.set(x, baseY + 1.6, z);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.05 * scale, 1.05 * scale, 0.08), signMaterials[kind]);
    plate.position.set(x, baseY + 2.75, z);
    plate.rotation.y = rotY;
    scene.add(post, plate);
    addWorldCollider(x, z, 0.25, 0.25, 0, 'Road Sign', baseY, baseY + 3.4);
  };

  // Speed limit & flyover warning signs
  addRoadSign(11.4, -36, 0, 'speed45');
  addRoadSign(-11.4, 36, Math.PI, 'speed45');
  addRoadSign(228, -HIGHWAY_COORD + 16.5, Math.PI / 2, 'speed70', 1.15);
  addRoadSign(-228, HIGHWAY_COORD - 16.5, -Math.PI / 2, 'speed70', 1.15);
  addRoadSign(HIGHWAY_COORD - 16.5, 228, 0, 'speed70', 1.15);
  addRoadSign(-HIGHWAY_COORD + 16.5, -228, Math.PI, 'speed70', 1.15);

  // Flyover approach signs
  addRoadSign(-84, -108.5, Math.PI / 2, 'flyover');
  addRoadSign(84, -131.5, -Math.PI / 2, 'flyover');
  addRoadSign(108.5, -84, 0, 'flyover');
  addRoadSign(131.5, 84, Math.PI, 'flyover');

  // Stop & curve chevron signs + streetlamps on scenic curves and expanded suburban roads
  CURVED_ROAD_SPECS.forEach((spec) => {
    if (!spec.isSuburbLoop && spec.id !== 'west_parkway') return;
    const step = Math.max(4, Math.floor(spec.points.length / 4));
    for (let i = step; i < spec.points.length - 2; i += step) {
      const p = spec.points[i];
      const next = spec.points[i + 1];
      let tx = next.x - p.x;
      let tz = next.z - p.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      const nx = -tz;
      const nz = tx;
      const off = spec.width * 0.5 + 1.35;
      addStreetLamp(p.x + nx * off, p.z + nz * off, -nx, -nz);
      if (i === step) {
        const sx = p.x - nx * off;
        const sz = p.z - nz * off;
        if (!isExcludedLampPos(sx, sz)) {
          addRoadSign(sx, sz, Math.atan2(tx, tz), 'curve', 1.0);
        }
      }
    }
  });
  [1, -1].forEach((sx) => {
    [1, -1].forEach((sz) => {
      addRoadSign(sx * 432, sz * 432, Math.atan2(-sx, -sz), 'curve', 1.25);
    });
  });

  // 3 Detailed Roadworks Construction Zones (barriers, cones, flashing beacons, machinery, warning signs)
  const coneMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.45 });
  const coneBaseMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.8 });
  const rwOrangeMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.45 });
  const rwWhiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 });
  const rwSteelMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.72, roughness: 0.42 });
  const rwEquipMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.35, metalness: 0.25 });

  const buildRoadworksZone = (zone: RoadworkZoneMeta) => {
    roadworkZones.push(zone);
    const isNS = zone.axis === 'NS';
    const laneCenter = zone.roadCoord + zone.closedLaneDir * (isNS ? 5.0 : 5.0);
    const uMid = (zone.minU + zone.maxU) * 0.5;
    const span = zone.maxU - zone.minU;

    // Steel trench plate on asphalt
    const plate = new THREE.Mesh(
      isNS ? new THREE.BoxGeometry(5.8, 0.08, span * 0.48) : new THREE.BoxGeometry(span * 0.48, 0.08, 5.8),
      rwSteelMat
    );
    plate.position.set(isNS ? laneCenter : uMid, 0.05, isNS ? uMid : laneCenter);
    scene.add(plate);

    // Tapered cones leading into closed lane + flanking cones
    for (let k = 0; k <= 5; k++) {
      const t = k / 5;
      const uCone = zone.minU - 10 + t * (span + 16);
      const sideCone = laneCenter - zone.closedLaneDir * 3.8;
      const cx = isNS ? sideCone : uCone;
      const cz = isNS ? uCone : sideCone;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.48), coneBaseMat);
      base.position.set(cx, 0.04, cz);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.72, 10), coneMat);
      cone.position.set(cx, 0.44, cz);
      scene.add(base, cone);
      addWorldCollider(cx, cz, 0.28, 0.28, 0, 'Traffic Cone', 0, 1.1);
    }

    // Striped concrete/plastic Jersey barriers along inner edge + end caps
    for (let b = -1; b <= 1; b++) {
      const uBar = uMid + b * (span * 0.30);
      const bx = isNS ? laneCenter - zone.closedLaneDir * 3.2 : uBar;
      const bz = isNS ? uBar : laneCenter - zone.closedLaneDir * 3.2;
      const bar = new THREE.Mesh(
        isNS ? new THREE.BoxGeometry(0.65, 0.92, 5.2) : new THREE.BoxGeometry(5.2, 0.92, 0.65),
        b % 2 === 0 ? rwOrangeMat : rwWhiteMat
      );
      bar.position.set(bx, 0.48, bz);
      scene.add(bar);
      addWorldCollider(bx, bz, isNS ? 0.42 : 2.65, isNS ? 2.65 : 0.42, 0, 'Roadwork Barrier', 0, 1.4);

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 8, 8),
        new THREE.MeshBasicMaterial({ color: '#f59e0b' })
      );
      beacon.position.set(bx, 1.06, bz);
      scene.add(beacon);
      roadworkBeacons.push(beacon);
    }

    // End barricade boards
    [-1, 1].forEach((endS) => {
      const uEnd = uMid + endS * (span * 0.46);
      const bx = isNS ? laneCenter : uEnd;
      const bz = isNS ? uEnd : laneCenter;
      const bar = new THREE.Mesh(
        isNS ? new THREE.BoxGeometry(5.4, 0.92, 0.65) : new THREE.BoxGeometry(0.65, 0.92, 5.4),
        rwOrangeMat
      );
      bar.position.set(bx, 0.48, bz);
      scene.add(bar);
      addWorldCollider(bx, bz, isNS ? 2.75 : 0.42, isNS ? 0.42 : 2.75, 0, 'Roadwork Barrier', 0, 1.4);
    });

    // Small utility roller / generator inside closed zone
    const eqX = isNS ? laneCenter : uMid;
    const eqZ = isNS ? uMid : laneCenter;
    const eq = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.65, 3.2), rwEquipMat);
    eq.position.set(eqX, 0.85, eqZ);
    eq.rotation.y = isNS ? 0 : Math.PI / 2;
    scene.add(eq);
    addWorldCollider(eqX, eqZ, isNS ? 1.25 : 1.75, isNS ? 1.75 : 1.25, 0, 'Roadwork Equipment', 0, 2.2);

    // Advance warning signs at both approaches
    addRoadSign(
      isNS ? zone.roadCoord + zone.closedLaneDir * 11.2 : zone.minU - 14,
      isNS ? zone.minU - 14 : zone.roadCoord + zone.closedLaneDir * 11.2,
      isNS ? Math.PI : -Math.PI / 2,
      'roadworks',
      1.15
    );
    addRoadSign(
      isNS ? zone.roadCoord + zone.closedLaneDir * 11.2 : zone.maxU + 14,
      isNS ? zone.maxU + 14 : zone.roadCoord + zone.closedLaneDir * 11.2,
      isNS ? 0 : Math.PI / 2,
      'roadworks',
      1.15
    );
  };

  // Outer North City Commercial Extension (z = OUTER_NORTH_AVENUE_Z, x in [-360..360]) & Outer East Boulevard (x = OUTER_EAST_AVENUE_X, z in [-360..360])
  const outerDashTransforms: Array<{ x: number; z: number; rotY: number }> = [];
  [1, -1].forEach((s) => {
    for (let u = 376; u <= HIGHWAY_COORD - 34; u += 18) {
      outerDashTransforms.push({ x: 0, z: s * u, rotY: 0 });
      outerDashTransforms.push({ x: s * u, z: 0, rotY: Math.PI / 2 });
    }
  });

  // Outer North Avenue (z = -460, x in [-360..360])
  const northOuterRoad = new THREE.Mesh(new THREE.PlaneGeometry(720, ROAD_WIDTH), roadMat);
  northOuterRoad.rotation.x = -Math.PI / 2;
  northOuterRoad.position.set(0, 0.024, OUTER_NORTH_AVENUE_Z);
  northOuterRoad.receiveShadow = true;
  scene.add(northOuterRoad);
  [-240, -120, 120, 240].forEach((cx) => {
    const stemLen = Math.abs(OUTER_NORTH_AVENUE_Z) - 360 - 10; // 90m
    const stem = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, stemLen), roadMat);
    stem.rotation.x = -Math.PI / 2;
    stem.position.set(cx, 0.024, -360 - stemLen * 0.5);
    stem.receiveShadow = true;
    scene.add(stem);
    for (let z = -378; z > OUTER_NORTH_AVENUE_Z + 12; z -= 18) {
      outerDashTransforms.push({ x: cx, z, rotY: 0 });
    }
  });
  for (let x = -345; x <= 345; x += 18) {
    if (Math.abs(x) > 14 && ![-240, -120, 120, 240].some((c) => Math.abs(x - c) < 14)) {
      outerDashTransforms.push({ x, z: OUTER_NORTH_AVENUE_Z, rotY: Math.PI / 2 });
    }
  }
  // Outer North Commercial Blocks & Mid-Rises
  [-300, -180, -60, 60, 180, 300].forEach((bx, bIdx) => {
    const padNorth = new THREE.Mesh(new THREE.BoxGeometry(98, 0.20, 74), sidewalkMat);
    padNorth.position.set(bx, 0.10, OUTER_NORTH_AVENUE_Z - 49);
    padNorth.receiveShadow = true;
    scene.add(padNorth);
    const padSouth = new THREE.Mesh(new THREE.BoxGeometry(98, 0.20, 78), sidewalkMat);
    padSouth.position.set(bx, 0.10, -408);
    padSouth.receiveShadow = true;
    scene.add(padSouth);
    if (bx === 180) {
      buildOpenAirCarPark(bx, OUTER_NORTH_AVENUE_Z - 48, 'Northgate Plaza Lot');
    } else {
      [-24, 24].forEach((ox, i) => {
        const h = 11 + ((Math.abs(bx) + i * 7 + bIdx * 3) % 14);
        const bldg = new THREE.Mesh(new THREE.BoxGeometry(32, h, 34), getBuildingMaterial(bIdx + i));
        bldg.position.set(bx + ox, h * 0.5 + 0.2, OUTER_NORTH_AVENUE_Z - 48);
        bldg.castShadow = !isSoftwareGl;
        bldg.receiveShadow = true;
        scene.add(bldg);
        addWorldCollider(bx + ox, OUTER_NORTH_AVENUE_Z - 48, 16.2, 17.2, 0, 'Northgate Commercial Building');

        const southBldg = new THREE.Mesh(new THREE.BoxGeometry(34, h * 0.85, 36), getBuildingMaterial(bIdx + i + 2));
        southBldg.position.set(bx + ox, h * 0.425 + 0.2, -408);
        southBldg.castShadow = !isSoftwareGl;
        scene.add(southBldg);
        addWorldCollider(bx + ox, -408, 17.2, 18.2, 0, 'Northgate Commercial Block');
      });
    }
    addStreetLamp(bx - 35, OUTER_NORTH_AVENUE_Z + 10.6, 0, -1);
    addStreetLamp(bx + 35, OUTER_NORTH_AVENUE_Z - 10.6, 0, 1);
  });

  // Outer East Ring Boulevard (x = 450, z in [-360..360]) — Part City (North) & Part Suburban Villas (South)
  const eastOuterRoad = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, 720), roadMat);
  eastOuterRoad.rotation.x = -Math.PI / 2;
  eastOuterRoad.position.set(OUTER_EAST_AVENUE_X, 0.024, 0);
  eastOuterRoad.receiveShadow = true;
  scene.add(eastOuterRoad);
  [-240, -120, 120, 240].forEach((cz) => {
    const stemLen = OUTER_EAST_AVENUE_X - 360 - 10; // 80m
    const stem = new THREE.Mesh(new THREE.PlaneGeometry(stemLen, ROAD_WIDTH), roadMat);
    stem.rotation.x = -Math.PI / 2;
    stem.position.set(360 + stemLen * 0.5, 0.024, cz);
    stem.receiveShadow = true;
    scene.add(stem);
    for (let x = 376; x < OUTER_EAST_AVENUE_X - 12; x += 18) {
      outerDashTransforms.push({ x, z: cz, rotY: Math.PI / 2 });
    }
  });
  for (let z = -345; z <= 345; z += 18) {
    if (Math.abs(z) > 14 && ![-240, -120, 120, 240].some((c) => Math.abs(z - c) < 14)) {
      outerDashTransforms.push({ x: OUTER_EAST_AVENUE_X, z, rotY: 0 });
    }
  }
  [-300, -180, -60, 60, 180, 300].forEach((bz, bIdx) => {
    const isSuburbanSouth = bz > 0;
    const padInner = new THREE.Mesh(new THREE.BoxGeometry(68, 0.20, 96), isSuburbanSouth ? grassMat : sidewalkMat);
    padInner.position.set(405, 0.10, bz);
    padInner.receiveShadow = true;
    scene.add(padInner);
    const padOuter = new THREE.Mesh(new THREE.BoxGeometry(78, 0.20, 96), isSuburbanSouth ? grassMat : sidewalkMat);
    padOuter.position.set(500, 0.10, bz);
    padOuter.receiveShadow = true;
    scene.add(padOuter);
    if (!isSuburbanSouth) {
      // North side: mixed urban commercial towers
      const h = 12 + ((Math.abs(bz) + bIdx * 9) % 16);
      const bA = new THREE.Mesh(new THREE.BoxGeometry(36, h, 44), getBuildingMaterial(bIdx + 1));
      bA.position.set(405, h * 0.5 + 0.2, bz);
      const bB = new THREE.Mesh(new THREE.BoxGeometry(38, h * 0.85, 44), getBuildingMaterial(bIdx + 3));
      bB.position.set(500, h * 0.425 + 0.2, bz);
      scene.add(bA, bB);
      addWorldCollider(405, bz, 18.2, 22.2, 0, 'Eastgate Office Block');
      addWorldCollider(500, bz, 19.2, 22.2, 0, 'Eastgate Retail Complex');
    } else {
      // South side: modern suburban townhouses along Outer East Avenue
      const thWallMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.72 });
      const thRoofMat = new THREE.MeshStandardMaterial({ color: bIdx % 2 === 0 ? '#0369a1' : '#0f766e', roughness: 0.65 });
      [-24, 24].forEach((oz) => {
        const home = new THREE.Mesh(new THREE.BoxGeometry(16, 5.2, 14), thWallMat);
        home.position.set(500, 2.8, bz + oz);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(12, 3.2, 4), thRoofMat);
        roof.position.set(500, 7.0, bz + oz);
        roof.rotation.y = Math.PI / 4;
        scene.add(home, roof);
        addWorldCollider(500, bz + oz, 8.2, 7.2, 0, 'Eastgate Townhouse');
      });
    }
    addStreetLamp(OUTER_EAST_AVENUE_X - 10.6, bz, 1, 0);
    addStreetLamp(OUTER_EAST_AVENUE_X + 10.6, bz, -1, 0);
  });

  // Apex International Airport (runway, parallel taxiway, tarmac apron, terminal, ATC tower, hangars & perimeter)
  const buildAirportComplex = () => {
    const azW = AIRPORT_ZONE.maxX - AIRPORT_ZONE.minX;
    const azD = AIRPORT_ZONE.maxZ - AIRPORT_ZONE.minZ;
    const tarmac = new THREE.Mesh(new THREE.BoxGeometry(azW, 0.08, azD), plainRoadMat);
    tarmac.position.set(AIRPORT_ZONE.centerX, 0.01, AIRPORT_ZONE.centerZ);
    tarmac.receiveShadow = true;
    scene.add(tarmac);

    // Terminal Access Road connecting (120, 360) directly south to Airport Terminal Apron
    const accRoad = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, 32), roadMat);
    accRoad.rotation.x = -Math.PI / 2;
    accRoad.position.set(AIRPORT_ZONE.accessRoadX, 0.024, 372);
    accRoad.receiveShadow = true;
    scene.add(accRoad);

    // Main Runway (09R / 27L) — asphalt strip with piano-key threshold markings, centerline dashes & runway lights
    const rwLen = AIRPORT_ZONE.runwayMaxX - AIRPORT_ZONE.runwayMinX; // 270m
    const rwMidX = (AIRPORT_ZONE.runwayMinX + AIRPORT_ZONE.runwayMaxX) * 0.5;
    const runway = new THREE.Mesh(new THREE.PlaneGeometry(rwLen, 24), roadMat);
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(rwMidX, 0.056, AIRPORT_ZONE.runwayZ);
    runway.receiveShadow = true;
    scene.add(runway);

    // Threshold piano keys & centerline dashes
    [-1, 1].forEach((endDir) => {
      const threshX = endDir < 0 ? AIRPORT_ZONE.runwayMinX + 7 : AIRPORT_ZONE.runwayMaxX - 7;
      for (let kz = -9; kz <= 9; kz += 3) {
        const keyBar = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 1.4), crosswalkMat);
        keyBar.rotation.x = -Math.PI / 2;
        keyBar.position.set(threshX, 0.068, AIRPORT_ZONE.runwayZ + kz);
        scene.add(keyBar);
      }
    });
    for (let dx = AIRPORT_ZONE.runwayMinX + 20; dx <= AIRPORT_ZONE.runwayMaxX - 20; dx += 16) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(9.0, 0.65), crosswalkMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(dx, 0.068, AIRPORT_ZONE.runwayZ);
      scene.add(dash);
    }
    const edgeLightMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
    const blueTaxiLightMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    for (let lx = AIRPORT_ZONE.runwayMinX + 6; lx <= AIRPORT_ZONE.runwayMaxX - 6; lx += 24) {
      [-12.4, 12.4].forEach((oz) => {
        const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.28, 8), edgeLightMat);
        bulb.position.set(lx, 0.14, AIRPORT_ZONE.runwayZ + oz);
        scene.add(bulb);
      });
    }

    // Parallel Taxiway (z = 454) + yellow centerline + cross-links to runway & apron
    const taxiway = new THREE.Mesh(new THREE.PlaneGeometry(rwLen, 12), plainRoadMat);
    taxiway.rotation.x = -Math.PI / 2;
    taxiway.position.set(rwMidX, 0.056, AIRPORT_ZONE.taxiwayZ);
    scene.add(taxiway);
    const taxiLine = new THREE.Mesh(new THREE.PlaneGeometry(rwLen - 8, 0.45), lineMat);
    taxiLine.rotation.x = -Math.PI / 2;
    taxiLine.position.set(rwMidX, 0.066, AIRPORT_ZONE.taxiwayZ);
    scene.add(taxiLine);
    [AIRPORT_ZONE.runwayMinX + 18, rwMidX, AIRPORT_ZONE.runwayMaxX - 18].forEach((cx) => {
      const link = new THREE.Mesh(new THREE.PlaneGeometry(11, 44), plainRoadMat);
      link.rotation.x = -Math.PI / 2;
      link.position.set(cx, 0.055, (AIRPORT_ZONE.runwayZ + AIRPORT_ZONE.taxiwayZ) * 0.5);
      scene.add(link);
      const tBulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 6), blueTaxiLightMat);
      tBulb.position.set(cx - 5.8, 0.15, AIRPORT_ZONE.taxiwayZ + 6.2);
      scene.add(tBulb);
    });

    // Terminal Concourse Building, Glass Curtain Wall & Jetbridges
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.45,
      roughness: 0.12,
      metalness: 0.25,
      clearcoat: 0.9,
    });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35, metalness: 0.4 });
    const darkRoofMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.5 });
    const termW = 86;
    const termD = 22;
    const terminal = new THREE.Mesh(new THREE.BoxGeometry(termW, 11.5, termD), steelMat);
    terminal.position.set(AIRPORT_ZONE.terminalX, 5.8, AIRPORT_ZONE.terminalZ);
    terminal.castShadow = !isSoftwareGl;
    const termRoof = new THREE.Mesh(new THREE.BoxGeometry(termW + 4, 1.4, termD + 4), darkRoofMat);
    termRoof.position.set(AIRPORT_ZONE.terminalX, 12.1, AIRPORT_ZONE.terminalZ);
    const termGlass = new THREE.Mesh(new THREE.BoxGeometry(termW - 6, 7.5, termD + 0.5), glassMat);
    termGlass.position.set(AIRPORT_ZONE.terminalX, 5.4, AIRPORT_ZONE.terminalZ);
    scene.add(terminal, termRoof, termGlass);
    addWorldCollider(AIRPORT_ZONE.terminalX, AIRPORT_ZONE.terminalZ, termW * 0.5 + 0.4, termD * 0.5 + 0.4, 0, 'Airport Terminal');

    // Air Traffic Control Tower (tall shaft + octagonal glass cab + rotating beacon)
    const atcShaft = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.4, 24, 12), steelMat);
    atcShaft.position.set(AIRPORT_ZONE.towerX, 12, AIRPORT_ZONE.towerZ);
    const atcCab = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 5.0, 4.2, 8), glassMat);
    atcCab.position.set(AIRPORT_ZONE.towerX, 25.5, AIRPORT_ZONE.towerZ);
    const atcRoof = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 0.8, 8), darkRoofMat);
    atcRoof.position.set(AIRPORT_ZONE.towerX, 28.0, AIRPORT_ZONE.towerZ);
    const atcBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 10), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
    atcBeacon.position.set(AIRPORT_ZONE.towerX, 29.2, AIRPORT_ZONE.towerZ);
    scene.add(atcShaft, atcCab, atcRoof, atcBeacon);
    addWorldCollider(AIRPORT_ZONE.towerX, AIRPORT_ZONE.towerZ, 4.5, 4.5, 0, 'ATC Control Tower');

    // 2 Wide Aviation Hangars West of Terminal
    [76, 114].forEach((hx, hIdx) => {
      const hangar = new THREE.Mesh(new THREE.BoxGeometry(28, 10.5, 24), getBuildingMaterial(hIdx));
      hangar.position.set(hx, 5.25, 404);
      hangar.castShadow = !isSoftwareGl;
      const door = new THREE.Mesh(new THREE.BoxGeometry(22, 8.2, 0.5), darkRoofMat);
      door.position.set(hx, 4.1, 416.1);
      scene.add(hangar, door);
      addWorldCollider(hx, 404, 14.2, 12.2, 0, 'Airport Hangar');
    });

    // Airport Perimeter Security Fencing (South, East, West & North wings leaving Access Road open)
    const fenceMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.65, roughness: 0.4 });
    const buildAirportFence = (fx: number, fz: number, w: number, d: number) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2, d), fenceMat);
      wall.position.set(fx, 1.1, fz);
      scene.add(wall);
      addWorldCollider(fx, fz, w * 0.5, d * 0.5, 0, 'Airport Perimeter Fence', 0, 3.0);
    };
    buildAirportFence(AIRPORT_ZONE.centerX, AIRPORT_ZONE.maxZ, azW, 0.6); // South runway fence
    buildAirportFence(AIRPORT_ZONE.minX, AIRPORT_ZONE.centerZ, 0.6, azD); // West airport fence
    buildAirportFence(AIRPORT_ZONE.maxX, AIRPORT_ZONE.centerZ, 0.6, azD); // East airport fence
    buildAirportFence(78, AIRPORT_ZONE.minZ, 58, 0.6); // North-west wing fence
    buildAirportFence(244, AIRPORT_ZONE.minZ, 214, 0.6); // North-east wing fence (leaves x=107..137 open for access road)
  };
  buildAirportComplex();

  // Detailed Fort Apex Military Base (Compound Tarmac, Perimeter Security Walls, Watchtowers, Barracks, Hangars, Radar & M1X Tank Pad)
  const buildMilitaryBase = () => {
    const mbW = MILITARY_BASE.maxX - MILITARY_BASE.minX; // 152
    const mbD = MILITARY_BASE.maxZ - MILITARY_BASE.minZ; // 272
    const mbTarmacMat = new THREE.MeshStandardMaterial({ color: '#273026', roughness: 0.88 });
    const oliveMat = new THREE.MeshStandardMaterial({ color: '#4b5b3c', roughness: 0.68 });
    const milSteelMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.6, roughness: 0.45 });
    const sandbagMat = new THREE.MeshStandardMaterial({ color: '#a89f7c', roughness: 0.92 });
    const hazardMat = new THREE.MeshBasicMaterial({ color: '#facc15' });

    const tarmac = new THREE.Mesh(new THREE.BoxGeometry(mbW, 0.08, mbD), mbTarmacMat);
    tarmac.position.set(MILITARY_BASE.centerX, 0.01, MILITARY_BASE.centerZ);
    tarmac.receiveShadow = true;
    scene.add(tarmac);

    // Base Gate Approach Road connecting (x=-360, z=190) -> East Guard Gate
    const gateRoad = new THREE.Mesh(new THREE.PlaneGeometry(36, 18), plainRoadMat);
    gateRoad.rotation.x = -Math.PI / 2;
    gateRoad.position.set(-372, 0.024, MILITARY_BASE.gateZ);
    gateRoad.receiveShadow = true;
    scene.add(gateRoad);

    // Perimeter Security Wall with Main East Gate opening (z in [180..200])
    const addMilWall = (wx: number, wz: number, w: number, d: number) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 3.6, d), milSteelMat);
      wall.position.set(wx, 1.8, wz);
      const topWire = new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, d), hazardMat);
      topWire.position.set(wx, 3.7, wz);
      scene.add(wall, topWire);
      addWorldCollider(wx, wz, w * 0.5, d * 0.5, 0, 'Fort Apex Perimeter Wall', 0, 4.4);
    };
    addMilWall(MILITARY_BASE.centerX, MILITARY_BASE.minZ, mbW, 1.1); // North fence
    addMilWall(MILITARY_BASE.centerX, MILITARY_BASE.maxZ, mbW, 1.1); // South fence
    addMilWall(MILITARY_BASE.minX, MILITARY_BASE.centerZ, 1.1, mbD); // West fence
    // East wall split on either side of Main Gate z=180..200
    addMilWall(MILITARY_BASE.maxX, (MILITARY_BASE.minZ + 178) * 0.5, 1.1, 178 - MILITARY_BASE.minZ);
    addMilWall(MILITARY_BASE.maxX, (202 + MILITARY_BASE.maxZ) * 0.5, 1.1, MILITARY_BASE.maxZ - 202);

    // Guardhouse & Sandbag Checkpoint flanking the Main Gate
    const guardHouse = new THREE.Mesh(new THREE.BoxGeometry(5.5, 3.4, 5.5), oliveMat);
    guardHouse.position.set(MILITARY_BASE.maxX - 5, 1.7, MILITARY_BASE.gateZ - 11.5);
    scene.add(guardHouse);
    addWorldCollider(MILITARY_BASE.maxX - 5, MILITARY_BASE.gateZ - 11.5, 2.9, 2.9, 0, 'Base Guardhouse');
    [MILITARY_BASE.gateZ - 9, MILITARY_BASE.gateZ + 9].forEach((sz) => {
      const bunker = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 2.0), sandbagMat);
      bunker.position.set(MILITARY_BASE.maxX - 2.5, 0.6, sz);
      scene.add(bunker);
      addWorldCollider(MILITARY_BASE.maxX - 2.5, sz, 1.7, 1.1, 0, 'Gate Sandbag Barrier');
    });

    // 4 Corner Guard Watchtowers
    [
      [MILITARY_BASE.minX + 6, MILITARY_BASE.minZ + 6],
      [MILITARY_BASE.maxX - 6, MILITARY_BASE.minZ + 6],
      [MILITARY_BASE.minX + 6, MILITARY_BASE.maxZ - 6],
      [MILITARY_BASE.maxX - 6, MILITARY_BASE.maxZ - 6],
    ].forEach(([tx, tz]) => {
      const towerLeg = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.0, 9.5, 8), milSteelMat);
      towerLeg.position.set(tx, 4.75, tz);
      const booth = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.0, 4.4), oliveMat);
      booth.position.set(tx, 10.6, tz);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), new THREE.MeshBasicMaterial({ color: '#f97316' }));
      beacon.position.set(tx, 12.5, tz);
      scene.add(towerLeg, booth, beacon);
      addWorldCollider(tx, tz, 2.1, 2.1, 0, 'Military Watchtower');
    });

    // Armored Hangars, Barracks & Communications Radar Tower
    [95, 145].forEach((bz) => {
      const barracks = new THREE.Mesh(new THREE.BoxGeometry(36, 7.2, 18), oliveMat);
      barracks.position.set(-496, 3.6, bz);
      barracks.castShadow = !isSoftwareGl;
      scene.add(barracks);
      addWorldCollider(-496, bz, 18.4, 9.4, 0, 'Fort Apex Barracks');
    });
    const armoryHangar = new THREE.Mesh(new THREE.BoxGeometry(34, 9.8, 28), milSteelMat);
    armoryHangar.position.set(-424, 4.9, 108);
    scene.add(armoryHangar);
    addWorldCollider(-424, 108, 17.4, 14.4, 0, 'Fort Apex Armory Hangar');

    // Radar Dome & Military Helipad
    const radarBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.0, 12, 12), milSteelMat);
    radarBase.position.set(-422, 6, 286);
    const radarDish = new THREE.Mesh(new THREE.SphereGeometry(3.8, 14, 14), new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.3 }));
    radarDish.position.set(-422, 14, 286);
    scene.add(radarBase, radarDish);
    addWorldCollider(-422, 286, 4.2, 4.2, 0, 'Fort Apex Radar Tower');

    const milHeliRing = new THREE.Mesh(new THREE.RingGeometry(7.2, 8.2, 32), hazardMat);
    milHeliRing.rotation.x = -Math.PI / 2;
    milHeliRing.position.set(-430, 0.06, 240);
    scene.add(milHeliRing);

    // Double-Leaf Armored Perimeter Gate across East Entrance (ram at speed or blast to breach open)
    const gateLeftPivot = new THREE.Group();
    gateLeftPivot.position.set(MILITARY_BASE.gateX, 0, MILITARY_BASE.gateZ - 10.4);
    const gateRightPivot = new THREE.Group();
    gateRightPivot.position.set(MILITARY_BASE.gateX, 0, MILITARY_BASE.gateZ + 10.4);
    const gateBeaconMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });

    const populateGateLeaf = (pivot: THREE.Group, sign: 1 | -1) => {
      const leafLen = 9.9;
      const midZ = sign * (leafLen * 0.5);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.2, leafLen), milSteelMat);
      frame.position.set(0, 1.65, midZ);
      const armorBar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.85, leafLen - 0.5), oliveMat);
      armorBar.position.set(0, 1.55, midZ);
      const hazardStrip = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.28, leafLen - 0.4), hazardMat);
      hazardStrip.position.set(0, 2.35, midZ);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.95, 4.1, 0.95), milSteelMat);
      post.position.set(0, 2.05, 0);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), gateBeaconMat);
      beacon.position.set(0, 4.35, 0);
      pivot.add(frame, armorBar, hazardStrip, post, beacon);
    };
    populateGateLeaf(gateLeftPivot, 1);
    populateGateLeaf(gateRightPivot, -1);
    scene.add(gateLeftPivot, gateRightPivot);

    const gateCollider: WorldCollider = {
      x: MILITARY_BASE.gateX,
      z: MILITARY_BASE.gateZ,
      halfW: 0.75,
      halfD: 10.6,
      rotY: 0,
      label: 'Fort Apex Gate',
      minY: 0,
      maxY: 4.5,
      disabled: false,
    };
    colliders.push(gateCollider);

    // Concrete M1X Tank Deployment Pads (4 pads across Fort Apex motor pool)
    MILITARY_BASE.tankSpawns.forEach((sp) => {
      const tankPad = new THREE.Mesh(new THREE.BoxGeometry(14, 0.08, 14), sidewalkMat);
      tankPad.position.set(sp.x, 0.04, sp.z);
      const padBorder = new THREE.Mesh(new THREE.RingGeometry(5.6, 6.2, 4), hazardMat);
      padBorder.rotation.x = -Math.PI / 2;
      padBorder.rotation.z = Math.PI / 4;
      padBorder.position.set(sp.x, 0.09, sp.z);
      scene.add(tankPad, padBorder);
    });

    //Perimeter floodlamps along Fort Apex main aisle
    for (let pz = 80; pz <= 300; pz += 55) {
      addStreetLamp(-458, pz, 1, 0);
    }

    return {
      collider: gateCollider,
      leftPivot: gateLeftPivot,
      rightPivot: gateRightPivot,
      center: { x: MILITARY_BASE.gateX, z: MILITARY_BASE.gateZ },
    };
  };
  const militaryGate = buildMilitaryBase();

  if (outerDashTransforms.length > 0) {
    const outerDashInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.32, 6.5), lineMat, outerDashTransforms.length);
    const oDummy = new THREE.Object3D();
    outerDashTransforms.forEach((tr, idx) => {
      oDummy.position.set(tr.x, 0.044, tr.z);
      oDummy.rotation.set(-Math.PI / 2, 0, tr.rotY);
      oDummy.updateMatrix();
      outerDashInst.setMatrixAt(idx, oDummy.matrix);
    });
    outerDashInst.instanceMatrix.needsUpdate = true;
    outerDashInst.computeBoundingSphere();
    scene.add(outerDashInst);
  }

  buildRoadworksZone({
    name: 'Westside Roadworks Zone',
    x: -124.5,
    z: 54,
    radius: 22,
    axis: 'NS',
    roadCoord: -120,
    closedLaneDir: -1,
    minU: 40,
    maxU: 68,
  });

  buildRoadworksZone({
    name: 'South Avenue Roadworks',
    x: 5.0,
    z: 180,
    radius: 22,
    axis: 'NS',
    roadCoord: 0,
    closedLaneDir: 1,
    minU: 166,
    maxU: 194,
  });

  buildRoadworksZone({
    name: 'Outer East Boulevard Roadworks',
    x: OUTER_EAST_AVENUE_X + 5.0,
    z: -120,
    radius: 24,
    axis: 'NS',
    roadCoord: OUTER_EAST_AVENUE_X,
    closedLaneDir: 1,
    minU: -136,
    maxU: -104,
  });

  // Intersections, Crosswalks & High-Visibility Traffic Signals (protruding Red/Yellow/Green lenses outside housing)
  const cwTransforms: Array<{ x: number; z: number; rotY: number }> = [];
  const buildIntersectionSignals = (ix: number, iz: number) => {
    [-12, 12].forEach((off) => {
      for (let s = -7; s <= 7; s += 2.8) {
        cwTransforms.push({ x: ix + s, z: iz + off, rotY: 0 });
        cwTransforms.push({ x: ix + off, z: iz + s, rotY: Math.PI / 2 });
      }
    });

    const corners: Array<{ dx: number; dz: number; axis: 'NS' | 'EW' }> = [
      { dx: 11.5, dz: 11.5, axis: 'NS' },
      { dx: -11.5, dz: -11.5, axis: 'NS' },
      { dx: 11.5, dz: -11.5, axis: 'EW' },
      { dx: -11.5, dz: 11.5, axis: 'EW' },
    ];
    corners.forEach((c) => {
      const px = ix + c.dx;
      const pz = iz + c.dz;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 5.8, 8), poleMat);
      post.position.set(px, 2.9, pz);
      scene.add(post);

      const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.48, 0.42), poleMat);
      box.position.set(px, 5.25, pz);
      scene.add(box);

      // Dual-sided protruding cylinder lenses (oriented along axis of controlled traffic so Red/Yellow/Green shine brightly)
      const lensGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.52, 12);
      const lensRotX = c.axis === 'NS' ? Math.PI / 2 : 0;
      const lensRotZ = c.axis === 'EW' ? Math.PI / 2 : 0;

      const redLamp = new THREE.Mesh(lensGeo, new THREE.MeshBasicMaterial({ color: '#ef4444' }));
      redLamp.position.set(px, 5.68, pz);
      redLamp.rotation.set(lensRotX, 0, lensRotZ);

      const yelLamp = new THREE.Mesh(lensGeo, new THREE.MeshBasicMaterial({ color: '#451a03' }));
      yelLamp.position.set(px, 5.25, pz);
      yelLamp.rotation.set(lensRotX, 0, lensRotZ);

      const grnLamp = new THREE.Mesh(lensGeo, new THREE.MeshBasicMaterial({ color: '#052e16' }));
      grnLamp.position.set(px, 4.82, pz);
      grnLamp.rotation.set(lensRotX, 0, lensRotZ);

      scene.add(redLamp, yelLamp, grnLamp);

      addWorldCollider(px, pz, 0.30, 0.30, 0, 'Traffic Signal Pole', 0, 5.9);

      trafficLights.push({
        x: ix,
        z: iz,
        axis: c.axis,
        redLamp,
        yelLamp,
        grnLamp,
        state: 'GREEN',
      });
    });

    addRoadSign(ix + 13.0, iz - 13.0, 0, 'stop', 0.9);
  };

  ROAD_COORDS.forEach((ix) => {
    ROAD_COORDS.forEach((iz) => {
      if (ix === 0 && iz === 0) return;
      if ((ix === 120 && iz === 0) || (ix === 0 && iz === -120)) return;
      buildIntersectionSignals(ix, iz);
    });
  });
  // Add working Traffic Signals on Outer North Commercial Avenue & Outer East Boulevard key junctions
  [0, -120, 120].forEach((ix) => buildIntersectionSignals(ix, OUTER_NORTH_AVENUE_Z));
  [0, -120, 120].forEach((iz) => buildIntersectionSignals(OUTER_EAST_AVENUE_X, iz));

  // === COUNTRYSIDE VALLEY FARMS, FUEL STATION & DIRT INTERCHANGE ===
  const buildCountrysideFarmsAndValley = () => {
    const soilMat = new THREE.MeshStandardMaterial({ color: '#5c4028', roughness: 0.95 });
    const wheatMat = new THREE.MeshStandardMaterial({ color: '#ca8a04', roughness: 0.85 });
    const cornMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.82 });
    const pastureMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.90 });
    const barnRedMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.72 });
    const barnRoofMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6, metalness: 0.35 });
    const whiteTrimMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 });
    const siloMetalMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.65, roughness: 0.35 });
    const hayMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.92 });
    const woodFenceMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.88 });
    const orchardLeafMat = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.78 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });

    FARM_ZONES.forEach((f) => {
      const groundY = WorldElevation.getTerrainHeight(f.cx, f.cz);
      const basePadMat = f.cropType === 'pasture' ? pastureMat : soilMat;
      const fieldPad = new THREE.Mesh(new THREE.PlaneGeometry(f.halfW * 2, f.halfD * 2), basePadMat);
      fieldPad.rotation.x = -Math.PI / 2;
      fieldPad.position.set(f.cx, groundY + 0.025, f.cz);
      fieldPad.receiveShadow = true;
      scene.add(fieldPad);

      // Crop rows or orchard trees inside field boundaries
      if (f.cropType === 'wheat' || f.cropType === 'corn') {
        const cropH = f.cropType === 'wheat' ? 0.85 : 1.55;
        const rowMat = f.cropType === 'wheat' ? wheatMat : cornMat;
        const rowSpanW = f.halfW * 1.45;
        for (let rz = -f.halfD + 8; rz <= f.halfD - 8; rz += 6.5) {
          const row = new THREE.Mesh(new THREE.BoxGeometry(rowSpanW, cropH, 2.2), rowMat);
          row.position.set(f.cx + (f.hasBarn ? 8 : 0), groundY + cropH * 0.5 + 0.02, f.cz + rz);
          scene.add(row);
        }
      } else if (f.cropType === 'orchard') {
        for (let ox = -f.halfW + 14; ox <= f.halfW - 14; ox += 16) {
          for (let oz = -f.halfD + 12; oz <= f.halfD - 12; oz += 16) {
            if (f.hasBarn && ox < -f.halfW + 30) continue;
            const tx = f.cx + ox;
            const tz = f.cz + oz;
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 2.2, 8), trunkMat);
            trunk.position.set(tx, groundY + 1.1, tz);
            const crown = new THREE.Mesh(new THREE.SphereGeometry(2.1, 8, 8), orchardLeafMat);
            crown.position.set(tx, groundY + 3.2, tz);
            scene.add(trunk, crown);
            addWorldCollider(tx, tz, 0.5, 0.5, 0, 'Orchard Tree', groundY - 0.5, groundY + 4.5);
          }
        }
      }

      // Perimeter timber post-and-rail paddock fencing with wide open tractor entry on East/West facing highway
      const buildFenceSeg = (fx: number, fz: number, w: number, d: number) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 1.15, d), woodFenceMat);
        rail.position.set(fx, groundY + 0.58, fz);
        scene.add(rail);
        addWorldCollider(fx, fz, w * 0.5, d * 0.5, 0, 'Farm Fence', groundY - 0.4, groundY + 1.5);
      };
      buildFenceSeg(f.cx, f.cz - f.halfD, f.halfW * 2, 0.45);
      buildFenceSeg(f.cx, f.cz + f.halfD, f.halfW * 2, 0.45);
      // Leave open tractor entrance on one end of the paddock
      buildFenceSeg(f.cx - f.halfW, f.cz - f.halfD * 0.55, 0.45, f.halfD * 0.8);
      buildFenceSeg(f.cx - f.halfW, f.cz + f.halfD * 0.55, 0.45, f.halfD * 0.8);
      buildFenceSeg(f.cx + f.halfW, f.cz - f.halfD * 0.55, 0.45, f.halfD * 0.8);
      buildFenceSeg(f.cx + f.halfW, f.cz + f.halfD * 0.55, 0.45, f.halfD * 0.8);

      // Classic Red Barn + Grain Silos + Round Hay Bales
      if (f.hasBarn) {
        const bx = f.cx - f.halfW + 14;
        const bz = f.cz;
        const barnBody = new THREE.Mesh(new THREE.BoxGeometry(14, 7.2, 18), barnRedMat);
        barnBody.position.set(bx, groundY + 3.6, bz);
        barnBody.castShadow = !isSoftwareGl;
        const barnRoof = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.5, 18.4, 3), barnRoofMat);
        barnRoof.rotation.x = Math.PI / 2;
        barnRoof.position.set(bx, groundY + 8.6, bz);
        const barnDoor = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.2, 0.25), whiteTrimMat);
        barnDoor.position.set(bx, groundY + 2.6, bz + 9.05);
        scene.add(barnBody, barnRoof, barnDoor);
        addWorldCollider(bx, bz, 7.2, 9.2, 0, `${f.name} Barn`, groundY - 0.5, groundY + 11);
      }
      if (f.hasSilos) {
        [-1, 1].forEach((sIdx) => {
          const sx = f.cx - f.halfW + 10 + sIdx * 3.8;
          const sz = f.cz - 15;
          const silo = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 14, 16), siloMetalMat);
          silo.position.set(sx, groundY + 7.0, sz);
          const cap = new THREE.Mesh(new THREE.SphereGeometry(2.6, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), siloMetalMat);
          cap.position.set(sx, groundY + 14.0, sz);
          scene.add(silo, cap);
          addWorldCollider(sx, sz, 2.7, 2.7, 0, 'Grain Silo', groundY - 0.5, groundY + 16, 2.7);
        });
      }

      // Scattered round hay bales
      [
        [f.cx + f.halfW - 14, f.cz - f.halfD + 12],
        [f.cx + f.halfW - 18, f.cz - f.halfD + 16],
        [f.cx + f.halfW - 12, f.cz + f.halfD - 14],
      ].forEach(([hx, hz]) => {
        const bale = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.0, 12), hayMat);
        bale.rotation.z = Math.PI / 2;
        bale.position.set(hx, groundY + 1.15, hz);
        scene.add(bale);
        addWorldCollider(hx, hz, 1.25, 1.25, 0, 'Hay Bale', groundY - 0.5, groundY + 2.5);
      });
    });

    // Countryside Highway Fuel Station (-74, -1048) cleanly south of West Interchange Dirt Road
    buildFuelStation(-74, -1048, 'Countryside Highway Fuel', true);
    addRoadSign(-34, COUNTRYSIDE_INTERCHANGE_Z - 12, Math.PI / 2, 'speed45');
    addRoadSign(34, COUNTRYSIDE_INTERCHANGE_Z + 12, -Math.PI / 2, 'speed45');
    addRoadSign(17.5, COUNTRYSIDE_INTERCHANGE_Z + 250, 0, 'speed70', 1.15);
    addRoadSign(-17.5, COUNTRYSIDE_INTERCHANGE_Z - 250, Math.PI, 'speed70', 1.15);
  };
  buildCountrysideFarmsAndValley();

  // === CITY 2: NORTHBAY CITY, RACETRACK, DRAG STRIP & REGIONAL AIRPORT ===
  const buildNorthbayCity = () => {
    // Disjoint urban slate slab under City 2 4x4 grid (x in [-250..250], z in [-2170..-1670])
    const c2Slab = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), urbanBaseMat);
    c2Slab.rotation.x = -Math.PI / 2;
    c2Slab.position.set(0, 0.008, -1920);
    c2Slab.receiveShadow = true;
    scene.add(c2Slab);

    const c2DashTransforms: Array<{ x: number; z: number; rotY: number }> = [];
    const c2ZRoadSpans: Array<[number, number]> = [
      [-2172, -2150],
      [-2150, -2050],
      [-2030, -1930],
      [-1910, -1810],
      [-1790, -1690],
    ];
    CITY2_ROAD_X.forEach((rx) => {
      c2ZRoadSpans.forEach(([zStart, zEnd]) => {
        const adjEnd = rx === 0 && zEnd === -1690 ? CITY2_GATEWAY_Z - 27.5 : zEnd;
        const len = adjEnd - zStart;
        if (len > 1) {
          const seg = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, len), roadMat);
          seg.rotation.x = -Math.PI / 2;
          seg.position.set(rx, 0.024, (zStart + adjEnd) * 0.5);
          seg.receiveShadow = true;
          scene.add(seg);
        }
      });
      for (let dz = -2148; dz <= -1694; dz += 18) {
        if (CITY2_ROAD_Z.some((cz) => Math.abs(dz - cz) < 15)) continue;
        if (rx === 0 && Math.abs(dz - CITY2_GATEWAY_Z) < 34) continue;
        c2DashTransforms.push({ x: rx, z: dz, rotY: 0 });
      }
    });

    const c2EWSpans: Array<[number, number]> = [
      [-252, -230],
      [-230, -130],
      [-110, -10],
      [10, 110],
      [130, 230],
      [230, 252],
    ];
    CITY2_ROAD_Z.forEach((rz) => {
      c2EWSpans.forEach(([xStart, xEnd]) => {
        let xs = xStart;
        let xe = xEnd;
        if (rz === CITY2_GATEWAY_Z) {
          if (xStart === -110 && xEnd === -10) xe = -27.5;
          if (xStart === 10 && xEnd === 110) xs = 27.5;
        }
        const len = xe - xs;
        if (len > 1) {
          const seg = new THREE.Mesh(new THREE.PlaneGeometry(len, ROAD_WIDTH), roadMat);
          seg.rotation.x = -Math.PI / 2;
          seg.position.set((xs + xe) * 0.5, 0.024, rz);
          seg.receiveShadow = true;
          scene.add(seg);
        }
      });
      for (let dx = -234; dx <= 234; dx += 18) {
        if (CITY2_ROAD_X.some((cx) => Math.abs(dx - cx) < 15)) continue;
        if (rz === CITY2_GATEWAY_Z && Math.abs(dx) < 34) continue;
        c2DashTransforms.push({ x: dx, z: rz, rotY: Math.PI / 2 });
      }
    });

    // City 2 Intersections & Signals
    CITY2_ROAD_X.forEach((ix) => {
      CITY2_ROAD_Z.forEach((iz) => {
        if (ix === 0 && iz === CITY2_GATEWAY_Z) return;
        const crossPad = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_WIDTH), plainRoadMat);
        crossPad.rotation.x = -Math.PI / 2;
        crossPad.position.set(ix, 0.024, iz);
        crossPad.receiveShadow = true;
        scene.add(crossPad);
        buildIntersectionSignals(ix, iz);
      });
    });

    if (c2DashTransforms.length > 0) {
      const c2DashInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.32, 6.5), lineMat, c2DashTransforms.length);
      const dDummy = new THREE.Object3D();
      c2DashTransforms.forEach((tr, idx) => {
        dDummy.position.set(tr.x, 0.042, tr.z);
        dDummy.rotation.set(-Math.PI / 2, 0, tr.rotY);
        dDummy.updateMatrix();
        c2DashInst.setMatrixAt(idx, dDummy.matrix);
      });
      c2DashInst.instanceMatrix.needsUpdate = true;
      c2DashInst.computeBoundingSphere();
      scene.add(c2DashInst);
    }

    // Northbay City Distinct Teal/Emerald Glass Architecture
    const c2FacadeMats: THREE.MeshStandardMaterial[] = [];
    const c2BaseColors = ['#0f2936', '#134e4a', '#164e63', '#0f172a'];
    const c2LitColors = ['#2dd4bf', '#67e8f9', '#a7f3d0', '#38bdf8'];
    for (let i = 0; i < c2BaseColors.length; i++) {
      c2FacadeMats.push(
        new THREE.MeshStandardMaterial({
          map: pbr.getBuildingFacade(c2BaseColors[i], c2LitColors[i], `c2_facade_${i}`),
          roughness: 0.28,
          metalness: 0.52,
          emissive: new THREE.Color('#082f49'),
          emissiveIntensity: 0.35,
        })
      );
    }

    const c2BlocksX = [-180, -60, 60, 180];
    const c2BlocksZ = [-2100, -1980, -1860, -1740];
    c2BlocksX.forEach((bx) => {
      c2BlocksZ.forEach((bz) => {
        const isFuelBlock = bx === -60 && bz === -1860;
        const isParkPlaza = bx === 60 && bz === -1980;
        const isLotBlock = bx === 180 && bz === -1980;

        // Concrete 0.20m sidewalk block (carve circular Gateway Roundabout arc out of adjacent (-60,-1740) & (60,-1740) blocks)
        if (bz === -1740 && Math.abs(bx) === 60) {
          const signX = Math.sign(bx);
          const rbR = 28.0;
          const xIn = signX * 10.0;
          const xOut = signX * 110.0;
          const zIn = CITY2_GATEWAY_Z - 10.0;
          const zOut = CITY2_GATEWAY_Z - 110.0;
          const dzAtXIn = Math.sqrt(rbR * rbR - 100);
          const dxAtZIn = Math.sqrt(rbR * rbR - 100);
          const aStart = Math.atan2(-dzAtXIn, xIn);
          const aEnd = Math.atan2(-10.0, signX * dxAtZIn);
          let dA = aEnd - aStart;
          while (dA > Math.PI) dA -= Math.PI * 2;
          while (dA < -Math.PI) dA += Math.PI * 2;

          const shape = new THREE.Shape();
          shape.moveTo(xIn, CITY2_GATEWAY_Z - dzAtXIn);
          shape.lineTo(xIn, zOut);
          shape.lineTo(xOut, zOut);
          shape.lineTo(xOut, zIn);
          shape.lineTo(signX * dxAtZIn, zIn);
          for (let k = 1; k <= 28; k++) {
            const a = aEnd - dA * (k / 28);
            shape.lineTo(Math.cos(a) * rbR, CITY2_GATEWAY_Z + Math.sin(a) * rbR);
          }
          shape.closePath();
          const sGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.20, bevelEnabled: false });
          sGeo.rotateX(Math.PI / 2);
          const sMesh = new THREE.Mesh(sGeo, sidewalkMat);
          sMesh.position.set(0, 0.20, 0);
          sMesh.receiveShadow = true;
          scene.add(sMesh);
        } else {
          const slab = new THREE.Mesh(
            new THREE.BoxGeometry(100, 0.20, 100),
            isParkPlaza ? grassMat : sidewalkMat
          );
          slab.position.set(bx, 0.10, bz);
          slab.receiveShadow = true;
          scene.add(slab);
        }

        if (isFuelBlock) {
          buildFuelStation(-68, -1860, 'Northbay Fuel Station');
        } else if (isParkPlaza) {
          buildParkBlock(bx, bz);
        } else if (isLotBlock) {
          buildOpenAirCarPark(bx, bz, 'Northbay Midtown Lot');
        } else {
          const seed = Math.abs(bx * 11 + bz * 7);
          const isCore = Math.abs(bx) <= 60 && bz >= -1980 && bz <= -1860;
          [
            [-23, -23],
            [23, -23],
            [-23, 23],
            [23, 23],
          ].forEach(([ox, oz], idx) => {
            const x = bx + ox;
            const z = bz + oz;
            // Keep Gateway Roundabout quadrant clear of corner towers
            if (Math.hypot(x, z - CITY2_GATEWAY_Z) < 42) return;
            const h = isCore ? 28 + ((seed + idx * 13) % 38) : 12 + ((seed + idx * 9) % 18);
            const w = 26 + ((seed + idx * 5) % 8);
            const d = 26 + ((seed + idx * 7) % 8);
            const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), c2FacadeMats[(seed + idx) % c2FacadeMats.length]);
            tower.position.set(x, h * 0.5 + 0.2, z);
            tower.castShadow = !isSoftwareGl;
            tower.receiveShadow = true;
            const spireCrown = new THREE.Mesh(
              new THREE.BoxGeometry(w * 0.58, 4.2, d * 0.58),
              new THREE.MeshStandardMaterial({ color: '#0d9488', emissive: '#0f766e', emissiveIntensity: 0.45, roughness: 0.3 })
            );
            spireCrown.position.set(x, h + 2.3, z);
            scene.add(tower, spireCrown);
            addWorldCollider(x, z, w * 0.5 + 0.2, d * 0.5 + 0.2, 0, 'Northbay Tower');
          });
        }
      });
    });

    // City 2 Streetlamps
    CITY2_ROAD_X.forEach((rx) => {
      for (let dz = -2120; dz <= -1720; dz += 60) {
        if (rx === 0 && Math.abs(dz - CITY2_GATEWAY_Z) < 35) continue;
        if (CITY2_ROAD_Z.some((cz) => Math.abs(dz - cz) < 18)) continue;
        addStreetLamp(rx + 10.8, dz, -1, 0);
        addStreetLamp(rx - 10.8, dz, 1, 0);
      }
    });

    // === APEX INTERNATIONAL CIRCUIT (RACETRACK) ===
    const buildRacetrackComplex = () => {
      // Access road joining City 2 East Avenue (240, -1920) -> Racetrack Paddock & Straight (318, -1920)
      const acc = new THREE.Mesh(new THREE.PlaneGeometry(86, ROAD_WIDTH), roadMat);
      acc.rotation.x = -Math.PI / 2;
      acc.position.set(282, 0.028, RACETRACK_ZONE.accessZ);
      acc.receiveShadow = true;
      scene.add(acc);

      // Parallel Pit Lane (x = 292, z in [-2060..-1760]) + Covered Pit Garages
      const pitLane = new THREE.Mesh(new THREE.PlaneGeometry(11, 300), plainRoadMat);
      pitLane.rotation.x = -Math.PI / 2;
      pitLane.position.set(RACETRACK_ZONE.pitLaneX, 0.030, -1910);
      pitLane.receiveShadow = true;
      scene.add(pitLane);
      const pitGarage = new THREE.Mesh(new THREE.BoxGeometry(10, 5.2, 140), getBuildingMaterial(1));
      pitGarage.position.set(277, 2.6, -1910);
      pitGarage.castShadow = !isSoftwareGl;
      const pitCanopy = new THREE.Mesh(new THREE.BoxGeometry(14, 0.5, 142), new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 }));
      pitCanopy.position.set(278, 5.4, -1910);
      scene.add(pitGarage, pitCanopy);
      addWorldCollider(277, -1910, 5.2, 70, 0, 'Pit Lane Garages');

      // FIA Red/White Kerb Strips along Racetrack apex corners
      const trackSpec = CURVED_ROAD_SPECS.find((s) => s.id === 'city2_racetrack');
      const kerbRed = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.7 });
      const kerbWht = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 });
      if (trackSpec) {
        for (let i = 4; i < trackSpec.points.length - 4; i += 2) {
          const pPrev = trackSpec.points[i - 1];
          const p = trackSpec.points[i];
          const pNext = trackSpec.points[i + 1];
          const a1 = Math.atan2(p.x - pPrev.x, p.z - pPrev.z);
          const a2 = Math.atan2(pNext.x - p.x, pNext.z - p.z);
          let da = a2 - a1;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          if (Math.abs(da) < 0.03) continue;
          const tx = pNext.x - pPrev.x;
          const tz = pNext.z - pPrev.z;
          const len = Math.hypot(tx, tz) || 1;
          const nx = -tz / len;
          const nz = tx / len;
          const sign = da > 0 ? 1 : -1;
          const kerb = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.09, 3.8), (i / 2) % 2 === 0 ? kerbRed : kerbWht);
          kerb.position.set(p.x + nx * sign * 8.6, 0.045, p.z + nz * sign * 8.6);
          kerb.rotation.y = Math.atan2(tx, tz);
          scene.add(kerb);
        }
      }

      // Checkered Start/Finish Gantry at (318, -1905)
      const gPostMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.7, roughness: 0.3 });
      [-10, 10].forEach((ox) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, 7.5, 10), gPostMat);
        post.position.set(RACETRACK_ZONE.mainStraightX + ox, 3.75, RACETRACK_ZONE.startFinishZ);
        scene.add(post);
        addWorldCollider(RACETRACK_ZONE.mainStraightX + ox, RACETRACK_ZONE.startFinishZ, 0.5, 0.5, 0, 'Track Gantry Post');
      });
      const gantryBanner = new THREE.Mesh(
        new THREE.BoxGeometry(21.2, 2.0, 1.1),
        new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#7f1d1d', emissiveIntensity: 0.4 })
      );
      gantryBanner.position.set(RACETRACK_ZONE.mainStraightX, 7.2, RACETRACK_ZONE.startFinishZ);
      scene.add(gantryBanner);
      for (let c = -8; c <= 8; c += 2) {
        const sq = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.2), (c / 2) % 2 === 0 ? crosswalkMat : sbDarkMat);
        sq.rotation.x = -Math.PI / 2;
        sq.position.set(RACETRACK_ZONE.mainStraightX + c, 0.056, RACETRACK_ZONE.startFinishZ);
        scene.add(sq);
      }

      // Spectator Grandstand East of Main Straight
      const standBase = new THREE.Mesh(new THREE.BoxGeometry(16, 8.5, 110), new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.7 }));
      standBase.position.set(348, 4.25, -1910);
      const standRoof = new THREE.Mesh(new THREE.BoxGeometry(18, 0.8, 112), new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45 }));
      standRoof.position.set(347, 10.6, -1910);
      scene.add(standBase, standRoof);
      addWorldCollider(348, -1910, 8.5, 55.5, 0, 'Circuit Grandstand');
    };
    buildRacetrackComplex();

    // === NORTHBAY MILE DRAGWAY (DRAG STRIP) ===
    const buildDragStripComplex = () => {
      const stripLen = DRAG_STRIP_ZONE.stagingStartZ - DRAG_STRIP_ZONE.shutdownEndZ + 32; // ~502m
      const stripMidZ = (DRAG_STRIP_ZONE.stagingStartZ + DRAG_STRIP_ZONE.shutdownEndZ) * 0.5;
      // Wide tarmac pad spanning launch strip + return lane
      const pad = new THREE.Mesh(new THREE.BoxGeometry(74, 0.08, stripLen), plainRoadMat);
      pad.position.set(-201, 0.01, stripMidZ);
      pad.receiveShadow = true;
      scene.add(pad);

      // Twin High-Grip Competition Lanes at x = -180 & Return Lane at x = -222
      const vhtMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.65, metalness: 0.12 });
      const stripSurface = new THREE.Mesh(new THREE.PlaneGeometry(20, stripLen - 28), vhtMat);
      stripSurface.rotation.x = -Math.PI / 2;
      stripSurface.position.set(DRAG_STRIP_ZONE.laneCenterX, 0.056, stripMidZ);
      scene.add(stripSurface);

      const retSurface = new THREE.Mesh(new THREE.PlaneGeometry(11, stripLen - 34), roadMat);
      retSurface.rotation.x = -Math.PI / 2;
      retSurface.position.set(DRAG_STRIP_ZONE.returnLaneX, 0.055, stripMidZ);
      scene.add(retSurface);

      // Lane divider & shoulder markings + 1/4 mile distance stripes
      [-189.2, -180, -170.8].forEach((lx, idx) => {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(0.28, stripLen - 32), idx === 1 ? lineMat : whiteLineMat);
        line.rotation.x = -Math.PI / 2;
        line.position.set(lx, 0.068, stripMidZ);
        scene.add(line);
      });

      // Christmas Tree Starting Gantry (z = -2210)
      const treePost = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.6, 10), poleMat);
      treePost.position.set(DRAG_STRIP_ZONE.laneCenterX, 2.3, DRAG_STRIP_ZONE.startZ);
      scene.add(treePost);
      addWorldCollider(DRAG_STRIP_ZONE.laneCenterX, DRAG_STRIP_ZONE.startZ, 0.4, 0.4, 0, 'Drag Christmas Tree');
      ['#facc15', '#f59e0b', '#22c55e'].forEach((cHex, bIdx) => {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), new THREE.MeshBasicMaterial({ color: cHex }));
        bulb.position.set(DRAG_STRIP_ZONE.laneCenterX, 2.2 + bIdx * 0.75, DRAG_STRIP_ZONE.startZ);
        scene.add(bulb);
      });

      // Quarter-Mile Finish Line Gantry (z = -2612)
      [-10.5, 10.5].forEach((ox) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 6.8, 10), poleMat);
        post.position.set(DRAG_STRIP_ZONE.laneCenterX + ox, 3.4, DRAG_STRIP_ZONE.quarterMileFinishZ);
        scene.add(post);
        addWorldCollider(DRAG_STRIP_ZONE.laneCenterX + ox, DRAG_STRIP_ZONE.quarterMileFinishZ, 0.45, 0.45, 0, 'Drag Finish Gantry');
      });
      const finishBoard = new THREE.Mesh(
        new THREE.BoxGeometry(22.2, 1.8, 0.9),
        new THREE.MeshStandardMaterial({ color: '#7e22ce', emissive: '#6b21a8', emissiveIntensity: 0.7 })
      );
      finishBoard.position.set(DRAG_STRIP_ZONE.laneCenterX, 6.4, DRAG_STRIP_ZONE.quarterMileFinishZ);
      const finishLine = new THREE.Mesh(new THREE.PlaneGeometry(20, 1.4), crosswalkMat);
      finishLine.rotation.x = -Math.PI / 2;
      finishLine.position.set(DRAG_STRIP_ZONE.laneCenterX, 0.068, DRAG_STRIP_ZONE.quarterMileFinishZ);
      scene.add(finishBoard, finishLine);

      // Side Jersey Barriers flanking main launch corridor (leaving top/bottom U-turns open)
      [-167.5, -193.5].forEach((bx) => {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.05, 415), barrierMat);
        wall.position.set(bx, 0.525, -2410);
        scene.add(wall);
        addWorldCollider(bx, -2410, 0.42, 207.5, 0, 'Dragway Wall');
      });
    };
    buildDragStripComplex();

    // === NORTHBAY REGIONAL AIRPORT (SECOND AIRPORT) ===
    const buildCity2AirportComplex = () => {
      const azW = CITY2_AIRPORT_ZONE.maxX - CITY2_AIRPORT_ZONE.minX;
      const azD = CITY2_AIRPORT_ZONE.maxZ - CITY2_AIRPORT_ZONE.minZ;
      const tarmac = new THREE.Mesh(new THREE.BoxGeometry(azW, 0.08, azD), plainRoadMat);
      tarmac.position.set(CITY2_AIRPORT_ZONE.centerX, 0.01, CITY2_AIRPORT_ZONE.centerZ);
      tarmac.receiveShadow = true;
      scene.add(tarmac);

      // Access Road joining City 2 North Avenue (120, -2160) -> (120, -2260)
      const accLen = Math.abs(CITY2_AIRPORT_ZONE.maxZ - -2160) + 14;
      const accRoad = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, accLen), roadMat);
      accRoad.rotation.x = -Math.PI / 2;
      accRoad.position.set(CITY2_AIRPORT_ZONE.accessRoadX, 0.024, (-2160 + CITY2_AIRPORT_ZONE.maxZ) * 0.5);
      accRoad.receiveShadow = true;
      scene.add(accRoad);

      // Long E-W Regional Runway (470m)
      const rwLen = CITY2_AIRPORT_ZONE.runwayMaxX - CITY2_AIRPORT_ZONE.runwayMinX;
      const rwMidX = (CITY2_AIRPORT_ZONE.runwayMinX + CITY2_AIRPORT_ZONE.runwayMaxX) * 0.5;
      const runway = new THREE.Mesh(new THREE.PlaneGeometry(rwLen, 24), roadMat);
      runway.rotation.x = -Math.PI / 2;
      runway.position.set(rwMidX, 0.056, CITY2_AIRPORT_ZONE.runwayZ);
      runway.receiveShadow = true;
      scene.add(runway);

      [-1, 1].forEach((endDir) => {
        const threshX = endDir < 0 ? CITY2_AIRPORT_ZONE.runwayMinX + 7 : CITY2_AIRPORT_ZONE.runwayMaxX - 7;
        for (let kz = -9; kz <= 9; kz += 3) {
          const keyBar = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 1.4), crosswalkMat);
          keyBar.rotation.x = -Math.PI / 2;
          keyBar.position.set(threshX, 0.068, CITY2_AIRPORT_ZONE.runwayZ + kz);
          scene.add(keyBar);
        }
      });
      for (let dx = CITY2_AIRPORT_ZONE.runwayMinX + 20; dx <= CITY2_AIRPORT_ZONE.runwayMaxX - 20; dx += 18) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(9.0, 0.65), crosswalkMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(dx, 0.068, CITY2_AIRPORT_ZONE.runwayZ);
        scene.add(dash);
      }
      const edgeLightMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
      for (let lx = CITY2_AIRPORT_ZONE.runwayMinX + 10; lx <= CITY2_AIRPORT_ZONE.runwayMaxX - 10; lx += 30) {
        [-12.4, 12.4].forEach((oz) => {
          const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.28, 8), edgeLightMat);
          bulb.position.set(lx, 0.14, CITY2_AIRPORT_ZONE.runwayZ + oz);
          scene.add(bulb);
        });
      }

      // Parallel Taxiway + Links
      const taxiway = new THREE.Mesh(new THREE.PlaneGeometry(rwLen, 12), plainRoadMat);
      taxiway.rotation.x = -Math.PI / 2;
      taxiway.position.set(rwMidX, 0.056, CITY2_AIRPORT_ZONE.taxiwayZ);
      scene.add(taxiway);
      const taxiLine = new THREE.Mesh(new THREE.PlaneGeometry(rwLen - 8, 0.45), lineMat);
      taxiLine.rotation.x = -Math.PI / 2;
      taxiLine.position.set(rwMidX, 0.066, CITY2_AIRPORT_ZONE.taxiwayZ);
      scene.add(taxiLine);
      [CITY2_AIRPORT_ZONE.runwayMinX + 24, rwMidX, CITY2_AIRPORT_ZONE.runwayMaxX - 24].forEach((cx) => {
        const link = new THREE.Mesh(new THREE.PlaneGeometry(11, 88), plainRoadMat);
        link.rotation.x = -Math.PI / 2;
        link.position.set(cx, 0.055, (CITY2_AIRPORT_ZONE.runwayZ + CITY2_AIRPORT_ZONE.taxiwayZ) * 0.5);
        scene.add(link);
      });

      // Teal-Glass Terminal + ATC Tower + 3 Aviation Hangars
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: '#2dd4bf',
        emissive: '#0f766e',
        emissiveIntensity: 0.45,
        roughness: 0.12,
        metalness: 0.25,
        clearcoat: 0.9,
      });
      const steelMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.35, metalness: 0.4 });
      const darkRoofMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.45, metalness: 0.5 });

      const term = new THREE.Mesh(new THREE.BoxGeometry(88, 11.0, 22), steelMat);
      term.position.set(CITY2_AIRPORT_ZONE.terminalX, 5.5, CITY2_AIRPORT_ZONE.terminalZ);
      const termWing = new THREE.Mesh(new THREE.BoxGeometry(94, 1.4, 26), darkRoofMat);
      termWing.position.set(CITY2_AIRPORT_ZONE.terminalX, 11.7, CITY2_AIRPORT_ZONE.terminalZ);
      const termGlass = new THREE.Mesh(new THREE.BoxGeometry(82, 7.2, 22.5), glassMat);
      termGlass.position.set(CITY2_AIRPORT_ZONE.terminalX, 5.2, CITY2_AIRPORT_ZONE.terminalZ);
      scene.add(term, termWing, termGlass);
      addWorldCollider(CITY2_AIRPORT_ZONE.terminalX, CITY2_AIRPORT_ZONE.terminalZ, 44.5, 11.4, 0, 'Northbay Airport Terminal');

      const atcShaft = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 4.2, 26, 12), steelMat);
      atcShaft.position.set(CITY2_AIRPORT_ZONE.towerX, 13, CITY2_AIRPORT_ZONE.towerZ);
      const atcCab = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 4.8, 4.2, 8), glassMat);
      atcCab.position.set(CITY2_AIRPORT_ZONE.towerX, 27.5, CITY2_AIRPORT_ZONE.towerZ);
      const atcBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 10), new THREE.MeshBasicMaterial({ color: '#22d3ee' }));
      atcBeacon.position.set(CITY2_AIRPORT_ZONE.towerX, 30.2, CITY2_AIRPORT_ZONE.towerZ);
      scene.add(atcShaft, atcCab, atcBeacon);
      addWorldCollider(CITY2_AIRPORT_ZONE.towerX, CITY2_AIRPORT_ZONE.towerZ, 4.4, 4.4, 0, 'Northbay ATC Tower');

      // Second Northbay Runway: Cross Runway 18/36 (North-South, 360m) + Thresholds & Connector Taxiways
      const rw2Len = 360;
      const rw2MidZ = -2370;
      const runway2 = new THREE.Mesh(new THREE.PlaneGeometry(24, rw2Len), roadMat);
      runway2.rotation.x = -Math.PI / 2;
      runway2.position.set(450, 0.057, rw2MidZ);
      runway2.receiveShadow = true;
      scene.add(runway2);

      // Runway 18/36 Threshold markings
      [-1, 1].forEach((endDir) => {
        const threshZ = endDir < 0 ? rw2MidZ - rw2Len * 0.5 + 7 : rw2MidZ + rw2Len * 0.5 - 7;
        for (let kx = -9; kx <= 9; kx += 3) {
          const keyBar = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 8.5), crosswalkMat);
          keyBar.rotation.x = -Math.PI / 2;
          keyBar.position.set(450 + kx, 0.068, threshZ);
          scene.add(keyBar);
        }
      });
      for (let dz = rw2MidZ - rw2Len * 0.5 + 20; dz <= rw2MidZ + rw2Len * 0.5 - 20; dz += 18) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 9.0), crosswalkMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(450, 0.068, dz);
        scene.add(dash);
      }
      for (let lz = rw2MidZ - rw2Len * 0.5 + 10; lz <= rw2MidZ + rw2Len * 0.5 - 10; lz += 30) {
        [-12.4, 12.4].forEach((ox) => {
          const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.28, 8), edgeLightMat);
          bulb.position.set(450 + ox, 0.14, lz);
          scene.add(bulb);
        });
      }

      // Connector Taxiway between Runway 1 & Runway 2
      const connTaxi = new THREE.Mesh(new THREE.PlaneGeometry(74, 14), plainRoadMat);
      connTaxi.rotation.x = -Math.PI / 2;
      connTaxi.position.set(412, 0.056, CITY2_AIRPORT_ZONE.runwayZ);
      scene.add(connTaxi);

      // Passenger Jetways / Aerobridges extending from Terminal to Gate 1 & Gate 2
      const jetwayMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.5, roughness: 0.35 });
      const jetwayGlass = new THREE.MeshPhysicalMaterial({ color: '#38bdf8', roughness: 0.1, clearcoat: 0.9 });
      [
        { x: 220, z: -2240 },
        { x: 300, z: -2240 },
      ].forEach((g) => {
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.4, 16.0), jetwayMat);
        bridge.position.set(g.x, 4.8, g.z - 8);
        const rotunda = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 4.2, 12), jetwayMat);
        rotunda.position.set(g.x, 4.5, g.z);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 4.8), jetwayGlass);
        cab.position.set(g.x, 4.2, g.z + 1.8);
        scene.add(bridge, rotunda, cab);
      });

      [
        { x: 66, z: -2365 },
        { x: 332, z: -2298 },
        { x: 492, z: -2390 },
      ].forEach((hg, idx) => {
        const hangar = new THREE.Mesh(new THREE.BoxGeometry(30, 10.5, 24), getBuildingMaterial(idx + 1));
        hangar.position.set(hg.x, 5.25, hg.z);
        scene.add(hangar);
        addWorldCollider(hg.x, hg.z, 15.2, 12.2, 0, 'Northbay Hangar');
      });

      // Perimeter Fence (leaving access road x=106..134 open on south edge z = -2260)
      const fenceMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.65, roughness: 0.4 });
      const addF = (fx: number, fz: number, w: number, d: number) => {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2, d), fenceMat);
        wall.position.set(fx, 1.1, fz);
        scene.add(wall);
        addWorldCollider(fx, fz, w * 0.5, d * 0.5, 0, 'Northbay Airport Fence', 0, 3.0);
      };
      addF(CITY2_AIRPORT_ZONE.centerX, CITY2_AIRPORT_ZONE.minZ, azW, 0.6); // North edge
      addF(CITY2_AIRPORT_ZONE.minX, CITY2_AIRPORT_ZONE.centerZ, 0.6, azD); // West edge
      addF(CITY2_AIRPORT_ZONE.maxX, CITY2_AIRPORT_ZONE.centerZ, 0.6, azD); // East edge
      addF(73, CITY2_AIRPORT_ZONE.maxZ, 66, 0.6); // South-west wing
      addF(347, CITY2_AIRPORT_ZONE.maxZ, 426, 0.6); // South-east wing (leaves x=106..134 open)
    };
    buildCity2AirportComplex();
  };
  buildNorthbayCity();

  const cwInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.4, 3.2), crosswalkMat, cwTransforms.length);
  const cwDummy = new THREE.Object3D();
  cwTransforms.forEach((tr, idx) => {
    cwDummy.position.set(tr.x, 0.038, tr.z);
    cwDummy.rotation.set(-Math.PI / 2, 0, tr.rotY);
    cwDummy.updateMatrix();
    cwInst.setMatrixAt(idx, cwDummy.matrix);
  });
  cwInst.instanceMatrix.needsUpdate = true;
  cwInst.computeBoundingSphere();
  scene.add(cwInst);

  // World Perimeter Walls matching full WORLD_BOUNDS (City 1 + Countryside Valley + Northbay City)
  const worldW = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX;
  const worldD = WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ;
  const worldMidZ = (WORLD_BOUNDS.minZ + WORLD_BOUNDS.maxZ) * 0.5;
  const southWall = new THREE.Mesh(new THREE.BoxGeometry(worldW, 1.4, 1.5), barrierMat);
  southWall.position.set(0, 0.7, WORLD_BOUNDS.maxZ);
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(worldW, 1.4, 1.5), barrierMat);
  northWall.position.set(0, 0.7, WORLD_BOUNDS.minZ);
  const eastWall = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.4, worldD), barrierMat);
  eastWall.position.set(WORLD_BOUNDS.maxX, 0.7, worldMidZ);
  const westWall = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.4, worldD), barrierMat);
  westWall.position.set(WORLD_BOUNDS.minX, 0.7, worldMidZ);
  scene.add(southWall, northWall, eastWall, westWall);

  // Instanced radial warm road light pools underneath every streetlamp (illuminates road at dusk/night/storm)
  const createLightPoolTexture = (): THREE.Texture => {
    if (typeof document === 'undefined') return createHeadlessFlatTexture(254, 240, 180);
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0.0, 'rgba(254, 243, 199, 0.95)');
    grad.addColorStop(0.28, 'rgba(253, 224, 71, 0.55)');
    grad.addColorStop(0.65, 'rgba(251, 191, 36, 0.18)');
    grad.addColorStop(1.0, 'rgba(251, 191, 36, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const streetLampPoolMat = new THREE.MeshBasicMaterial({
    map: createLightPoolTexture(),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  if (streetLampCoords.length > 0) {
    const poolInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(22.0, 22.0),
      streetLampPoolMat,
      streetLampCoords.length
    );
    poolInst.frustumCulled = false;
    const pDummy = new THREE.Object3D();
    for (let i = 0; i < streetLampCoords.length; i++) {
      const lp = streetLampCoords[i];
      pDummy.position.set(lp.x, lp.groundY + 0.06, lp.z);
      pDummy.rotation.set(-Math.PI / 2, 0, 0);
      pDummy.updateMatrix();
      poolInst.setMatrixAt(i, pDummy.matrix);
    }
    poolInst.instanceMatrix.needsUpdate = true;
    poolInst.computeBoundingSphere();
    scene.add(poolInst);
  }

  return {
    colliders,
    trafficLights,
    streetLampLights,
    streetLampCoords,
    streetLampPoolMat,
    roadworkBeacons,
    roadworkZones,
    curvedRoadPolylines,
    parkingSlots,
    skyscrapers: buildingMats,
    wetSurfaceMaterials,
    houses,
    houseBeacons,
    militaryGate,
  };
}
