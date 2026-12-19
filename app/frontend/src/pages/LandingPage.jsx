import React from "react";
import {
  Activity,
  ArrowRight,
  Camera,
  CheckCircle2,
  Cpu,
  FileCheck2,
  Layers,
  Moon,
  ShieldAlert,
  Sparkles,
  Sun,
} from "lucide-react";
import { useTheme } from "../context/ThemeContext";

// Public hero landing page presenting TomatoVision architecture, categories, and Group 37 team
export default function LandingPage({ user, onOpenStudio, onOpenAuth }) {
  const { dark, toggleTheme } = useTheme();

  const categories = [
    {
      name: "Unripe",
      tag: "Hold on Vine",
      accent: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400",
      dot: "bg-emerald-500",
      desc: "Solid green to early breaker fruit (<50% red) with smooth glossy skin; not yet suitable for harvest or retail.",
    },
    {
      name: "Ripe",
      tag: "Grade A Marketable",
      accent: "border-orange-500/40 bg-orange-500/10 text-orange-400",
      dot: "bg-orange-500",
      desc: "60%-100% bright orange-red to deep red fruit with taut, blemish-free skin ready for fresh distribution.",
    },
    {
      name: "Overripe",
      tag: "Urgent Processing",
      accent: "border-amber-500/40 bg-amber-500/10 text-amber-400",
      dot: "bg-amber-500",
      desc: "Dark dull crimson shade with reduced gloss, subtle skin wrinkling, or soft sunken spots requiring rapid use.",
    },
    {
      name: "Spoiled",
      tag: "Defect Priority Reject",
      accent: "border-purple-500/40 bg-purple-500/10 text-purple-400",
      dot: "bg-purple-500",
      desc: "Necrotic black/brown rot lesions, fungal mold, or split leaking tissue on green or red fruit; isolate immediately.",
    },
  ];

  const pipelineSteps = [
    {
      icon: Camera,
      title: "1. Multi-Source Capture",
      text: "Stream live from a mobile phone back camera over Wi-Fi HTTPS, upload farm walk-through videos, or drop still photos.",
    },
    {
      icon: Layers,
      title: "2. YOLOv8 + ByteTrack IDs",
      text: "Detects both on-vine and harvested tomatoes while assigning persistent track IDs so moving cameras never double-count fruit.",
    },
    {
      icon: Cpu,
      title: "3. CNN + Cost-Aware Threshold",
      text: "Aggregates multi-frame class probabilities with a tunable spoilage threshold and Grad-CAM heatmaps.",
    },
    {
      icon: FileCheck2,
      title: "4. Single-Page A4 PDF Report",
      text: "Generates an executive single-page PDF with KPI cards, distribution charts, and annotated visual evidence.",
    },
  ];

  return (
    <div className="min-h-screen relative overflow-hidden bg-slate-50 dark:bg-obsidian-950 text-slate-900 dark:text-slate-100">
      {/* Ambient background glow orbs */}
      <div className="pointer-events-none absolute -top-36 -left-32 w-96 h-96 rounded-full bg-emerald-500/15 blur-3xl" />
      <div className="pointer-events-none absolute top-32 -right-32 w-96 h-96 rounded-full bg-rose-500/15 blur-3xl" />

      {/* Top Glass Header */}
      <header className="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between relative z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-rose-500 flex items-center justify-center shadow-lg shadow-emerald-500/25">
            <Activity className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="font-extrabold text-lg tracking-tight">TomatoVision</span>
            <span className="block text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
              SLTC CCS4340 | ML_Group_37
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={toggleTheme}
            className="p-2.5 rounded-xl bg-white/80 dark:bg-obsidian-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-emerald-500/40 transition"
            title="Toggle Dark or Light Mode"
          >
            {dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>

          {user ? (
            <button
              onClick={onOpenStudio}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25 flex items-center gap-2 transition"
            >
              <span>Open Dashboard</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <>
              <button
                onClick={() => onOpenAuth("login")}
                className="hidden sm:inline-flex px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-obsidian-800 transition"
              >
                Sign In
              </button>
              <button
                onClick={() => onOpenAuth("register")}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25 flex items-center gap-2 transition"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-6 pt-10 pb-16 lg:pt-16 lg:pb-24 grid lg:grid-cols-12 gap-10 items-center relative z-10">
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
            <Sparkles className="w-3.5 h-3.5" />
            <span>2-Stage Computer Vision: YOLOv8 + ByteTrack + Transfer-Learning CNN</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12]">
            Real-Time Tomato{" "}
            <span className="bg-gradient-to-r from-emerald-500 via-teal-400 to-orange-500 bg-clip-text text-transparent">
              Ripeness Grading
            </span>{" "}
            &amp; Deduplicated Fruit Counting
          </h1>

          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            Inspect tomato plants directly in the field with a mobile back camera or grade harvested batches on sorting tables. Prevent double-counting across live video frames, apply cost-sensitive spoilage thresholds, and export single-page A4 quality PDF reports.
          </p>

          <div className="flex flex-wrap items-center gap-3.5 pt-2">
            <button
              onClick={user ? onOpenStudio : () => onOpenAuth("login")}
              className="px-6 py-3.5 rounded-2xl text-sm font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-xl shadow-emerald-600/25 flex items-center gap-2.5 transition"
            >
              <span>{user ? "Launch AI Vision Studio" : "Launch AI Vision Studio"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {!user && (
              <button
                onClick={() => onOpenAuth("register")}
                className="px-6 py-3.5 rounded-2xl text-sm font-bold bg-white dark:bg-obsidian-900 border border-slate-300 dark:border-slate-700 hover:border-emerald-500/50 transition"
              >
                Create Inspector Account
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-4 pt-4 max-w-lg">
            <div className="glass-card p-3.5">
              <div className="text-xl font-extrabold text-emerald-500">4 Stages</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Ripeness &amp; Rot Grading</div>
            </div>
            <div className="glass-card p-3.5">
              <div className="text-xl font-extrabold text-orange-500">ByteTrack</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Zero Double-Counting</div>
            </div>
            <div className="glass-card p-3.5">
              <div className="text-xl font-extrabold text-purple-500">Grad-CAM</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Visual AI Explainability</div>
            </div>
          </div>
        </div>

        {/* Interactive AI Vision HUD Preview Mockup Card */}
        <div className="lg:col-span-5">
          <div className="glass-panel rounded-3xl p-5 border border-slate-200/90 dark:border-slate-800 relative">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                <span className="text-xs font-bold tracking-wider uppercase text-slate-500 dark:text-slate-300">
                  Vision Tracking Preview
                </span>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-mono bg-emerald-500/15 text-emerald-500 font-semibold">
                ByteTrack ID Lock
              </span>
            </div>

            {/* Simulated Detection Canvas */}
            <div className="rounded-2xl bg-obsidian-950 border border-slate-800 p-5 space-y-4 text-slate-100">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl border-2 border-orange-500/80 bg-orange-500/10">
                  <div className="flex justify-between text-[11px] font-bold text-orange-300">
                    <span>#01 Ripe</span>
                    <span>97%</span>
                  </div>
                  <div className="mt-2 h-10 rounded-lg bg-gradient-to-br from-orange-500/40 to-red-600/40 flex items-center justify-center text-xs font-semibold text-orange-200">
                    Market Ready
                  </div>
                </div>

                <div className="p-3 rounded-xl border-2 border-emerald-500/80 bg-emerald-500/10">
                  <div className="flex justify-between text-[11px] font-bold text-emerald-300">
                    <span>#02 Unripe</span>
                    <span>94%</span>
                  </div>
                  <div className="mt-2 h-10 rounded-lg bg-gradient-to-br from-emerald-500/40 to-green-700/40 flex items-center justify-center text-xs font-semibold text-emerald-200">
                    Retain on Vine
                  </div>
                </div>

                <div className="p-3 rounded-xl border-2 border-amber-500/80 bg-amber-500/10">
                  <div className="flex justify-between text-[11px] font-bold text-amber-300">
                    <span>#03 Overripe</span>
                    <span>89%</span>
                  </div>
                  <div className="mt-2 h-10 rounded-lg bg-gradient-to-br from-amber-500/40 to-red-900/50 flex items-center justify-center text-xs font-semibold text-amber-200">
                    Urgent Sale
                  </div>
                </div>

                <div className="p-3 rounded-xl border-2 border-purple-500/80 bg-purple-500/10">
                  <div className="flex justify-between text-[11px] font-bold text-purple-300">
                    <span>#04 Spoiled</span>
                    <span>95%</span>
                  </div>
                  <div className="mt-2 h-10 rounded-lg bg-gradient-to-br from-purple-600/40 to-slate-900 flex items-center justify-center text-xs font-semibold text-purple-200">
                    Defect Reject
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-amber-400" />
                  Cost-Sensitive Threshold: 0.35
                </span>
                <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                  <CheckCircle2 className="w-4 h-4" />1-Page PDF Ready
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Step Pipeline Architecture */}
      <section className="max-w-7xl mx-auto px-6 pb-16 relative z-10">
        <div className="mb-8">
          <h2 className="text-2xl font-bold tracking-tight">End-to-End Inspection Workflow</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Designed for both on-plant field rows and post-harvest collection crates.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {pipelineSteps.map((step) => {
            const Icon = step.icon;
            return (
              <div key={step.title} className="glass-card p-5 hover:border-emerald-500/40">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-sm mb-1.5">{step.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {step.text}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4 Ripeness & Spoilage Criteria Cards */}
      <section className="max-w-7xl mx-auto px-6 pb-16 relative z-10">
        <div className="mb-8">
          <h2 className="text-2xl font-bold tracking-tight">Visual Grading Criteria</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Combining RGB/HSV/CIELAB chromatic maturity, surface gloss, wrinkling texture, and necrotic defect priority.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {categories.map((cat) => (
            <div key={cat.name} className="glass-card p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="flex items-center gap-2 font-bold text-base">
                    <span className={`w-3 h-3 rounded-full ${cat.dot}`} />
                    {cat.name}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${cat.accent}`}>
                    {cat.tag}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {cat.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Academic Project Credits Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800/80 py-8 px-6 text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <strong className="text-slate-700 dark:text-slate-200">SLTC Faculty of Computing</strong>{" "}
            | CCS4340 Machine Learning (ML_Group_37)
          </div>
          <div className="text-center sm:text-right">
            G. Kushini Kasunthara (CIT-24-01-0501) | W. Isara Arjuna Perera (CIT-24-01-0532) | G.W.A. Waruna Chandima (CIT-24-01-0089)
          </div>
        </div>
      </footer>
    </div>
  );
}
