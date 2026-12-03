import React from 'react';
import { PanelKey } from '../game/catalog';
import { HudSnapshot } from '../game/engine';

interface HudOverlayProps {
  hud: HudSnapshot;
  onOpenMenu: () => void;
  onTogglePanel: (key: PanelKey) => void;
  onCycleCamera: () => void;
  onToggleHeadlights: () => void;
  onCycleTime: () => void;
  onCycleWeather: () => void;
  onToggleMode: () => void;
  onClaimHouse: () => void;
  onRepair: () => void;
  onPayFineRespawn: () => void;
  onFireTank: () => void;
  onTouchChange: (control: 'gas' | 'brake' | 'left' | 'right', active: boolean) => void;
  minimapRef: (el: HTMLCanvasElement | null) => void;
}

const PANEL_BUTTONS: Array<{ key: PanelKey; shortcut: string; label: string; rearOnly?: boolean }> = [
  { key: 'doorFL', shortcut: '1', label: 'FL Door' },
  { key: 'doorFR', shortcut: '2', label: 'FR Door' },
  { key: 'doorRL', shortcut: '3', label: 'RL Door', rearOnly: true },
  { key: 'doorRR', shortcut: '4', label: 'RR Door', rearOnly: true },
  { key: 'hood', shortcut: '5', label: 'Hood' },
  { key: 'trunk', shortcut: '6', label: 'Trunk' },
];

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  onOpenMenu,
  onTogglePanel,
  onCycleCamera,
  onToggleHeadlights,
  onCycleTime,
  onCycleWeather,
  onToggleMode,
  onClaimHouse,
  onRepair,
  onPayFineRespawn,
  onFireTank,
  onTouchChange,
  minimapRef,
}) => {
  const rpmPct = Math.min(100, Math.max(0, (hud.rpm / Math.max(1, hud.maxRpm)) * 100));
  const boostPct = Math.min(100, Math.max(0, (hud.boostBar / 3.2) * 100));
  const healthColor =
    hud.health >= 70 ? 'bg-emerald-400' : hud.health >= 35 ? 'bg-amber-400' : 'bg-rose-500';
  const healthTextColor =
    hud.health >= 70 ? 'text-emerald-300' : hud.health >= 35 ? 'text-amber-300' : 'text-rose-400';
  const playerHpColor =
    hud.playerHealth >= 65 ? 'bg-emerald-400' : hud.playerHealth >= 30 ? 'bg-amber-400' : 'bg-rose-500';
  const playerHpTextColor =
    hud.playerHealth >= 65 ? 'text-emerald-300' : hud.playerHealth >= 30 ? 'text-amber-300' : 'text-rose-400';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none text-slate-100">
      {/* Top-left Menu, Vehicle Badge & Articulated Panels */}
      <div className="pointer-events-auto absolute top-4 left-4 flex flex-col gap-2.5 max-w-[360px]">
        <div className="flex items-stretch gap-2">
          <button
            type="button"
            onClick={onOpenMenu}
            className="rounded-lg border border-sky-400/50 bg-slate-950/90 px-3.5 py-2 text-xs font-bold tracking-wider text-sky-300 transition hover:border-sky-300 hover:bg-slate-900 cursor-pointer"
          >
            MENU &amp; MAP [M]
          </button>
          <div className="rounded-lg border border-slate-700/80 bg-slate-950/90 px-3 py-1.5 leading-tight">
            <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-white">
              <span>{hud.carName}</span>
              <span className="text-sky-400">{hud.horsepower} HP</span>
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-slate-300">
              {hud.mode === 'driving' ? 'Driving' : 'On Foot'} • {hud.district} • CPUs:{' '}
              <span data-testid="cpu-counter" className="text-sky-300 font-bold">
                {hud.activeCpus}/{hud.totalCpus}
              </span>
            </div>
            <div className="mt-0.5 text-[10px] text-slate-400">
              {hud.claimedHouseName
                ? `Home: ${hud.claimedHouseName} (${hud.drivewayFleet.length}/4)`
                : `City LOD: ${hud.worldTrafficTotal} vehicles • ${hud.activePeds + hud.proxyPeds} pedestrians`}
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-700/80 bg-slate-950/88 p-2">
          <div className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Articulated Panels
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {PANEL_BUTTONS.map((btn) => {
              const disabled = Boolean(btn.rearOnly && hud.doors === 2);
              const active = hud.panels[btn.key];
              return (
                <button
                  key={btn.key}
                  type="button"
                  disabled={disabled}
                  onClick={() => onTogglePanel(btn.key)}
                  className={`rounded border px-2 py-1 text-[11px] font-semibold transition ${
                    disabled
                      ? 'cursor-not-allowed border-slate-800 bg-slate-900/50 text-slate-600'
                      : active
                      ? 'cursor-pointer border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'cursor-pointer border-slate-700 bg-slate-900/90 text-slate-200 hover:border-slate-500'
                  }`}
                >
                  [{btn.shortcut}] {btn.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Stacked Mechanical Failure Alerts (Top-Center) */}
      {hud.mechAlerts.length > 0 && hud.policeStatus !== 'busted' && (
        <div
          data-testid="mech-alerts"
          className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 flex flex-wrap justify-center gap-1.5 max-w-[540px]"
        >
          {hud.mechAlerts.map((alert) => {
            const isCritical = alert.severity === 'critical';
            return (
              <div
                key={alert.id}
                className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[10px] font-extrabold tracking-wider shadow-lg ${
                  isCritical
                    ? 'border-rose-500/85 bg-rose-950/95 text-rose-100'
                    : 'border-amber-400/80 bg-amber-950/95 text-amber-100'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-xs ${
                    isCritical ? 'bg-rose-400' : 'bg-amber-400'
                  }`}
                />
                <span>{alert.label}</span>
                <span className="tabular-nums opacity-85">{alert.detail}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Transient Top-Center Prompt */}
      {hud.prompt && hud.policeStatus !== 'busted' && (
        <div
          className={`absolute ${
            hud.mechAlerts.length > 0 ? 'top-14' : 'top-4'
          } left-1/2 -translate-x-1/2 rounded-lg border border-sky-400/50 bg-slate-950/92 px-4 py-1.5 text-xs font-semibold tracking-wide text-sky-200 shadow-lg`}
        >
          {hud.prompt}
        </div>
      )}

      {/* Active Police Pursuit Banner */}
      {hud.policeStatus === 'chasing' && (
        <div
          data-testid="police-pursuit-banner"
          className={`absolute ${
            hud.mechAlerts.length > 0 ? 'top-24' : 'top-14'
          } left-1/2 -translate-x-1/2 min-w-[260px] rounded-xl border border-red-500/75 bg-slate-950/92 px-4 py-2 text-center shadow-xl`}
        >
          <div className="flex items-center justify-center gap-2 text-xs font-black tracking-wider text-white">
            <span className="h-2.5 w-2.5 rounded-xs bg-red-500" />
            <span>{hud.wantedLevel >= 6 ? 'MILITARY LOCKDOWN • TANKS DEPLOYED' : 'POLICE PURSUIT'}</span>
            <span className="text-amber-300">{'★'.repeat(Math.max(1, hud.wantedLevel))}</span>
            <span className="h-2.5 w-2.5 rounded-xs bg-blue-500" />
          </div>
          <div className="mt-0.5 text-[11px] font-semibold text-slate-300">
            {hud.offenseLabel || 'Dangerous Driving'} •{' '}
            {hud.nearestPoliceDist >= 400
              ? 'Escaping 400m+ perimeter...'
              : `${hud.nearestPoliceDist}m away (400m to evade)`}
          </div>
          {hud.evadeProgress > 0.02 && (
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded bg-slate-800">
              <div
                className="h-full bg-sky-400 transition-all duration-100"
                style={{ width: `${Math.round(hud.evadeProgress * 100)}%` }}
              />
            </div>
          )}
          {hud.arrestProgress > 0.03 && (
            <div className="mt-1.5">
              <div className="mb-0.5 flex justify-between text-[10px] font-black text-rose-300">
                <span>ARRESTING</span>
                <span>{Math.round(hud.arrestProgress * 100)}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded bg-slate-800">
                <div
                  className="h-full bg-rose-500 transition-all duration-75"
                  style={{ width: `${Math.round(hud.arrestProgress * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {hud.policeStatus === 'evaded' && (
        <div
          className={`absolute ${
            hud.mechAlerts.length > 0 ? 'top-24' : 'top-14'
          } left-1/2 -translate-x-1/2 rounded-xl border border-emerald-400/75 bg-slate-950/92 px-4 py-1.5 text-xs font-black tracking-wider text-emerald-300 shadow-xl`}
        >
          PURSUIT EVADED — 400m+ CLEAR
        </div>
      )}

      {/* Totaled / Rollover Recovery Warning */}
      {(hud.totaled || hud.rolledOver) && hud.policeStatus !== 'busted' && (
        <button
          type="button"
          data-testid="repair-warning-btn"
          disabled={hud.policeStatus === 'chasing'}
          onClick={onRepair}
          className={`pointer-events-auto absolute ${
            hud.policeStatus === 'chasing'
              ? `${
                  hud.mechAlerts.length > 0 ? 'top-44' : 'top-36'
                } cursor-not-allowed border-slate-600/80 bg-slate-900/90 text-slate-400`
              : `${
                  hud.mechAlerts.length > 0 ? 'top-28' : 'top-16'
                } cursor-pointer border-rose-400/80 bg-rose-950/95 text-rose-100`
          } left-1/2 -translate-x-1/2 rounded-xl border px-5 py-2 text-xs font-bold tracking-wider shadow-xl`}
        >
          {hud.policeStatus === 'chasing'
            ? 'REPAIR DISABLED DURING POLICE CHASE'
            : hud.totaled
            ? `VEHICLE TOTALED${hud.missingWheels > 0 ? ` (${hud.missingWheels} WHEEL LOST)` : ''} — PRESS [R] TO REPAIR`
            : 'VEHICLE ROLLED OVER — PRESS [R] TO FLIP UPRIGHT'}
        </button>
      )}

      {/* Busted / Arrested Overlay */}
      {hud.policeStatus === 'busted' && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4">
          <div
            data-testid="busted-modal"
            className="flex max-w-md flex-col items-center rounded-2xl border border-red-500/70 bg-slate-950 px-8 py-6 text-center shadow-2xl"
          >
            <div className="text-[11px] font-black uppercase tracking-[0.26em] text-red-400">
              Metro Police Precinct
            </div>
            <h2 className="mt-1 text-3xl font-black tracking-wider text-white">BUSTED</h2>
            <p className="mt-2 text-xs font-medium text-slate-300">
              {hud.bustedReason || 'Arrested by Metro Police'}
              {hud.offenseLabel ? ` (${hud.offenseLabel})` : ''}
            </p>
            <button
              type="button"
              data-start="true"
              data-testid="pay-fine-btn"
              onClick={onPayFineRespawn}
              className="mt-5 cursor-pointer rounded-xl bg-sky-500 px-6 py-2.5 text-xs font-black tracking-wider text-slate-950 transition hover:bg-sky-400"
            >
              PAY FINE &amp; RESPAWN AT PRECINCT
            </button>
          </div>
        </div>
      )}

      {/* Claimable House Prompt */}
      {hud.nearbyHouseLabel && (
        <button
          type="button"
          data-testid="claim-house-prompt"
          onClick={onClaimHouse}
          className="pointer-events-auto cursor-pointer absolute bottom-32 left-1/2 -translate-x-1/2 rounded-xl border border-amber-400/80 bg-slate-950/95 px-5 py-2.5 text-xs font-bold tracking-wider text-amber-200 shadow-xl transition hover:border-amber-300 hover:bg-slate-900"
        >
          {hud.nearbyHouseLabel}
        </button>
      )}

      {/* Enterable Vehicle Prompt (On Foot) */}
      {hud.nearbyEnterLabel && (
        <button
          type="button"
          data-testid="enter-car-prompt"
          onClick={onToggleMode}
          className="pointer-events-auto cursor-pointer absolute bottom-20 left-1/2 -translate-x-1/2 rounded-xl border border-emerald-400/70 bg-slate-950/95 px-5 py-2.5 text-xs font-bold tracking-wider text-emerald-200 shadow-xl transition hover:border-emerald-300 hover:bg-slate-900"
        >
          {hud.nearbyEnterLabel}
        </button>
      )}

      {/* Top-right GPS Minimap & Quick Toggles */}
      <div className="pointer-events-auto absolute top-4 right-4 flex flex-col items-end gap-2">
        <div className="rounded-lg border border-slate-700/80 bg-slate-950/90 p-2">
          <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-slate-400">
            <span>GPS</span>
            <span className="text-sky-400">{hud.camModeName}</span>
          </div>
          <canvas
            ref={minimapRef}
            width={164}
            height={164}
            className="block rounded border border-slate-800 bg-slate-950"
          />
        </div>

        <div className="flex flex-wrap justify-end gap-1.5 max-w-[240px]">
          <button
            type="button"
            onClick={onCycleCamera}
            className="cursor-pointer rounded border border-slate-700 bg-slate-950/90 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-sky-400"
          >
            Cam [C]
          </button>
          <button
            type="button"
            onClick={onToggleHeadlights}
            className={`cursor-pointer rounded border px-2.5 py-1 text-[11px] font-semibold ${
              hud.headlightsOn
                ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                : 'border-slate-700 bg-slate-950/90 text-slate-300'
            }`}
          >
            Lights [L]
          </button>
          <button
            type="button"
            data-testid="time-button"
            onClick={onCycleTime}
            className="cursor-pointer rounded border border-slate-700 bg-slate-950/90 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-sky-400"
          >
            {hud.timeModeName} • {hud.clockLabel} [T]
          </button>
          <button
            type="button"
            onClick={onCycleWeather}
            className={`cursor-pointer rounded border px-2.5 py-1 text-[11px] font-semibold ${
              hud.weather !== 'clear'
                ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700 bg-slate-950/90 text-slate-200 hover:border-sky-400'
            }`}
          >
            {hud.weatherLabel} [V]
          </button>
          <button
            type="button"
            onClick={onToggleMode}
            className="cursor-pointer rounded border border-slate-700 bg-slate-950/90 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-sky-400"
          >
            {hud.mode === 'driving' ? 'Walk [F]' : 'Drive [F]'}
          </button>
          <button
            type="button"
            disabled={hud.policeStatus === 'chasing'}
            onClick={onRepair}
            className={`rounded border px-2.5 py-1 text-[11px] font-semibold ${
              hud.policeStatus === 'chasing'
                ? 'cursor-not-allowed border-slate-800 bg-slate-900/60 text-slate-500'
                : 'cursor-pointer border-emerald-500/50 bg-slate-950/90 text-emerald-300 hover:border-emerald-400'
            }`}
          >
            Repair [R]
          </button>
        </div>
      </div>

      {/* Bottom-left Controls Hint */}
      <div className="hidden md:flex absolute bottom-4 left-4 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-slate-700/80 bg-slate-950/88 px-3 py-2 text-[11px] font-medium text-slate-300">
        <span>
          <strong className="text-white">WASD</strong> Drive / Walk
        </span>
        <span>
          <strong className="text-white">SPACE</strong> Handbrake / Jump
        </span>
        <span>
          <strong className="text-white">SHIFT</strong> NOS / Sprint
        </span>
        <span>
          <strong className="text-white">F</strong> Exit/Enter
        </span>
        <span>
          <strong className="text-white">E</strong> Claim House
        </span>
        <span>
          <strong className="text-white">Drag</strong> Orbit Cam
        </span>
        {hud.isTank && hud.mode === 'driving' && (
          <span className="text-amber-300">
            <strong className="text-amber-200">G / Click</strong> Fire 120mm
          </span>
        )}
      </div>

      {/* Touch Controls (narrow viewports) */}
      <div className="pointer-events-auto flex md:hidden absolute bottom-4 left-4 gap-2">
        <button
          type="button"
          onPointerDown={() => onTouchChange('left', true)}
          onPointerUp={() => onTouchChange('left', false)}
          onPointerLeave={() => onTouchChange('left', false)}
          className="h-12 w-12 rounded-lg border border-slate-700 bg-slate-950/90 text-sm font-bold text-white"
        >
          ◀
        </button>
        <button
          type="button"
          onPointerDown={() => onTouchChange('right', true)}
          onPointerUp={() => onTouchChange('right', false)}
          onPointerLeave={() => onTouchChange('right', false)}
          className="h-12 w-12 rounded-lg border border-slate-700 bg-slate-950/90 text-sm font-bold text-white"
        >
          ▶
        </button>
        <button
          type="button"
          onPointerDown={() => onTouchChange('brake', true)}
          onPointerUp={() => onTouchChange('brake', false)}
          onPointerLeave={() => onTouchChange('brake', false)}
          className="h-12 px-3 rounded-lg border border-rose-500/60 bg-slate-950/90 text-xs font-bold text-rose-300"
        >
          BRK
        </button>
        <button
          type="button"
          onPointerDown={() => onTouchChange('gas', true)}
          onPointerUp={() => onTouchChange('gas', false)}
          onPointerLeave={() => onTouchChange('gas', false)}
          className="h-12 px-3 rounded-lg border border-sky-500/60 bg-slate-950/90 text-xs font-bold text-sky-300"
        >
          GAS
        </button>
      </div>

      {/* Bottom-right Digital Telemetry Cluster */}
      <div className="absolute bottom-4 right-4 w-[248px] rounded-xl border border-slate-700/80 bg-slate-950/92 p-3">
        <div className="flex items-baseline justify-between">
          <div>
            <span className="text-4xl font-black tabular-nums tracking-tight text-white">
              {hud.speedMph}
            </span>
            <span className="ml-1.5 text-xs font-bold tracking-widest text-slate-400">MPH</span>
          </div>
          <div className="text-right">
            <div className="flex items-center justify-end gap-1.5">
              {hud.offroad && (
                <span className="rounded bg-lime-500/20 px-1.5 py-0.5 text-[9px] font-black text-lime-300">
                  OFF-ROAD
                </span>
              )}
              {hud.tractionSlip > 0.25 && (
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-black text-amber-300">
                  SLIP
                </span>
              )}
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Gear</span>
            </div>
            <div className="text-xl font-black tabular-nums text-sky-400">
              {hud.gear === -1 ? 'R' : hud.gear}
            </div>
          </div>
        </div>

        {/* RPM Bar */}
        <div className="mt-2">
          <div className="mb-1 flex justify-between text-[10px] font-bold tracking-wider text-slate-400">
            <span>RPM</span>
            <span className="tabular-nums text-slate-200">
              {hud.rpm} / {hud.maxRpm}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded bg-slate-800">
            <div
              className={`h-full transition-all duration-75 ${
                rpmPct > 86 ? 'bg-rose-500' : rpmPct > 68 ? 'bg-amber-400' : 'bg-sky-400'
              }`}
              style={{ width: `${rpmPct}%` }}
            />
          </div>
        </div>

        {/* Boost & NOS */}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div>
            <div className="mb-1 flex justify-between text-[10px] font-bold tracking-wider text-slate-400">
              <span>BOOST</span>
              <span className="tabular-nums text-cyan-300">{hud.boostBar.toFixed(1)} BAR</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded bg-slate-800">
              <div className="h-full bg-cyan-400 transition-all duration-75" style={{ width: `${boostPct}%` }} />
            </div>
          </div>
          <div>
            <div className="mb-1 flex justify-between text-[10px] font-bold tracking-wider text-slate-400">
              <span>NOS</span>
              <span className="tabular-nums text-indigo-300">{hud.nosFuel}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded bg-slate-800">
              <div
                className="h-full bg-indigo-400 transition-all duration-75"
                style={{ width: `${Math.min(100, Math.max(0, hud.nosFuel))}%` }}
              />
            </div>
          </div>
        </div>

        {/* Fuel / Battery Charge */}
        <div className="mt-2">
          <div className="mb-1 flex justify-between text-[10px] font-bold tracking-wider text-slate-400">
            <span className="flex items-center gap-1.5">
              <span>{hud.isElectric ? 'CHARGE' : 'FUEL'}</span>
              {hud.refueling && (
                <span className="rounded bg-emerald-500/20 px-1 text-[8px] font-black text-emerald-300">
                  {hud.isElectric ? 'CHARGING' : 'REFUELING'}
                </span>
              )}
              {hud.outOfFuel && !hud.refueling && (
                <span className="rounded bg-rose-500/25 px-1 text-[8px] font-black text-rose-300">
                  EMPTY
                </span>
              )}
            </span>
            <span
              data-testid="fuel-level"
              className={`tabular-nums ${
                hud.outOfFuel || hud.fuel <= 15
                  ? 'text-rose-400'
                  : hud.fuel <= 35
                  ? 'text-amber-300'
                  : hud.isElectric
                  ? 'text-emerald-300'
                  : 'text-amber-200'
              }`}
            >
              {hud.fuel}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded bg-slate-800">
            <div
              className={`h-full transition-all duration-100 ${
                hud.outOfFuel || hud.fuel <= 15
                  ? 'bg-rose-500'
                  : hud.fuel <= 35
                  ? 'bg-amber-400'
                  : hud.isElectric
                  ? 'bg-emerald-400'
                  : 'bg-amber-400'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, hud.fuel))}%` }}
            />
          </div>
        </div>

        {/* Player Health & Soft-Body Chassis Integrity */}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div>
            <div className="mb-1 flex justify-between text-[10px] font-bold tracking-wider text-slate-400">
              <span>HEALTH</span>
              <span data-testid="player-health" className={`tabular-nums ${playerHpTextColor}`}>
                {hud.playerHealth}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded bg-slate-800">
              <div
                className={`h-full transition-all duration-100 ${playerHpColor}`}
                style={{ width: `${Math.min(100, Math.max(0, hud.playerHealth))}%` }}
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-[10px] font-bold tracking-wider text-slate-400">
              <span className="flex items-center gap-1">
                <span>BODY</span>
                {hud.missingWheels > 0 && (
                  <span className="rounded bg-amber-500/25 px-1 text-[8px] font-black text-amber-300">
                    -{hud.missingWheels}W
                  </span>
                )}
              </span>
              <span data-testid="body-health" className={`tabular-nums ${healthTextColor}`}>
                {hud.health}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded bg-slate-800">
              <div
                className={`h-full transition-all duration-100 ${healthColor}`}
                style={{ width: `${Math.min(100, Math.max(0, hud.health))}%` }}
              />
            </div>
          </div>
        </div>

        {/* Tank 120mm Cannon Reload & Fire Control */}
        {hud.isTank && hud.mode === 'driving' && (
          <div className="pointer-events-auto mt-2.5 flex items-center gap-2 border-t border-slate-800 pt-2">
            <div className="flex-1">
              <div className="mb-1 flex justify-between text-[10px] font-bold tracking-wider text-amber-300">
                <span>120MM HE</span>
                <span className="tabular-nums">
                  {hud.tankReloadPct >= 100 ? 'READY' : `${hud.tankReloadPct}%`}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded bg-slate-800">
                <div
                  className={`h-full transition-all duration-75 ${
                    hud.tankReloadPct >= 100 ? 'bg-amber-400' : 'bg-amber-600'
                  }`}
                  style={{ width: `${hud.tankReloadPct}%` }}
                />
              </div>
            </div>
            <button
              type="button"
              data-testid="fire-tank-btn"
              disabled={hud.tankReloadPct < 100}
              onClick={onFireTank}
              className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-black tracking-wider transition ${
                hud.tankReloadPct >= 100
                  ? 'cursor-pointer border-amber-400 bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'cursor-not-allowed border-slate-700 bg-slate-900 text-slate-500'
              }`}
            >
              FIRE [G]
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
