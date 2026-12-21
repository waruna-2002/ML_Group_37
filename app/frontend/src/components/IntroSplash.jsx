import React, { useRef, useState } from "react";

// Cut the last 1.0 second off the intro clip before fading into the dashboard
const TRIM_END_SECONDS = 1.0;

// Clean fullscreen intro splash without any overlaid skip button
export default function IntroSplash({ onComplete }) {
  const [useFallback, setUseFallback] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const finishedRef = useRef(false);

  const finishSmoothly = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setFadingOut(true);
    setTimeout(() => {
      onComplete();
    }, 300);
  };

  const handleTimeUpdate = (e) => {
    const video = e.currentTarget;
    if (
      !finishedRef.current &&
      Number.isFinite(video.duration) &&
      video.duration > TRIM_END_SECONDS &&
      video.currentTime >= video.duration - TRIM_END_SECONDS
    ) {
      video.pause();
      finishSmoothly();
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 w-screen h-[100dvh] flex items-center justify-center bg-black text-zinc-100 select-none overflow-hidden transition-opacity duration-300 ${
        fadingOut ? "opacity-0" : "opacity-100"
      }`}
    >
      {!useFallback ? (
        <div className="relative w-full md:w-screen md:h-screen flex items-center justify-center overflow-hidden">
          <video
            src="/static/intro.mp4"
            autoPlay
            muted
            playsInline
            onTimeUpdate={handleTimeUpdate}
            onEnded={finishSmoothly}
            onError={() => setUseFallback(true)}
            className="w-full aspect-video object-contain scale-[1.04] md:scale-100 md:aspect-auto md:w-screen md:h-screen md:object-cover"
          />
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
            <img
              src="/logo.png"
              alt="TomatoVision"
              className="absolute w-10 h-10 object-contain"
            />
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
