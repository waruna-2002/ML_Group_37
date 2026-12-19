import React, { useState } from "react";

// Responsive fullscreen intro splash: full-bleed on desktop, uncropped seamless blend on mobile portrait
export default function IntroSplash({ onComplete }) {
  const [useFallback, setUseFallback] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);

  const finishSmoothly = () => {
    if (fadingOut) return;
    setFadingOut(true);
    setTimeout(() => {
      onComplete();
    }, 320);
  };

  return (
    <div
      className={`fixed inset-0 z-50 w-screen h-[100dvh] flex items-center justify-center bg-black text-zinc-100 select-none overflow-hidden transition-opacity duration-300 ${
        fadingOut ? "opacity-0" : "opacity-100"
      }`}
    >
      {!useFallback ? (
        <>
          {/* Mobile portrait keeps full 16:9 HUD visible with seamless feathered black edges; desktop uses full cover */}
          <div className="relative w-full md:w-screen md:h-screen flex items-center justify-center overflow-hidden">
            <video
              src="/static/intro.mp4"
              autoPlay
              muted
              playsInline
              onEnded={finishSmoothly}
              onError={() => setUseFallback(true)}
              className="w-full aspect-video object-contain scale-[1.04] md:scale-100 md:aspect-auto md:w-screen md:h-screen md:object-cover"
            />
            {/* Seamless feathering gradients so video top/bottom/side edges melt invisibly into pure black */}
            <div
              className="pointer-events-none absolute inset-0 md:hidden"
              style={{
                background:
                  "linear-gradient(to bottom, #000000 0%, transparent 14%, transparent 86%, #000000 100%)",
              }}
            />
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(circle at center, transparent 60%, rgba(0,0,0,0.65) 100%)",
              }}
            />
          </div>

          <button
            type="button"
            onClick={finishSmoothly}
            className="absolute bottom-7 right-5 sm:bottom-8 sm:right-8 z-10 px-4 py-1.5 rounded-full text-[11px] font-medium tracking-wider uppercase bg-black/60 hover:bg-white/15 backdrop-blur-md border border-white/15 text-zinc-200 transition"
          >
            Skip Intro
          </button>
        </>
      ) : (
        <div className="relative flex flex-col items-center animate-fade-up px-4">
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
