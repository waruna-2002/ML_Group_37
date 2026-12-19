import React from "react";
import {
  ArrowUpRight,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Film,
  Image as ImageIcon,
  Layers,
  ShieldAlert,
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

const COLORS = {
  unripe: "#10b981",
  ripe: "#f97316",
  overripe: "#f59e0b",
  spoiled: "#a855f7",
};

// Analytics overview dashboard with KPI tiles, Recharts graphs, and quick studio launchers
export default function DashboardView({
  dashboard,
  onNavigate,
  onOpenReportModal,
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

  // Build chronological bar chart data from last 10 sessions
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
    { name: "Unripe", value: stats.total_unripe, color: COLORS.unripe },
    { name: "Ripe", value: stats.total_ripe, color: COLORS.ripe },
    { name: "Overripe", value: stats.total_overripe, color: COLORS.overripe },
    { name: "Spoiled", value: stats.total_spoiled, color: COLORS.spoiled },
  ].filter((d) => d.value > 0);

  const quickModes = [
    {
      id: "studio-live",
      title: "Live Camera Studio",
      desc: "Aim mobile back camera or webcam first, then track farm plants or crates in real time.",
      icon: Camera,
      accent: "from-emerald-500 to-teal-500",
    },
    {
      id: "studio-video",
      title: "Video Stream Lab",
      desc: "Drop recorded farm clips and watch synchronized bounding boxes and live running counts.",
      icon: Film,
      accent: "from-orange-500 to-amber-500",
    },
    {
      id: "studio-photo",
      title: "Photo & Grad-CAM",
      desc: "Grade high-res tomato batches and inspect CNN Grad-CAM visual explanation heatmaps.",
      icon: ImageIcon,
      accent: "from-purple-500 to-indigo-500",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-card p-5 flex items-start justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Completed Scans
            </div>
            <div className="text-3xl font-extrabold mt-1">{stats.total_sessions}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Saved inspection reports
            </div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-card p-5 flex items-start justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Total Tomatoes Graded
            </div>
            <div className="text-3xl font-extrabold mt-1">{stats.total_tomatoes}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Deduplicated unique fruit
            </div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-teal-500/15 text-teal-500 flex items-center justify-center">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-card p-5 flex items-start justify-between border-orange-500/25">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-orange-500">
              Marketable Grade-A
            </div>
            <div className="text-3xl font-extrabold text-orange-500 mt-1">
              {stats.marketable_pct}%
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {stats.total_ripe} ripe tomatoes ready
            </div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-orange-500/15 text-orange-500 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-card p-5 flex items-start justify-between border-purple-500/25">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-purple-500">
              Spoiled Reject Rate
            </div>
            <div className="text-3xl font-extrabold text-purple-500 mt-1">
              {stats.spoiled_pct}%
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {stats.total_spoiled} defective fruit flagged
            </div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-purple-500/15 text-purple-500 flex items-center justify-center">
            <ShieldAlert className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Quick Studio Mode Launchers */}
      <div className="grid md:grid-cols-3 gap-4">
        {quickModes.map((m) => {
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              onClick={() => onNavigate(m.id)}
              className="glass-card p-5 text-left group hover:border-emerald-500/50 hover:-translate-y-0.5 transition-all"
            >
              <div className="flex items-center justify-between mb-3">
                <div
                  className={`w-10 h-10 rounded-xl bg-gradient-to-br ${m.accent} text-white flex items-center justify-center shadow-md`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
              </div>
              <h3 className="font-bold text-sm mb-1">{m.title}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {m.desc}
              </p>
            </button>
          );
        })}
      </div>

      {/* Interactive Recharts Row */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Stacked Session Trend Bar Chart */}
        <div className="lg:col-span-8 glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-sm">Batch Ripeness Trend (Recent Sessions)</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Category counts recorded across your last 10 inspections
              </p>
            </div>
          </div>

          <div className="h-64">
            {recentTrend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={recentTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                  <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#334155",
                      borderRadius: "12px",
                      color: "#f8fafc",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="Unripe" stackId="a" fill={COLORS.unripe} radius={[0, 0, 0, 0]} />
                  <Bar dataKey="Ripe" stackId="a" fill={COLORS.ripe} />
                  <Bar dataKey="Overripe" stackId="a" fill={COLORS.overripe} />
                  <Bar dataKey="Spoiled" stackId="a" fill={COLORS.spoiled} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Complete your first scan to populate session trend charts.
              </div>
            )}
          </div>
        </div>

        {/* Cumulative Donut Chart */}
        <div className="lg:col-span-4 glass-card p-5 flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-sm">Cumulative Composition</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Overall share across all {stats.total_tomatoes} fruit
            </p>
          </div>

          <div className="h-48 my-2">
            {cumulativePie.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={cumulativePie}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={74}
                    paddingAngle={3}
                  >
                    {cumulativePie.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No graded fruit yet
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span>Unripe: {stats.total_unripe}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
              <span>Ripe: {stats.total_ripe}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              <span>Overripe: {stats.total_overripe}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
              <span>Spoiled: {stats.total_spoiled}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Latest 5 Reports Preview */}
      <div className="glass-card p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-bold text-sm">Recent Inspection Reports</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Preview snapshot details in-app or download the single-page A4 PDF
            </p>
          </div>
          <button
            onClick={() => onNavigate("history")}
            className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
          >
            View All Reports
          </button>
        </div>

        {history.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No inspection reports recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase">
                  <th className="py-2.5 pr-3">Session</th>
                  <th className="py-2.5 px-3">Date &amp; Time</th>
                  <th className="py-2.5 px-3">Mode</th>
                  <th className="py-2.5 px-3">Setting</th>
                  <th className="py-2.5 px-3">Total</th>
                  <th className="py-2.5 px-3">Breakdown (U / R / O / S)</th>
                  <th className="py-2.5 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                {history.slice(0, 5).map((item) => (
                  <tr
                    key={item.session_id}
                    className="hover:bg-slate-100/70 dark:hover:bg-obsidian-800/50 transition"
                  >
                    <td className="py-3 pr-3 font-bold">#{item.session_id}</td>
                    <td className="py-3 px-3 text-slate-500 dark:text-slate-400">
                      {item.created_at}
                    </td>
                    <td className="py-3 px-3 font-medium">{item.scan_mode}</td>
                    <td className="py-3 px-3 text-slate-500 dark:text-slate-400">
                      {item.environment}
                    </td>
                    <td className="py-3 px-3 font-extrabold text-sm">{item.total_count}</td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 font-bold">
                          {item.counts.unripe}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-500 font-bold">
                          {item.counts.ripe}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 font-bold">
                          {item.counts.overripe}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-500 font-bold">
                          {item.counts.spoiled}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => onOpenReportModal(item)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-200/80 dark:bg-obsidian-800 hover:bg-emerald-500/20 hover:text-emerald-400 font-semibold inline-flex items-center gap-1 transition"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Preview</span>
                        </button>
                        <a
                          href={item.pdf_download_url}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1 transition"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </a>
                      </div>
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
