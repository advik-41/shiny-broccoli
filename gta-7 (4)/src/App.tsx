import { useCallback, useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import { MainModal } from './components/MainModal';
import {
  CAR_CATALOG,
  CAR_LIST,
  ControlSettingsState,
  DEFAULT_CONTROL_SETTINGS,
  TimeMode,
  TuningState,
  WeatherMode,
} from './game/catalog';
import { ApexEngine, HudSnapshot } from './game/engine';

const INITIAL_HUD: HudSnapshot = {
  carId: 'amg_one',
  carName: CAR_CATALOG.amg_one.name,
  doors: 2,
  horsepower: CAR_CATALOG.amg_one.defaults.horsepower,
  mode: 'driving',
  district: 'Civic Plaza',
  speedMph: 0,
  gear: 1,
  rpm: 900,
  maxRpm: CAR_CATALOG.amg_one.maxRpm,
  boostBar: 0,
  nosFuel: 100,
  fuel: 100,
  outOfFuel: false,
  isElectric: false,
  refueling: false,
  health: 100,
  totaled: false,
  missingWheels: 0,
  engineDamaged: false,
  rolledOver: false,
  offroad: false,
  tractionSlip: 0,
  policeStatus: 'clear',
  wantedLevel: 0,
  nearestPoliceDist: 999,
  evadeProgress: 0,
  arrestProgress: 0,
  bustedReason: null,
  offenseLabel: null,
  activeCpus: 0,
  proxyCpus: 0,
  totalCpus: 24,
  worldTrafficTotal: 180,
  activePeds: 0,
  proxyPeds: 180,
  camModeName: 'Chase',
  headlightsOn: true,
  timeModeName: 'Day',
  clockLabel: '12:00 PM',
  autoTime: true,
  weather: 'clear',
  weatherLabel: 'Clear',
  autoWeather: true,
  nearbyEnterLabel: null,
  nearbyHouseLabel: null,
  claimedHouseId: null,
  claimedHouseName: null,
  drivewayFleet: [],
  panels: {
    doorFL: false,
    doorFR: false,
    doorRL: false,
    doorRR: false,
    hood: false,
    trunk: false,
  },
  mechAlerts: [],
  prompt: null,
  playerHealth: 100,
  isTank: false,
  tankReloadPct: 100,
  tuningUnlocked: false,
  tuningZoneName: null,
};

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ApexEngine | null>(null);
  const minimapElRef = useRef<HTMLCanvasElement | null>(null);
  const worldmapElRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);
  const downPtrRef = useRef({ x: 0, y: 0 });
  const lastPtrRef = useRef({ x: 0, y: 0 });

  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [started, setStarted] = useState(autostart);
  const [menuOpen, setMenuOpen] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [tuning, setTuning] = useState<TuningState>({
    carId: 'amg_one',
    ...CAR_CATALOG.amg_one.defaults,
  });
  const [controls, setControls] = useState<ControlSettingsState>({
    ...DEFAULT_CONTROL_SETTINGS,
    binds: { ...DEFAULT_CONTROL_SETTINGS.binds },
  });
  const [trafficDensity, setTrafficDensity] = useState(24);
  const [cpuRenderDistance, setCpuRenderDistance] = useState(155);
  const [timeMode, setTimeMode] = useState<TimeMode>(0);
  const [autoTime, setAutoTime] = useState(true);
  const [weather, setWeather] = useState<WeatherMode>('clear');
  const [autoWeather, setAutoWeather] = useState(true);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const engine = new ApexEngine(
      el,
      (snap) => {
        setHud(snap);
      },
      autostart
    );
    engineRef.current = engine;
    if (minimapElRef.current) engine.setMinimapCanvas(minimapElRef.current);
    if (worldmapElRef.current) engine.setWorldmapCanvas(worldmapElRef.current);

    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      engine.dispose();
      engineRef.current = null;
    };
  }, [autostart]);

  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.setPaused(menuOpen);
    if (menuOpen) {
      setTuning({ ...eng.tuning });
      setTimeMode(eng.timeMode);
      eng.drawWorldMap();
    }
  }, [menuOpen]);

  useEffect(() => {
    const state = !started
      ? 'title'
      : hud.policeStatus === 'busted'
      ? 'gameover'
      : menuOpen
      ? 'paused'
      : 'playing';
    document.body.dataset.state = state;
  }, [started, menuOpen, hud.policeStatus]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      const eng = engineRef.current;
      if (!eng) return;

      if (eng.isTitleStage) {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          eng.startPlay();
          setStarted(true);
        }
        return;
      }

      if (e.code === 'KeyM') {
        if (!eng.isTitleStage) {
          setMenuOpen((prev) => !prev);
        }
        return;
      }

      if (e.code === 'Escape') {
        setMenuOpen(false);
        return;
      }

      eng.keys[e.code] = true;

      if (eng.isTitleStage || eng.isPaused) return;

      switch (e.code) {
        case 'KeyC':
          eng.cycleCamera();
          break;
        case 'KeyL':
          eng.toggleHeadlights();
          break;
        case 'KeyT':
          eng.cycleTimeOfDay();
          setTimeMode(eng.timeMode);
          break;
        case 'KeyV':
          eng.cycleWeather();
          setWeather(eng.weather);
          break;
        case 'KeyE':
          eng.claimNearestHouse();
          break;
        case 'KeyF':
          eng.toggleMode();
          break;
        case 'KeyR':
          eng.repairAndReset();
          break;
        case 'KeyG':
        case 'Enter':
          eng.fireTankWeapon();
          break;
        case 'Digit1':
          eng.togglePanel('doorFL');
          break;
        case 'Digit2':
          eng.togglePanel('doorFR');
          break;
        case 'Digit3':
          eng.togglePanel('doorRL');
          break;
        case 'Digit4':
          eng.togglePanel('doorRR');
          break;
        case 'Digit5':
          eng.togglePanel('hood');
          break;
        case 'Digit6':
          eng.togglePanel('trunk');
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const eng = engineRef.current;
      if (eng) {
        eng.keys[e.code] = false;
      }
    };

    const onBlur = () => {
      const eng = engineRef.current;
      if (eng) {
        Object.keys(eng.keys).forEach((k) => {
          eng.keys[k] = false;
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const handleStart = useCallback(() => {
    const eng = engineRef.current;
    if (eng) eng.startPlay();
    setStarted(true);
  }, []);

  const setMinimapRef = useCallback((el: HTMLCanvasElement | null) => {
    minimapElRef.current = el;
    if (engineRef.current) engineRef.current.setMinimapCanvas(el);
  }, []);

  const setWorldmapRef = useCallback((el: HTMLCanvasElement | null) => {
    worldmapElRef.current = el;
    if (engineRef.current) engineRef.current.setWorldmapCanvas(el);
  }, []);

  const handleSelectCar = useCallback((carId: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.selectCar(carId);
    setTuning({ ...eng.tuning });
  }, []);

  const handleUpdateTuning = useCallback((partial: Partial<TuningState>) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.updateTuning(partial);
    setTuning({ ...eng.tuning });
  }, []);

  const handleUpdateControls = useCallback((partial: Partial<ControlSettingsState>) => {
    const eng = engineRef.current;
    if (!eng) return;
    Object.assign(eng.controls, partial);
    setControls({ ...eng.controls, binds: { ...eng.controls.binds } });
  }, []);

  const handleUpdateWorldSettings = useCallback((density: number, radius: number) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.trafficDensity = density;
    eng.cpuRenderDistance = radius;
    setTrafficDensity(density);
    setCpuRenderDistance(radius);
  }, []);

  const handleSetTimeMode = useCallback((mode: TimeMode) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.applyTimeOfDay(mode);
    setTimeMode(mode);
    eng.emitHud();
  }, []);

  const handleSetAutoTime = useCallback((enabled: boolean) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.setAutoTime(enabled);
    setAutoTime(enabled);
  }, []);

  const handleSetWeather = useCallback((mode: WeatherMode) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.setWeather(mode);
    setWeather(mode);
    eng.emitHud();
  }, []);

  const handleSetAutoWeather = useCallback((enabled: boolean) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.setAutoWeather(enabled);
    setAutoWeather(enabled);
  }, []);

  const handleWorldMapClick = useCallback((clientX: number, clientY: number) => {
    const eng = engineRef.current;
    if (!eng) return;
    const coords = eng.worldMapClickToCoords(clientX, clientY);
    if (coords) {
      eng.fastTravel(coords.x, coords.z);
    }
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950 font-sans">
      {/* WebGL Viewport Container */}
      <div
        ref={containerRef}
        className="fixed inset-0"
        onPointerDown={(e) => {
          draggingRef.current = true;
          downPtrRef.current = { x: e.clientX, y: e.clientY };
          lastPtrRef.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current || !engineRef.current || menuOpen) return;
          const dx = e.clientX - lastPtrRef.current.x;
          const dy = e.clientY - lastPtrRef.current.y;
          lastPtrRef.current = { x: e.clientX, y: e.clientY };
          engineRef.current.orbitDrag(dx, dy);
        }}
        onPointerUp={(e) => {
          const moved = Math.hypot(e.clientX - downPtrRef.current.x, e.clientY - downPtrRef.current.y);
          draggingRef.current = false;
          if (moved < 6 && !menuOpen && engineRef.current) {
            engineRef.current.fireTankWeapon();
          }
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
      />

      {/* Title Screen Overlay */}
      {!started && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-end justify-center pb-14">
          <div className="pointer-events-auto flex max-w-lg flex-col items-center rounded-2xl border border-slate-700/80 bg-slate-950/90 px-8 py-6 text-center shadow-2xl">
            <div className="text-[11px] font-bold uppercase tracking-[0.25em] text-sky-400">
              Open-World Soft-Body Driving Sim
            </div>
            <h1 className="mt-1.5 text-3xl font-black tracking-wider text-white">APEX TUNER 3D</h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {CAR_LIST.length} 1:1 sculpted vehicles, soft-body deformation, working fuel stations, multi-deck parking garages, flyover skyways, and real-time tuning.
            </p>
            <button
              type="button"
              data-start="true"
              onClick={handleStart}
              className="mt-5 cursor-pointer rounded-xl bg-sky-500 px-8 py-3 text-sm font-black tracking-wider text-slate-950 transition hover:bg-sky-400"
            >
              ENTER CITY
            </button>
          </div>
        </div>
      )}

      {/* Driving / Walking HUD */}
      {started && (
        <HudOverlay
          hud={hud}
          onOpenMenu={() => setMenuOpen(true)}
          onTogglePanel={(key) => engineRef.current?.togglePanel(key)}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onToggleHeadlights={() => engineRef.current?.toggleHeadlights()}
          onCycleTime={() => {
            if (!engineRef.current) return;
            engineRef.current.cycleTimeOfDay();
            setTimeMode(engineRef.current.timeMode);
          }}
          onCycleWeather={() => {
            if (!engineRef.current) return;
            engineRef.current.cycleWeather();
            setWeather(engineRef.current.weather);
          }}
          onToggleMode={() => engineRef.current?.toggleMode()}
          onClaimHouse={() => engineRef.current?.claimNearestHouse()}
          onRepair={() => engineRef.current?.repairAndReset()}
          onPayFineRespawn={() => engineRef.current?.payFineAndRespawn()}
          onFireTank={() => engineRef.current?.fireTankWeapon()}
          onTouchChange={(ctrl, active) => {
            if (engineRef.current) engineRef.current.touch[ctrl] = active;
          }}
          minimapRef={setMinimapRef}
        />
      )}

      {/* Menu, Map, Garage, Tuning & Settings Modal */}
      <MainModal
        open={menuOpen}
        hud={hud}
        tuning={tuning}
        controls={controls}
        trafficDensity={trafficDensity}
        cpuRenderDistance={cpuRenderDistance}
        timeMode={hud.timeModeName === 'Day' ? 0 : hud.timeModeName === 'Sunset' ? 1 : 2}
        autoTime={hud.autoTime ?? autoTime}
        weather={hud.weather ?? weather}
        autoWeather={autoWeather}
        onClose={() => setMenuOpen(false)}
        onSelectCar={handleSelectCar}
        onUpdateTuning={handleUpdateTuning}
        onUpdateControls={handleUpdateControls}
        onUpdateWorldSettings={handleUpdateWorldSettings}
        onSetTimeMode={handleSetTimeMode}
        onSetAutoTime={handleSetAutoTime}
        onSetWeather={handleSetWeather}
        onSetAutoWeather={handleSetAutoWeather}
        onSpawnDrivewayCar={(carId) => engineRef.current?.spawnCarAtHouseDriveway(carId)}
        onRemoveDrivewayCar={(uid) => engineRef.current?.removeDrivewayCar(uid)}
        onClearDriveway={() => engineRef.current?.clearDrivewayFleet()}
        onFastTravelHome={() => engineRef.current?.fastTravelHome()}
        onFastTravel={(x, z, label) => engineRef.current?.fastTravel(x, z, label)}
        onWorldMapClick={handleWorldMapClick}
        worldmapRef={setWorldmapRef}
      />
    </div>
  );
}
