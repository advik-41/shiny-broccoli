import React from 'react';

interface TitleOverlayProps {
  onStart: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({ onStart }) => {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 pointer-events-auto"
      style={{
        background:
          'linear-gradient(90deg, rgba(6,11,20,0.88) 0%, rgba(6,11,20,0.52) 45%, rgba(6,11,20,0.10) 100%)',
      }}
    >
      <div className="max-w-lg mt-8 sm:mt-16">
        <div className="flex items-center gap-3 mb-4">
          <svg viewBox="0 0 48 48" className="w-11 h-11 shrink-0" aria-hidden="true">
            <polygon
              points="24,4 44,40 34,40 24,20 14,40 4,40"
              fill="#38bdf8"
              stroke="#082f49"
              strokeWidth="2.5"
            />
            <polygon points="24,24 31,38 17,38" fill="#facc15" />
          </svg>
          <span className="font-display text-xs tracking-[0.28em] text-sky-400 font-bold uppercase">
            Open-World Automotive Sandbox
          </span>
        </div>

        <h1 className="font-display font-black text-4xl sm:text-6xl tracking-tight text-white leading-none">
          APEX TUNER <span className="text-sky-400">3D</span>
        </h1>
        <p className="mt-4 text-sm sm:text-base text-slate-300 max-w-md leading-relaxed">
          Drive 11 real-world machines across skyway flyovers, 3-level parking garages, curved hill
          suburbs, and the perimeter beltway—with live powertrain tuning and articulated panels.
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="hud-btn font-display font-extrabold text-sm sm:text-base px-7 py-3.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 shadow-lg shadow-sky-500/25 cursor-pointer"
          >
            ENTER OPEN WORLD
          </button>
        </div>
      </div>

      <div className="text-xs text-slate-300 tracking-wide font-medium">
        WASD / Arrows Drive · Space Handbrake · Shift NOS · F Walk/Drive · M Menu &amp; Map · 1–6 Panels
      </div>
    </div>
  );
};
