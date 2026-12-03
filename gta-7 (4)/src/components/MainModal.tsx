import React, { useState } from 'react';
import {
  CAR_CATALOG,
  CAR_LIST,
  ControlSettingsState,
  POI_LIST,
  TimeMode,
  TuningState,
  WEATHER_LABELS,
  WEATHER_MODES,
  WeatherMode,
} from '../game/catalog';
import {
  TuningCategoryKey,
  WEATHER_CONFIGS,
  applyPartSelection,
  computeDerivedTuningStats,
  getCarScaledPartMetrics,
  getCompatiblePartsForCar,
  resolveTuningParts,
} from '../game/tuningStats';
import { HudSnapshot } from '../game/engine';

type MenuTab = 'map' | 'garage' | 'tuning' | 'settings';

interface MainModalProps {
  open: boolean;
  hud: HudSnapshot;
  tuning: TuningState;
  controls: ControlSettingsState;
  trafficDensity: number;
  cpuRenderDistance: number;
  timeMode: TimeMode;
  autoTime: boolean;
  weather: WeatherMode;
  autoWeather: boolean;
  onClose: () => void;
  onSelectCar: (carId: string) => void;
  onUpdateTuning: (partial: Partial<TuningState>) => void;
  onUpdateControls: (partial: Partial<ControlSettingsState>) => void;
  onUpdateWorldSettings: (trafficDensity: number, cpuRenderDistance: number) => void;
  onSetTimeMode: (mode: TimeMode) => void;
  onSetAutoTime: (enabled: boolean) => void;
  onSetWeather: (mode: WeatherMode) => void;
  onSetAutoWeather: (enabled: boolean) => void;
  onSpawnDrivewayCar: (carId: string) => void;
  onRemoveDrivewayCar: (uid: string) => void;
  onClearDriveway: () => void;
  onFastTravelHome: () => void;
  onFastTravel: (x: number, z: number, label?: string) => void;
  onWorldMapClick: (clientX: number, clientY: number) => void;
  worldmapRef: (el: HTMLCanvasElement | null) => void;
}

const PAINT_SWATCHES = [
  '#0c3b2e',
  '#e2e8f0',
  '#f97316',
  '#dc2626',
  '#1d4ed8',
  '#10b981',
  '#475569',
  '#0f172a',
  '#facc15',
  '#7c3aed',
];

const RIM_SWATCHES = [
  '#0f172a',
  '#1e293b',
  '#cbd5e1',
  '#f8fafc',
  '#ca8a04',
  '#dc2626',
  '#2563eb',
  '#10b981',
  '#f97316',
  '#a855f7',
];

const CALIPER_SWATCHES = [
  '#dc2626',
  '#eab308',
  '#0ea5e9',
  '#10b981',
  '#f97316',
  '#f8fafc',
  '#1e293b',
  '#7c3aed',
];

const TUNING_CATEGORIES: Array<{ key: TuningCategoryKey; label: string }> = [
  { key: 'induction', label: 'Induction' },
  { key: 'exhaust', label: 'Exhaust' },
  { key: 'aero', label: 'Aero' },
  { key: 'chassis', label: 'Chassis & Armor' },
  { key: 'suspension', label: 'Suspension' },
  { key: 'tires', label: 'Tires' },
  { key: 'brakes', label: 'Brakes' },
  { key: 'coolingNos', label: 'Cooling & NOS' },
];


export const MainModal: React.FC<MainModalProps> = ({
  open,
  hud,
  tuning,
  controls,
  trafficDensity,
  cpuRenderDistance,
  timeMode,
  autoTime,
  weather,
  autoWeather,
  onClose,
  onSelectCar,
  onUpdateTuning,
  onUpdateControls,
  onUpdateWorldSettings,
  onSetTimeMode,
  onSetAutoTime,
  onSetWeather,
  onSetAutoWeather,
  onSpawnDrivewayCar,
  onRemoveDrivewayCar,
  onClearDriveway,
  onFastTravelHome,
  onFastTravel,
  onWorldMapClick,
  worldmapRef,
}) => {
  const [tab, setTab] = useState<MenuTab>('map');
  const [tuningCat, setTuningCat] = useState<TuningCategoryKey>('induction');

  if (!open) return null;

  const activeSpec = CAR_CATALOG[hud.carId] || CAR_LIST[0];
  const teleportLocked = hud.policeStatus === 'chasing';
  const tuningUnlocked = hud.tuningUnlocked;
  const derivedTuning = computeDerivedTuningStats(activeSpec, tuning);
  const resolvedParts = resolveTuningParts(tuning);
  const activeWeatherCfg = WEATHER_CONFIGS[weather] || WEATHER_CONFIGS.clear;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="APEX TUNER 3D Menu"
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/85 p-4 text-slate-100"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/90 px-5 py-4">
          <div>
            <h2 className="text-lg font-black tracking-wider text-white">APEX TUNER 3D</h2>
            <p className="text-xs text-slate-400">
              Open-World Driving, Parking Garages, Flyovers &amp; Real-Time Modding
            </p>
          </div>

          <div role="tablist" aria-label="Menu sections" className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'map', label: 'WORLD MAP' },
                { id: 'garage', label: `GARAGE (${CAR_LIST.length})` },
                { id: 'tuning', label: 'TUNING' },
                { id: 'settings', label: 'SETTINGS' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`cursor-pointer rounded-lg px-3.5 py-2 text-xs font-bold tracking-wider transition ${
                  tab === t.id
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {t.label}
              </button>
            ))}

            <button
              type="button"
              onClick={onClose}
              className="ml-2 cursor-pointer rounded-lg border border-slate-600 bg-slate-800 px-3.5 py-2 text-xs font-bold tracking-wider text-white hover:border-sky-400"
            >
              RESUME [M]
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'map' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[380px_1fr]">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                  <span className={teleportLocked ? 'text-rose-400 font-bold' : ''}>
                    {teleportLocked
                      ? 'Teleport locked during active police chase'
                      : 'Click anywhere on map to fast travel'}
                  </span>
                  <span className="text-sky-400">{hud.district}</span>
                </div>
                <canvas
                  ref={worldmapRef}
                  width={380}
                  height={640}
                  onClick={(e) => {
                    if (teleportLocked) return;
                    onWorldMapClick(e.clientX, e.clientY);
                    onClose();
                  }}
                  className={`w-full max-w-[380px] rounded-xl border border-slate-700 bg-slate-950 ${
                    teleportLocked ? 'cursor-not-allowed opacity-80' : 'cursor-crosshair'
                  }`}
                />
              </div>

              <div className="flex flex-col gap-4">
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                  <div className="mb-2 text-xs font-bold uppercase tracking-widest text-sky-400">
                    Live World Telemetry
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-slate-950/80 p-2.5">
                      <div className="text-slate-400">Active Detail CPUs</div>
                      <div className="mt-0.5 text-base font-bold text-white">
                        {hud.activeCpus} / {hud.totalCpus}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-950/80 p-2.5">
                      <div className="text-slate-400">Distant Proxy Traffic</div>
                      <div className="mt-0.5 text-base font-bold text-white">
                        {hud.proxyCpus} ({hud.worldTrafficTotal} total)
                      </div>
                    </div>
                    <div className="col-span-2 rounded-lg bg-slate-950/80 p-2.5 text-slate-300">
                      <div>
                        Pedestrians: {hud.activePeds + hud.proxyPeds} ({hud.activePeds} detail / {hud.proxyPeds} proxy)
                      </div>
                      <div className="mt-0.5 text-slate-400">
                        4 Fuel Stations • Countryside Farms • Northbay City • Racetrack • Dragway • 2 Airports
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                  <div className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-widest text-slate-300">
                    <span>Landmarks &amp; Fast Travel</span>
                    {teleportLocked && (
                      <span className="text-[10px] font-bold text-rose-400">LOCKED IN CHASE</span>
                    )}
                  </div>
                  <div className="flex max-h-[300px] flex-col gap-1.5 overflow-y-auto pr-1">
                    {POI_LIST.map((poi) => (
                      <button
                        key={poi.name}
                        type="button"
                        disabled={teleportLocked}
                        onClick={() => {
                          if (teleportLocked) return;
                          onFastTravel(poi.x, poi.z, poi.name);
                          onClose();
                        }}
                        className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                          teleportLocked
                            ? 'cursor-not-allowed border-slate-800/70 bg-slate-950/50 opacity-50'
                            : 'cursor-pointer border-slate-800 bg-slate-950/80 hover:border-sky-400/70'
                        }`}
                      >
                        <div>
                          <div className="font-bold text-white">{poi.name}</div>
                          <div className="text-[11px] text-slate-400">{poi.zone}</div>
                        </div>
                        <span className={`font-bold ${teleportLocked ? 'text-rose-400' : 'text-sky-400'}`}>
                          {teleportLocked ? 'LOCKED' : 'GO →'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'garage' && (
            <div className="flex flex-col gap-4">
              {/* House Property & Driveway Multi-Car Spawning Section */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                      House Driveway Fleet ({hud.drivewayFleet.length} / 4)
                    </div>
                    <div className="mt-0.5 text-xs text-slate-300">
                      {hud.claimedHouseName
                        ? `Claimed Residence: ${hud.claimedHouseName}`
                        : 'No house claimed yet — drive to any suburban driveway and press [E] (1 house at a time)'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {hud.claimedHouseId && (
                      <button
                        type="button"
                        disabled={teleportLocked}
                        onClick={() => {
                          if (teleportLocked) return;
                          onFastTravelHome();
                          onClose();
                        }}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                          teleportLocked
                            ? 'cursor-not-allowed border-slate-800 bg-slate-900 text-slate-500'
                            : 'cursor-pointer border-sky-500/50 bg-sky-500/15 text-sky-200 hover:border-sky-400'
                        }`}
                      >
                        {teleportLocked ? 'Teleport Locked' : 'Teleport Home'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={
                        !hud.claimedHouseId ||
                        hud.drivewayFleet.length >= 4 ||
                        activeSpec.spawnable === false
                      }
                      onClick={() => onSpawnDrivewayCar(hud.carId)}
                      data-testid="spawn-driveway-btn"
                      className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                        !hud.claimedHouseId ||
                        hud.drivewayFleet.length >= 4 ||
                        activeSpec.spawnable === false
                          ? 'cursor-not-allowed border-slate-800 bg-slate-900 text-slate-500'
                          : 'cursor-pointer border-emerald-400/70 bg-emerald-500/20 text-emerald-200 hover:border-emerald-300'
                      }`}
                    >
                      {activeSpec.spawnable === false
                        ? `${activeSpec.name} (Fort Apex Only)`
                        : `+ Park ${activeSpec.name} on Driveway`}
                    </button>
                    {hud.drivewayFleet.length > 0 && (
                      <button
                        type="button"
                        onClick={onClearDriveway}
                        className="cursor-pointer rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-300 hover:border-rose-400"
                      >
                        Clear All
                      </button>
                    )}
                  </div>
                </div>

                {!hud.claimedHouseId ? (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-[11px] text-slate-400">
                    <span>
                      Multi-car spawning is exclusive to your claimed suburban driveway. Walk near parked driveway cars and press [F] to switch vehicles.
                    </span>
                    <button
                      type="button"
                      disabled={teleportLocked}
                      onClick={() => {
                        if (teleportLocked) return;
                        const hillPoi = POI_LIST.find((p) => p.zone === 'Hillcrest Estates') || {
                          x: -292,
                          z: -372,
                          name: 'Hillcrest Curved Estates',
                        };
                        onFastTravel(hillPoi.x, hillPoi.z, hillPoi.name);
                        onClose();
                      }}
                      className={`rounded border px-2.5 py-1 text-[11px] font-bold ${
                        teleportLocked
                          ? 'cursor-not-allowed border-slate-800 bg-slate-900 text-slate-500'
                          : 'cursor-pointer border-amber-400/50 bg-amber-500/15 text-amber-200 hover:border-amber-300'
                      }`}
                    >
                      {teleportLocked ? 'Locked in Chase' : 'Visit Hillcrest Suburbs →'}
                    </button>
                  </div>
                ) : (
                  hud.drivewayFleet.length > 0 && (
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {hud.drivewayFleet.map((dc, idx) => {
                        const sp = CAR_CATALOG[dc.carId] || CAR_LIST[0];
                        return (
                          <div
                            key={dc.uid}
                            className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/85 px-3 py-2 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className="h-3 w-3 rounded-sm border border-white/30"
                                style={{ backgroundColor: dc.paintColor }}
                              />
                              <div>
                                <div className="font-bold text-white">Bay {idx + 1}: {sp.name}</div>
                                <div className="text-[10px] text-slate-400">Walk up + [F] to drive</div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemoveDrivewayCar(dc.uid)}
                              className="cursor-pointer rounded border border-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-slate-300 hover:border-rose-400 hover:text-rose-300"
                            >
                              ✕
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {CAR_LIST.map((car) => {
                  const selected = car.id === hud.carId;
                  const lockedToBase = car.spawnable === false;
                  return (
                    <div
                      key={car.id}
                      data-testid={`garage-card-${car.id}`}
                      className={`flex flex-col justify-between rounded-xl border p-4 text-left transition ${
                        selected
                          ? 'border-sky-400 bg-sky-500/15'
                          : lockedToBase
                          ? 'border-amber-500/35 bg-slate-900/50'
                          : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={lockedToBase}
                        onClick={() => !lockedToBase && onSelectCar(car.id)}
                        className={`text-left ${lockedToBase ? 'cursor-not-allowed opacity-85' : 'cursor-pointer'}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-black text-white">{car.name}</span>
                          <span
                            className="h-3.5 w-3.5 rounded-sm border border-white/30"
                            style={{ backgroundColor: car.defaults.paintColor }}
                          />
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-sky-400">
                          <span>
                            {car.category} • {car.doors}-Door
                          </span>
                          {lockedToBase && (
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                              Fort Apex Base Only
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-2 text-xs text-slate-300">
                        <span>
                          {car.defaults.horsepower} HP • {car.toughness.toFixed(1)}x Armor
                        </span>
                        <span>{car.mass} kg</span>
                        {lockedToBase ? (
                          <span className="font-bold text-amber-400">BASE ONLY</span>
                        ) : hud.claimedHouseId ? (
                          <button
                            type="button"
                            disabled={hud.drivewayFleet.length >= 4}
                            onClick={() => onSpawnDrivewayCar(car.id)}
                            className={`rounded border px-2 py-0.5 text-[11px] font-bold ${
                              hud.drivewayFleet.length >= 4
                                ? 'cursor-not-allowed border-slate-800 text-slate-600'
                                : 'cursor-pointer border-emerald-500/50 text-emerald-300 hover:border-emerald-400'
                            }`}
                          >
                            + Driveway
                          </button>
                        ) : (
                          <span className={selected ? 'font-bold text-sky-300' : 'text-slate-400'}>
                            {selected ? 'ACTIVE' : 'SELECT'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'tuning' && (
            <div data-testid="tuning-studio" className="flex flex-col gap-4">
              {/* Top Dyno Projection Telemetry Strip */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
                <div
                  data-testid="tuning-lock-banner"
                  className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${
                    tuningUnlocked
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  }`}
                >
                  <span>
                    {tuningUnlocked
                      ? `Tuning Unlocked — ${hud.tuningZoneName}`
                      : 'Read-Only Preview — Drive to Downtown Garage, Eastside Garage, APEX Tuning HQ, or your Claimed House to modify parts & stance'}
                  </span>
                  <span className="text-[11px] font-black uppercase tracking-wider">
                    {tuningUnlocked ? 'EDITABLE' : 'VIEW ONLY'}
                  </span>
                </div>

                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-black uppercase tracking-[0.2em] text-sky-400">
                      APEX DYNO &amp; TUNING STUDIO — {activeSpec.name}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      Every upgrade alters real physics, visual hardware, and mechanical trade-offs
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="reset-stock-btn"
                    disabled={!tuningUnlocked}
                    onClick={() =>
                      tuningUnlocked &&
                      onUpdateTuning({
                        ...activeSpec.defaults,
                        caliperColor: '#dc2626',
                        inductionPart: 'stock',
                        exhaustPart: 'stock',
                        aeroPart: 'stock',
                        chassisPart: 'stock',
                        suspensionPart: 'stock',
                        tireCompound: 'stock',
                        brakeKit: 'stock',
                        coolingNosPart: 'stock',
                      })
                    }
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                      tuningUnlocked
                        ? 'cursor-pointer border-slate-700 bg-slate-800 text-slate-200 hover:border-sky-400 hover:text-white'
                        : 'cursor-not-allowed border-slate-800 bg-slate-900 text-slate-600'
                    }`}
                  >
                    Reset Stock
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                  <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Power</div>
                    <div className="mt-0.5 text-base font-black tabular-nums text-white">
                      {derivedTuning.horsepower} <span className="text-[11px] font-semibold text-sky-400">HP</span>
                    </div>
                    <div className="text-[10px] tabular-nums text-slate-400">
                      {activeSpec.isElectric
                        ? 'EV Direct Drive'
                        : derivedTuning.turbos > 0
                        ? `${derivedTuning.turbos}T • ${derivedTuning.maxBoost.toFixed(1)} BAR`
                        : 'Naturally Aspirated'}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Power / Weight</div>
                    <div className="mt-0.5 text-base font-black tabular-nums text-white">
                      {derivedTuning.powerToWeightHpPerTon} <span className="text-[11px] font-semibold text-sky-400">HP/T</span>
                    </div>
                    <div className="text-[10px] tabular-nums text-slate-400">
                      Spool {Math.round(derivedTuning.turboSpoolMult * 100)}%
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Curb Mass</div>
                    <div className="mt-0.5 text-base font-black tabular-nums text-white">
                      {derivedTuning.totalMassKg} <span className="text-[11px] font-semibold text-slate-400">kg</span>
                    </div>
                    <div className="text-[10px] tabular-nums text-slate-400">
                      {derivedTuning.totalMassKg - activeSpec.mass >= 0 ? '+' : ''}
                      {derivedTuning.totalMassKg - activeSpec.mass} kg vs OEM
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">0–60 mph</div>
                    <div className="mt-0.5 text-base font-black tabular-nums text-emerald-300">
                      {derivedTuning.estZeroToSixtySec.toFixed(2)} <span className="text-[11px] font-semibold">sec</span>
                    </div>
                    <div className="text-[10px] tabular-nums text-slate-400">
                      N2O {Math.round(derivedTuning.nosPowerMult * 100)}%
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Est. Vmax</div>
                    <div className="mt-0.5 text-base font-black tabular-nums text-amber-300">
                      {derivedTuning.estTopSpeedMph} <span className="text-[11px] font-semibold">mph</span>
                    </div>
                    <div className="text-[10px] tabular-nums text-slate-400">
                      Drag Cd {Math.round(derivedTuning.aeroDragMult * 100)}%
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Downforce</div>
                    <div className="mt-0.5 text-base font-black tabular-nums text-cyan-300">
                      +{derivedTuning.downforceBonusG.toFixed(2)} <span className="text-[11px] font-semibold">G</span>
                    </div>
                    <div className="text-[10px] tabular-nums text-slate-400">
                      Stance {derivedTuning.rideHeight >= 0 ? '+' : ''}
                      {Math.round(derivedTuning.rideHeight * 100)} cm
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Grip &amp; Brakes</div>
                    <div className="mt-0.5 text-base font-black tabular-nums text-white">
                      {derivedTuning.tireGrip.toFixed(2)}x <span className="text-[11px] font-semibold text-slate-400">/ {derivedTuning.brakeForce}%</span>
                    </div>
                    <div className="text-[10px] tabular-nums text-slate-400">
                      Snow {derivedTuning.snowTireGrip.toFixed(2)}x • Off {derivedTuning.offroadTireGrip.toFixed(2)}x
                    </div>
                  </div>
                </div>
              </div>

              {/* Main Studio Workspace: Part Categories + Visual Paint/Caliper Customizer */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_300px]">
                <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/75 p-4">
                  <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Tuning categories">
                    {TUNING_CATEGORIES.map((cat) => {
                      const active = tuningCat === cat.key;
                      return (
                        <button
                          key={cat.key}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          data-testid={`tuning-cat-${cat.key}`}
                          onClick={() => setTuningCat(cat.key)}
                          className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-bold tracking-wide transition ${
                            active
                              ? 'border-sky-400 bg-sky-500 text-slate-950'
                              : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {getCompatiblePartsForCar(activeSpec, tuningCat).map((part) => {
                      const selectedId = resolvedParts[tuningCat];
                      const installed = selectedId === part.id;
                      const displayName = activeSpec.isElectric && part.evName ? part.evName : part.name;
                      const scaled = getCarScaledPartMetrics(activeSpec, part);
                      return (
                        <button
                          key={part.id}
                          type="button"
                          disabled={!tuningUnlocked}
                          data-testid={`part-card-${tuningCat}-${part.id}`}
                          onClick={() =>
                            tuningUnlocked &&
                            onUpdateTuning(applyPartSelection(activeSpec, tuning, tuningCat, part.id))
                          }
                          className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                            !tuningUnlocked ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
                          } ${
                            installed
                              ? 'border-sky-400 bg-sky-500/15'
                              : 'border-slate-800 bg-slate-950/90 hover:border-slate-600'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-black text-white">{displayName}</span>
                              <span
                                className={`shrink-0 text-[10px] font-black tracking-wider ${
                                  installed ? 'text-sky-300' : 'text-slate-500'
                                }`}
                              >
                                {installed ? 'INSTALLED' : tuningUnlocked ? 'SELECT' : 'LOCKED'}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] leading-snug text-slate-400">{part.summary}</p>

                            <div className="mt-2.5 space-y-1 text-[11px]">
                              {scaled.gains.map((g) => (
                                <div key={g} className="font-semibold text-emerald-300">
                                  + {g}
                                </div>
                              ))}
                              {scaled.tradeoffs.map((t) => (
                                <div key={t} className="font-semibold text-amber-300">
                                  − {t}
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="mt-2.5 border-t border-slate-800/90 pt-2 text-[10px] font-medium text-sky-300/90">
                            Visual: {part.visualHint}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right Column: Suspension Geometry, Exterior Paint, Two-Tone, Wheel Finish, Caliper Paint & Durability */}
                <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/75 p-4">
                  <div className="space-y-2.5 rounded-lg border border-slate-800 bg-slate-950 p-3">
                    <div className="text-[11px] font-bold uppercase tracking-widest text-sky-400">
                      Per-Car Suspension Tuning
                    </div>

                    <label className="block text-[11px]">
                      <div className="mb-1 flex justify-between text-slate-300">
                        <span>Spring &amp; Roll Stiffness</span>
                        <span className="font-bold tabular-nums text-white">
                          {derivedTuning.suspStiffnessMult.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label="Suspension Stiffness"
                        data-testid="susp-stiffness-slider"
                        min={0.5}
                        max={1.8}
                        step={0.05}
                        disabled={!tuningUnlocked}
                        value={derivedTuning.suspStiffnessMult}
                        onChange={(e) => onUpdateTuning({ suspStiffness: Number(e.target.value) })}
                        className="w-full accent-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
                      />
                    </label>

                    <label className="block text-[11px]">
                      <div className="mb-1 flex justify-between text-slate-300">
                        <span>Damper Damping</span>
                        <span className="font-bold tabular-nums text-white">
                          {derivedTuning.suspDampingMult.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label="Suspension Damping"
                        data-testid="susp-damping-slider"
                        min={0.5}
                        max={1.8}
                        step={0.05}
                        disabled={!tuningUnlocked}
                        value={derivedTuning.suspDampingMult}
                        onChange={(e) => onUpdateTuning({ suspDamping: Number(e.target.value) })}
                        className="w-full accent-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
                      />
                    </label>

                    <label className="block text-[11px]">
                      <div className="mb-1 flex justify-between text-slate-300">
                        <span>Suspension Travel</span>
                        <span className="font-bold tabular-nums text-white">
                          {derivedTuning.suspTravelMult.toFixed(2)}x ({Math.round(derivedTuning.effectiveSuspTravelM * 100)} cm)
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label="Suspension Travel"
                        data-testid="susp-travel-slider"
                        min={0.5}
                        max={1.8}
                        step={0.05}
                        disabled={!tuningUnlocked}
                        value={derivedTuning.suspTravelMult}
                        onChange={(e) => onUpdateTuning({ suspTravel: Number(e.target.value) })}
                        className="w-full accent-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
                      />
                    </label>
                  </div>

                  <div>
                    <div className="mb-2 text-[11px] font-bold uppercase tracking-widest text-sky-400">
                      Exterior Body Paint
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {PAINT_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          disabled={!tuningUnlocked}
                          aria-label={`Paint ${hex}`}
                          onClick={() => tuningUnlocked && onUpdateTuning({ paintColor: hex })}
                          className={`h-7 w-7 rounded-lg border-2 ${
                            tuningUnlocked ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                          } ${
                            tuning.paintColor.toLowerCase() === hex ? 'border-white' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                      <input
                        type="color"
                        aria-label="Custom Paint Color"
                        disabled={!tuningUnlocked}
                        value={tuning.paintColor}
                        onChange={(e) => onUpdateTuning({ paintColor: e.target.value })}
                        className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 text-[11px] font-bold uppercase tracking-widest text-sky-400">
                      Secondary / Two-Tone
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {PAINT_SWATCHES.map((hex) => (
                        <button
                          key={`tt_${hex}`}
                          type="button"
                          disabled={!tuningUnlocked}
                          aria-label={`Two-Tone ${hex}`}
                          onClick={() => tuningUnlocked && onUpdateTuning({ twoToneColor: hex })}
                          className={`h-7 w-7 rounded-lg border-2 ${
                            tuningUnlocked ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                          } ${
                            (tuning.twoToneColor || '').toLowerCase() === hex ? 'border-white' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                      <input
                        type="color"
                        aria-label="Custom Two-Tone Color"
                        disabled={!tuningUnlocked}
                        value={tuning.twoToneColor || '#e2e8f0'}
                        onChange={(e) => onUpdateTuning({ twoToneColor: e.target.value })}
                        className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 text-[11px] font-bold uppercase tracking-widest text-sky-400">
                      Forged Wheel Finish
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {RIM_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          disabled={!tuningUnlocked}
                          aria-label={`Rim ${hex}`}
                          onClick={() => tuningUnlocked && onUpdateTuning({ rimColor: hex })}
                          className={`h-7 w-7 rounded-lg border-2 ${
                            tuningUnlocked ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                          } ${
                            tuning.rimColor.toLowerCase() === hex ? 'border-white' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                      <input
                        type="color"
                        aria-label="Custom Rim Color"
                        disabled={!tuningUnlocked}
                        value={tuning.rimColor}
                        onChange={(e) => onUpdateTuning({ rimColor: e.target.value })}
                        className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 text-[11px] font-bold uppercase tracking-widest text-sky-400">
                      Brake Caliper Finish
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {CALIPER_SWATCHES.map((hex) => (
                        <button
                          key={`cal_${hex}`}
                          type="button"
                          disabled={!tuningUnlocked}
                          aria-label={`Caliper ${hex}`}
                          onClick={() => tuningUnlocked && onUpdateTuning({ caliperColor: hex })}
                          className={`h-7 w-7 rounded-lg border-2 ${
                            tuningUnlocked ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                          } ${
                            (tuning.caliperColor || '#dc2626').toLowerCase() === hex
                              ? 'border-white'
                              : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                      <input
                        type="color"
                        aria-label="Custom Caliper Color"
                        disabled={!tuningUnlocked}
                        value={tuning.caliperColor || '#dc2626'}
                        onChange={(e) => onUpdateTuning({ caliperColor: e.target.value })}
                        className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
                      />
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs text-slate-300">
                    <div className="font-bold text-white">Chassis &amp; Thermal Telemetry</div>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-[11px] tabular-nums">
                      <div>
                        Body Health: <strong className="text-sky-300">{hud.health}%</strong>
                      </div>
                      <div>
                        Toughness: <strong className="text-emerald-300">{derivedTuning.toughnessMult.toFixed(2)}x</strong>
                      </div>
                      <div>
                        Bullet Shield: <strong className="text-cyan-300">{Math.round(derivedTuning.armorBulletShield * 100)}%</strong>
                      </div>
                      <div>
                        Heat Load: <strong className="text-amber-300">{Math.round(derivedTuning.thermalLoadMult * 100)}%</strong>
                      </div>
                      <div>
                        Fuel Rate: <strong className="text-slate-200">{Math.round(derivedTuning.fuelBurnMult * 100)}%</strong>
                      </div>
                      <div>
                        Anti-Roll: <strong className="text-slate-200">{Math.round(derivedTuning.rollStiffnessMult * derivedTuning.suspStiffnessMult * 100)}%</strong>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                <div className="text-xs font-bold uppercase tracking-widest text-sky-400">
                  World &amp; Traffic Simulation
                </div>

                <label className="block text-xs">
                  <div className="mb-1 flex justify-between text-slate-300">
                    <span>Traffic Density (Detail Limit)</span>
                    <span className="font-bold text-white">{trafficDensity} CPUs</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={32}
                    step={1}
                    value={trafficDensity}
                    onChange={(e) => onUpdateWorldSettings(Number(e.target.value), cpuRenderDistance)}
                    className="w-full accent-sky-400"
                  />
                </label>

                <label className="block text-xs">
                  <div className="mb-1 flex justify-between text-slate-300">
                    <span>Detail CPU Render Radius</span>
                    <span className="font-bold text-white">{cpuRenderDistance} m</span>
                  </div>
                  <input
                    type="range"
                    min={60}
                    max={300}
                    step={5}
                    value={cpuRenderDistance}
                    onChange={(e) => onUpdateWorldSettings(trafficDensity, Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </label>

                <div>
                  <div className="mb-2 flex items-center justify-between text-xs text-slate-300">
                    <span>
                      Time of Day <span className="ml-1 font-bold text-sky-300">({hud.clockLabel})</span>
                    </span>
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-sky-300">
                      <input
                        type="checkbox"
                        checked={autoTime}
                        onChange={(e) => onSetAutoTime(e.target.checked)}
                        className="accent-sky-400"
                      />
                      Auto Cycle
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(['Day', 'Sunset', 'Night'] as const).map((label, idx) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => onSetTimeMode(idx as TimeMode)}
                        className={`cursor-pointer rounded-lg border py-2 text-xs font-bold ${
                          timeMode === idx
                            ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                            : 'border-slate-700 bg-slate-950 text-slate-300'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between text-xs text-slate-300">
                    <span>Dynamic Weather</span>
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-sky-300">
                      <input
                        type="checkbox"
                        checked={autoWeather}
                        onChange={(e) => onSetAutoWeather(e.target.checked)}
                        className="accent-sky-400"
                      />
                      Auto Cycle
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
                    {WEATHER_MODES.map((wMode) => (
                      <button
                        key={wMode}
                        type="button"
                        onClick={() => onSetWeather(wMode)}
                        className={`cursor-pointer rounded-lg border px-2 py-2 text-[11px] font-bold ${
                          weather === wMode
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                            : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {WEATHER_LABELS[wMode]}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-[11px] text-slate-300">
                    <div className="flex items-center justify-between font-bold text-cyan-300">
                      <span>{activeWeatherCfg.label}</span>
                      <span className="tabular-nums text-slate-400">
                        {Math.round(activeWeatherCfg.gripAsphalt * 100)}% Tarmac Bite • {activeWeatherCfg.durationSeconds}s Cycle
                      </span>
                    </div>
                    <div className="mt-0.5 text-slate-400">{activeWeatherCfg.description}</div>
                  </div>
                </div>
              </div>

              <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                <div className="text-xs font-bold uppercase tracking-widest text-sky-400">
                  Steering &amp; Pedal Response
                </div>

                <label className="block text-xs">
                  <div className="mb-1 flex justify-between text-slate-300">
                    <span>Throttle Ramp Delay</span>
                    <span className="font-bold text-white">{controls.throttleDelay.toFixed(2)}s</span>
                  </div>
                  <input
                    type="range"
                    min={0.04}
                    max={0.4}
                    step={0.01}
                    value={controls.throttleDelay}
                    onChange={(e) => onUpdateControls({ throttleDelay: Number(e.target.value) })}
                    className="w-full accent-sky-400"
                  />
                </label>

                <label className="block text-xs">
                  <div className="mb-1 flex justify-between text-slate-300">
                    <span>Brake Ramp Delay</span>
                    <span className="font-bold text-white">{controls.brakeDelay.toFixed(2)}s</span>
                  </div>
                  <input
                    type="range"
                    min={0.04}
                    max={0.35}
                    step={0.01}
                    value={controls.brakeDelay}
                    onChange={(e) => onUpdateControls({ brakeDelay: Number(e.target.value) })}
                    className="w-full accent-sky-400"
                  />
                </label>

                <label className="block text-xs">
                  <div className="mb-1 flex justify-between text-slate-300">
                    <span>Steering Turn Rate</span>
                    <span className="font-bold text-white">{controls.steerSpeed.toFixed(1)} rad/s</span>
                  </div>
                  <input
                    type="range"
                    min={1.5}
                    max={5.0}
                    step={0.1}
                    value={controls.steerSpeed}
                    onChange={(e) => onUpdateControls({ steerSpeed: Number(e.target.value) })}
                    className="w-full accent-sky-400"
                  />
                </label>

                <label className="block text-xs">
                  <div className="mb-1 flex justify-between text-slate-300">
                    <span>Steering Self-Center Rate</span>
                    <span className="font-bold text-white">
                      {controls.steerReturnSpeed.toFixed(1)} rad/s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.5}
                    max={6.0}
                    step={0.1}
                    value={controls.steerReturnSpeed}
                    onChange={(e) => onUpdateControls({ steerReturnSpeed: Number(e.target.value) })}
                    className="w-full accent-sky-400"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
