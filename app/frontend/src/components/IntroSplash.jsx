import React, { useState } from "react";

// Plays /static/intro.mp4 fullscreen if present; falls back to vector reticle if not yet added
export default function IntroSplash({ onComplete }) {
  const [useFallback, setUseFallback] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#09090b] text-zinc-100 select-none overflow-hidden">
      {!useFallback ? (
        <>
          <video
            src="/static/intro.mp4"
            autoPlay
            muted
            playsInline
            onEnded={onComplete}
            onError={() => setUseFallback(true)}
            className="w-full h-full max-w-4xl max-h-[82vh] object-contain"
          />
          <button
            type="button"
            onClick={onComplete}
            className="absolute bottom-7 right-7 px-3.5 py-1.5 rounded-full text-[11px] font-medium tracking-wider uppercase bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-300 transition"
          >
            Skip Intro
          </button>
        </>
      ) : (
        <div className="relative flex flex-col items-center animate-fade-up">
          <div className="relative w-16 h-16 flex items-center justify-center mb-5">
            <svg
              className="w-16 h-16 text-zinc-600 animate-slow-spin"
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
            <div className="absolute w-10 h-10 rounded-xl bg-zinc-100 flex items-center justify-center shadow-lg">
              <svg
                className="w-5 h-5 text-zinc-950"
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
          <div className="text-[11px] uppercase tracking-[0.22em] text-zinc-500 mt-1">
            Optical Grading Console
          </div>

          <div className="w-40 h-[2px] bg-zinc-800 rounded-full overflow-hidden mt-6">
            <div className="h-full bg-zinc-200 animate-splash-sweep" />
          </div>
        </div>
      )}
    </div>
  );
}
