import * as THREE from 'three';
import {
  AIRPORT_ZONE,
  CAR_CATALOG,
  CITY2_AIRPORT_ZONE,
  CITY2_GATEWAY_Z,
  CITY2_ROAD_X,
  CITY2_ROAD_Z,
  COUNTRYSIDE_INTERCHANGE_Z,
  CURVED_ROAD_SPECS,
  CarSpec,
  ControlSettingsState,
  DEFAULT_CONTROL_SETTINGS,
  DRAG_STRIP_ZONE,
  DrivewayCarEntry,
  FARM_ZONES,
  FUEL_STATIONS,
  HIGHWAY_COORD,
  HouseProperty,
  MILITARY_BASE,
  MechanicalFailureAlert,
  NORTH_HWY_Z_END,
  NORTH_HWY_Z_START,
  OUTER_EAST_AVENUE_X,
  OUTER_NORTH_AVENUE_Z,
  POI_LIST,
  PanelKey,
  PanelState,
  RACETRACK_ZONE,
  ROAD_COORDS,
  TimeMode,
  TuningState,
  WEATHER_LABELS,
  WEATHER_MODES,
  WORLD_BOUNDS,
  WeatherMode,
  getDistrictName,
} from './catalog';
import { CombatSystem, CombatTargetBox } from './combatSystem';
import { DebrisSystem } from './debris';
import { EmergencySceneManager } from './emergencySystem';
import {
  EVADE_ESCAPE_DISTANCE,
  PRECINCT_CENTER,
  PRECINCT_RESPAWN,
  PoliceStatus,
  PoliceSystem,
} from './policeSystem';
import { ProceduralPBR } from './pbrTextures';
import {
  VehiclePhysicsState,
  WalkerPhysicsState,
  createInitialVehiclePhysics,
  resetVehiclePhysics,
  stepVehiclePhysics,
  stepWalkingPhysics,
} from './physics';
import { snapTeleportToRightHandRoad } from './roadNav';
import { SoftBodyMeshDeformer, SoftBodyPhysics, computeCrashHealthLoss } from './softBody';
import { soundEngine } from './soundEngine';
import { TrafficAndPedManager } from './trafficAndPeds';
import {
  WEATHER_CONFIGS,
  computeDerivedTuningStats,
  computeEffectiveWeatherTireMultiplier,
} from './tuningStats';
import {
  EmergencyRig,
  HumanoidRig,
  VehicleRig,
  WalkerRig,
  applyPanelAnimations,
  buildAmbulanceRig,
  buildFireTruckRig,
  buildPoliceOfficerRig,
  buildVehicleModel,
  buildWalkerModel,
  syncEngineMods,
  syncTuningParts,
} from './vehicleBuilder';
import { BuiltWorldData, buildOpenWorld } from './worldBuilder';
import { HIGHWAY_SLIP_RAMPS, UNDER_HW_ROUNDABOUTS, WorldElevation } from './worldElevation';

export interface HudSnapshot {
  carId: string;
  carName: string;
  doors: 2 | 4;
  horsepower: number;
  mode: 'driving' | 'walking';
  district: string;
  speedMph: number;
  gear: number;
  rpm: number;
  maxRpm: number;
  boostBar: number;
  nosFuel: number;
  fuel: number;
  outOfFuel: boolean;
  isElectric: boolean;
  refueling: boolean;
  health: number;
  totaled: boolean;
  missingWheels: number;
  engineDamaged: boolean;
  rolledOver: boolean;
  offroad: boolean;
  tractionSlip: number;
  policeStatus: PoliceStatus;
  wantedLevel: number;
  nearestPoliceDist: number;
  evadeProgress: number;
  arrestProgress: number;
  bustedReason: string | null;
  offenseLabel: string | null;
  activeCpus: number;
  proxyCpus: number;
  totalCpus: number;
  worldTrafficTotal: number;
  activePeds: number;
  proxyPeds: number;
  camModeName: string;
  headlightsOn: boolean;
  timeModeName: string;
  clockLabel: string;
  autoTime: boolean;
  weather: WeatherMode;
  weatherLabel: string;
  autoWeather: boolean;
  nearbyEnterLabel: string | null;
  nearbyHouseLabel: string | null;
  claimedHouseId: string | null;
  claimedHouseName: string | null;
  drivewayFleet: DrivewayCarEntry[];
  panels: PanelState;
  mechAlerts: MechanicalFailureAlert[];
  prompt: string | null;
  playerHealth: number;
  isTank: boolean;
  tankReloadPct: number;
  tuningUnlocked: boolean;
  tuningZoneName: string | null;
}

const CAM_NAMES = ['Chase', 'Far Chase', 'Hood', 'Orbit', '1st Person'];
const TIME_NAMES = ['Day', 'Sunset', 'Night'];

class ParticleFX {
  private readonly MAX = 110;
  private items: Array<{
    active: boolean;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
    scale: number;
  }> = [];
  private mesh: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const geo = new THREE.SphereGeometry(0.18, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.52 });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    for (let i = 0; i < this.MAX; i++) {
      this.items.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 1,
      });
      this.dummy.position.set(0, -50, 0);
      this.dummy.scale.setScalar(0.01);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, this.tmpColor.set('#e2e8f0'));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex = '#e2e8f0',
    scale = 1.0,
    maxLife = 0.65
  ): void {
    for (let i = 0; i < this.MAX; i++) {
      const p = this.items[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = vx;
        p.vy = vy;
        p.vz = vz;
        p.life = 0;
        p.maxLife = maxLife;
        p.scale = scale;
        this.mesh.setColorAt(i, this.tmpColor.set(colorHex));
        if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
        return;
      }
    }
  }

  update(dt: number): void {
    let anyDirty = false;
    for (let i = 0; i < this.MAX; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      anyDirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.dummy.position.set(0, -50, 0);
        this.dummy.scale.setScalar(0.01);
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const t = p.life / p.maxLife;
        const s = p.scale * (0.6 + t * 1.8) * (1 - t * 0.7);
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.scale.setScalar(Math.max(0.01, s));
      }
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (anyDirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

class RainParticleFX {
  private readonly COUNT = 260;
  private mesh: THREE.InstancedMesh;
  private mat: THREE.MeshBasicMaterial;
  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();
  private lastModeKey = '';
  private drops: Array<{ ox: number; oy: number; oz: number; speed: number; phase: number }> = [];

  constructor(scene: THREE.Scene) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    this.mat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, this.COUNT);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);

    for (let i = 0; i < this.COUNT; i++) {
      this.drops.push({
        ox: (Math.random() - 0.5) * 46,
        oy: Math.random() * 21,
        oz: (Math.random() - 0.5) * 46,
        speed: 18 + Math.random() * 11,
        phase: Math.random() * Math.PI * 2,
      });
      this.mesh.setColorAt(i, this.tmpColor.set('#bae6fd'));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(
    dt: number,
    cx: number,
    cy: number,
    cz: number,
    rainInt: number,
    snowInt: number,
    hailInt: number,
    dustInt: number,
    stormWind: boolean
  ): void {
    const maxInt = Math.max(rainInt, snowInt, hailInt, dustInt);
    this.mesh.visible = maxInt > 0.03;
    if (!this.mesh.visible) return;

    const isDust = dustInt >= Math.max(rainInt, snowInt, hailInt) && dustInt > 0.08;
    const isSnow = snowInt >= Math.max(rainInt, hailInt, dustInt) && snowInt > 0.08;
    const isHail = hailInt > 0.12;
    const modeKey = isDust ? 'dust' : isSnow ? 'snow' : isHail ? 'hail' : 'rain';
    const colorsDirty = modeKey !== this.lastModeKey;
    if (colorsDirty) {
      this.lastModeKey = modeKey;
      for (let i = 0; i < this.COUNT; i++) {
        if (isDust) this.tmpColor.set(i % 2 === 0 ? '#d97706' : '#fbbf24');
        else if (isSnow) this.tmpColor.set('#f8fafc');
        else if (isHail && i % 2 === 0) this.tmpColor.set('#e0f2fe');
        else this.tmpColor.set('#bae6fd');
        this.mesh.setColorAt(i, this.tmpColor);
      }
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }

    this.mat.opacity = isSnow ? 0.62 * Math.min(1, snowInt) : isDust ? 0.36 * Math.min(1, dustInt) : 0.46 * Math.min(1, maxInt);
    const activeCount = Math.max(16, Math.floor(this.COUNT * Math.min(1, maxInt)));
    this.mesh.count = activeCount;

    for (let i = 0; i < activeCount; i++) {
      const d = this.drops[i];
      d.phase += dt * (isSnow ? 2.4 : 4.2);

      if (isDust) {
        d.ox += (16 + d.speed * 0.45) * dt;
        d.oz += Math.sin(d.phase) * 3.5 * dt;
        d.oy -= (1.4 + Math.cos(d.phase) * 1.1) * dt;
        if (d.ox > 23) d.ox -= 46;
        if (d.oy < 0) d.oy += 14;
        if (d.oy > 15) d.oy -= 14;
        this.dummy.scale.set(0.15, 0.09, 0.15);
        this.dummy.rotation.set(0.1, d.phase * 0.3, -0.35);
      } else if (isSnow) {
        const gale = stormWind ? 10.5 : 2.1;
        d.oy -= d.speed * (stormWind ? 0.32 : 0.17) * dt;
        d.ox += (gale + Math.sin(d.phase) * 1.6) * dt;
        d.oz += Math.cos(d.phase * 0.8) * 1.1 * dt;
        if (d.oy < -1) d.oy += 21;
        if (d.ox > 23) d.ox -= 46;
        const sz = i % 3 === 0 ? 0.13 : 0.095;
        this.dummy.scale.set(sz, sz, sz);
        this.dummy.rotation.set(d.phase * 0.25, d.phase * 0.35, stormWind ? -0.42 : 0);
      } else if (isHail && i % 2 === 0) {
        d.oy -= d.speed * 1.48 * dt;
        d.ox += (stormWind ? 6.2 : 3.2) * dt;
        if (d.oy < -1) d.oy += 21;
        if (d.ox > 23) d.ox -= 46;
        this.dummy.scale.set(0.085, 0.17, 0.085);
        this.dummy.rotation.set(0, 0, -0.18);
      } else {
        const fallMult = stormWind ? 1.38 : 1.0;
        const windX = stormWind ? 5.6 : 1.6;
        d.oy -= d.speed * fallMult * dt;
        d.ox += windX * dt;
        if (d.oy < -1) d.oy += 21;
        if (d.ox > 23) d.ox -= 46;
        this.dummy.scale.set(0.025, 0.72, 0.025);
        this.dummy.rotation.set(0, 0, stormWind ? -0.22 : -0.07);
      }

      this.dummy.position.set(cx + d.ox, Math.max(0.2, cy + d.oy), cz + d.oz);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class ApexEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pbr: ProceduralPBR;
  private worldData: BuiltWorldData;
  private trafficMgr: TrafficAndPedManager;
  private debrisSys: DebrisSystem;
  private policeSys: PoliceSystem;
  private emergencySys: EmergencySceneManager;
  private combatSys: CombatSystem;
  private cruiserRigs: VehicleRig[] = [];
  private cruiserDeformers: SoftBodyMeshDeformer[] = [];
  private cruiserLastDeformCount: number[] = [];
  private tankPursuerRigs: VehicleRig[] = [];
  private tankPursuerDeformers: SoftBodyMeshDeformer[] = [];
  private tankPursuerLastDeformCount: number[] = [];
  private emergencyRigs: Array<VehicleRig | EmergencyRig> = [];
  private emergencyDeformers: SoftBodyMeshDeformer[] = [];
  private emergencyLastDeformCount: number[] = [];
  private officerRigs: HumanoidRig[] = [];
  private militaryGateOpen = false;
  private militaryGateAngle = 0;
  private particles: ParticleFX;
  private rainFx: RainParticleFX;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private streetLampPointLights: THREE.PointLight[] = [];
  private curLampGlow = 0;

  private playerCarRig: VehicleRig;
  private walkerRig: WalkerRig;
  private softBody: SoftBodyPhysics;
  private meshDeformer = new SoftBodyMeshDeformer();

  public readonly isSoftwareGl: boolean;
  public phys: VehiclePhysicsState;
  public walker: WalkerPhysicsState;
  public tuning: TuningState;
  private tuningByCar = new Map<string, TuningState>();
  public controls: ControlSettingsState;
  public panels: PanelState = {
    doorFL: false,
    doorFR: false,
    doorRL: false,
    doorRR: false,
    hood: false,
    trunk: false,
  };

  public mode: 'driving' | 'walking' = 'driving';
  public camMode = 0;
  public camYaw = 0;
  public camPitch = 0.24;
  public headlightsOn = true;
  public timeMode: TimeMode = 0;
  public timeOfDayHours = 12.0;
  private targetTimeHours: number | null = null;
  private atmosphereBoostTimer = 0;
  public autoTime = true;
  public weather: WeatherMode = 'clear';
  public autoWeather = true;
  public trafficDensity = 24;
  public cpuRenderDistance = 155;
  public isTitleStage = true;
  public isPaused = false;
  public playerHealth = 100;
  private lastNonTankCarId = 'amg_one';
  private tankFireCooldown = 0;
  private tankRecoil = 0;
  private fuelAlertGiven = false;
  private refuelingNow = false;
  private refuelPromptTimer = 0;
  private combatTargetsScratch: CombatTargetBox[] = [];
  private lampPickedScratch: Array<{ distSq: number; idx: number }> = [];
  private lastAppliedBldgEmissive = -1;
  private lastAppliedLampHex = -1;
  private lastAppliedWetness = -1;
  private lampLightTimer = 0;
  private tmpMuzzlePos = new THREE.Vector3();
  private tmpMuzzleDir = new THREE.Vector3();
  private tmpMuzzleQuat = new THREE.Quaternion();

  public claimedHouseId: string | null = null;
  public drivewayFleet: DrivewayCarEntry[] = [];
  private drivewayUidSeq = 1;

  public keys: Record<string, boolean> = {};
  public touch = { gas: false, brake: false, left: false, right: false };

  private minimapCanvas: HTMLCanvasElement | null = null;
  private worldmapCanvas: HTMLCanvasElement | null = null;
  private onHudUpdate: (snap: HudSnapshot) => void;

  private frameId = 0;
  private lastTime = performance.now();
  private hudEmitAccum = 0;
  private titleOrbitAngle = 0.55;
  private camShake = 0;
  private promptText: string | null = null;
  private promptTimer = 0;
  private smokeAccum = 0;
  private weatherTimer = 0;
  private lightningFlash = 0;
  private beaconTimer = 0;
  private sunOffsetX = 120;
  private sunOffsetY = 200;
  private sunOffsetZ = 100;
  private destroyed = false;

  // Smooth atmosphere state + pre-allocated scratch THREE.Colors (zero per-frame heap allocations)
  private curBgColor = new THREE.Color('#6db3f2');
  private curFogColor = new THREE.Color('#8ec5f8');
  private curSunColor = new THREE.Color('#fffbeb');
  private curHemiSky = new THREE.Color('#e0f2fe');
  private curHemiGnd = new THREE.Color('#334155');
  private curLampColor = new THREE.Color('#64748b');
  private curFogDensity = 0.00105;
  private curSunInt = 1.32;
  private curHemiInt = 0.74;
  private curEnvInt = 0.22;
  private curBldgEmissive = 0.25;
  private curWetness = 0;
  private curRainIntensity = 0;
  private curSnowIntensity = 0;
  private curHailIntensity = 0;
  private curDustIntensity = 0;

  private tmpBgA = new THREE.Color();
  private tmpBgB = new THREE.Color();
  private tmpFogA = new THREE.Color();
  private tmpFogB = new THREE.Color();
  private tmpSunA = new THREE.Color();
  private tmpSunB = new THREE.Color();
  private tmpHemiSkyA = new THREE.Color();
  private tmpHemiSkyB = new THREE.Color();
  private tmpHemiGndA = new THREE.Color();
  private tmpHemiGndB = new THREE.Color();
  private tmpLampA = new THREE.Color();
  private tmpLampB = new THREE.Color();
  private tmpWeatherTint = new THREE.Color();

  private camDesiredPos = new THREE.Vector3();
  private camLookTarget = new THREE.Vector3();
  private camCurrentPos = new THREE.Vector3(-4.5, 4.5, 22);
  private camCurrentLook = new THREE.Vector3(-4.5, 1.0, 34);

  constructor(
    container: HTMLElement,
    onHudUpdate: (snap: HudSnapshot) => void,
    startImmediately: boolean
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isTitleStage = !startImmediately;
    this.isSoftwareGl = detectSoftwareWebGL();

    const w = Math.max(1, container.clientWidth || window.innerWidth || 1280);
    const h = Math.max(1, container.clientHeight || window.innerHeight || 720);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, true);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const domEl = this.renderer.domElement;
    domEl.style.position = 'fixed';
    domEl.style.inset = '0';
    domEl.style.width = '100%';
    domEl.style.height = '100%';
    domEl.style.display = 'block';
    domEl.dataset.testid = 'game-canvas';
    container.appendChild(domEl);

    this.scene = new THREE.Scene();
    this.scene.background = this.curBgColor;
    this.scene.fog = new THREE.FogExp2('#8ec5f8', 0.00115);

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.15, 1400);
    this.camera.position.set(12, 4.8, 44);

    this.pbr = new ProceduralPBR();
    this.pbr.init(this.renderer, this.scene);

    this.hemiLight = new THREE.HemisphereLight('#e0f2fe', '#334155', 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fffbeb', 1.75);
    this.sunLight.position.set(140, 220, 120);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 520;
    const dShadow = 135;
    this.sunLight.shadow.camera.left = -dShadow;
    this.sunLight.shadow.camera.right = dShadow;
    this.sunLight.shadow.camera.top = dShadow;
    this.sunLight.shadow.camera.bottom = -dShadow;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.particles = new ParticleFX(this.scene);
    this.rainFx = new RainParticleFX(this.scene);
    for (let li = 0; li < 6; li++) {
      const pLight = new THREE.PointLight('#fde68a', 0, 62, 1.1);
      this.scene.add(pLight);
      this.streetLampPointLights.push(pLight);
    }
    this.worldData = buildOpenWorld(this.scene, this.pbr, this.isSoftwareGl);
    this.trafficMgr = new TrafficAndPedManager(
      this.scene,
      this.pbr,
      this.worldData.parkingSlots,
      this.isSoftwareGl
    );
    this.debrisSys = new DebrisSystem(this.scene, this.pbr);
    this.policeSys = new PoliceSystem();
    this.emergencySys = new EmergencySceneManager();
    this.combatSys = new CombatSystem(this.scene);

    const cruisers = this.policeSys.getCruisers();
    for (let i = 0; i < cruisers.length; i++) {
      const rig = buildVehicleModel(
        this.policeSys.cruiserSpec,
        '#0f172a',
        '#cbd5e1',
        this.pbr,
        false,
        this.isSoftwareGl,
        true
      );
      rig.root.position.set(cruisers[i].x, cruisers[i].y, cruisers[i].z);
      rig.root.rotation.y = cruisers[i].yaw;
      this.scene.add(rig.root);
      const deformer = new SoftBodyMeshDeformer();
      deformer.registerBodyGroup(rig.bodyGroup);
      this.cruiserRigs.push(rig);
      this.cruiserDeformers.push(deformer);
      this.cruiserLastDeformCount.push(0);
    }

    const tankPursuers = this.policeSys.getTankPursuers();
    for (let i = 0; i < tankPursuers.length; i++) {
      const tRig = buildVehicleModel(
        this.policeSys.tankSpec,
        '#365314',
        '#1e293b',
        this.pbr,
        false,
        this.isSoftwareGl,
        false
      );
      tRig.root.visible = false;
      this.scene.add(tRig.root);
      const tDeformer = new SoftBodyMeshDeformer();
      tDeformer.registerBodyGroup(tRig.bodyGroup);
      this.tankPursuerRigs.push(tRig);
      this.tankPursuerDeformers.push(tDeformer);
      this.tankPursuerLastDeformCount.push(0);
    }

    const emergencyUnits = this.emergencySys.getUnits();
    for (let i = 0; i < emergencyUnits.length; i++) {
      const u = emergencyUnits[i];
      const rig =
        u.kind === 'police'
          ? buildVehicleModel(this.policeSys.cruiserSpec, '#0f172a', '#cbd5e1', this.pbr, false, this.isSoftwareGl, true)
          : u.kind === 'ambulance'
          ? buildAmbulanceRig(this.pbr, this.isSoftwareGl)
          : buildFireTruckRig(this.pbr, this.isSoftwareGl);
      rig.root.position.set(u.x, u.y, u.z);
      rig.root.rotation.y = u.yaw;
      rig.root.visible = true;
      this.scene.add(rig.root);
      const eDeformer = new SoftBodyMeshDeformer();
      eDeformer.registerBodyGroup(rig.bodyGroup);
      this.emergencyRigs.push(rig);
      this.emergencyDeformers.push(eDeformer);
      this.emergencyLastDeformCount.push(0);
    }

    const officers = this.policeSys.getOfficers();
    for (let i = 0; i < officers.length; i++) {
      const oRig = buildPoliceOfficerRig();
      oRig.root.visible = false;
      this.scene.add(oRig.root);
      this.officerRigs.push(oRig);
    }

    const defaultCar = CAR_CATALOG.amg_one;
    this.tuning = { carId: defaultCar.id, ...defaultCar.defaults };
    this.tuningByCar.set(defaultCar.id, { ...this.tuning });
    this.controls = {
      ...DEFAULT_CONTROL_SETTINGS,
      binds: { ...DEFAULT_CONTROL_SETTINGS.binds },
    };

    this.phys = createInitialVehiclePhysics();
    this.softBody = new SoftBodyPhysics(defaultCar);
    this.walker = {
      pos: { x: this.phys.pos.x - 2.2, y: this.phys.pos.y, z: this.phys.pos.z },
      velY: 0,
      yaw: 0,
      speed: 0,
      walkCycle: 0,
    };

    this.playerCarRig = buildVehicleModel(
      defaultCar,
      this.tuning.paintColor,
      this.tuning.rimColor,
      this.pbr,
      true,
      this.isSoftwareGl,
      false,
      this.tuning.twoToneColor,
      this.tuning
    );
    this.playerCarRig.root.position.set(this.phys.pos.x, this.phys.pos.y, this.phys.pos.z);
    this.scene.add(this.playerCarRig.root);
    this.meshDeformer.registerBodyGroup(this.playerCarRig.bodyGroup);

    this.walkerRig = buildWalkerModel();
    this.walkerRig.root.visible = false;
    this.scene.add(this.walkerRig.root);

    this.applyAtmosphere(0.05, true);
    this.applyHeadlights();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.emitHud();
    this.tick();
  }

  setMinimapCanvas(c: HTMLCanvasElement | null): void {
    this.minimapCanvas = c;
  }

  setWorldmapCanvas(c: HTMLCanvasElement | null): void {
    this.worldmapCanvas = c;
    if (c) this.drawWorldMap();
  }

  resize(): void {
    if (this.destroyed) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth || 1280);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight || 720);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, true);
  }

  startPlay(): void {
    this.isTitleStage = false;
    this.camYaw = 0;
    this.camPitch = 0.24;
    soundEngine.setMuted(this.isPaused);
    this.emitHud();
  }

  setPaused(paused: boolean): void {
    this.isPaused = paused;
    soundEngine.setMuted(paused);
    if (paused) {
      Object.keys(this.keys).forEach((k) => {
        this.keys[k] = false;
      });
    }
  }

  getActiveTuningZone(): { unlocked: boolean; zoneName: string | null } {
    const refX = this.mode === 'driving' ? this.phys.pos.x : this.walker.pos.x;
    const refZ = this.mode === 'driving' ? this.phys.pos.z : this.walker.pos.z;

    if (Math.abs(refX - 60) <= 32 && Math.abs(refZ - 60) <= 36) {
      return { unlocked: true, zoneName: 'Downtown Multi-Storey Garage' };
    }
    if (Math.abs(refX - 180) <= 32 && Math.abs(refZ + 60) <= 36) {
      return { unlocked: true, zoneName: 'Eastside Parking Garage' };
    }
    if (Math.abs(refX - 46) <= 26 && refZ >= -66 && refZ <= -14) {
      return { unlocked: true, zoneName: 'APEX Tuning HQ' };
    }
    const house = this.getClaimedHouse();
    if (
      house &&
      (Math.hypot(refX - house.drivewayX, refZ - house.drivewayZ) <= 24 ||
        Math.hypot(refX - house.houseX, refZ - house.houseZ) <= 26)
    ) {
      return { unlocked: true, zoneName: house.name };
    }
    return { unlocked: false, zoneName: null };
  }

  private getOrInitCarTuning(spec: CarSpec): TuningState {
    const saved = this.tuningByCar.get(spec.id);
    if (saved) {
      return { ...saved };
    }
    const fresh: TuningState = { carId: spec.id, ...spec.defaults };
    this.tuningByCar.set(spec.id, { ...fresh });
    return fresh;
  }

  showPrompt(msg: string, duration = 2.6): void {
    this.promptText = msg;
    this.promptTimer = duration;
    this.emitHud();
  }

  getClaimedHouse(): HouseProperty | null {
    if (!this.claimedHouseId) return null;
    return this.worldData.houses.find((h) => h.id === this.claimedHouseId) || null;
  }

  findNearbyClaimableHouse(maxDist = 28): HouseProperty | null {
    const refX = this.mode === 'driving' ? this.phys.pos.x : this.walker.pos.x;
    const refZ = this.mode === 'driving' ? this.phys.pos.z : this.walker.pos.z;
    let best: HouseProperty | null = null;
    let bestDist = maxDist;
    for (let i = 0; i < this.worldData.houses.length; i++) {
      const h = this.worldData.houses[i];
      if (h.id === this.claimedHouseId) continue;
      const d = Math.min(
        Math.hypot(h.drivewayX - refX, h.drivewayZ - refZ),
        Math.hypot(h.houseX - refX, h.houseZ - refZ)
      );
      if (d < bestDist) {
        bestDist = d;
        best = h;
      }
    }
    return best;
  }

  claimNearestHouse(): void {
    const h = this.findNearbyClaimableHouse(34);
    if (!h) {
      const cur = this.getClaimedHouse();
      if (cur) {
        this.showPrompt(`Already own ${cur.name}. Drive to another suburban driveway to switch!`);
      } else {
        this.showPrompt('Drive up to any suburban driveway in the 4 hill suburbs to claim a house [E]');
      }
      return;
    }

    this.claimedHouseId = h.id;
    this.worldData.houseBeacons.forEach((mat, id) => {
      mat.color.set(id === h.id ? '#10b981' : '#38bdf8');
    });
    this.trafficMgr.syncDrivewayFleet(h, this.drivewayFleet, this.pbr, this.isSoftwareGl);
    this.drawWorldMap();
    this.showPrompt(`Claimed ${h.name} (${h.district})! Spawn up to 4 cars in your driveway via Garage [M]`);
    this.emitHud();
  }

  spawnCarAtHouseDriveway(carId = this.tuning.carId): void {
    const house = this.getClaimedHouse();
    if (!house) {
      this.showPrompt('Claim a suburban house [E] first — multi-car spawning only works at your house!');
      return;
    }
    if (this.drivewayFleet.length >= 4) {
      this.showPrompt(`${house.name} driveway is full (4/4). Remove a slot before spawning another car.`);
      return;
    }
    const spec = CAR_CATALOG[carId] || CAR_CATALOG.amg_one;
    if (spec.spawnable === false) {
      this.showPrompt(`${spec.name} cannot be spawned — steal it at Fort Apex Military Base!`);
      return;
    }
    const isSameAsActive = carId === this.tuning.carId;
    const paintColor = isSameAsActive ? this.tuning.paintColor : spec.defaults.paintColor;
    const rimColor = isSameAsActive ? this.tuning.rimColor : spec.defaults.rimColor;
    this.drivewayFleet.push({
      uid: `dw_${this.drivewayUidSeq++}`,
      carId: spec.id,
      paintColor,
      rimColor,
    });
    this.trafficMgr.syncDrivewayFleet(house, this.drivewayFleet, this.pbr, this.isSoftwareGl);
    this.showPrompt(`Parked ${spec.name} in ${house.name} driveway (${this.drivewayFleet.length}/4)`);
    this.emitHud();
  }

  removeDrivewayCar(uid: string): void {
    const house = this.getClaimedHouse();
    this.drivewayFleet = this.drivewayFleet.filter((c) => c.uid !== uid);
    this.trafficMgr.syncDrivewayFleet(house, this.drivewayFleet, this.pbr, this.isSoftwareGl);
    this.emitHud();
  }

  clearDrivewayFleet(): void {
    const house = this.getClaimedHouse();
    this.drivewayFleet = [];
    this.trafficMgr.syncDrivewayFleet(house, [], this.pbr, this.isSoftwareGl);
    this.showPrompt('Cleared house driveway');
    this.emitHud();
  }

  fastTravelHome(): void {
    const house = this.getClaimedHouse();
    if (!house) return;
    // Place player safely on the street right beside their claimed driveway
    const streetX = house.drivewayX - Math.sin(house.drivewayYaw) * 9.5;
    const streetZ = house.drivewayZ - Math.cos(house.drivewayYaw) * 9.5;
    this.fastTravel(streetX, streetZ, house.name);
  }

  selectCar(carId: string): void {
    const spec = CAR_CATALOG[carId];
    if (!spec) return;
    if (spec.spawnable === false) {
      this.showPrompt(`${spec.name} cannot be spawned from Garage — steal it from Fort Apex Military Base!`);
      return;
    }
    this.tuningByCar.set(this.tuning.carId, { ...this.tuning });
    this.lastNonTankCarId = spec.id;
    this.scene.remove(this.playerCarRig.root);
    this.tuning = this.getOrInitCarTuning(spec);
    this.panels = {
      doorFL: false,
      doorFR: false,
      doorRL: false,
      doorRR: false,
      hood: false,
      trunk: false,
    };
    this.playerCarRig = buildVehicleModel(
      spec,
      this.tuning.paintColor,
      this.tuning.rimColor,
      this.pbr,
      true,
      this.isSoftwareGl,
      false,
      this.tuning.twoToneColor,
      this.tuning
    );
    this.softBody.setSpec(spec);
    this.meshDeformer.registerBodyGroup(this.playerCarRig.bodyGroup);
    this.applyHeadlights();
    resetVehiclePhysics(this.phys);
    this.playerCarRig.root.position.set(this.phys.pos.x, this.phys.pos.y, this.phys.pos.z);
    this.playerCarRig.root.rotation.set(0, this.phys.yaw, 0, 'YXZ');
    this.playerCarRig.bodyGroup.position.y = this.tuning.rideHeight;
    this.scene.add(this.playerCarRig.root);
    this.fuelAlertGiven = false;
    this.refuelingNow = false;
    if (this.mode === 'walking') {
      this.mode = 'driving';
      this.walkerRig.root.visible = false;
    }
    this.showPrompt(`Spawned ${spec.name}`);
    this.emitHud();
  }

  updateTuning(partial: Partial<TuningState>): void {
    const zone = this.getActiveTuningZone();
    if (!zone.unlocked) {
      this.showPrompt('Tuning locked — drive to a Garage, APEX Tuning HQ, or your Claimed House', 2.8);
      this.emitHud();
      return;
    }
    Object.assign(this.tuning, partial);
    const derived = computeDerivedTuningStats(this.playerCarRig.spec, this.tuning);
    this.tuning.horsepower = derived.horsepower;
    this.tuning.turbos = derived.turbos;
    this.tuning.maxBoost = derived.maxBoost;
    this.tuning.tireGrip = derived.tireGrip;
    this.tuning.brakeForce = derived.brakeForce;
    this.tuning.rideHeight = derived.rideHeight;
    this.tuning.suspStiffness = derived.suspStiffnessMult;
    this.tuning.suspDamping = derived.suspDampingMult;
    this.tuning.suspTravel = derived.suspTravelMult;

    if (partial.paintColor) {
      this.playerCarRig.paintMat.color.set(partial.paintColor);
    }
    if (partial.twoToneColor && this.playerCarRig.twoToneMat) {
      this.playerCarRig.twoToneMat.color.set(partial.twoToneColor);
    }
    if (partial.rimColor) {
      this.playerCarRig.rimMat.color.set(partial.rimColor);
    }
    syncTuningParts(this.playerCarRig, this.tuning);
    this.tuningByCar.set(this.tuning.carId, { ...this.tuning });
    this.emitHud();
  }

  togglePanel(key: PanelKey): void {
    const spec = CAR_CATALOG[this.tuning.carId];
    if (spec.doors === 2 && (key === 'doorRL' || key === 'doorRR')) {
      this.showPrompt(`${spec.name} is a 2-door coupe`);
      return;
    }
    this.panels[key] = !this.panels[key];
    this.emitHud();
  }

  toggleMode(): void {
    if (this.mode === 'driving') {
      this.mode = 'walking';
      this.panels.doorFL = true;
      const sideX = Math.cos(this.phys.yaw) * (this.playerCarRig.spec.halfW + 1.15);
      const sideZ = -Math.sin(this.phys.yaw) * (this.playerCarRig.spec.halfW + 1.15);
      this.walker.pos.x = this.phys.pos.x + sideX;
      this.walker.pos.z = this.phys.pos.z + sideZ;
      this.walker.pos.y = WorldElevation.getGroundHeight(this.walker.pos.x, this.walker.pos.z, this.phys.pos.y).y;
      this.walker.velY = 0;
      this.walker.yaw = this.phys.yaw;
      this.walkerRig.root.visible = true;
      this.phys.vel.x *= 0.2;
      this.phys.vel.z *= 0.2;
      this.showPrompt('On Foot — Walk near any car and press [F] to enter');
    } else {
      const ownDist = Math.hypot(this.walker.pos.x - this.phys.pos.x, this.walker.pos.z - this.phys.pos.z);
      const cpuCandidate = this.trafficMgr.findClosestEnterableVehicle(
        this.walker.pos.x,
        this.walker.pos.y,
        this.walker.pos.z,
        6.8
      );

      if (ownDist <= 6.5 && (!cpuCandidate || ownDist <= cpuCandidate.dist + 0.4)) {
        this.mode = 'driving';
        this.panels.doorFL = false;
        this.walkerRig.root.visible = false;
        this.showPrompt(`Entered ${this.playerCarRig.spec.name}`);
      } else if (cpuCandidate) {
        this.trafficMgr.parkOldPlayerCar(
          this.playerCarRig.spec.id,
          this.tuning.paintColor,
          this.tuning.rimColor,
          this.phys.pos.x,
          this.phys.pos.y,
          this.phys.pos.z,
          this.phys.yaw,
          this.pbr,
          this.isSoftwareGl
        );

        const claimed = this.trafficMgr.claimEnterableVehicle(cpuCandidate.kind, cpuCandidate.id);
        if (claimed) {
          if (claimed.uid) {
            this.drivewayFleet = this.drivewayFleet.filter((c) => c.uid !== claimed.uid);
          }
          if (claimed.hadDriver) {
            this.trafficMgr.ejectHijackedDriver(
              claimed.x,
              claimed.y,
              claimed.z,
              claimed.yaw,
              Math.sin(claimed.yaw) * claimed.speed,
              Math.cos(claimed.yaw) * claimed.speed
            );
            this.policeSys.reportOffense('hijack', claimed.x, claimed.z);
          }
          this.tuningByCar.set(this.tuning.carId, { ...this.tuning });
          const newSpec = CAR_CATALOG[claimed.modelId] || CAR_CATALOG.bmw_5;
          if (newSpec.id !== 'apex_tank') {
            this.lastNonTankCarId = newSpec.id;
          } else {
            this.tankFireCooldown = 0;
          }
          this.scene.remove(this.playerCarRig.root);
          const savedForEntered = !claimed.hadDriver ? this.tuningByCar.get(newSpec.id) : undefined;
          this.tuning = savedForEntered
            ? {
                ...savedForEntered,
                carId: newSpec.id,
                paintColor: claimed.color,
                rimColor: claimed.rimColor || savedForEntered.rimColor,
              }
            : {
                carId: newSpec.id,
                ...newSpec.defaults,
                paintColor: claimed.color,
                rimColor: claimed.rimColor || newSpec.defaults.rimColor,
              };
          this.panels = {
            doorFL: false,
            doorFR: false,
            doorRL: false,
            doorRR: false,
            hood: false,
            trunk: false,
          };
          this.playerCarRig = buildVehicleModel(
            newSpec,
            this.tuning.paintColor,
            this.tuning.rimColor,
            this.pbr,
            true,
            this.isSoftwareGl,
            false,
            this.tuning.twoToneColor,
            this.tuning
          );
          this.scene.add(this.playerCarRig.root);
          this.softBody.setSpec(newSpec);
          this.meshDeformer.registerBodyGroup(this.playerCarRig.bodyGroup);

          resetVehiclePhysics(this.phys, claimed.x, claimed.z, claimed.yaw);
          this.fuelAlertGiven = false;
          this.refuelingNow = false;
          this.phys.pos.y = claimed.y;
          this.phys.vel.x = Math.sin(claimed.yaw) * claimed.speed * 0.65;
          this.phys.vel.z = Math.cos(claimed.yaw) * claimed.speed * 0.65;

          this.mode = 'driving';
          this.walkerRig.root.visible = false;
          this.applyHeadlights();
          this.showPrompt(
            newSpec.id === 'apex_tank'
              ? `Entered ${newSpec.name} — Aim Mouse & Press [G / Click] to Fire Cannon`
              : `Entered ${newSpec.name}`
          );
        }
      } else {
        this.showPrompt('Move closer to your car or any CPU car to enter [F]');
      }
    }
    this.emitHud();
  }

  cycleCamera(): void {
    this.camMode = (this.camMode + 1) % CAM_NAMES.length;
    this.showPrompt(`Camera: ${CAM_NAMES[this.camMode]}`);
    this.emitHud();
  }

  toggleHeadlights(): void {
    this.headlightsOn = !this.headlightsOn;
    this.applyHeadlights();
    this.showPrompt(`Headlights ${this.headlightsOn ? 'ON' : 'OFF'}`);
    this.emitHud();
  }

  private isLowLightHour(): boolean {
    const h = ((this.timeOfDayHours % 24) + 24) % 24;
    return h < 6.5 || h > 17.4;
  }

  private applyHeadlights(): void {
    const on = this.headlightsOn;
    const showBeams = on && (this.isLowLightHour() || this.weather !== 'clear');
    this.playerCarRig.headlightMat.emissiveIntensity = on ? 2.4 : 0.15;
    this.playerCarRig.headlightSpots.forEach((s) => {
      s.intensity = showBeams ? 2.0 : 0;
    });
    this.playerCarRig.headlightBeams.forEach((b) => {
      b.visible = showBeams;
    });
  }

  cycleTimeOfDay(): void {
    const next = ((this.timeMode + 1) % 3) as TimeMode;
    this.applyTimeOfDay(next);
    this.showPrompt(`Time shifting to ${TIME_NAMES[next]}`);
    this.emitHud();
  }

  applyTimeOfDay(mode: TimeMode): void {
    this.timeMode = mode;
    this.targetTimeHours = null;
    this.timeOfDayHours = mode === 0 ? 12.0 : mode === 1 ? 18.2 : 23.0;
    this.atmosphereBoostTimer = 0.65;
    this.applyHeadlights();
    this.applyAtmosphere(0.18);
  }

  setAutoTime(enabled: boolean): void {
    this.autoTime = enabled;
    this.emitHud();
  }

  private formatClockLabel(hours: number): string {
    const h24 = ((hours % 24) + 24) % 24;
    const wholeH = Math.floor(h24);
    const mins = Math.floor((h24 - wholeH) * 60);
    const period = wholeH >= 12 ? 'PM' : 'AM';
    const h12 = wholeH % 12 === 0 ? 12 : wholeH % 12;
    return `${h12}:${mins < 10 ? '0' : ''}${mins} ${period}`;
  }

  cycleWeather(): void {
    const nextIdx = (WEATHER_MODES.indexOf(this.weather) + 1) % WEATHER_MODES.length;
    this.setWeather(WEATHER_MODES[nextIdx], false);
    this.showPrompt(`Weather shifting to ${WEATHER_LABELS[this.weather]}`);
    this.emitHud();
  }

  setWeather(mode: WeatherMode, preserveAuto = false): void {
    this.weather = mode;
    if (!preserveAuto) {
      this.weatherTimer = 0;
    }
    this.applyHeadlights();
  }

  setAutoWeather(enabled: boolean): void {
    this.autoWeather = enabled;
    this.weatherTimer = 0;
    this.emitHud();
  }

  private getWeatherGripMultiplier(): number {
    const surface = this.phys.offroad ? 'grass' : 'asphalt';
    const derived = computeDerivedTuningStats(this.playerCarRig.spec, this.tuning);
    return computeEffectiveWeatherTireMultiplier(this.weather, surface, derived);
  }

  private applyAtmosphere(dt: number, immediate = false): void {
    const h = ((this.timeOfDayHours % 24) + 24) % 24;
    if (this.targetTimeHours === null) {
      this.timeMode = h >= 7.5 && h < 17.0 ? 0 : (h >= 17.0 && h < 20.0) || (h >= 5.2 && h < 7.5) ? 1 : 2;
    }

    const stops = [
      { hr: 0.0, bg: '#070d1a', fog: '#0b1326', fogD: 0.00155, sunC: '#93c5fd', sunI: 0.45, hSky: '#334155', hGnd: '#0f172a', hI: 0.42, envI: 0.07, bldg: 1.35, lamp: '#fef08a' },
      { hr: 5.0, bg: '#0e172a', fog: '#1e293b', fogD: 0.00150, sunC: '#93c5fd', sunI: 0.48, hSky: '#475569', hGnd: '#0f172a', hI: 0.45, envI: 0.08, bldg: 1.15, lamp: '#fef08a' },
      { hr: 6.5, bg: '#d98365', fog: '#eab094', fogD: 0.00130, sunC: '#ffb076', sunI: 1.25, hSky: '#fed7aa', hGnd: '#334155', hI: 0.66, envI: 0.16, bldg: 0.65, lamp: '#fde047' },
      { hr: 9.0, bg: '#6db3f2', fog: '#8ec5f8', fogD: 0.00105, sunC: '#fffbeb', sunI: 1.32, hSky: '#e0f2fe', hGnd: '#334155', hI: 0.74, envI: 0.22, bldg: 0.25, lamp: '#64748b' },
      { hr: 15.5, bg: '#6db3f2', fog: '#8ec5f8', fogD: 0.00105, sunC: '#fffbeb', sunI: 1.32, hSky: '#e0f2fe', hGnd: '#334155', hI: 0.74, envI: 0.22, bldg: 0.25, lamp: '#64748b' },
      { hr: 18.2, bg: '#d97757', fog: '#ea8c68', fogD: 0.00135, sunC: '#ff9e5e', sunI: 1.45, hSky: '#fed7aa', hGnd: '#312e81', hI: 0.68, envI: 0.16, bldg: 0.85, lamp: '#fde047' },
      { hr: 20.2, bg: '#070d1a', fog: '#0b1326', fogD: 0.00155, sunC: '#93c5fd', sunI: 0.45, hSky: '#334155', hGnd: '#0f172a', hI: 0.42, envI: 0.07, bldg: 1.35, lamp: '#fef08a' },
      { hr: 24.0, bg: '#070d1a', fog: '#0b1326', fogD: 0.00155, sunC: '#93c5fd', sunI: 0.45, hSky: '#334155', hGnd: '#0f172a', hI: 0.42, envI: 0.07, bldg: 1.35, lamp: '#fef08a' },
    ];

    let sA = stops[0];
    let sB = stops[1];
    for (let i = 0; i < stops.length - 1; i++) {
      if (h >= stops[i].hr && h <= stops[i + 1].hr) {
        sA = stops[i];
        sB = stops[i + 1];
        break;
      }
    }
    const alpha = sB.hr > sA.hr ? (h - sA.hr) / (sB.hr - sA.hr) : 0;

    const tgtBg = this.tmpBgA.set(sA.bg).lerp(this.tmpBgB.set(sB.bg), alpha);
    const tgtFog = this.tmpFogA.set(sA.fog).lerp(this.tmpFogB.set(sB.fog), alpha);
    let tgtFogD = sA.fogD + (sB.fogD - sA.fogD) * alpha;
    const tgtSunC = this.tmpSunA.set(sA.sunC).lerp(this.tmpSunB.set(sB.sunC), alpha);
    let tgtSunI = sA.sunI + (sB.sunI - sA.sunI) * alpha;
    const tgtHemiSky = this.tmpHemiSkyA.set(sA.hSky).lerp(this.tmpHemiSkyB.set(sB.hSky), alpha);
    const tgtHemiGnd = this.tmpHemiGndA.set(sA.hGnd).lerp(this.tmpHemiGndB.set(sB.hGnd), alpha);
    let tgtHemiI = sA.hI + (sB.hI - sA.hI) * alpha;
    const tgtEnvI = sA.envI + (sB.envI - sA.envI) * alpha;
    let tgtBldg = sA.bldg + (sB.bldg - sA.bldg) * alpha;
    const tgtLamp = this.tmpLampA.set(sA.lamp).lerp(this.tmpLampB.set(sB.lamp), alpha);

    const dayArc = ((h - 6) / 12) * Math.PI;
    if (h >= 5.5 && h <= 18.8) {
      this.sunOffsetX = Math.cos(dayArc) * 180;
      this.sunOffsetY = Math.max(105, Math.sin(dayArc) * 215);
      this.sunOffsetZ = 120;
    } else {
      this.sunOffsetX = -90;
      this.sunOffsetY = 180;
      this.sunOffsetZ = -100;
    }

    const nightMode = h < 6.0 || h > 19.2;
    const w = this.weather;
    const wCfg = WEATHER_CONFIGS[w] || WEATHER_CONFIGS.clear;
    const tgtWetness = wCfg.wetness;
    const tgtRain = wCfg.rainIntensity;
    const tgtSnow = wCfg.snowIntensity;
    const tgtHail = wCfg.hailIntensity;
    const tgtDust = wCfg.dustIntensity;
    if (w !== 'clear') {
      tgtFogD = Math.max(tgtFogD, wCfg.fogDensity);
    }

    if (w === 'overcast') {
      tgtBg.lerp(this.tmpWeatherTint.set(nightMode ? '#111827' : '#8596a8'), 0.65);
      tgtFog.lerp(this.tmpWeatherTint.set(nightMode ? '#1e293b' : '#94a3b8'), 0.65);
      tgtSunI *= 0.68;
      tgtHemiI *= 0.92;
    } else if (w === 'drizzle') {
      tgtBg.lerp(this.tmpWeatherTint.set(nightMode ? '#0f172a' : '#6b7e91'), 0.72);
      tgtFog.lerp(this.tmpWeatherTint.set(nightMode ? '#1e293b' : '#7b8fa3'), 0.74);
      tgtSunI *= 0.66;
      tgtHemiI *= 0.90;
      tgtLamp.set('#fde047');
    } else if (w === 'rain') {
      tgtBg.lerp(this.tmpWeatherTint.set(nightMode ? '#0a1220' : '#53687e'), 0.78);
      tgtFog.lerp(this.tmpWeatherTint.set(nightMode ? '#0f172a' : '#64748b'), 0.78);
      tgtSunI *= 0.58;
      tgtHemiI *= 0.86;
      tgtLamp.set('#fef08a');
    } else if (w === 'storm') {
      tgtBg.lerp(this.tmpWeatherTint.set(nightMode ? '#050811' : '#283344'), 0.86);
      tgtFog.lerp(this.tmpWeatherTint.set(nightMode ? '#090d1a' : '#334155'), 0.86);
      tgtSunI *= 0.34;
      tgtHemiI *= 0.65;
      tgtBldg = Math.max(tgtBldg, 1.05);
      tgtLamp.set('#fef08a');
    } else if (w === 'hail') {
      tgtBg.lerp(this.tmpWeatherTint.set(nightMode ? '#0b1322' : '#3b4d63'), 0.84);
      tgtFog.lerp(this.tmpWeatherTint.set(nightMode ? '#141f33' : '#4f6278'), 0.84);
      tgtSunI *= 0.42;
      tgtHemiI *= 0.72;
      tgtBldg = Math.max(tgtBldg, 0.9);
      tgtLamp.set('#fef08a');
    } else if (w === 'fog') {
      tgtBg.lerp(this.tmpWeatherTint.set(nightMode ? '#111827' : '#94a3b8'), 0.82);
      tgtFog.lerp(this.tmpWeatherTint.set(nightMode ? '#1e293b' : '#cbd5e1'), 0.85);
      tgtSunI *= 0.55;
      tgtLamp.set('#fde047');
    } else if (w === 'heatwave') {
      tgtBg.lerp(this.tmpWeatherTint.set(nightMode ? '#1c1917' : '#f59e0b'), nightMode ? 0.25 : 0.24);
      tgtFog.lerp(this.tmpWeatherTint.set(nightMode ? '#292524' : '#fde68a'), nightMode ? 0.25 : 0.32);
      tgtSunC.lerp(this.tmpWeatherTint.set('#fed7aa'), 0.35);
      tgtSunI *= 1.18;
    } else if (w === 'dust_storm') {
      tgtBg.lerp(this.tmpWeatherTint.set(nightMode ? '#451a03' : '#b45309'), 0.78);
      tgtFog.lerp(this.tmpWeatherTint.set(nightMode ? '#78350f' : '#d97706'), 0.82);
      tgtSunC.lerp(this.tmpWeatherTint.set('#f59e0b'), 0.55);
      tgtSunI *= 0.52;
      tgtHemiI *= 0.78;
      tgtLamp.set('#fbbf24');
    } else if (w === 'snow') {
      tgtBg.lerp(this.tmpWeatherTint.set(nightMode ? '#111827' : '#cbd5e1'), 0.78);
      tgtFog.lerp(this.tmpWeatherTint.set(nightMode ? '#1e293b' : '#e2e8f0'), 0.82);
      tgtSunI *= 0.68;
      tgtHemiI *= 0.95;
      tgtLamp.set('#fef08a');
    } else if (w === 'blizzard') {
      tgtBg.lerp(this.tmpWeatherTint.set(nightMode ? '#1e293b' : '#e2e8f0'), 0.88);
      tgtFog.lerp(this.tmpWeatherTint.set(nightMode ? '#334155' : '#f1f5f9'), 0.90);
      tgtSunI *= 0.45;
      tgtHemiI *= 0.88;
      tgtLamp.set('#fef08a');
    }

    // Smooth exponential blending across weather & day/night transitions (zero snap!)
    const tgtLampGlow =
      h < 6.2 || h > 18.8
        ? 1.0
        : h < 7.2 || h > 17.6
        ? 0.68
        : w === 'storm' || w === 'hail' || w === 'blizzard' || w === 'dust_storm'
        ? 0.66
        : w === 'rain' || w === 'fog' || w === 'snow' || w === 'drizzle'
        ? 0.38
        : 0.0;
    const blendRate = this.atmosphereBoostTimer > 0 || this.targetTimeHours !== null ? 11.0 : 1.7;
    const blend = immediate ? 1 : 1 - Math.exp(-blendRate * dt);
    this.curBgColor.lerp(tgtBg, blend);
    this.curFogColor.lerp(tgtFog, blend);
    this.curSunColor.lerp(tgtSunC, blend);
    this.curHemiSky.lerp(tgtHemiSky, blend);
    this.curHemiGnd.lerp(tgtHemiGnd, blend);
    this.curLampColor.lerp(tgtLamp, blend);
    this.curFogDensity += (tgtFogD - this.curFogDensity) * blend;
    this.curSunInt += (tgtSunI - this.curSunInt) * blend;
    this.curHemiInt += (tgtHemiI - this.curHemiInt) * blend;
    this.curEnvInt += (tgtEnvI - this.curEnvInt) * blend;
    this.curBldgEmissive += (tgtBldg - this.curBldgEmissive) * blend;
    this.curWetness += (tgtWetness - this.curWetness) * blend;
    this.curRainIntensity += (tgtRain - this.curRainIntensity) * blend;
    this.curSnowIntensity += (tgtSnow - this.curSnowIntensity) * blend;
    this.curHailIntensity += (tgtHail - this.curHailIntensity) * blend;
    this.curDustIntensity += (tgtDust - this.curDustIntensity) * blend;
    this.curLampGlow += (tgtLampGlow - this.curLampGlow) * blend;

    this.scene.background = this.curBgColor;
    (this.scene.fog as THREE.FogExp2).color.copy(this.curFogColor);
    (this.scene.fog as THREE.FogExp2).density = this.curFogDensity;
    this.sunLight.color.copy(this.curSunColor);
    this.sunLight.intensity = this.curSunInt + this.lightningFlash * 3.5;
    this.hemiLight.color.copy(this.curHemiSky);
    this.hemiLight.groundColor.copy(this.curHemiGnd);
    this.hemiLight.intensity = this.curHemiInt + this.lightningFlash * 1.4;
    this.scene.environmentIntensity = this.curEnvInt;
    this.renderer.toneMappingExposure = 0.96;

    if (immediate || Math.abs(this.curBldgEmissive - this.lastAppliedBldgEmissive) > 0.012) {
      this.lastAppliedBldgEmissive = this.curBldgEmissive;
      this.worldData.skyscrapers.forEach((m) => (m.emissiveIntensity = this.curBldgEmissive));
    }
    const lampHex = this.curLampColor.getHex();
    if (immediate || lampHex !== this.lastAppliedLampHex) {
      this.lastAppliedLampHex = lampHex;
      this.worldData.streetLampLights.forEach((b) =>
        (b.material as THREE.MeshBasicMaterial).color.copy(this.curLampColor)
      );
    }
    this.worldData.streetLampPoolMat.opacity = this.curLampGlow * (this.isSoftwareGl ? 0.65 : 0.56);

    const lampCoords = this.worldData.streetLampCoords;
    this.lampLightTimer -= dt;
    if (
      lampCoords &&
      lampCoords.length > 0 &&
      this.streetLampPointLights.length > 0 &&
      (immediate || this.lampLightTimer <= 0)
    ) {
      this.lampLightTimer = 0.14;
      if (this.curLampGlow > 0.04) {
        const refX = this.mode === 'driving' ? this.phys.pos.x : this.walker.pos.x;
        const refZ = this.mode === 'driving' ? this.phys.pos.z : this.walker.pos.z;
        const kCount = Math.min(this.streetLampPointLights.length, lampCoords.length);
        const picked = this.lampPickedScratch;
        picked.length = 0;
        for (let i = 0; i < lampCoords.length; i++) {
          const dx = lampCoords[i].x - refX;
          const dz = lampCoords[i].z - refZ;
          const distSq = dx * dx + dz * dz;
          if (picked.length < kCount || distSq < picked[picked.length - 1].distSq) {
            picked.push({ distSq, idx: i });
            picked.sort((a, b) => a.distSq - b.distSq);
            if (picked.length > kCount) picked.pop();
          }
        }
        const lightInt = this.curLampGlow * (this.isSoftwareGl ? 24.0 : 30.0);
        for (let li = 0; li < this.streetLampPointLights.length; li++) {
          const pLight = this.streetLampPointLights[li];
          if (li < picked.length && picked[li].distSq < 130 * 130) {
            const lp = lampCoords[picked[li].idx];
            pLight.position.set(lp.x, lp.y - 0.45, lp.z);
            pLight.color.copy(this.curLampColor);
            pLight.intensity = lightInt;
          } else {
            pLight.intensity = 0;
          }
        }
      } else {
        for (let li = 0; li < this.streetLampPointLights.length; li++) {
          this.streetLampPointLights[li].intensity = 0;
        }
      }
    }

    if (immediate || Math.abs(this.curWetness - this.lastAppliedWetness) > 0.01) {
      this.lastAppliedWetness = this.curWetness;
      const rough = 0.78 - this.curWetness * 0.56;
      const metal = 0.08 + this.curWetness * 0.28;
      this.worldData.wetSurfaceMaterials.forEach((m) => {
        m.roughness = rough;
        m.metalness = metal;
      });
    }
  }

  repairAndReset(): void {
    const tuningZone = this.getActiveTuningZone();
    if (!tuningZone.unlocked) {
      this.showPrompt('Repairs are only allowed at City Garages, Tuning HQ, and Claimed Houses!', 2.6);
      return;
    }
    if (this.policeSys.status === 'busted') {
      this.payFineAndRespawn();
      return;
    }
    if (this.policeSys.status === 'chasing') {
      this.showPrompt('Cannot repair vehicle during an active police chase!', 2.6);
      return;
    }
    resetVehiclePhysics(this.phys);
    this.fuelAlertGiven = false;
    this.refuelingNow = false;
    this.softBody.repair();
    this.playerHealth = 100;
    this.meshDeformer.reset();
    this.meshDeformer.syncDetachedParts(this.softBody.detachedParts);
    for (let w = 0; w < this.playerCarRig.wheelGroups.length; w++) {
      this.playerCarRig.wheelGroups[w].visible = true;
    }
    this.debrisSys.clear();
    if (this.mode === 'walking') {
      this.mode = 'driving';
      this.walkerRig.root.visible = false;
    }
    this.showPrompt('Vehicle Repaired & Stabilized');
    this.emitHud();
  }

  payFineAndRespawn(): void {
    this.policeSys.resetAfterArrest();
    this.combatSys.clear();
    this.trafficMgr.resetMilitaryAlert();
    this.trafficMgr.ensureFortApexTankRespawned(true);
    this.playerHealth = 100;
    this.tankFireCooldown = 0;

    for (let i = 0; i < this.cruiserDeformers.length; i++) {
      this.cruiserDeformers[i].reset();
      this.cruiserDeformers[i].syncDetachedParts(this.policeSys.getCruisers()[i].softBody.detachedParts);
      this.cruiserLastDeformCount[i] = 0;
      for (let w = 0; w < this.cruiserRigs[i].wheelGroups.length; w++) {
        this.cruiserRigs[i].wheelGroups[w].visible = true;
      }
    }
    for (let i = 0; i < this.tankPursuerDeformers.length; i++) {
      this.tankPursuerDeformers[i].reset();
      this.tankPursuerDeformers[i].syncDetachedParts(this.policeSys.getTankPursuers()[i].softBody.detachedParts);
      this.tankPursuerLastDeformCount[i] = 0;
      this.tankPursuerRigs[i].root.visible = false;
      for (let w = 0; w < this.tankPursuerRigs[i].wheelGroups.length; w++) {
        this.tankPursuerRigs[i].wheelGroups[w].visible = true;
      }
    }
    this.militaryGateOpen = false;
    this.militaryGateAngle = 0;
    if (this.worldData.militaryGate) {
      this.worldData.militaryGate.collider.disabled = false;
      this.worldData.militaryGate.leftPivot.rotation.y = 0;
      this.worldData.militaryGate.rightPivot.rotation.y = 0;
    }
    for (let o = 0; o < this.officerRigs.length; o++) {
      this.officerRigs[o].root.visible = false;
    }
    this.debrisSys.clear();

    // Confiscate stolen tank on arrest so player never spawns at Metro Precinct with M1X Tank
    if (this.playerCarRig.spec.id === 'apex_tank') {
      this.selectCar(this.lastNonTankCarId || 'amg_one');
    }

    resetVehiclePhysics(this.phys, PRECINCT_RESPAWN.x, PRECINCT_RESPAWN.z, PRECINCT_RESPAWN.yaw);
    this.softBody.repair();
    this.meshDeformer.reset();
    this.meshDeformer.syncDetachedParts(this.softBody.detachedParts);
    for (let w = 0; w < this.playerCarRig.wheelGroups.length; w++) {
      this.playerCarRig.wheelGroups[w].visible = true;
    }
    if (this.mode === 'walking') {
      this.mode = 'driving';
      this.walkerRig.root.visible = false;
    }
    this.camCurrentPos.set(PRECINCT_RESPAWN.x, this.phys.pos.y + 4.5, PRECINCT_RESPAWN.z - 12);
    this.camCurrentLook.set(PRECINCT_RESPAWN.x, this.phys.pos.y + 1.1, PRECINCT_RESPAWN.z);
    this.showPrompt('Fine Paid — Released from Metro Police Precinct');
    this.emitHud();
  }

  fireTankWeapon(): void {
    if (
      this.isTitleStage ||
      this.isPaused ||
      this.mode !== 'driving' ||
      this.playerCarRig.spec.id !== 'apex_tank' ||
      this.phys.totaled ||
      this.policeSys.status === 'busted'
    ) {
      return;
    }
    if (this.tankFireCooldown > 0) return;

    this.tankFireCooldown = 1.65;
    this.tankRecoil = 1.0;
    this.camShake = Math.min(1, this.camShake + 0.62);

    this.playerCarRig.root.updateMatrixWorld(true);
    if (this.playerCarRig.barrelPivot) {
      this.tmpMuzzlePos.set(0, 0, 3.15);
      this.playerCarRig.barrelPivot.localToWorld(this.tmpMuzzlePos);
      this.playerCarRig.barrelPivot.getWorldQuaternion(this.tmpMuzzleQuat);
      this.tmpMuzzleDir.set(0, 0, 1).applyQuaternion(this.tmpMuzzleQuat).normalize();
    } else {
      const aimYaw = this.phys.yaw + this.camYaw;
      this.tmpMuzzleDir.set(Math.sin(aimYaw), 0.04, Math.cos(aimYaw)).normalize();
      this.tmpMuzzlePos.set(
        this.phys.pos.x + this.tmpMuzzleDir.x * 4.5,
        this.phys.pos.y + 1.65,
        this.phys.pos.z + this.tmpMuzzleDir.z * 4.5
      );
    }

    this.combatSys.fireTankShell(
      'player_tank',
      this.tmpMuzzlePos.x,
      this.tmpMuzzlePos.y,
      this.tmpMuzzlePos.z,
      this.tmpMuzzleDir.x,
      this.tmpMuzzleDir.y,
      this.tmpMuzzleDir.z,
      124
    );
    soundEngine.playTankCannon();
    for (let s = 0; s < 8; s++) {
      this.particles.spawn(
        this.tmpMuzzlePos.x,
        this.tmpMuzzlePos.y,
        this.tmpMuzzlePos.z,
        this.tmpMuzzleDir.x * (6 + Math.random() * 8) + (Math.random() - 0.5) * 4,
        1.2 + Math.random() * 3.2,
        this.tmpMuzzleDir.z * (6 + Math.random() * 8) + (Math.random() - 0.5) * 4,
        s < 4 ? '#fde047' : '#cbd5e1',
        1.3,
        0.55
      );
    }
    if (Math.hypot(this.phys.pos.x - MILITARY_BASE.centerX, this.phys.pos.z - MILITARY_BASE.centerZ) < 175) {
      this.trafficMgr.notifyBaseAttacked();
    }
    this.emitHud();
  }

  private openMilitaryGate(bx: number, bz: number): void {
    if (this.militaryGateOpen) return;
    this.militaryGateOpen = true;
    if (this.worldData.militaryGate) {
      this.worldData.militaryGate.collider.disabled = true;
    }
    this.policeSys.reportBaseBreach(bx, bz);
    this.trafficMgr.notifyBaseAttacked();
    soundEngine.playCollision(0.75);
    for (let s = 0; s < 10; s++) {
      this.particles.spawn(
        bx + (Math.random() - 0.5) * 3,
        1.2 + Math.random() * 1.6,
        bz + (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 10,
        2 + Math.random() * 5,
        (Math.random() - 0.5) * 10,
        '#fb923c',
        0.95,
        0.55
      );
    }
    this.showPrompt('FORT APEX GATE RAMMED OPEN!', 2.8);
  }

  fastTravel(x: number, z: number, label?: string): void {
    if (this.policeSys.status === 'chasing') {
      this.showPrompt('Teleport locked during an active police chase!', 2.6);
      return;
    }
    const snapped = snapTeleportToRightHandRoad(x, z);
    resetVehiclePhysics(this.phys, snapped.x, snapped.z, snapped.yaw);
    this.phys.pos.y = snapped.y;
    if (this.mode === 'walking') {
      this.walker.pos.x = snapped.x - Math.cos(snapped.yaw) * 2.1;
      this.walker.pos.z = snapped.z + Math.sin(snapped.yaw) * 2.1;
      this.walker.pos.y = snapped.y;
      this.walker.yaw = snapped.yaw;
    }
    this.camCurrentPos.set(
      snapped.x - Math.sin(snapped.yaw) * 12,
      snapped.y + 4.5,
      snapped.z - Math.cos(snapped.yaw) * 12
    );
    this.camCurrentLook.set(snapped.x, snapped.y + 1.1, snapped.z);
    this.showPrompt(`Fast Travelled to ${label || getDistrictName(snapped.x, snapped.z, snapped.y)}`);
    this.emitHud();
  }

  orbitDrag(dx: number, dy: number): void {
    this.camYaw -= dx * 0.006;
    this.camPitch = Math.max(-0.05, Math.min(1.05, this.camPitch + dy * 0.005));
  }

  private getInputIntent() {
    const b = this.controls.binds;
    const k = this.keys;
    return {
      throttle: Boolean(k[b.forward] || k.ArrowUp || this.touch.gas),
      brake: Boolean(k[b.backward] || k.ArrowDown || this.touch.brake),
      left: Boolean(k[b.left] || k.ArrowLeft || this.touch.left),
      right: Boolean(k[b.right] || k.ArrowRight || this.touch.right),
      handbrake: Boolean(k[b.handbrake]),
      jump: Boolean(k.Space || k[b.handbrake]),
      nos: Boolean(k[b.nos] || k.ShiftRight),
    };
  }

  private refreshCombatTargets(includeOfficers: boolean): void {
    const spec = this.playerCarRig.spec;
    const playerBox: CombatTargetBox =
      this.mode === 'driving'
        ? {
            id: -1,
            kind: 'player',
            x: this.phys.pos.x,
            y: this.phys.pos.y,
            z: this.phys.pos.z,
            yaw: this.phys.yaw,
            halfW: spec.halfW,
            halfL: spec.halfL,
            height: spec.dims.roofH,
          }
        : {
            id: -1,
            kind: 'player',
            x: this.walker.pos.x,
            y: this.walker.pos.y,
            z: this.walker.pos.z,
            yaw: this.walker.yaw,
            halfW: 0.45,
            halfL: 0.45,
            height: 1.75,
          };
    const trafficTargets = this.trafficMgr.getCombatTargets(playerBox);
    this.combatTargetsScratch.length = 0;
    for (let ti = 0; ti < trafficTargets.length; ti++) {
      this.combatTargetsScratch.push(trafficTargets[ti]);
    }
    const cruisersForCombat = this.policeSys.getCruisers();
    for (let ci = 0; ci < cruisersForCombat.length; ci++) {
      const c = cruisersForCombat[ci];
      this.combatTargetsScratch.push({
        id: c.id,
        kind: 'police',
        x: c.x,
        y: c.y,
        z: c.z,
        yaw: c.yaw,
        halfW: this.policeSys.cruiserSpec.halfW,
        halfL: this.policeSys.cruiserSpec.halfL,
        height: this.policeSys.cruiserSpec.dims.roofH,
      });
    }
    const tanksForCombat = this.policeSys.getTankPursuers();
    for (let ti = 0; ti < tanksForCombat.length; ti++) {
      const tp = tanksForCombat[ti];
      if (!tp.active) continue;
      this.combatTargetsScratch.push({
        id: 9800 + tp.id,
        kind: 'police',
        x: tp.x,
        y: tp.y,
        z: tp.z,
        yaw: tp.yaw,
        halfW: this.policeSys.tankSpec.halfW,
        halfL: this.policeSys.tankSpec.halfL,
        height: this.policeSys.tankSpec.dims.roofH,
      });
    }
    const emergForCombat = this.emergencySys.getUnits();
    for (let ei = 0; ei < emergForCombat.length; ei++) {
      const eu = emergForCombat[ei];
      this.combatTargetsScratch.push({
        id: eu.id,
        kind: 'emergency',
        x: eu.x,
        y: eu.y,
        z: eu.z,
        yaw: eu.yaw,
        halfW: eu.halfW,
        halfL: eu.halfL,
        height: eu.height,
      });
    }
    if (includeOfficers) {
      const officers = this.policeSys.getOfficers();
      for (let oi = 0; oi < officers.length; oi++) {
        const off = officers[oi];
        if (!off.active || !off.alive) continue;
        this.combatTargetsScratch.push({
          id: oi,
          kind: 'officer',
          x: off.x,
          y: off.y,
          z: off.z,
          yaw: off.yaw,
          halfW: 0.42,
          halfL: 0.42,
          height: 1.72,
        });
      }
    }
  }

  private tick = (): void => {
    if (this.destroyed) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.isPaused) {
      soundEngine.setMuted(true);
    } else {
      const spec = this.playerCarRig.spec;
      const intent = this.getInputIntent();

      if (!this.isTitleStage) {
        const prevLowLight = this.isLowLightHour();

        if (this.atmosphereBoostTimer > 0) {
          this.atmosphereBoostTimer = Math.max(0, this.atmosphereBoostTimer - dt);
        }

        // Smooth crisp slew when targetTimeHours is set, or relaxed ~12.5 min 24h cycle
        if (this.targetTimeHours !== null) {
          let diff = this.targetTimeHours - this.timeOfDayHours;
          if (diff > 12) diff -= 24;
          if (diff < -12) diff += 24;
          const step = 48.0 * dt;
          if (Math.abs(diff) <= step) {
            this.timeOfDayHours = this.targetTimeHours;
            this.targetTimeHours = null;
          } else {
            this.timeOfDayHours = (this.timeOfDayHours + Math.sign(diff) * step + 24) % 24;
          }
        } else if (this.autoTime) {
          // Longer, relaxed ~12.5 minute full 24h day/night cycle
          this.timeOfDayHours = (this.timeOfDayHours + dt * 0.032) % 24;
        }

        if (prevLowLight !== this.isLowLightHour()) {
          this.applyHeadlights();
        }

        if (this.autoWeather) {
          this.weatherTimer += dt;
          const weatherDur = WEATHER_CONFIGS[this.weather]?.durationSeconds ?? 160;
          if (this.weatherTimer >= weatherDur) {
            this.weatherTimer = 0;
            const nextIdx = (WEATHER_MODES.indexOf(this.weather) + 1) % WEATHER_MODES.length;
            this.setWeather(WEATHER_MODES[nextIdx], true);
            this.showPrompt(`Weather shifting to ${WEATHER_LABELS[this.weather]}`);
          }
        }

        if (this.weather === 'storm' || this.weather === 'hail') {
          if (this.lightningFlash > 0) {
            this.lightningFlash = Math.max(0, this.lightningFlash - dt * 5.2);
          } else if (Math.random() < dt * (this.weather === 'storm' ? 0.14 : 0.06)) {
            this.lightningFlash = 1.0;
          }
        } else if (this.lightningFlash > 0) {
          this.lightningFlash = 0;
        }

        this.applyAtmosphere(dt);

        const busted = this.policeSys.status === 'busted';

        if (busted) {
          soundEngine.silence();
          soundEngine.updateSiren(false, 999, dt);
        } else if (this.mode === 'driving') {
          const prevTotaled = this.phys.totaled;
          const trafficObstacles = this.trafficMgr.getVehicleObstacles();
          const policeObstacles = this.policeSys.getVehicleObstacles();
          const emergencyObstacles = this.emergencySys.getVehicleObstacles();
          const vehicleObstacles = trafficObstacles.concat(policeObstacles, emergencyObstacles);

          const prePlayerVx = this.phys.vel.x;
          const prePlayerVz = this.phys.vel.z;
          const prePlayerSpeed = Math.hypot(prePlayerVx, prePlayerVz);

          const preSoftPerf = this.softBody.getPerformanceModifiers();
          const playerDerived = computeDerivedTuningStats(spec, this.tuning);
          const playerPtw = (playerDerived.horsepower * preSoftPerf.engineFactor) / Math.max(500, playerDerived.totalMassKg);
          const weatherThermalMult = WEATHER_CONFIGS[this.weather]?.thermalLoadMult ?? 1.0;

          const stepRes = stepVehiclePhysics(
            this.phys,
            spec,
            this.tuning,
            this.controls,
            intent,
            this.worldData.colliders,
            dt,
            this.softBody,
            vehicleObstacles,
            this.getWeatherGripMultiplier(),
            weatherThermalMult
          );

          if (
            !this.militaryGateOpen &&
            stepRes.collision.collided &&
            stepRes.collision.label === 'Fort Apex Gate' &&
            (stepRes.collision.impactSpeed >= 6.0 || spec.id === 'apex_tank' || spec.mass >= 2800)
          ) {
            this.openMilitaryGate(stepRes.collision.worldPoint.x, stepRes.collision.worldPoint.z);
          }

          if (stepRes.vehicleCollision.collided && stepRes.vehicleCollision.hitObstacleIndex !== undefined) {
            const hitIdx = stepRes.vehicleCollision.hitObstacleIndex;
            const wp = stepRes.vehicleCollision.worldPoint;
            const toHitX = wp.x - this.phys.pos.x;
            const toHitZ = wp.z - this.phys.pos.z;
            const toHitLen = Math.hypot(toHitX, toHitZ) || 1;
            const playerIntoHit = (prePlayerVx * toHitX + prePlayerVz * toHitZ) / toHitLen;
            const playerAtFault = prePlayerSpeed > 4.6 && playerIntoHit > 3.6;

            if (hitIdx < trafficObstacles.length) {
              this.trafficMgr.applyObstacleImpact(
                hitIdx,
                stepRes.vehicleCollision.pushX || 0,
                stepRes.vehicleCollision.pushZ || 0,
                stepRes.vehicleCollision.impactSpeed,
                stepRes.vehicleCollision.worldPoint,
                stepRes.vehicleCollision.worldNormal,
                this.phys.vel,
                playerDerived.totalMassKg,
                playerPtw
              );
              if (playerAtFault && stepRes.vehicleCollision.impactSpeed > 4.8) {
                this.policeSys.reportOffense('collision', this.phys.pos.x, this.phys.pos.z);
              }
            } else if (hitIdx < trafficObstacles.length + policeObstacles.length) {
              const pObs = policeObstacles[hitIdx - trafficObstacles.length];
              if (pObs) {
                if (pObs.id >= 9800) {
                  const tpDebris = this.policeSys.applyTankPursuerImpact(
                    pObs.id,
                    stepRes.vehicleCollision.pushX || 0,
                    stepRes.vehicleCollision.pushZ || 0,
                    stepRes.vehicleCollision.impactSpeed,
                    stepRes.vehicleCollision.worldPoint,
                    stepRes.vehicleCollision.worldNormal,
                    this.phys.vel,
                    playerDerived.totalMassKg,
                    playerPtw
                  );
                  const hitTp = this.policeSys.getTankPursuers()[pObs.id - 9800];
                  if (hitTp) {
                    for (let cd = 0; cd < tpDebris.length; cd++) {
                      this.debrisSys.spawnFromLocal(
                        { x: hitTp.x, y: hitTp.y, z: hitTp.z },
                        hitTp.yaw,
                        { x: hitTp.vx, z: hitTp.vz },
                        tpDebris[cd],
                        this.policeSys.tankSpec.halfW,
                        this.policeSys.tankSpec.halfL,
                        this.policeSys.tankSpec.dims.wheelR,
                        '#365314',
                        '#1e293b'
                      );
                    }
                  }
                } else {
                  const cruiserDebris = this.policeSys.applyCruiserImpact(
                    pObs.id,
                    stepRes.vehicleCollision.pushX || 0,
                    stepRes.vehicleCollision.pushZ || 0,
                    stepRes.vehicleCollision.impactSpeed,
                    stepRes.vehicleCollision.worldPoint,
                    stepRes.vehicleCollision.worldNormal,
                    this.phys.vel,
                    playerDerived.totalMassKg,
                    playerPtw
                  );
                  const hitCruiser = this.policeSys.getCruisers()[pObs.id - 9000];
                  if (hitCruiser) {
                    for (let cd = 0; cd < cruiserDebris.length; cd++) {
                      this.debrisSys.spawnFromLocal(
                        { x: hitCruiser.x, y: hitCruiser.y, z: hitCruiser.z },
                        hitCruiser.yaw,
                        { x: hitCruiser.vx, z: hitCruiser.vz },
                        cruiserDebris[cd],
                        this.policeSys.cruiserSpec.halfW,
                        this.policeSys.cruiserSpec.halfL,
                        this.policeSys.cruiserSpec.dims.wheelR,
                        '#0f172a',
                        '#cbd5e1'
                      );
                    }
                  }
                }
              }
              if (playerAtFault && stepRes.vehicleCollision.impactSpeed > 3.5) {
                this.policeSys.reportOffense('rammed_police', this.phys.pos.x, this.phys.pos.z);
              }
            } else {
              const eObs = emergencyObstacles[hitIdx - trafficObstacles.length - policeObstacles.length];
              if (eObs) {
                const unitDebris = this.emergencySys.applyUnitImpact(
                  eObs.id,
                  stepRes.vehicleCollision.pushX || 0,
                  stepRes.vehicleCollision.pushZ || 0,
                  stepRes.vehicleCollision.impactSpeed,
                  stepRes.vehicleCollision.worldPoint,
                  stepRes.vehicleCollision.worldNormal,
                  this.phys.vel,
                  playerDerived.totalMassKg
                );
                const hitUnit = this.emergencySys.getUnits()[eObs.id - 9500];
                if (hitUnit) {
                  const ePaint =
                    hitUnit.kind === 'police' ? '#0f172a' : hitUnit.kind === 'fire' ? '#dc2626' : '#f8fafc';
                  for (let ud = 0; ud < unitDebris.length; ud++) {
                    this.debrisSys.spawnFromLocal(
                      { x: hitUnit.x, y: hitUnit.y, z: hitUnit.z },
                      hitUnit.yaw,
                      { x: hitUnit.vx, z: hitUnit.vz },
                      unitDebris[ud],
                      hitUnit.halfW,
                      hitUnit.halfL,
                      hitUnit.wheelR,
                      ePaint,
                      '#cbd5e1'
                    );
                  }
                  if (playerAtFault && stepRes.vehicleCollision.impactSpeed > 3.5) {
                    this.policeSys.reportOffense(
                      hitUnit.kind === 'police' ? 'rammed_police' : 'collision',
                      this.phys.pos.x,
                      this.phys.pos.z
                    );
                  }
                }
              }
            }
          }

          const pedHit = this.trafficMgr.checkPedestrianHits(
            this.phys.pos.x,
            this.phys.pos.y,
            this.phys.pos.z,
            this.phys.vel.x,
            this.phys.vel.z,
            spec.halfW,
            spec.halfL,
            this.phys.yaw
          );
          if (pedHit.hit) {
            this.camShake = Math.min(1, this.camShake + pedHit.impactSpeed * 0.015);
            soundEngine.playCollision(Math.min(0.45, pedHit.impactSpeed / 22));
            this.policeSys.reportOffense('pedestrian', this.phys.pos.x, this.phys.pos.z);
          }

          const officerRunOver = this.policeSys.checkOfficerRunOvers(
            this.phys.pos.x,
            this.phys.pos.y,
            this.phys.pos.z,
            this.phys.vel.x,
            this.phys.vel.z,
            spec.halfW,
            spec.halfL,
            this.phys.yaw,
            playerDerived.totalMassKg
          );
          if (officerRunOver.hit) {
            this.camShake = Math.min(1, this.camShake + 0.18);
            soundEngine.playCollision(0.35);
            this.policeSys.reportOffense('rammed_police', officerRunOver.worldPoint.x, officerRunOver.worldPoint.z);
          }

          const guardRunOver = this.trafficMgr.checkMilitaryGuardRunOvers(
            this.phys.pos.x,
            this.phys.pos.y,
            this.phys.pos.z,
            this.phys.vel.x,
            this.phys.vel.z,
            spec.halfW,
            spec.halfL,
            this.phys.yaw,
            playerDerived.totalMassKg
          );
          if (guardRunOver.hit) {
            this.camShake = Math.min(1, this.camShake + 0.18);
            soundEngine.playCollision(0.35);
            this.policeSys.reportBaseBreach(guardRunOver.worldPoint.x, guardRunOver.worldPoint.z);
          }

          for (let d = 0; d < stepRes.deformEvents.length; d++) {
            this.meshDeformer.deform(stepRes.deformEvents[d], this.playerCarRig.bodyGroup);
          }

          for (let de = 0; de < stepRes.detachedDebris.length; de++) {
            this.debrisSys.spawnFromLocal(
              this.phys.pos,
              this.phys.yaw,
              this.phys.vel,
              stepRes.detachedDebris[de],
              spec.halfW,
              spec.halfL,
              spec.dims.wheelR,
              this.tuning.paintColor,
              this.tuning.rimColor
            );
          }

          if (stepRes.totaled && !prevTotaled) {
            this.showPrompt('VEHICLE TOTALED — Press [R] to Repair', 3.4);
          }

          const maxImpact = Math.max(stepRes.collision.impactSpeed, stepRes.vehicleCollision.impactSpeed);
          if (maxImpact > 11.5) {
            const armorTough = Math.max(0.65, (spec.toughness || 1) * playerDerived.toughnessMult);
            const impactDamage = computeCrashHealthLoss(
              maxImpact,
              spec.id === 'apex_tank' ? armorTough * 3.5 : armorTough
            );
            this.playerHealth = Math.max(0, this.playerHealth - impactDamage);
          }
          if (maxImpact > 3.2 || (stepRes.deformEvents.length > 0 && stepRes.impactWorldPoints.length > 0)) {
            const sparkPt = stepRes.impactWorldPoints[0] || {
              x: this.phys.pos.x,
              y: this.phys.pos.y + 0.6,
              z: this.phys.pos.z,
            };
            this.camShake = Math.min(1, this.camShake + Math.max(3.5, maxImpact) * 0.032);
            soundEngine.playCollision(Math.min(1, Math.max(4, maxImpact) / 18));
            for (let s = 0; s < 6; s++) {
              this.particles.spawn(
                sparkPt.x,
                sparkPt.y + 0.15,
                sparkPt.z,
                (Math.random() - 0.5) * 9,
                2 + Math.random() * 4,
                (Math.random() - 0.5) * 9,
                '#fb923c',
                0.7,
                0.45
              );
            }
          }

          if ((stepRes.roofScraping || stepRes.hubScraping) && Math.random() < dt * 28) {
            this.particles.spawn(
              this.phys.pos.x + (Math.random() - 0.5) * 1.2,
              this.phys.pos.y + 0.18,
              this.phys.pos.z + (Math.random() - 0.5) * 1.6,
              (Math.random() - 0.5) * 5,
              1.4 + Math.random() * 2.5,
              (Math.random() - 0.5) * 5,
              '#fb923c',
              0.65,
              0.35
            );
          }

          if (this.phys.drifting || (this.phys.offroad && this.phys.tractionSlip > 0.22)) {
            this.smokeAccum += dt;
            if (this.smokeAccum > 0.045) {
              this.smokeAccum = 0;
              const rearX = this.phys.pos.x - Math.sin(this.phys.yaw) * (spec.wheelbase * 0.5);
              const rearZ = this.phys.pos.z - Math.cos(this.phys.yaw) * (spec.wheelbase * 0.5);
              const kickColor = this.phys.offroad ? '#84cc16' : '#cbd5e1';
              this.particles.spawn(
                rearX + (Math.random() - 0.5) * 1.4,
                this.phys.pos.y + 0.2,
                rearZ + (Math.random() - 0.5) * 1.4,
                (Math.random() - 0.5) * 1.6,
                0.8 + Math.random() * 1.2,
                (Math.random() - 0.5) * 1.6,
                kickColor,
                this.phys.offroad ? 1.15 : 1.4,
                0.75
              );
            }
          }

          this.playerCarRig.brakeLightMat.emissiveIntensity = intent.brake || intent.handbrake ? 3.2 : 1.0;

          soundEngine.update(
            this.phys.rpm,
            spec.maxRpm,
            this.phys.throttleInput,
            !this.phys.totaled && !this.phys.outOfFuel,
            spec.id,
            this.phys.boostBar,
            this.phys.gear
          );

          // Fuel Station Refill / EV Supercharging & Out-of-Fuel Alert
          let atFuelStation = false;
          for (let fs = 0; fs < FUEL_STATIONS.length; fs++) {
            const st = FUEL_STATIONS[fs];
            if (Math.hypot(this.phys.pos.x - st.x, this.phys.pos.z - st.z) <= st.radius) {
              atFuelStation = true;
              break;
            }
          }
          if (atFuelStation && !this.phys.totaled) {
            const wasEmpty = this.phys.outOfFuel;
            this.refuelingNow = this.phys.fuel < 99.8;
            this.phys.fuel = Math.min(100, this.phys.fuel + dt * 34);
            this.phys.outOfFuel = false;
            this.fuelAlertGiven = false;
            this.refuelPromptTimer -= dt;
            if (wasEmpty || (this.refuelingNow && this.refuelPromptTimer <= 0)) {
              this.refuelPromptTimer = 2.4;
              this.showPrompt(
                spec.isElectric
                  ? `Supercharging Battery (${Math.round(this.phys.fuel)}%)`
                  : `Refueling Tank (${Math.round(this.phys.fuel)}%)`,
                1.8
              );
            }
          } else {
            this.refuelingNow = false;
            this.refuelPromptTimer = 0;
          }
          if (this.phys.outOfFuel && !this.fuelAlertGiven) {
            this.fuelAlertGiven = true;
            this.showPrompt(
              spec.isElectric
                ? 'BATTERY DEPLETED — Coast to Apex Supercharger Station!'
                : 'OUT OF FUEL — Coast to Apex Fuel Station!',
              3.4
            );
          }
        } else {
          this.refuelingNow = false;
          stepWalkingPhysics(this.walker, intent, this.camYaw, this.worldData.colliders, dt);
          this.walkerRig.root.position.set(this.walker.pos.x, this.walker.pos.y, this.walker.pos.z);
          this.walkerRig.root.rotation.y = this.walker.yaw;
          const swing = this.walker.speed > 0.2 ? Math.sin(this.walker.walkCycle) * 0.55 : 0;
          this.walkerRig.legL.rotation.x = swing;
          this.walkerRig.legR.rotation.x = -swing;
          this.walkerRig.armL.rotation.x = -swing * 0.7;
          this.walkerRig.armR.rotation.x = swing * 0.7;
          this.walkerRig.bodyTilt.position.y =
            this.walker.speed > 0.2 ? Math.abs(Math.cos(this.walker.walkCycle)) * 0.035 : 0;
          soundEngine.silence();
        }

        if (!busted) {
          const checkX = this.mode === 'driving' ? this.phys.pos.x : this.walker.pos.x;
          const checkZ = this.mode === 'driving' ? this.phys.pos.z : this.walker.pos.z;
          if (
            checkX >= MILITARY_BASE.minX &&
            checkX <= MILITARY_BASE.maxX &&
            checkZ >= MILITARY_BASE.minZ &&
            checkZ <= MILITARY_BASE.maxZ
          ) {
            this.policeSys.reportBaseBreach(checkX, checkZ);
          }

          this.refreshCombatTargets(false);
          const prevPoliceStatus = this.policeSys.status;
          const prevWantedLevel = this.policeSys.wantedLevel;
          const policeStep = this.policeSys.update(
            dt,
            {
              x: checkX,
              y: this.mode === 'driving' ? this.phys.pos.y : this.walker.pos.y,
              z: checkZ,
              vx: this.mode === 'driving' ? this.phys.vel.x : Math.sin(this.walker.yaw) * this.walker.speed,
              vz: this.mode === 'driving' ? this.phys.vel.z : Math.cos(this.walker.yaw) * this.walker.speed,
              speedMph: this.mode === 'driving' ? this.phys.speedMph : Math.round(this.walker.speed * 2.237),
              mode: this.mode,
              totaled: this.phys.totaled,
              rolledOver: this.phys.rolledOver,
            },
            this.worldData.colliders,
            this.trafficMgr.getVehicleObstacles().concat(this.emergencySys.getVehicleObstacles()),
            this.worldData.trafficLights,
            this.cpuRenderDistance,
            this.combatTargetsScratch
          );

          if (prevWantedLevel < 6 && this.policeSys.wantedLevel >= 6) {
            this.showPrompt('MILITARY LOCKDOWN — 6★ TANK PURSUIT DEPLOYED!', 3.6);
          } else if (prevPoliceStatus !== 'chasing' && this.policeSys.status === 'chasing') {
            this.showPrompt(
              `POLICE PURSUIT — ${this.policeSys.offenseLabel || 'Pull Over!'} (Escape ${EVADE_ESCAPE_DISTANCE}m)`,
              3.2
            );
          } else if (prevPoliceStatus === 'chasing' && this.policeSys.status === 'evaded') {
            this.showPrompt(`PURSUIT EVADED — Escaped ${EVADE_ESCAPE_DISTANCE}m Police Perimeter`, 3.0);
          }

          // Pursuing police cruisers & tanks automatically ram/open the Fort Apex gate when approaching it
          if (!this.militaryGateOpen && this.policeSys.status === 'chasing') {
            const cList = this.policeSys.getCruisers();
            let gateBreachedByPursuer = false;
            for (let ci = 0; ci < cList.length; ci++) {
              const cc = cList[ci];
              if (cc.mode === 'pursue' && Math.hypot(cc.x - MILITARY_BASE.gateX, cc.z - MILITARY_BASE.gateZ) < 13.5) {
                gateBreachedByPursuer = true;
                break;
              }
            }
            if (!gateBreachedByPursuer) {
              const tpList = this.policeSys.getTankPursuers();
              for (let ti = 0; ti < tpList.length; ti++) {
                const tp = tpList[ti];
                if (tp.active && tp.mode === 'pursue' && Math.hypot(tp.x - MILITARY_BASE.gateX, tp.z - MILITARY_BASE.gateZ) < 14.5) {
                  gateBreachedByPursuer = true;
                  break;
                }
              }
            }
            if (gateBreachedByPursuer) {
              this.openMilitaryGate(MILITARY_BASE.gateX, MILITARY_BASE.gateZ);
            }
          }

          for (let pd = 0; pd < policeStep.debrisEvents.length; pd++) {
            const { cruiser, evt } = policeStep.debrisEvents[pd];
            this.debrisSys.spawnFromLocal(
              { x: cruiser.x, y: cruiser.y, z: cruiser.z },
              cruiser.yaw,
              { x: cruiser.vx, z: cruiser.vz },
              evt,
              this.policeSys.cruiserSpec.halfW,
              this.policeSys.cruiserSpec.halfL,
              this.policeSys.cruiserSpec.dims.wheelR,
              '#0f172a',
              '#cbd5e1'
            );
          }

          if (policeStep.batonHitCount > 0) {
            this.camShake = Math.min(1, this.camShake + 0.35);
            soundEngine.playCollision(0.38);
            this.playerHealth = Math.max(0, this.playerHealth - policeStep.batonHitCount * 7.5);
            if (this.mode === 'walking') {
              this.walker.pos.x += policeStep.batonKnockDir.x * 0.42;
              this.walker.pos.z += policeStep.batonKnockDir.z * 0.42;
            }
          }

          for (let pb = 0; pb < policeStep.bulletSpawns.length; pb++) {
            const bs = policeStep.bulletSpawns[pb];
            this.combatSys.fireBullet('police', bs.x, bs.y, bs.z, bs.dx, bs.dy, bs.dz, 146, 4.2, bs.shooterKey);
            if (pb === 0) soundEngine.playGunshot(false);
          }

          for (let ts = 0; ts < policeStep.tankShellSpawns.length; ts++) {
            const sh = policeStep.tankShellSpawns[ts];
            this.combatSys.fireTankShell('enemy_tank', sh.x, sh.y, sh.z, sh.dx, sh.dy, sh.dz, 118, sh.shooterKey);
            soundEngine.playTankCannon();
            for (let p = 0; p < 5; p++) {
              this.particles.spawn(
                sh.x,
                sh.y,
                sh.z,
                sh.dx * 7 + (Math.random() - 0.5) * 3,
                1 + Math.random() * 2,
                sh.dz * 7 + (Math.random() - 0.5) * 3,
                p < 2 ? '#fde047' : '#cbd5e1',
                1.1,
                0.45
              );
            }
          }

          soundEngine.updateSiren(this.policeSys.status === 'chasing', policeStep.sirenDist, dt);
        }

        // Smooth Fort Apex Gate swing animation — leaves hinge INWARDS (-X into military base)
        if (this.worldData.militaryGate) {
          const targetGateAngle = this.militaryGateOpen ? Math.PI * 0.54 : 0;
          this.militaryGateAngle += (targetGateAngle - this.militaryGateAngle) * Math.min(1, dt * 6.5);
          this.worldData.militaryGate.leftPivot.rotation.y = -this.militaryGateAngle;
          this.worldData.militaryGate.rightPivot.rotation.y = this.militaryGateAngle;
        }

        const cpuDebris = this.trafficMgr.consumeDebrisRequests();
        for (let cd = 0; cd < cpuDebris.length; cd++) {
          this.debrisSys.spawn(cpuDebris[cd]);
        }
        this.debrisSys.update(dt);
      } else {
        this.titleOrbitAngle += dt * 0.22;
      }

      if (this.tankFireCooldown > 0) this.tankFireCooldown = Math.max(0, this.tankFireCooldown - dt);
      if (this.tankRecoil > 0) this.tankRecoil = Math.max(0, this.tankRecoil - dt * 3.5);

      // Unified player car transform: keep full pitch+roll on root so wheels stay locked to chassis when rolled over
      const pPerf = this.softBody.getPerformanceModifiers();
      if (!this.isTitleStage && !this.phys.totaled && pPerf.smokeKind !== 'none' && Math.random() < dt * 16) {
        const hoodX = this.phys.pos.x + Math.sin(this.phys.yaw) * (spec.halfL * 0.62);
        const hoodZ = this.phys.pos.z + Math.cos(this.phys.yaw) * (spec.halfL * 0.62);
        this.particles.spawn(
          hoodX + (Math.random() - 0.5) * 0.45,
          this.phys.pos.y + spec.dims.yBeltF + 0.16,
          hoodZ + (Math.random() - 0.5) * 0.45,
          (Math.random() - 0.5) * 0.9,
          1.4 + Math.random() * 1.1,
          (Math.random() - 0.5) * 0.9,
          pPerf.smokeKind === 'steam' ? '#f1f5f9' : '#334155',
          1.25,
          0.95
        );
      }

      const isTrueRollover = this.phys.rolledOver || Math.abs(this.phys.roll) >= 0.72;
      if (isTrueRollover) {
        const visPitch = this.phys.pitch + pPerf.cornerPitchDrop;
        const visRoll = this.phys.roll + pPerf.cornerRollDrop;
        const rollLift =
          Math.abs(Math.sin(visRoll)) * (spec.halfW * 0.55) +
          Math.max(0, -Math.cos(visRoll)) * (spec.dims.roofH * 0.52);
        this.playerCarRig.root.position.set(
          this.phys.pos.x,
          this.phys.pos.y + Math.max(0, this.tuning.rideHeight) + rollLift,
          this.phys.pos.z
        );
        this.playerCarRig.root.rotation.set(visPitch, this.phys.yaw, visRoll, 'YXZ');
        this.playerCarRig.bodyGroup.position.y = this.phys.suspOffset;
        this.playerCarRig.bodyGroup.rotation.set(0, 0, 0);
      } else {
        this.playerCarRig.root.position.set(this.phys.pos.x, this.phys.pos.y, this.phys.pos.z);
        this.playerCarRig.root.rotation.set(
          this.phys.terrainPitch,
          this.phys.yaw,
          this.phys.terrainRoll,
          'YXZ'
        );
        const sprungBodyY = this.tuning.rideHeight + this.phys.suspOffset;
        this.playerCarRig.bodyGroup.position.y = sprungBodyY;
        this.playerCarRig.bodyGroup.rotation.set(
          this.phys.bodyPitch + pPerf.cornerPitchDrop,
          0,
          this.phys.bodyRoll + pPerf.cornerRollDrop,
          'YXZ'
        );
      }

      if (spec.id === 'apex_tank' && this.playerCarRig.turretGroup && this.playerCarRig.barrelPivot) {
        const tgtTurretYaw = this.mode === 'driving' ? this.camYaw : 0;
        let dT = tgtTurretYaw - this.playerCarRig.turretGroup.rotation.y;
        while (dT > Math.PI) dT -= Math.PI * 2;
        while (dT < -Math.PI) dT += Math.PI * 2;
        this.playerCarRig.turretGroup.rotation.y += dT * Math.min(1, dt * 8.5);
        const tgtBarrelPitch =
          this.mode === 'driving' ? Math.max(-0.26, Math.min(0.14, (this.camPitch - 0.22) * 0.65)) : 0;
        this.playerCarRig.barrelPivot.rotation.x +=
          (tgtBarrelPitch - this.playerCarRig.barrelPivot.rotation.x) * Math.min(1, dt * 10);
        this.playerCarRig.barrelPivot.position.z = 1.42 - this.tankRecoil * 0.28;
      }

      this.playerCarRig.steeringWheelGroup.rotation.z = -this.phys.steerAngle * 2.4;
      if (this.playerCarRig.rpmNeedle) {
        const rpmFrac = Math.min(1, Math.max(0, this.phys.rpm / Math.max(1, spec.maxRpm)));
        this.playerCarRig.rpmNeedle.rotation.z = -Math.PI * 0.75 + rpmFrac * Math.PI * 1.5;
      }
      if (this.playerCarRig.speedNeedle) {
        const topGaugeMph =
          this.playerCarRig.gaugeMaxSpeed ??
          (spec.category === 'Hypercar' ? 240 : spec.category === 'Supercar' ? 200 : 160);
        const speedFrac = Math.min(1, Math.max(0, this.phys.speedMph / topGaugeMph));
        this.playerCarRig.speedNeedle.rotation.z = -Math.PI * 0.75 + speedFrac * Math.PI * 1.5;
      }
      if (this.playerCarRig.shiftLeds && this.playerCarRig.shiftLeds.length > 0) {
        const rpmFrac = Math.min(1, Math.max(0, this.phys.rpm / Math.max(1, spec.maxRpm)));
        const leds = this.playerCarRig.shiftLeds;
        for (let li = 0; li < leds.length; li++) {
          const thresh = 0.62 + (li / leds.length) * 0.34;
          const lit = rpmFrac >= thresh;
          const mat = leds[li].material as THREE.MeshBasicMaterial;
          if (!lit) {
            mat.color.set('#1e293b');
          } else if (li < 3) {
            mat.color.set(spec.id === 'amg_one' ? '#00d2be' : '#22c55e');
          } else if (li < 5) {
            mat.color.set('#f59e0b');
          } else {
            mat.color.set('#ef4444');
          }
        }
      }
      const nowSec = performance.now() * 0.001;
      if (this.playerCarRig.evScreen && nowSec - this.playerCarRig.evScreen.lastUpdate > 0.065) {
        const ev = this.playerCarRig.evScreen;
        ev.lastUpdate = nowSec;
        const { ctx, texture } = ev;
        ctx.fillStyle = '#090d14';
        ctx.fillRect(0, 0, 512, 256);

        // Minimalist Cybertruck polygonal truck silhouette & grid status strip
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.strokeRect(10, 10, 492, 236);

        const gearStr =
          this.phys.speedMph < 1 && this.phys.throttleInput < 0.05 && this.phys.brakeInput > 0.1
            ? 'P'
            : this.phys.gear === -1
              ? 'R'
              : 'D';
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 26px sans-serif';
        ctx.fillText(`GEAR  ${gearStr}`, 28, 46);

        const soc = Math.max(0, Math.min(100, Math.round(this.phys.fuel)));
        const rangeMi = Math.round(soc * 3.4);
        ctx.fillStyle = soc <= 18 ? '#f43f5e' : '#22c55e';
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`${soc}% • ${rangeMi} MI`, 484, 46);
        ctx.textAlign = 'left';

        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 82px sans-serif';
        ctx.fillText(String(this.phys.speedMph), 28, 146);
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 24px sans-serif';
        ctx.fillText('MPH', 188, 146);

        // Live kW motor output / regen bar
        const kwFrac = Math.min(
          1,
          Math.max(-0.45, this.phys.throttleInput > 0.05 ? this.phys.throttleInput * 0.95 : -this.phys.brakeInput * 0.45)
        );
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(28, 186, 456, 22);
        const midX = 28 + 130;
        if (kwFrac >= 0) {
          const nosBoostOn = Boolean(this.keys[this.controls.binds.nos] && this.phys.nosFuel > 0);
          ctx.fillStyle = nosBoostOn ? '#38bdf8' : '#e2e8f0';
          ctx.fillRect(midX, 186, Math.round((456 - 130) * kwFrac), 22);
        } else {
          ctx.fillStyle = '#22c55e';
          const rw = Math.round(130 * Math.abs(kwFrac / 0.45));
          ctx.fillRect(midX - rw, 186, rw, 22);
        }
        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 15px sans-serif';
        ctx.fillText('REGEN           TRI-MOTOR POWER OUTPUT', 28, 228);
        texture.needsUpdate = true;
      }
      if (this.playerCarRig.popupHeadlightPivots) {
        const tgtPop = this.headlightsOn ? -0.46 : 0;
        for (let pi = 0; pi < this.playerCarRig.popupHeadlightPivots.length; pi++) {
          const pop = this.playerCarRig.popupHeadlightPivots[pi];
          pop.rotation.x += (tgtPop - pop.rotation.x) * Math.min(1, dt * 10);
        }
      }
      this.playerCarRig.driverGroup.visible =
        this.mode === 'driving' && this.camMode !== 2 && this.camMode !== 4;

      if (this.playerCarRig.suspensionAssemblies && this.playerCarRig.suspensionAssemblies.length > 0) {
        const sprungBodyY = isTrueRollover ? this.phys.suspOffset : this.tuning.rideHeight + this.phys.suspOffset;
        const archClear = spec.id === 'tesla_cybertruck' ? 0.132 : 0.098;
        const rollNet = isTrueRollover ? 0 : this.phys.bodyRoll + pPerf.cornerRollDrop;
        const pitchNet = isTrueRollover ? 0 : this.phys.bodyPitch + pPerf.cornerPitchDrop;
        for (let si = 0; si < this.playerCarRig.suspensionAssemblies.length; si++) {
          const sa = this.playerCarRig.suspensionAssemblies[si];
          const offIdx = sa.wheelIdx < 2 ? sa.wheelIdx : sa.wheelIdx % 2 === 0 ? 2 : 3;
          const wOff = Math.max(-0.085, Math.min(0.085, this.phys.wheelGroundOffsets[offIdx] || 0));
          const pivot = this.playerCarRig.wheelGroups[sa.wheelIdx];
          const sideSign = sa.hubX >= sa.mountX ? 1 : -1;
          const pivotZ = pivot ? pivot.position.z : 0;
          const cornerArchDrop = sideSign * rollNet * (spec.halfW * 0.65) + pitchNet * (pivotZ * 0.65);
          const maxSafeWheelUp = Math.max(-0.04, sprungBodyY - cornerArchDrop + archClear * 0.45 - 0.015);
          const wheelDrop = Math.max(-0.075, Math.min(wOff, maxSafeWheelUp));
          if (pivot) {
            pivot.position.y = sa.baseY + wheelDrop;
          }
          const dy = wheelDrop - sprungBodyY;
          const armAngle = Math.atan2(dy, Math.max(0.22, Math.abs(sa.hubX - sa.mountX)));
          sa.lowerArm.rotation.z = sideSign * armAngle;
          sa.upperArm.rotation.z = sideSign * armAngle;
          sa.lowerArm.position.y = sa.baseY - 0.08 + dy * 0.5 + sprungBodyY;
          sa.upperArm.position.y = sa.baseY + 0.10 + dy * 0.5 + sprungBodyY;
          sa.strut.position.y = sa.baseY + 0.28 + sprungBodyY;
          sa.spring.scale.y = Math.max(0.55, Math.min(1.45, 1 - dy * 2.2));
        }
      }

      for (let w = 0; w < this.playerCarRig.wheelGroups.length; w++) {
        this.playerCarRig.wheelGroups[w].visible = !this.softBody.missingWheels[w];
      }
      this.meshDeformer.syncDetachedParts(this.softBody.detachedParts);

      for (let i = 0; i < this.playerCarRig.frontWheelPivots.length; i++) {
        this.playerCarRig.frontWheelPivots[i].rotation.y = this.phys.steerAngle;
      }
      const wheelRot = (this.phys.forwardSpeed * dt) / Math.max(0.28, spec.dims.wheelR);
      for (let i = 0; i < this.playerCarRig.wheelSpinners.length; i++) {
        this.playerCarRig.wheelSpinners[i].rotation.x += wheelRot;
      }

      applyPanelAnimations(this.playerCarRig, this.panels, spec.doors, dt);

      // Sync Police Cruiser Rigs & Flashing Lightbars
      const cruisers = this.policeSys.getCruisers();
      for (let i = 0; i < cruisers.length; i++) {
        const c = cruisers[i];
        const rig = this.cruiserRigs[i];
        const deformer = this.cruiserDeformers[i];
        const cPerf = c.softBody.getPerformanceModifiers();

        if (this.cruiserLastDeformCount[i] !== c.deformEvents.length) {
          deformer.reset();
          for (let ev = 0; ev < c.deformEvents.length; ev++) {
            deformer.deform(c.deformEvents[ev], rig.bodyGroup);
          }
          this.cruiserLastDeformCount[i] = c.deformEvents.length;
        }
        deformer.syncDetachedParts(c.softBody.detachedParts);

        const cPitch = c.pitch + cPerf.cornerPitchDrop;
        const cRoll = c.roll + cPerf.cornerRollDrop;
        const cLift =
          Math.abs(cRoll) > 0.15
            ? Math.abs(Math.sin(cRoll)) * (this.policeSys.cruiserSpec.halfW * 0.55) +
              Math.max(0, -Math.cos(cRoll)) * (this.policeSys.cruiserSpec.dims.roofH * 0.52)
            : 0;
        rig.root.position.set(c.x, c.y + cLift, c.z);
        rig.root.rotation.set(cPitch, c.yaw, cRoll, 'YXZ');
        rig.bodyGroup.rotation.set(0, 0, 0);
        for (let w = 0; w < rig.wheelGroups.length; w++) {
          rig.wheelGroups[w].visible = !c.softBody.missingWheels[w];
        }
        const cWheelRot = (c.speed * dt) / Math.max(0.28, this.policeSys.cruiserSpec.dims.wheelR);
        for (let w = 0; w < rig.wheelSpinners.length; w++) {
          rig.wheelSpinners[w].rotation.x += cWheelRot;
        }

        const pursuing = c.mode === 'pursue' || c.mode === 'stopped_arrest';
        const flashA = Math.sin(c.flashPhase) > 0;
        if (rig.policeLightRed) {
          const m = rig.policeLightRed.material as THREE.MeshBasicMaterial;
          m.color.set(pursuing ? (flashA ? '#ff2a2a' : '#2b0909') : '#991b1b');
        }
        if (rig.policeLightBlue) {
          const m = rig.policeLightBlue.material as THREE.MeshBasicMaterial;
          m.color.set(pursuing ? (!flashA ? '#38bdf8' : '#0b1e3b') : '#1e3a8a');
        }
      }

      // Sync 6-Star Military Tank Pursuers
      const tankPursuers = this.policeSys.getTankPursuers();
      for (let ti = 0; ti < tankPursuers.length; ti++) {
        const tp = tankPursuers[ti];
        const tRig = this.tankPursuerRigs[ti];
        const tDeformer = this.tankPursuerDeformers[ti];
        if (!tRig) continue;
        tRig.root.visible = tp.active;
        if (!tp.active) continue;

        if (tDeformer) {
          if (this.tankPursuerLastDeformCount[ti] !== tp.deformEvents.length) {
            tDeformer.reset();
            for (let ev = 0; ev < tp.deformEvents.length; ev++) {
              tDeformer.deform(tp.deformEvents[ev], tRig.bodyGroup);
            }
            this.tankPursuerLastDeformCount[ti] = tp.deformEvents.length;
          }
          tDeformer.syncDetachedParts(tp.softBody.detachedParts);
        }

        const tPerf = tp.softBody.getPerformanceModifiers();
        const tPitch = tp.pitch + tPerf.cornerPitchDrop;
        const tRoll = tp.roll + tPerf.cornerRollDrop;
        const tLift =
          Math.abs(tRoll) > 0.15
            ? Math.abs(Math.sin(tRoll)) * (this.policeSys.tankSpec.halfW * 0.55) +
              Math.max(0, -Math.cos(tRoll)) * (this.policeSys.tankSpec.dims.roofH * 0.52)
            : 0;
        tRig.root.position.set(tp.x, tp.y + tLift, tp.z);
        tRig.root.rotation.set(tPitch, tp.yaw, tRoll, 'YXZ');
        if (tRig.turretGroup) tRig.turretGroup.rotation.y = tp.turretYaw;
        if (tRig.barrelPivot) tRig.barrelPivot.rotation.x = tp.barrelPitch;
        for (let w = 0; w < tRig.wheelGroups.length; w++) {
          tRig.wheelGroups[w].visible = !tp.softBody.missingWheels[w];
        }
        const tWheelRot = (tp.speed * dt) / Math.max(0.28, this.policeSys.tankSpec.dims.wheelR);
        for (let w = 0; w < tRig.wheelSpinners.length; w++) {
          tRig.wheelSpinners[w].rotation.x += tWheelRot;
        }
      }

      // Sync Police Officer Rigs (on-foot arrest units)
      const officers = this.policeSys.getOfficers();
      for (let o = 0; o < officers.length; o++) {
        const off = officers[o];
        const oRig = this.officerRigs[o];
        oRig.root.visible = off.active;
        if (!off.active) continue;
        oRig.root.position.set(off.x, off.y, off.z);
        oRig.root.rotation.y = off.yaw;
        const oSwing = off.speed > 0.2 ? Math.sin(off.walkCycle) * 0.58 : 0;
        oRig.legL.rotation.x = oSwing;
        oRig.legR.rotation.x = -oSwing;
        oRig.armL.rotation.x = -oSwing * 0.7;
        oRig.armR.rotation.x =
          off.swingPhase > 0
            ? -Math.PI * 0.62 * Math.sin(off.swingPhase * Math.PI)
            : oSwing * 0.7;
        oRig.bodyTilt.position.y = off.speed > 0.2 ? Math.abs(Math.cos(off.walkCycle)) * 0.04 : 0;
      }

      const refX = this.mode === 'driving' ? this.phys.pos.x : this.walker.pos.x;
      const refZ = this.mode === 'driving' ? this.phys.pos.z : this.walker.pos.z;

      // Update emergency patrol & response scenes (Police, Ambulance & Fire & Rescue)
      const emergVehicleObs = this.trafficMgr.getVehicleObstacles().concat(this.policeSys.getVehicleObstacles());
      if (this.mode === 'driving') {
        emergVehicleObs.push({
          id: -999,
          kind: 'traffic',
          x: this.phys.pos.x,
          y: this.phys.pos.y,
          z: this.phys.pos.z,
          yaw: this.phys.yaw,
          halfW: spec.halfW,
          halfL: spec.halfL,
          height: spec.dims.roofH,
          speed: Math.hypot(this.phys.vel.x, this.phys.vel.z),
          mass: spec.mass,
        });
      }
      this.emergencySys.update(
        dt,
        this.trafficMgr.getCrashedAgents(),
        this.worldData.colliders,
        emergVehicleObs,
        this.worldData.trafficLights,
        { x: refX, z: refZ },
        this.cpuRenderDistance
      );
      const emergDebris = this.emergencySys.consumeDebrisEvents();
      for (let ed = 0; ed < emergDebris.length; ed++) {
        const { unit, evt } = emergDebris[ed];
        const ePaint = unit.kind === 'police' ? '#0f172a' : unit.kind === 'fire' ? '#dc2626' : '#f8fafc';
        this.debrisSys.spawnFromLocal(
          { x: unit.x, y: unit.y, z: unit.z },
          unit.yaw,
          { x: unit.vx, z: unit.vz },
          evt,
          unit.halfW,
          unit.halfL,
          unit.wheelR,
          ePaint,
          '#cbd5e1'
        );
      }

      const emergencyUnits = this.emergencySys.getUnits();
      for (let eu = 0; eu < emergencyUnits.length; eu++) {
        const u = emergencyUnits[eu];
        const rig = this.emergencyRigs[eu];
        const eDeformer = this.emergencyDeformers[eu];
        if (!rig) continue;
        rig.root.visible = true;

        if (eDeformer) {
          if (this.emergencyLastDeformCount[eu] !== u.deformEvents.length) {
            eDeformer.reset();
            for (let ev = 0; ev < u.deformEvents.length; ev++) {
              eDeformer.deform(u.deformEvents[ev], rig.bodyGroup);
            }
            this.emergencyLastDeformCount[eu] = u.deformEvents.length;
          }
          eDeformer.syncDetachedParts(u.softBody.detachedParts);
        }

        const uPerf = u.softBody.getPerformanceModifiers();
        const uPitch = u.pitch + uPerf.cornerPitchDrop;
        const uRoll = u.roll + uPerf.cornerRollDrop;
        const uLift =
          Math.abs(uRoll) > 0.15
            ? Math.abs(Math.sin(uRoll)) * (u.halfW * 0.55) + Math.max(0, -Math.cos(uRoll)) * (u.height * 0.52)
            : 0;
        rig.root.position.set(u.x, u.y + uLift, u.z);
        rig.root.rotation.set(uPitch, u.yaw, uRoll, 'YXZ');

        if ('wheelGroups' in rig) {
          for (let w = 0; w < rig.wheelGroups.length; w++) {
            rig.wheelGroups[w].visible = !u.softBody.missingWheels[w];
          }
        }
        const wheelSpin = (u.speed * dt) / Math.max(0.28, u.wheelR);
        for (let w = 0; w < rig.wheelSpinners.length; w++) {
          rig.wheelSpinners[w].rotation.x += wheelSpin;
        }
        const sirensOn = u.emergencyActive && !u.softBody.totaled;
        const flashA = Math.sin(u.flashPhase) > 0;
        if ('lightA' in rig) {
          (rig.lightA.material as THREE.MeshBasicMaterial).color.set(
            sirensOn ? (flashA ? '#ff2a2a' : '#450a0a') : '#450a0a'
          );
          (rig.lightB.material as THREE.MeshBasicMaterial).color.set(
            sirensOn
              ? u.kind === 'ambulance'
                ? !flashA
                  ? '#ffffff'
                  : '#64748b'
                : !flashA
                ? '#f59e0b'
                : '#451a03'
              : '#1e293b'
          );
        } else {
          if (rig.policeLightRed) {
            (rig.policeLightRed.material as THREE.MeshBasicMaterial).color.set(
              sirensOn ? (flashA ? '#ff2a2a' : '#2b0909') : '#7f1d1d'
            );
          }
          if (rig.policeLightBlue) {
            (rig.policeLightBlue.material as THREE.MeshBasicMaterial).color.set(
              sirensOn ? (!flashA ? '#38bdf8' : '#0b1e3b') : '#1e3a8a'
            );
          }
        }
      }

      const extraObstacles = this.policeSys.getVehicleObstacles().concat(this.emergencySys.getVehicleObstacles());
      const trafficOut = this.trafficMgr.update(
        dt,
        refX,
        refZ,
        this.trafficDensity,
        this.cpuRenderDistance,
        this.worldData.trafficLights,
        this.worldData.colliders,
        this.worldData.roadworkZones,
        this.policeSys.getPursuingCruiserCoords(),
        this.emergencySys.getBlockadeZones(),
        extraObstacles,
        this.emergencySys.getActiveSirenCoords(),
        {
          x: this.phys.pos.x,
          y: this.phys.pos.y,
          z: this.phys.pos.z,
          vx: this.phys.vel.x,
          vz: this.phys.vel.z,
          yaw: this.phys.yaw,
          halfW: spec.halfW,
          halfL: spec.halfL,
          active: this.mode === 'driving',
        },
        this.combatTargetsScratch
      );

      if (!this.isTitleStage && this.policeSys.status !== 'busted') {
        for (let mb = 0; mb < trafficOut.enemyBullets.length; mb++) {
          const bs = trafficOut.enemyBullets[mb];
          this.combatSys.fireBullet(
            bs.owner,
            bs.x,
            bs.y,
            bs.z,
            bs.dx,
            bs.dy,
            bs.dz,
            bs.owner === 'patrol' ? 162 : 144,
            bs.owner === 'patrol' ? 6.5 : 4.0,
            bs.shooterKey
          );
          if (mb === 0) soundEngine.playGunshot(bs.owner === 'patrol');
        }

        if (trafficOut.fortApexArrested) {
          this.policeSys.triggerExternalBusted('Apprehended by Fort Apex Security');
        }

        // Combat targets & ballistics resolution (bullets + 120mm tank shells + shockwaves)
        this.refreshCombatTargets(true);

        const combatOut = this.combatSys.step(dt, this.combatTargetsScratch, this.worldData.colliders);

        const pDerivedForCombat = computeDerivedTuningStats(spec, this.tuning);
        for (let hi = 0; hi < combatOut.bulletHits.length; hi++) {
          const hit = combatOut.bulletHits[hi];
          if (hit.targetKind === 'player') {
            if (this.mode === 'driving') {
              const bulletShield = Math.max(0.22, 1 - pDerivedForCombat.armorBulletShield);
              // Inside a car, armor protects occupants from gunfire until vehicle chassis drops below 30% health
              if (this.phys.health < 30) {
                const armorInv = 1 / Math.max(0.65, (spec.toughness || 1) * pDerivedForCombat.toughnessMult);
                const dmgScale = (spec.id === 'apex_tank' ? 0.10 : 0.42 * armorInv) * bulletShield;
                this.playerHealth = Math.max(0, this.playerHealth - hit.damage * dmgScale);
              }
              const sinY = Math.sin(this.phys.yaw);
              const cosY = Math.cos(this.phys.yaw);
              const dx = hit.x - this.phys.pos.x;
              const dz = hit.z - this.phys.pos.z;
              const evt = this.softBody.applyImpact(
                { x: dx * cosY - dz * sinY, y: hit.y - this.phys.pos.y, z: dx * sinY + dz * cosY },
                { x: -hit.dx * cosY + hit.dz * sinY, y: -hit.dy, z: -hit.dx * sinY - hit.dz * cosY },
                (spec.id === 'apex_tank' ? 2.6 : 5.4) * bulletShield,
                { x: hit.dx * 10, y: 0, z: hit.dz * 10 },
                550,
                pDerivedForCombat.toughnessMult
              );
              if (evt) this.meshDeformer.deform(evt, this.playerCarRig.bodyGroup);
              this.camShake = Math.min(1, this.camShake + 0.14);
            } else {
              this.playerHealth = Math.max(0, this.playerHealth - hit.damage * 1.45);
              this.camShake = Math.min(1, this.camShake + 0.22);
            }
          } else if (hit.targetKind === 'police') {
            if (hit.targetId >= 9800) {
              this.policeSys.applyBulletDamageToTankPursuer(
                hit.targetId - 9800,
                { x: hit.x, y: hit.y, z: hit.z },
                { x: hit.dx, y: hit.dy, z: hit.dz },
                hit.damage
              );
            } else {
              this.policeSys.applyBulletDamageToCruiser(
                hit.targetId,
                { x: hit.x, y: hit.y, z: hit.z },
                { x: hit.dx, y: hit.dy, z: hit.dz },
                hit.damage
              );
            }
          } else if (hit.targetKind === 'officer') {
            this.policeSys.applyOfficerDamage(hit.targetId, hit.damage * 4.5, hit.dx * 8, hit.dz * 8);
          } else if (hit.targetKind === 'emergency') {
            this.emergencySys.applyBulletDamageToUnit(
              hit.targetId,
              { x: hit.x, y: hit.y, z: hit.z },
              { x: hit.dx, y: hit.dy, z: hit.dz },
              hit.damage
            );
          } else {
            this.trafficMgr.applyBulletImpactToVehicles(
              hit.targetKind,
              hit.targetId,
              { x: hit.x, y: hit.y, z: hit.z },
              { x: hit.dx, y: hit.dy, z: hit.dz },
              hit.damage
            );
          }

          for (let sp = 0; sp < 3; sp++) {
            this.particles.spawn(
              hit.x,
              hit.y,
              hit.z,
              (Math.random() - 0.5) * 6,
              1 + Math.random() * 2.5,
              (Math.random() - 0.5) * 6,
              '#fbbf24',
              0.55,
              0.35
            );
          }
        }

        for (let wi = 0; wi < combatOut.worldImpactPoints.length; wi++) {
          const wp = combatOut.worldImpactPoints[wi];
          this.particles.spawn(
            wp.x,
            wp.y,
            wp.z,
            (Math.random() - 0.5) * 3,
            1.4 + Math.random() * 2,
            (Math.random() - 0.5) * 3,
            '#cbd5e1',
            0.55,
            0.35
          );
        }

        for (let xi = 0; xi < combatOut.explosions.length; xi++) {
          const ex = combatOut.explosions[xi];
          soundEngine.playExplosion(1.1);
          this.camShake = Math.min(1, this.camShake + 0.85);
          for (let f = 0; f < 18; f++) {
            this.particles.spawn(
              ex.x + (Math.random() - 0.5) * 2.0,
              ex.y + 0.5 + Math.random() * 1.2,
              ex.z + (Math.random() - 0.5) * 2.0,
              (Math.random() - 0.5) * 16,
              3 + Math.random() * 10,
              (Math.random() - 0.5) * 16,
              f % 2 === 0 ? '#f97316' : '#1e293b',
              f % 2 === 0 ? 1.8 : 2.2,
              0.85
            );
          }

          const tExp = this.trafficMgr.applyTankExplosion(ex.x, ex.y, ex.z, ex.radius);
          const pExp = this.policeSys.applyExplosionToCruisers({ x: ex.x, y: ex.y, z: ex.z }, ex.radius);
          const tpExp = this.policeSys.applyExplosionToTankPursuers({ x: ex.x, y: ex.y, z: ex.z }, ex.radius);
          const eExp = this.emergencySys.applyExplosionToUnits({ x: ex.x, y: ex.y, z: ex.z }, ex.radius);

          if (!this.militaryGateOpen && Math.hypot(ex.x - MILITARY_BASE.gateX, ex.z - MILITARY_BASE.gateZ) < 13.5) {
            this.openMilitaryGate(ex.x, ex.z);
          }

          for (let pd = 0; pd < pExp.debris.length; pd++) {
            const { cruiser, evt } = pExp.debris[pd];
            this.debrisSys.spawnFromLocal(
              { x: cruiser.x, y: cruiser.y, z: cruiser.z },
              cruiser.yaw,
              { x: cruiser.vx, z: cruiser.vz },
              evt,
              this.policeSys.cruiserSpec.halfW,
              this.policeSys.cruiserSpec.halfL,
              this.policeSys.cruiserSpec.dims.wheelR,
              '#0f172a',
              '#cbd5e1'
            );
          }
          for (let ed = 0; ed < eExp.debris.length; ed++) {
            const { unit, evt } = eExp.debris[ed];
            const ePaint = unit.kind === 'police' ? '#0f172a' : unit.kind === 'fire' ? '#dc2626' : '#f8fafc';
            this.debrisSys.spawnFromLocal(
              { x: unit.x, y: unit.y, z: unit.z },
              unit.yaw,
              { x: unit.vx, z: unit.vz },
              evt,
              unit.halfW,
              unit.halfL,
              unit.wheelR,
              ePaint,
              '#cbd5e1'
            );
          }

          const pDist = Math.hypot(refX - ex.x, refZ - ex.z);
          if (pDist < ex.radius) {
            const pFall = Math.max(0.1, 1 - pDist / ex.radius);
            const armorInv = 1 / Math.max(0.65, (spec.toughness || 1) * pDerivedForCombat.toughnessMult);
            const blastShield = 1 - pDerivedForCombat.armorBulletShield * 0.45;
            const selfDmg =
              this.mode === 'driving'
                ? (spec.id === 'apex_tank' ? 2.0 : 28 * armorInv * blastShield) * pFall
                : 28 * pFall;
            this.playerHealth = Math.max(0, this.playerHealth - selfDmg);
          }

          if (pExp.hitCount > 0 || tpExp.hitCount > 0) {
            this.policeSys.reportOffense('rammed_police', ex.x, ex.z);
          } else if (tExp.hitVehicles > 0 || eExp.hitCount > 0) {
            this.policeSys.reportOffense('collision', ex.x, ex.z);
          }
          if (tExp.hitMilitary) {
            this.policeSys.reportBaseBreach(ex.x, ex.z);
          }
        }

        if (this.playerHealth <= 0) {
          this.policeSys.triggerExternalBusted(
            this.mode === 'driving' ? 'Vehicle & Operator Neutralized' : 'Neutralized During Pursuit'
          );
        }
      }

      this.particles.update(dt);
      this.rainFx.update(
        dt,
        this.camera.position.x,
        this.phys.pos.y,
        this.camera.position.z,
        this.curRainIntensity,
        this.curSnowIntensity,
        this.curHailIntensity,
        this.curDustIntensity,
        this.weather === 'storm' || this.weather === 'blizzard'
      );

      this.beaconTimer += dt;
      const beaconOn = Math.floor(this.beaconTimer * 2.6) % 2 === 0;
      for (let b = 0; b < this.worldData.roadworkBeacons.length; b++) {
        const m = this.worldData.roadworkBeacons[b].material as THREE.MeshBasicMaterial;
        m.color.set(beaconOn ? '#fbbf24' : '#78350f');
      }

      this.sunLight.target.position.set(refX, 0, refZ);
      this.sunLight.position.set(refX + this.sunOffsetX, this.sunOffsetY, refZ + this.sunOffsetZ);
      this.sunLight.target.updateMatrixWorld();

      this.updateCamera(dt);

      if (this.promptTimer > 0) {
        this.promptTimer -= dt;
        if (this.promptTimer <= 0) {
          this.promptText = null;
          this.emitHud();
        }
      }

      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.085) {
        this.hudEmitAccum = 0;
        this.drawMinimap();
        this.emitHud();
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destroyed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 4);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 20);
      }
    };
    this.frameId = window.setTimeout(poll, 4);
  }

  private updateCamera(dt: number): void {
    this.camShake = Math.max(0, this.camShake - dt * 2.4);

    if (this.isTitleStage) {
      const r = 9.2;
      const tx = this.phys.pos.x + Math.sin(this.titleOrbitAngle) * r;
      const tz = this.phys.pos.z + Math.cos(this.titleOrbitAngle) * r;
      this.camera.position.set(tx, this.phys.pos.y + 3.1, tz);
      this.camera.lookAt(this.phys.pos.x, this.phys.pos.y + 1.0, this.phys.pos.z);
      return;
    }

    const targetX = this.mode === 'driving' ? this.phys.pos.x : this.walker.pos.x;
    const targetY = this.mode === 'driving' ? this.phys.pos.y : this.walker.pos.y;
    const targetZ = this.mode === 'driving' ? this.phys.pos.z : this.walker.pos.z;
    const targetYaw = this.mode === 'driving' ? this.phys.yaw : this.walker.yaw;

    if (this.mode === 'driving' && this.camMode === 2) {
      const fwdX = Math.sin(targetYaw);
      const fwdZ = Math.cos(targetYaw);
      this.camera.position.set(targetX + fwdX * 0.45, targetY + 1.48, targetZ + fwdZ * 0.45);
      this.camera.lookAt(targetX + fwdX * 18, targetY + 1.15, targetZ + fwdZ * 18);
      this.camera.fov += (68 - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.mode === 'driving' && this.camMode === 4) {
      const eye = this.playerCarRig.cockpitEyeLocal;
      const sinY = Math.sin(targetYaw);
      const cosY = Math.cos(targetYaw);
      const rideOff = this.tuning.rideHeight + this.phys.suspOffset;
      const rollShiftX = Math.sin(this.phys.roll) * eye.y;
      const worldX = targetX + eye.x * cosY + eye.z * sinY - rollShiftX * cosY;
      const worldY = targetY + rideOff + eye.y - Math.sin(this.phys.pitch) * eye.z;
      const worldZ = targetZ - eye.x * sinY + eye.z * cosY + rollShiftX * sinY;

      const lookYaw = targetYaw + this.camYaw;
      const lookPitch = Math.max(-0.35, Math.min(0.45, -(this.camPitch - 0.24) * 0.8 - this.phys.pitch * 0.5));
      this.camera.position.set(worldX, worldY, worldZ);
      this.camera.lookAt(
        worldX + Math.sin(lookYaw) * 16,
        worldY + Math.sin(lookPitch) * 16,
        worldZ + Math.cos(lookYaw) * 16
      );
      this.camera.fov += (72 - this.camera.fov) * Math.min(1, dt * 10);
      this.camera.updateProjectionMatrix();
      return;
    }

    const dist = this.mode === 'walking' ? 4.8 : this.camMode === 1 ? 11.2 : this.camMode === 3 ? 8.2 : 7.4;
    const height = this.mode === 'walking' ? 2.2 : this.camMode === 1 ? 3.9 : 2.6;
    const effYaw = this.camMode === 3 || this.mode === 'walking' ? this.camYaw : targetYaw + this.camYaw;

    this.camDesiredPos.set(
      targetX - Math.sin(effYaw) * dist * Math.cos(this.camPitch * 0.4),
      targetY + height + Math.sin(this.camPitch) * dist * 0.65,
      targetZ - Math.cos(effYaw) * dist * Math.cos(this.camPitch * 0.4)
    );

    const groundAtCam = WorldElevation.getGroundHeight(this.camDesiredPos.x, this.camDesiredPos.z, targetY).y;
    if (this.camDesiredPos.y < groundAtCam + 0.65) {
      this.camDesiredPos.y = groundAtCam + 0.65;
    }

    this.camLookTarget.set(
      targetX + Math.sin(targetYaw) * 2.2,
      targetY + (this.mode === 'walking' ? 1.25 : 0.95),
      targetZ + Math.cos(targetYaw) * 2.2
    );

    const k = 1 - Math.exp(-10.5 * dt);
    this.camCurrentPos.lerp(this.camDesiredPos, k);
    this.camCurrentLook.lerp(this.camLookTarget, k);

    const shakeMag = this.camShake * this.camShake * 0.35;
    this.camera.position.set(
      this.camCurrentPos.x + (Math.random() - 0.5) * shakeMag,
      this.camCurrentPos.y + (Math.random() - 0.5) * shakeMag,
      this.camCurrentPos.z
    );
    this.camera.lookAt(this.camCurrentLook);

    const speedFov = this.mode === 'driving' ? Math.min(14, this.phys.speedMph * 0.085) : 0;
    const targetFov = 62 + speedFov;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }
  }

  private drawMinimap(): void {
    const c = this.minimapCanvas;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const w = c.width;
    const h = c.height;
    const scale = 0.58;
    const px = this.mode === 'driving' ? this.phys.pos.x : this.walker.pos.x;
    const pz = this.mode === 'driving' ? this.phys.pos.z : this.walker.pos.z;

    ctx.fillStyle = '#07101f';
    ctx.fillRect(0, 0, w, h);

    const toMini = (wx: number, wz: number) => ({
      x: w * 0.5 + (wx - px) * scale,
      y: h * 0.5 + (wz - pz) * scale,
    });

    // Countryside Farm Zones on Minimap
    FARM_ZONES.forEach((fz) => {
      const fTL = toMini(fz.cx - fz.halfW, fz.cz - fz.halfD);
      ctx.fillStyle = fz.cropType === 'wheat' ? 'rgba(202, 138, 4, 0.25)' : 'rgba(77, 124, 15, 0.28)';
      ctx.fillRect(fTL.x, fTL.y, fz.halfW * 2 * scale, fz.halfD * 2 * scale);
    });

    // North Interstate Highway (City 1 -> Countryside -> Northbay City 2)
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 11;
    const nh1 = toMini(0, NORTH_HWY_Z_START);
    const nh2 = toMini(0, NORTH_HWY_Z_END);
    ctx.beginPath();
    ctx.moveTo(nh1.x, nh1.y);
    ctx.lineTo(nh2.x, nh2.y);
    ctx.stroke();

    // Beltway Perimeter Loop on Minimap
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 10;
    const hwTopLeftM = toMini(-HIGHWAY_COORD, -HIGHWAY_COORD);
    const hwBotRightM = toMini(HIGHWAY_COORD, HIGHWAY_COORD);
    const hwMiniSize = hwBotRightM.x - hwTopLeftM.x;
    const hwMiniR = 54 * scale;
    ctx.beginPath();
    ctx.roundRect(hwTopLeftM.x, hwTopLeftM.y, hwMiniSize, hwMiniSize, hwMiniR);
    ctx.stroke();

    // Outer North Commercial Strip & Outer East Boulevard
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 7;
    const on1 = toMini(-360, OUTER_NORTH_AVENUE_Z);
    const on2 = toMini(360, OUTER_NORTH_AVENUE_Z);
    ctx.beginPath();
    ctx.moveTo(on1.x, on1.y);
    ctx.lineTo(on2.x, on2.y);
    ctx.stroke();
    [-120, 120].forEach((sx) => {
      const s1 = toMini(sx, -360);
      const s2 = toMini(sx, OUTER_NORTH_AVENUE_Z);
      ctx.beginPath();
      ctx.moveTo(s1.x, s1.y);
      ctx.lineTo(s2.x, s2.y);
      ctx.stroke();
    });

    const oe1 = toMini(OUTER_EAST_AVENUE_X, -360);
    const oe2 = toMini(OUTER_EAST_AVENUE_X, 360);
    ctx.beginPath();
    ctx.moveTo(oe1.x, oe1.y);
    ctx.lineTo(oe2.x, oe2.y);
    ctx.stroke();
    [-120, 120].forEach((sz) => {
      const s1 = toMini(360, sz);
      const s2 = toMini(OUTER_EAST_AVENUE_X, sz);
      ctx.beginPath();
      ctx.moveTo(s1.x, s1.y);
      ctx.lineTo(s2.x, s2.y);
      ctx.stroke();
    });

    // Airport & Fort Apex Military Base footprints on Minimap
    const apTL = toMini(AIRPORT_ZONE.minX, AIRPORT_ZONE.minZ);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
    ctx.fillRect(
      apTL.x,
      apTL.y,
      (AIRPORT_ZONE.maxX - AIRPORT_ZONE.minX) * scale,
      (AIRPORT_ZONE.maxZ - AIRPORT_ZONE.minZ) * scale
    );
    const rwy1 = toMini(AIRPORT_ZONE.runwayMinX, AIRPORT_ZONE.runwayZ);
    const rwy2 = toMini(AIRPORT_ZONE.runwayMaxX, AIRPORT_ZONE.runwayZ);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(rwy1.x, rwy1.y);
    ctx.lineTo(rwy2.x, rwy2.y);
    ctx.stroke();
    const apAcc1 = toMini(AIRPORT_ZONE.accessRoadX, 360);
    const apAcc2 = toMini(AIRPORT_ZONE.accessRoadX, AIRPORT_ZONE.minZ + 12);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(apAcc1.x, apAcc1.y);
    ctx.lineTo(apAcc2.x, apAcc2.y);
    ctx.stroke();

    // Northbay City 2 Airport, Drag Strip & Racetrack Zones on Minimap
    const c2ApTL = toMini(CITY2_AIRPORT_ZONE.minX, CITY2_AIRPORT_ZONE.minZ);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
    ctx.fillRect(
      c2ApTL.x,
      c2ApTL.y,
      (CITY2_AIRPORT_ZONE.maxX - CITY2_AIRPORT_ZONE.minX) * scale,
      (CITY2_AIRPORT_ZONE.maxZ - CITY2_AIRPORT_ZONE.minZ) * scale
    );
    const c2Rwy1 = toMini(CITY2_AIRPORT_ZONE.runwayMinX, CITY2_AIRPORT_ZONE.runwayZ);
    const c2Rwy2 = toMini(CITY2_AIRPORT_ZONE.runwayMaxX, CITY2_AIRPORT_ZONE.runwayZ);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(c2Rwy1.x, c2Rwy1.y);
    ctx.lineTo(c2Rwy2.x, c2Rwy2.y);
    ctx.stroke();
    const c2Acc1 = toMini(CITY2_AIRPORT_ZONE.accessRoadX, CITY2_ROAD_Z[0]);
    const c2Acc2 = toMini(CITY2_AIRPORT_ZONE.accessRoadX, CITY2_AIRPORT_ZONE.maxZ - 12);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(c2Acc1.x, c2Acc1.y);
    ctx.lineTo(c2Acc2.x, c2Acc2.y);
    ctx.stroke();

    const dragTL = toMini(DRAG_STRIP_ZONE.minX, DRAG_STRIP_ZONE.minZ);
    ctx.fillStyle = 'rgba(88, 28, 135, 0.35)';
    ctx.fillRect(
      dragTL.x,
      dragTL.y,
      (DRAG_STRIP_ZONE.maxX - DRAG_STRIP_ZONE.minX) * scale,
      (DRAG_STRIP_ZONE.maxZ - DRAG_STRIP_ZONE.minZ) * scale
    );
    const dragS = toMini(DRAG_STRIP_ZONE.laneCenterX, DRAG_STRIP_ZONE.startZ + 25);
    const dragE = toMini(DRAG_STRIP_ZONE.laneCenterX, DRAG_STRIP_ZONE.shutdownEndZ);
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(dragS.x, dragS.y);
    ctx.lineTo(dragE.x, dragE.y);
    ctx.stroke();

    const mbTL = toMini(MILITARY_BASE.minX, MILITARY_BASE.minZ);
    ctx.fillStyle = 'rgba(54, 83, 20, 0.45)';
    ctx.strokeStyle = '#84cc16';
    ctx.lineWidth = 1.5;
    ctx.fillRect(
      mbTL.x,
      mbTL.y,
      (MILITARY_BASE.maxX - MILITARY_BASE.minX) * scale,
      (MILITARY_BASE.maxZ - MILITARY_BASE.minZ) * scale
    );
    ctx.strokeRect(
      mbTL.x,
      mbTL.y,
      (MILITARY_BASE.maxX - MILITARY_BASE.minX) * scale,
      (MILITARY_BASE.maxZ - MILITARY_BASE.minZ) * scale
    );
    const mbGate1 = toMini(MILITARY_BASE.gateX, MILITARY_BASE.gateZ);
    const mbGate2 = toMini(-360, MILITARY_BASE.gateZ);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(mbGate1.x, mbGate1.y);
    ctx.lineTo(mbGate2.x, mbGate2.y);
    ctx.stroke();

    // Inner Urban Grid & Cardinal Beltway Connectors [-552..552]
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 8;
    ROAD_COORDS.forEach((rc) => {
      const span = rc === 0 ? HIGHWAY_COORD - 28 : 370;
      const a = toMini(rc, -span);
      const b = toMini(rc, span);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      const c1 = toMini(-span, rc);
      const c2 = toMini(span, rc);
      ctx.beginPath();
      ctx.moveTo(c1.x, c1.y);
      ctx.lineTo(c2.x, c2.y);
      ctx.stroke();
    });

    // City 2 Northbay Road Grid
    CITY2_ROAD_X.forEach((rx) => {
      const a = toMini(rx, CITY2_ROAD_Z[0]);
      const b = toMini(rx, CITY2_ROAD_Z[CITY2_ROAD_Z.length - 1]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    });
    CITY2_ROAD_Z.forEach((rz) => {
      const a = toMini(CITY2_ROAD_X[0], rz);
      const b = toMini(CITY2_ROAD_X[CITY2_ROAD_X.length - 1], rz);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    });

    // Highway Slip Ramps & Under-Highway Roundabouts
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    HIGHWAY_SLIP_RAMPS.forEach((ramp) => {
      ctx.beginPath();
      ramp.points.forEach((pt, idx) => {
        const mp = toMini(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(mp.x, mp.y);
        else ctx.lineTo(mp.x, mp.y);
      });
      ctx.stroke();
    });
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4.5;
    UNDER_HW_ROUNDABOUTS.forEach((rbHw) => {
      const rp = toMini(rbHw.cx, rbHw.cz);
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, 20.5 * scale, 0, Math.PI * 2);
      ctx.stroke();
    });

    CURVED_ROAD_SPECS.forEach((spec) => {
      if (spec.points.length < 2) return;
      ctx.strokeStyle = spec.isRacetrack ? '#dc2626' : spec.isDirt ? '#92400e' : '#334155';
      ctx.lineWidth = spec.isRacetrack ? 7 : spec.isDirt ? 4.5 : 6;
      ctx.beginPath();
      spec.points.forEach((pt, idx) => {
        const mp = toMini(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(mp.x, mp.y);
        else ctx.lineTo(mp.x, mp.y);
      });
      ctx.stroke();
    });

    // Claimable & Claimed House pins on minimap
    this.worldData.houses.forEach((hs) => {
      const hp = toMini(hs.houseX, hs.houseZ);
      const isOwned = hs.id === this.claimedHouseId;
      ctx.fillStyle = isOwned ? '#10b981' : '#38bdf8';
      ctx.fillRect(hp.x - 3.5, hp.y - 3.5, 7, 7);
    });

    WorldElevation.garages.forEach((g) => {
      const gp = toMini(g.cx - g.halfW, g.cz - g.halfD);
      ctx.fillStyle = 'rgba(2, 132, 199, 0.35)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.fillRect(gp.x, gp.y, g.halfW * 2 * scale, g.halfD * 2 * scale);
      ctx.strokeRect(gp.x, gp.y, g.halfW * 2 * scale, g.halfD * 2 * scale);
    });

    this.worldData.roadworkZones.forEach((rw) => {
      const rp = toMini(rw.x, rw.z);
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(rp.x, rp.y - 4);
      ctx.lineTo(rp.x + 4, rp.y + 3);
      ctx.lineTo(rp.x - 4, rp.y + 3);
      ctx.closePath();
      ctx.fill();
    });

    FUEL_STATIONS.forEach((fs) => {
      const fp = toMini(fs.x, fs.z);
      if (fp.x < -8 || fp.x > w + 8 || fp.y < -8 || fp.y > h + 8) return;
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(fp.x - 4, fp.y - 4, 8, 8);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(fp.x - 4, fp.y - 4, 8, 8);
    });

    const rb = toMini(0, 0);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(rb.x, rb.y, 12, 0, Math.PI * 2);
    ctx.stroke();

    const traffic = this.trafficMgr.getTrafficSnapshot();
    traffic.forEach((t) => {
      if (!t.active) return;
      const pt = toMini(t.x, t.z);
      if (pt.x < 0 || pt.x > w || pt.y < 0 || pt.y > h) return;
      ctx.fillStyle = t.isDetail ? '#fbbf24' : '#64748b';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Metro Police Precinct HQ badge & scattered/pursuing cruisers on minimap
    const hqPt = toMini(PRECINCT_CENTER.x, PRECINCT_CENTER.z);
    if (hqPt.x >= -8 && hqPt.x <= w + 8 && hqPt.y >= -8 && hqPt.y <= h + 8) {
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(hqPt.x - 5, hqPt.y - 5, 10, 10);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(hqPt.x - 5, hqPt.y - 5, 10, 10);
    }

    const policeCruisers = this.policeSys.getCruisers();
    for (let i = 0; i < policeCruisers.length; i++) {
      const c = policeCruisers[i];
      const pt = toMini(c.x, c.z);
      if (pt.x < -6 || pt.x > w + 6 || pt.y < -6 || pt.y > h + 6) continue;
      const pursuing = c.mode === 'pursue' || c.mode === 'stopped_arrest';
      ctx.fillStyle = pursuing ? (Math.sin(c.flashPhase) > 0 ? '#ef4444' : '#3b82f6') : '#60a5fa';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pursuing ? 3.8 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    const policeTanksMini = this.policeSys.getTankPursuers();
    for (let ti = 0; ti < policeTanksMini.length; ti++) {
      const tp = policeTanksMini[ti];
      if (!tp.active) continue;
      const pt = toMini(tp.x, tp.z);
      if (pt.x < -8 || pt.x > w + 8 || pt.y < -8 || pt.y > h + 8) continue;
      ctx.fillStyle = tp.mode === 'disabled' ? '#475569' : '#84cc16';
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.5;
      ctx.fillRect(pt.x - 4, pt.y - 4, 8, 8);
      ctx.strokeRect(pt.x - 4, pt.y - 4, 8, 8);
    }

    const emergUnitsMini = this.emergencySys.getUnits();
    for (let i = 0; i < emergUnitsMini.length; i++) {
      const u = emergUnitsMini[i];
      const pt = toMini(u.x, u.z);
      if (pt.x < -6 || pt.x > w + 6 || pt.y < -6 || pt.y > h + 6) continue;
      if (u.mode === 'disabled') {
        ctx.fillStyle = '#475569';
      } else if (u.emergencyActive) {
        ctx.fillStyle = u.kind === 'fire' ? '#f97316' : u.kind === 'ambulance' ? '#f8fafc' : '#ef4444';
      } else {
        ctx.fillStyle = u.kind === 'fire' ? '#ea580c' : u.kind === 'ambulance' ? '#cbd5e1' : '#60a5fa';
      }
      ctx.fillRect(pt.x - 2.5, pt.y - 2.5, 5, 5);
    }

    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(-(this.mode === 'driving' ? this.phys.yaw : this.walker.yaw) + Math.PI);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private getWorldMapTransform(w: number, h: number, pad = 18) {
    const worldW = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX;
    const worldH = WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ;
    const scale = Math.min((w - pad * 2) / worldW, (h - pad * 2) / worldH);
    const mapW = worldW * scale;
    const mapH = worldH * scale;
    const offX = (w - mapW) * 0.5;
    const offY = (h - mapH) * 0.5;
    return { scale, offX, offY, mapW, mapH };
  }

  drawWorldMap(): void {
    const c = this.worldmapCanvas;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const w = c.width;
    const h = c.height;
    const { scale: mapScale, offX, offY, mapW, mapH } = this.getWorldMapTransform(w, h);
    const toMap = (wx: number, wz: number) => ({
      x: offX + (wx - WORLD_BOUNDS.minX) * mapScale,
      y: offY + (wz - WORLD_BOUNDS.minZ) * mapScale,
    });

    ctx.fillStyle = '#060c18';
    ctx.fillRect(0, 0, w, h);

    // Subtle playable corridor boundary
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(offX, offY, mapW, mapH);

    // Countryside Farm Fields
    FARM_ZONES.forEach((fz) => {
      const fTL = toMap(fz.cx - fz.halfW, fz.cz - fz.halfD);
      ctx.fillStyle = fz.cropType === 'wheat' ? 'rgba(202, 138, 4, 0.25)' : 'rgba(77, 124, 15, 0.28)';
      ctx.strokeStyle = fz.cropType === 'wheat' ? 'rgba(234, 179, 8, 0.45)' : 'rgba(132, 204, 22, 0.45)';
      ctx.lineWidth = 1;
      ctx.fillRect(fTL.x, fTL.y, fz.halfW * 2 * mapScale, fz.halfD * 2 * mapScale);
      ctx.strokeRect(fTL.x, fTL.y, fz.halfW * 2 * mapScale, fz.halfD * 2 * mapScale);
    });

    // City 1 Airport & Fort Apex Military Base sector zones
    const apTL = toMap(AIRPORT_ZONE.minX, AIRPORT_ZONE.minZ);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
    ctx.fillRect(
      apTL.x,
      apTL.y,
      (AIRPORT_ZONE.maxX - AIRPORT_ZONE.minX) * mapScale,
      (AIRPORT_ZONE.maxZ - AIRPORT_ZONE.minZ) * mapScale
    );
    const apRwy1 = toMap(AIRPORT_ZONE.runwayMinX, AIRPORT_ZONE.runwayZ);
    const apRwy2 = toMap(AIRPORT_ZONE.runwayMaxX, AIRPORT_ZONE.runwayZ);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(apRwy1.x, apRwy1.y);
    ctx.lineTo(apRwy2.x, apRwy2.y);
    ctx.stroke();

    // City 2 Northbay Airport, Drag Strip & Racetrack sector zones
    const c2ApTL = toMap(CITY2_AIRPORT_ZONE.minX, CITY2_AIRPORT_ZONE.minZ);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.78)';
    ctx.fillRect(
      c2ApTL.x,
      c2ApTL.y,
      (CITY2_AIRPORT_ZONE.maxX - CITY2_AIRPORT_ZONE.minX) * mapScale,
      (CITY2_AIRPORT_ZONE.maxZ - CITY2_AIRPORT_ZONE.minZ) * mapScale
    );
    const c2Rwy1 = toMap(CITY2_AIRPORT_ZONE.runwayMinX, CITY2_AIRPORT_ZONE.runwayZ);
    const c2Rwy2 = toMap(CITY2_AIRPORT_ZONE.runwayMaxX, CITY2_AIRPORT_ZONE.runwayZ);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(c2Rwy1.x, c2Rwy1.y);
    ctx.lineTo(c2Rwy2.x, c2Rwy2.y);
    ctx.stroke();
    const c2Acc1 = toMap(CITY2_AIRPORT_ZONE.accessRoadX, CITY2_ROAD_Z[0]);
    const c2Acc2 = toMap(CITY2_AIRPORT_ZONE.accessRoadX, CITY2_AIRPORT_ZONE.maxZ - 12);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(c2Acc1.x, c2Acc1.y);
    ctx.lineTo(c2Acc2.x, c2Acc2.y);
    ctx.stroke();

    const dragTL = toMap(DRAG_STRIP_ZONE.minX, DRAG_STRIP_ZONE.minZ);
    ctx.fillStyle = 'rgba(88, 28, 135, 0.35)';
    ctx.fillRect(
      dragTL.x,
      dragTL.y,
      (DRAG_STRIP_ZONE.maxX - DRAG_STRIP_ZONE.minX) * mapScale,
      (DRAG_STRIP_ZONE.maxZ - DRAG_STRIP_ZONE.minZ) * mapScale
    );
    const dragP1 = toMap(DRAG_STRIP_ZONE.laneCenterX, DRAG_STRIP_ZONE.startZ + 25);
    const dragP2 = toMap(DRAG_STRIP_ZONE.laneCenterX, DRAG_STRIP_ZONE.shutdownEndZ);
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(dragP1.x, dragP1.y);
    ctx.lineTo(dragP2.x, dragP2.y);
    ctx.stroke();

    const rtTL = toMap(RACETRACK_ZONE.minX, RACETRACK_ZONE.minZ);
    ctx.fillStyle = 'rgba(127, 29, 29, 0.16)';
    ctx.fillRect(
      rtTL.x,
      rtTL.y,
      (RACETRACK_ZONE.maxX - RACETRACK_ZONE.minX) * mapScale,
      (RACETRACK_ZONE.maxZ - RACETRACK_ZONE.minZ) * mapScale
    );

    const mbTL = toMap(MILITARY_BASE.minX, MILITARY_BASE.minZ);
    ctx.fillStyle = 'rgba(77, 124, 15, 0.25)';
    ctx.strokeStyle = '#84cc16';
    ctx.lineWidth = 1.2;
    ctx.fillRect(
      mbTL.x,
      mbTL.y,
      (MILITARY_BASE.maxX - MILITARY_BASE.minX) * mapScale,
      (MILITARY_BASE.maxZ - MILITARY_BASE.minZ) * mapScale
    );
    ctx.strokeRect(
      mbTL.x,
      mbTL.y,
      (MILITARY_BASE.maxX - MILITARY_BASE.minX) * mapScale,
      (MILITARY_BASE.maxZ - MILITARY_BASE.minZ) * mapScale
    );

    // North Interstate Highway (Connecting Beltway -> Countryside -> Northbay City 2)
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 3.8;
    const nh1 = toMap(0, NORTH_HWY_Z_START);
    const nh2 = toMap(0, NORTH_HWY_Z_END);
    ctx.beginPath();
    ctx.moveTo(nh1.x, nh1.y);
    ctx.lineTo(nh2.x, nh2.y);
    ctx.stroke();

    // Beltway Perimeter Highway (HIGHWAY_COORD = 580, rounded corners)
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 3.6;
    const hwTopLeft = toMap(-HIGHWAY_COORD, -HIGHWAY_COORD);
    const hwBotRight = toMap(HIGHWAY_COORD, HIGHWAY_COORD);
    ctx.beginPath();
    ctx.roundRect(
      hwTopLeft.x,
      hwTopLeft.y,
      hwBotRight.x - hwTopLeft.x,
      hwBotRight.y - hwTopLeft.y,
      54 * mapScale
    );
    ctx.stroke();

    // Outer North Commercial Strip, Outer East Boulevard, Airport & Military Base Connectors
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.2;
    const onW1 = toMap(-360, OUTER_NORTH_AVENUE_Z);
    const onW2 = toMap(360, OUTER_NORTH_AVENUE_Z);
    ctx.beginPath();
    ctx.moveTo(onW1.x, onW1.y);
    ctx.lineTo(onW2.x, onW2.y);
    ctx.stroke();
    [-120, 120].forEach((sx) => {
      const s1 = toMap(sx, -360);
      const s2 = toMap(sx, OUTER_NORTH_AVENUE_Z);
      ctx.beginPath();
      ctx.moveTo(s1.x, s1.y);
      ctx.lineTo(s2.x, s2.y);
      ctx.stroke();
    });

    const oeW1 = toMap(OUTER_EAST_AVENUE_X, -360);
    const oeW2 = toMap(OUTER_EAST_AVENUE_X, 360);
    ctx.beginPath();
    ctx.moveTo(oeW1.x, oeW1.y);
    ctx.lineTo(oeW2.x, oeW2.y);
    ctx.stroke();
    [-120, 120].forEach((sz) => {
      const s1 = toMap(360, sz);
      const s2 = toMap(OUTER_EAST_AVENUE_X, sz);
      ctx.beginPath();
      ctx.moveTo(s1.x, s1.y);
      ctx.lineTo(s2.x, s2.y);
      ctx.stroke();
    });

    const apConn1 = toMap(AIRPORT_ZONE.accessRoadX, 360);
    const apConn2 = toMap(AIRPORT_ZONE.accessRoadX, AIRPORT_ZONE.minZ + 12);
    ctx.beginPath();
    ctx.moveTo(apConn1.x, apConn1.y);
    ctx.lineTo(apConn2.x, apConn2.y);
    ctx.stroke();

    const mbConn1 = toMap(MILITARY_BASE.gateX, MILITARY_BASE.gateZ);
    const mbConn2 = toMap(-360, MILITARY_BASE.gateZ);
    ctx.beginPath();
    ctx.moveTo(mbConn1.x, mbConn1.y);
    ctx.lineTo(mbConn2.x, mbConn2.y);
    ctx.stroke();

    // Inner Urban Grid & Cardinal Connectors to the 4 Beltway Roundabouts
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.6;
    ROAD_COORDS.forEach((rc) => {
      const span = rc === 0 ? HIGHWAY_COORD - 28 : 370;
      const p1 = toMap(rc, -span);
      const p2 = toMap(rc, span);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      const p3 = toMap(-span, rc);
      const p4 = toMap(span, rc);
      ctx.beginPath();
      ctx.moveTo(p3.x, p3.y);
      ctx.lineTo(p4.x, p4.y);
      ctx.stroke();
    });

    // City 2 Northbay Grid Streets
    CITY2_ROAD_X.forEach((rx) => {
      const p1 = toMap(rx, CITY2_ROAD_Z[0]);
      const p2 = toMap(rx, CITY2_ROAD_Z[CITY2_ROAD_Z.length - 1]);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    });
    CITY2_ROAD_Z.forEach((rz) => {
      const p1 = toMap(CITY2_ROAD_X[0], rz);
      const p2 = toMap(CITY2_ROAD_X[CITY2_ROAD_X.length - 1], rz);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    });

    // Highway Interchange Slip Ramps & Under-Highway Roundabouts
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.6;
    HIGHWAY_SLIP_RAMPS.forEach((ramp) => {
      ctx.beginPath();
      ramp.points.forEach((pt, idx) => {
        const mp = toMap(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(mp.x, mp.y);
        else ctx.lineTo(mp.x, mp.y);
      });
      ctx.stroke();
    });
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.0;
    UNDER_HW_ROUNDABOUTS.forEach((rbHw) => {
      const rp = toMap(rbHw.cx, rbHw.cz);
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, Math.max(4.5, 20.5 * mapScale), 0, Math.PI * 2);
      ctx.stroke();
    });

    CURVED_ROAD_SPECS.forEach((spec) => {
      if (spec.points.length < 2) return;
      ctx.strokeStyle = spec.isRacetrack ? '#ef4444' : spec.isDirt ? '#b45309' : '#475569';
      ctx.lineWidth = spec.isRacetrack ? 2.4 : spec.isDirt ? 1.6 : 1.8;
      ctx.beginPath();
      spec.points.forEach((pt, idx) => {
        const mp = toMap(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(mp.x, mp.y);
        else ctx.lineTo(mp.x, mp.y);
      });
      ctx.stroke();
    });

    // Claimed & Available Suburban Houses
    this.worldData.houses.forEach((hs) => {
      const hp = toMap(hs.houseX, hs.houseZ);
      const isOwned = hs.id === this.claimedHouseId;
      ctx.fillStyle = isOwned ? '#10b981' : '#38bdf8';
      ctx.fillRect(hp.x - (isOwned ? 4 : 2.5), hp.y - (isOwned ? 4 : 2.5), isOwned ? 8 : 5, isOwned ? 8 : 5);
      if (isOwned) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(hp.x - 4, hp.y - 4, 8, 8);
      }
    });

    this.worldData.roadworkZones.forEach((rw) => {
      const rp = toMap(rw.x, rw.z);
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(rp.x, rp.y - 4.5);
      ctx.lineTo(rp.x + 4.5, rp.y + 4);
      ctx.lineTo(rp.x - 4.5, rp.y + 4);
      ctx.closePath();
      ctx.fill();
    });

    FUEL_STATIONS.forEach((fs) => {
      const fp = toMap(fs.x, fs.z);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(fp.x - 4, fp.y - 4, 8, 8);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(fp.x - 4, fp.y - 4, 8, 8);
    });

    ctx.font = '600 9.5px Inter, sans-serif';
    ctx.textBaseline = 'middle';
    POI_LIST.forEach((poi) => {
      const p = toMap(poi.x, poi.z);
      ctx.fillStyle = poi.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
      ctx.fill();

      if (poi.zone === 'Refuel & Supercharger' || poi.zone === 'Under-Highway Roundabout' || poi.zone === 'Beltway Expressway') {
        return;
      }

      ctx.fillStyle = 'rgba(226, 232, 240, 0.90)';
      let shortName = poi.zone.split(' ')[0];
      let dx = 6;
      let dy = 0;
      ctx.textAlign = 'left';

      if (poi.zone === 'Downtown Garage') {
        shortName = 'Garage 1';
        dx = 7;
        dy = 12;
      } else if (poi.zone === 'Eastside Deck') {
        shortName = 'Garage 2';
        dx = 6;
        dy = -9;
      } else if (poi.zone === 'Downtown Metropolis') {
        shortName = 'HQ';
        dx = 6;
        dy = -8;
      } else if (poi.zone === 'Civic Plaza') {
        shortName = 'Civic';
        dx = -5;
        dy = 13;
        ctx.textAlign = 'right';
      } else if (poi.zone === 'Central Park District' || poi.zone === 'Construction Sector' || poi.zone === 'Westside Retail') {
        return;
      } else if (poi.zone === 'Park South Lot' || poi.zone === 'Eastside Lots' || poi.zone === 'Westside Lots' || poi.zone === 'Harbor Lots') {
        return;
      } else if (poi.zone === 'East Skyway' || poi.zone === 'North Skyway' || poi.zone === 'Medical Quarter') {
        return;
      } else if (poi.zone === 'Police Precinct') {
        shortName = 'Police';
        dx = -7;
        dy = -10;
        ctx.textAlign = 'right';
      } else if (poi.zone === 'Aviation Hub') {
        shortName = 'Airport';
        dx = 6;
        dy = -6;
      } else if (poi.zone === 'Restricted Base') {
        shortName = 'Fort Apex';
        dx = -8;
        dy = 10;
        ctx.textAlign = 'right';
      } else if (poi.zone === 'Outer North City') {
        shortName = 'Northgate';
        dx = 6;
        dy = -7;
      } else if (poi.zone === 'Outer East Ring') {
        shortName = 'Eastgate';
        dx = 8;
        dy = 4;
      } else if (poi.zone === 'Countryside Valley') {
        shortName = 'Exit Interchange';
        dx = 10;
        dy = -14;
      } else if (poi.zone === 'Countryside Farms') {
        shortName = 'Farms';
        dx = -8;
        dy = 10;
        ctx.textAlign = 'right';
      } else if (poi.zone === 'Northbay City') {
        shortName = 'Northbay';
        dx = 7;
        dy = -8;
      } else if (poi.zone === 'Racetrack') {
        shortName = 'Circuit';
        dx = 8;
        dy = 0;
      } else if (poi.zone === 'Drag Strip') {
        shortName = 'Dragway';
        dx = -8;
        dy = -7;
        ctx.textAlign = 'right';
      } else if (poi.zone === 'City 2 Aviation') {
        shortName = 'Northbay Air';
        dx = 8;
        dy = -8;
      } else if (poi.name.startsWith('Bayview')) {
        shortName = 'Bayview';
        dx = -8;
        dy = 5;
        ctx.textAlign = 'right';
      } else if (poi.name.startsWith('Northshore')) {
        shortName = 'Northshore';
        dx = -8;
        dy = -8;
        ctx.textAlign = 'right';
      }

      ctx.fillText(shortName, p.x + dx, p.y + dy);
    });
    ctx.textAlign = 'left';

    this.trafficMgr.getTrafficSnapshot().forEach((t) => {
      if (!t.active) return;
      const p = toMap(t.x, t.z);
      ctx.fillStyle = t.isDetail ? '#fbbf24' : '#64748b';
      ctx.fillRect(p.x - 1.2, p.y - 1.2, 2.4, 2.4);
    });

    // Metro Police Precinct & Cruisers on World Map
    const hqMap = toMap(PRECINCT_CENTER.x, PRECINCT_CENTER.z);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(hqMap.x - 4.5, hqMap.y - 4.5, 9, 9);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(hqMap.x - 4.5, hqMap.y - 4.5, 9, 9);

    const policeUnits = this.policeSys.getCruisers();
    for (let i = 0; i < policeUnits.length; i++) {
      const c = policeUnits[i];
      const cp = toMap(c.x, c.z);
      const pursuing = c.mode === 'pursue' || c.mode === 'stopped_arrest';
      ctx.fillStyle = pursuing ? (Math.sin(c.flashPhase) > 0 ? '#ef4444' : '#3b82f6') : '#60a5fa';
      ctx.beginPath();
      ctx.arc(cp.x, cp.y, pursuing ? 3.5 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const policeTanksMap = this.policeSys.getTankPursuers();
    for (let ti = 0; ti < policeTanksMap.length; ti++) {
      const tp = policeTanksMap[ti];
      if (!tp.active) continue;
      const tpPt = toMap(tp.x, tp.z);
      ctx.fillStyle = tp.mode === 'disabled' ? '#475569' : '#84cc16';
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.4;
      ctx.fillRect(tpPt.x - 4, tpPt.y - 4, 8, 8);
      ctx.strokeRect(tpPt.x - 4, tpPt.y - 4, 8, 8);
    }

    const emergUnitsMap = this.emergencySys.getUnits();
    for (let i = 0; i < emergUnitsMap.length; i++) {
      const u = emergUnitsMap[i];
      const ep = toMap(u.x, u.z);
      ctx.fillStyle =
        u.mode === 'disabled'
          ? '#475569'
          : u.emergencyActive
          ? u.kind === 'fire'
            ? '#f97316'
            : u.kind === 'ambulance'
            ? '#f8fafc'
            : '#ef4444'
          : u.kind === 'fire'
          ? '#ea580c'
          : u.kind === 'ambulance'
          ? '#cbd5e1'
          : '#60a5fa';
      ctx.fillRect(ep.x - 2.5, ep.y - 2.5, 5, 5);
    }

    const px = this.mode === 'driving' ? this.phys.pos.x : this.walker.pos.x;
    const pz = this.mode === 'driving' ? this.phys.pos.z : this.walker.pos.z;
    const pp = toMap(px, pz);

    if (this.policeSys.status === 'chasing') {
      const evadeR = EVADE_ESCAPE_DISTANCE * mapScale;
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, evadeR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  worldMapClickToCoords(clientX: number, clientY: number): { x: number; z: number } | null {
    const c = this.worldmapCanvas;
    if (!c) return null;
    const rect = c.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const { scale, offX, offY } = this.getWorldMapTransform(c.width, c.height);
    const cx = ((clientX - rect.left) / rect.width) * c.width;
    const cy = ((clientY - rect.top) / rect.height) * c.height;
    return {
      x: Math.max(WORLD_BOUNDS.minX, Math.min(WORLD_BOUNDS.maxX, WORLD_BOUNDS.minX + (cx - offX) / scale)),
      z: Math.max(WORLD_BOUNDS.minZ, Math.min(WORLD_BOUNDS.maxZ, WORLD_BOUNDS.minZ + (cy - offY) / scale)),
    };
  }

  emitHud(): void {
    const spec = this.playerCarRig.spec;
    const refX = this.mode === 'driving' ? this.phys.pos.x : this.walker.pos.x;
    const refY = this.mode === 'driving' ? this.phys.pos.y : this.walker.pos.y;
    const refZ = this.mode === 'driving' ? this.phys.pos.z : this.walker.pos.z;

    let nearbyEnterLabel: string | null = null;
    if (this.mode === 'walking') {
      const ownDist = Math.hypot(this.walker.pos.x - this.phys.pos.x, this.walker.pos.z - this.phys.pos.z);
      const cpuNear = this.trafficMgr.findClosestEnterableVehicle(
        this.walker.pos.x,
        this.walker.pos.y,
        this.walker.pos.z,
        6.8
      );
      if (ownDist <= 6.5 && (!cpuNear || ownDist <= cpuNear.dist + 0.4)) {
        nearbyEnterLabel = `Enter ${spec.name} [F]`;
      } else if (cpuNear) {
        nearbyEnterLabel = `Enter ${cpuNear.name} [F]`;
      }
    }

    const nearbyHouse = this.findNearbyClaimableHouse(28);
    const claimedHouse = this.getClaimedHouse();
    const pMods = this.softBody.getPerformanceModifiers();
    const pHud = this.policeSys.getHudState();
    const tuningZone = this.getActiveTuningZone();

    this.onHudUpdate({
      carId: spec.id,
      carName: spec.name,
      doors: spec.doors,
      horsepower: this.tuning.horsepower,
      mode: this.mode,
      district: getDistrictName(refX, refZ, refY),
      speedMph: this.mode === 'driving' ? this.phys.speedMph : Math.round(this.walker.speed * 2.237),
      gear: this.phys.gear,
      rpm: Math.round(this.phys.rpm),
      maxRpm: spec.maxRpm,
      boostBar: Number(this.phys.boostBar.toFixed(1)),
      nosFuel: Math.round(this.phys.nosFuel),
      fuel: Math.round(this.phys.fuel),
      outOfFuel: this.phys.outOfFuel,
      isElectric: Boolean(spec.isElectric),
      refueling: this.refuelingNow,
      health: Math.round(this.phys.health),
      totaled: this.phys.totaled,
      missingWheels: pMods.missingWheelCount,
      engineDamaged: pMods.engineFactor < 0.78 || pMods.steeringPull !== 0,
      rolledOver: this.phys.rolledOver,
      offroad: this.phys.offroad,
      tractionSlip: Number(this.phys.tractionSlip.toFixed(2)),
      policeStatus: pHud.status,
      wantedLevel: pHud.wantedLevel,
      nearestPoliceDist: pHud.nearestDist,
      evadeProgress: pHud.evadeProgress,
      arrestProgress: pHud.arrestProgress,
      bustedReason: pHud.bustedReason,
      offenseLabel: pHud.offenseLabel,
      activeCpus: this.trafficMgr.activeDetailCount,
      proxyCpus: this.trafficMgr.proxyCount,
      totalCpus: this.trafficDensity,
      worldTrafficTotal: this.trafficMgr.activeDetailCount + this.trafficMgr.proxyCount,
      activePeds: this.trafficMgr.activePedDetailCount,
      proxyPeds: this.trafficMgr.proxyPedCount,
      camModeName: CAM_NAMES[this.camMode],
      headlightsOn: this.headlightsOn,
      timeModeName: TIME_NAMES[this.timeMode],
      clockLabel: this.formatClockLabel(this.timeOfDayHours),
      autoTime: this.autoTime,
      weather: this.weather,
      weatherLabel: WEATHER_LABELS[this.weather],
      autoWeather: this.autoWeather,
      nearbyEnterLabel,
      nearbyHouseLabel: nearbyHouse ? `Claim ${nearbyHouse.name} (${nearbyHouse.district}) [E]` : null,
      claimedHouseId: claimedHouse?.id || null,
      claimedHouseName: claimedHouse ? `${claimedHouse.name} (${claimedHouse.district})` : null,
      drivewayFleet: [...this.drivewayFleet],
      panels: { ...this.panels },
      mechAlerts: this.softBody.getMechanicalFailureAlerts(),
      prompt: this.promptText,
      playerHealth: Math.round(this.playerHealth),
      isTank: spec.id === 'apex_tank',
      tankReloadPct: Math.round(Math.max(0, Math.min(1, 1 - this.tankFireCooldown / 1.65)) * 100),
      tuningUnlocked: tuningZone.unlocked,
      tuningZoneName: tuningZone.zoneName,
    });
  }

  dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    soundEngine.silence();
    soundEngine.dispose();
    this.combatSys.clear();
    this.debrisSys.clear();
    this.pbr.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
