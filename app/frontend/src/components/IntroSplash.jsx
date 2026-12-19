import React from "react";

// Minimalist aerospace optical reticle intro animation shown on startup
export default function IntroSplash() {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-zinc-50 dark:bg-carbon-950 text-zinc-900 dark:text-zinc-100">
      {/* Subtle monochrome top spotlight */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 38%, rgba(255,255,255,0.055) 0%, transparent 55%)",
        }}
      />

      <div className="relative flex flex-col items-center animate-fade-up">
        {/* Precision Vector Optical Reticle */}
        <div className="relative w-16 h-16 flex items-center justify-center mb-5">
          <svg
            className="w-16 h-16 text-zinc-400 dark:text-zinc-600 animate-slow-spin"
            viewBox="0 0 64 64"
            fill="none"
          >
            <circle
              cx="32"
              cy="32"
              r="28"
              stroke="currentColor"
              strokeWidth="1"
              strokeDasharray="6 6"
            />
          </svg>
          <div className="absolute w-10 h-10 rounded-xl bg-zinc-900 dark:bg-zinc-100 flex items-center justify-center shadow-lg">
            <svg
              className="w-5 h-5 text-white dark:text-zinc-950"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="12" cy="12" r="4" />
              <path d="M3 7V5a2 2 0 0 1 2-2h2" />
              <path d="M17 3h2a2 2 0 0 1 2 2v2" />
              <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
              <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
            </svg>
          </div>
        </div>

        <div className="text-lg font-semibold tracking-tight">TomatoVision</div>
        <div className="text-[11px] uppercase tracking-[0.22em] text-zinc-400 dark:text-zinc-500 mt-1">
          Optical Grading Console
        </div>

        {/* Minimal silver progress hairline */}
        <div className="w-40 h-[2px] bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden mt-6">
          <div className="h-full bg-zinc-900 dark:bg-zinc-200 animate-splash-sweep" />
        </div>
      </div>
    </div>
  );
}
