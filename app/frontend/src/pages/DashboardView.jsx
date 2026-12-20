import React from "react";
import {
  ArrowUpRight,
  Camera,
  Download,
  Film,
  Image as ImageIcon,
  LogIn,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const TONES = {
  unripe: "#34d399",
  ripe: "#f43f5e",
  overripe: "#fbbf24",
  spoiled: "#a78bfa",
};

// Direct-entry Overview Dashboard working immediately in Guest mode or with Signed-In history
export default function DashboardView({
  user,
  dashboard,
  onNavigate,
  onOpenReportModal,
  onOpenAuthModal,
}) {
  const stats = dashboard?.stats || {
    total_sessions: 0,
    total_tomatoes: 0,
    total_unripe: 0,
    total_ripe: 0,
    total_overripe: 0,
    total_spoiled: 0,
    marketable_pct: 0,
    spoiled_pct: 0,
  };
  const history = dashboard?.history || [];

  const recentTrend = [...history]
    .slice(0, 10)
    .reverse()
    .map((item) => ({
      name: `#${item.session_id}`,
      Unripe: item.counts.unripe,
      Ripe: item.counts.ripe,
      Overripe: item.counts.overripe,
      Spoiled: item.counts.spoiled,
    }));

  const cumulativePie = [
    { name: "Unripe", value: stats.total_unripe, color: TONES.unripe },
    { name: "Ripe", value: stats.total_ripe, color: TONES.ripe },
    { name: "Overripe", value: stats.total_overripe, color: TONES.overripe },
    { name: "Spoiled", value: stats.total_spoiled, color: TONES.spoiled },
  ].filter((d) => d.value > 0);

  const launchCards = [
    {
      id: "studio-live",
      title: "Live Camera",
      desc: "Aim mobile back camera or webcam and track unique fruit in real time.",
      icon: Camera,
    },
    {
      id: "studio-video",
      title: "Video Stream",
      desc: "Play uploaded field clips with frame-synchronized bounding boxes.",
      icon: Film,
    },
    {
      id: "studio-photo",
      title: "Still Photo & CAM",
      desc: "Inspect high-resolution batches with Grad-CAM visual heatmaps.",
      icon: ImageIcon,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Guest Quick-Start Notice (only shown when not signed in) */}
      {!user && (
        <div className="surface-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-zinc-600 dark:text-zinc-300">
            <strong className="font-semibold text-zinc-900 dark:text-white">
              Quick Guest Access:
            </strong>{" "}
            Run any Live Camera, Video, or Photo inspection and download single-page A4 PDF reports immediately without signing in.
          </div>
          <button
            onClick={() => onOpenAuthModal("login")}
            className="px-3 py-1.5 btn-secondary-clean text-xs inline-flex items-center gap-1.5 shrink-0"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign In to Keep History</span>
          </button>
        </div>
      )}

      {/* 3 Primary Studio Launchers right at the top for immediate 1-click scanning */}
      <div className="grid md:grid-cols-3 gap-4">
        {launchCards.map((m) => {
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              onClick={() => onNavigate(m.id)}
              className="surface-card p-5 text-left group hover:border-zinc-400 dark:hover:border-white/20 transition-all"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="w-9 h-9 rounded-xl surface-subtle flex items-center justify-center text-zinc-700 dark:text-zinc-200">
                  <Icon className="w-4 h-4 stroke-[1.8]" />
                </div>
                <ArrowUpRight className="w-4 h-4 text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
              </div>
              <div className="font-semibold text-sm">{m.title}</div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                {m.desc}
              </p>
            </button>
          );
        })}
      </div>

      {/* 4 Uniform Minimalist Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Saved Scans",
            value: stats.total_sessions,
            sub: user ? "In your account" : "Sign in to store",
            dot: "bg-zinc-400",
          },
          {
            label: "Unique Tomatoes",
            value: stats.total_tomatoes,
            sub: "ByteTrack deduplicated",
            dot: "bg-emerald-400",
          },
          {
            label: "Marketable Yield",
            value: `${stats.marketable_pct}%`,
            sub: `${stats.total_ripe} Grade A fruit`,
            dot: "bg-rose-500",
          },
          {
            label: "Defect Rejects",
            value: `${stats.spoiled_pct}%`,
            sub: `${stats.total_spoiled} spoiled flagged`,
            dot: "bg-violet-400",
          },
        ].map((kpi) => (
          <div key={kpi.label} className="surface-card p-5">
            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span className={`w-1.5 h-1.5 rounded-full ${kpi.dot}`} />
              <span>{kpi.label}</span>
            </div>
            <div className="text-3xl font-semibold tracking-tight num-mono mt-2">
              {kpi.value}
            </div>
            <div className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1">
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 surface-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold">Saved Session Breakdown</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {user
                  ? "Last 10 recorded inspections in your history"
                  : "Sign in to track historical trends across batches"}
              </p>
            </div>
          </div>

          <div className="h-60">
            {recentTrend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={recentTrend} barSize={22}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="rgba(161,161,170,0.12)"
                  />
                  <XAxis dataKey="name" stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="#71717a" fontSize={11} allowDecimals={false} tickLine={false} axisLine={false} />
                  <Tooltip
                    cursor={{ fill: "rgba(255,255,255,0.03)" }}
                    contentStyle={{
                      backgroundColor: "#111114",
                      borderColor: "rgba(255,255,255,0.08)",
                      borderRadius: "12px",
                      color: "#f4f4f5",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="Unripe" stackId="a" fill={TONES.unripe} />
                  <Bar dataKey="Ripe" stackId="a" fill={TONES.ripe} />
                  <Bar dataKey="Overripe" stackId="a" fill={TONES.overripe} />
                  <Bar dataKey="Spoiled" stackId="a" fill={TONES.spoiled} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-zinc-400">
                {user
                  ? "Run an inspection to populate saved session telemetry"
                  : "Guest mode active - historical trends save only when signed in"}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 surface-card p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold">Cumulative Ratio</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {stats.total_tomatoes} saved fruit graded
            </p>
          </div>

          <div className="h-44 my-2">
            {cumulativePie.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={cumulativePie}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={68}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {cumulativePie.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111114",
                      borderColor: "rgba(255,255,255,0.08)",
                      borderRadius: "10px",
                      fontSize: "11px",
                      color: "#f4f4f5",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-zinc-400">
                No saved history yet
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-zinc-200/70 dark:border-white/[0.06] text-xs num-mono">
            {[
              { name: "Unripe", val: stats.total_unripe, dot: "bg-emerald-400" },
              { name: "Ripe", val: stats.total_ripe, dot: "bg-rose-500" },
              { name: "Overripe", val: stats.total_overripe, dot: "bg-amber-400" },
              { name: "Spoiled", val: stats.total_spoiled, dot: "bg-violet-400" },
            ].map((item) => (
              <div key={item.name} className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                  <span className={`w-1.5 h-1.5 rounded-full ${item.dot}`} />
                  {item.name}
                </span>
                <span className="font-medium">{item.val}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Saved History List */}
      <div className="surface-card p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold">Saved Inspection History</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {user
                ? "Click any row to preview snapshot and report metrics"
                : "Sign in to record and revisit past inspection reports"}
            </p>
          </div>
          {user ? (
            <button
              onClick={() => onNavigate("history")}
              className="text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:underline"
            >
              All Reports
            </button>
          ) : (
            <button
              onClick={() => onOpenAuthModal("login")}
              className="text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:underline"
            >
              Sign In
            </button>
          )}
        </div>

        {!user ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-xs text-zinc-400">
              You are browsing in Guest Mode. One-off PDF reports download immediately after each scan without saving history.
            </p>
            <button
              onClick={() => onOpenAuthModal("login")}
              className="px-4 py-2 btn-secondary-clean text-xs inline-flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In or Register for Saved History</span>
            </button>
          </div>
        ) : history.length === 0 ? (
          <div className="py-8 text-center text-xs text-zinc-400">
            No inspections recorded in your account yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs num-mono">
              <thead>
                <tr className="border-b border-zinc-200/80 dark:border-white/[0.06] text-zinc-400 font-medium">
                  <th className="py-2.5 pr-3">ID</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Mode</th>
                  <th className="py-2.5 px-3">Environment</th>
                  <th className="py-2.5 px-3">Total</th>
                  <th className="py-2.5 px-3">Unripe / Ripe / Over / Spoil</th>
                  <th className="py-2.5 pl-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/60 dark:divide-white/[0.04]">
                {history.slice(0, 6).map((item) => (
                  <tr
                    key={item.session_id}
                    onClick={() => onOpenReportModal(item)}
                    className="cursor-pointer hover:bg-zinc-100/80 dark:hover:bg-white/[0.03] transition"
                  >
                    <td className="py-3 pr-3 font-semibold">#{item.session_id}</td>
                    <td className="py-3 px-3 text-zinc-500">{item.created_at}</td>
                    <td className="py-3 px-3">{item.scan_mode}</td>
                    <td className="py-3 px-3 text-zinc-500">{item.environment}</td>
                    <td className="py-3 px-3 font-semibold">{item.total_count}</td>
                    <td className="py-3 px-3 text-zinc-500 dark:text-zinc-400">
                      {item.counts.unripe} / {item.counts.ripe} / {item.counts.overripe} / {item.counts.spoiled}
                    </td>
                    <td
                      className="py-3 pl-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <a
                        href={item.pdf_download_url}
                        className="px-2.5 py-1 btn-secondary-clean text-[11px] inline-flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        <span>PDF</span>
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
