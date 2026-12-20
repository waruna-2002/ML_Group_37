import React from "react";
import { Camera, Download, Film, Image as ImageIcon, Plus, Sparkles } from "lucide-react";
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
  unripe: "#4D7B73",
  ripe: "#8FB8AE",
  overripe: "#C89B54",
  spoiled: "#C2646E",
};

// Simplified Midnight Fern Overview Dashboard with colour-coded KPIs and zero empty-chart clutter
export default function DashboardView({
  stats,
  history,
  onNavigate,
  onOpenReportModal,
}) {
  const safeStats = stats || {
    total_sessions: 0,
    total_tomatoes: 0,
    total_unripe: 0,
    total_ripe: 0,
    total_overripe: 0,
    total_spoiled: 0,
    marketable_pct: 0,
    spoiled_pct: 0,
  };
  const items = history || [];
  const hasData = items.length > 0 && safeStats.total_tomatoes >= 0;

  const recentTrend = [...items]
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
    { name: "Unripe", value: safeStats.total_unripe, color: TONES.unripe },
    { name: "Ripe", value: safeStats.total_ripe, color: TONES.ripe },
    { name: "Overripe", value: safeStats.total_overripe, color: TONES.overripe },
    { name: "Spoiled", value: safeStats.total_spoiled, color: TONES.spoiled },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-6">
      {/* Single Clean Hero Banner with One Primary CTA (+ Start Scan) */}
      <div className="surface-card p-6 sm:p-7 relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div
          className="pointer-events-none absolute -right-20 -top-24 w-72 h-72 rounded-full opacity-35 blur-3xl"
          style={{ background: "radial-gradient(circle, #4D7B73 0%, transparent 70%)" }}
        />
        <div className="relative z-10 max-w-xl">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
            Tomato Quality &amp; Count Overview
          </h2>
          <p className="text-xs sm:text-sm text-fern-600 dark:text-fern-400 mt-1">
            Count tomatoes and grade ripeness across live camera feeds, field videos, or photos with instant A4 PDF reports.
          </p>
        </div>

        <button
          onClick={() => onNavigate("studio-live")}
          className="relative z-10 px-5 py-3 btn-primary-clean text-sm inline-flex items-center justify-center gap-2 shrink-0"
        >
          <Plus className="w-4 h-4 stroke-[2.4]" />
          <span>Start Scan</span>
        </button>
      </div>

      {/* 4 Colour-Coded KPI Cards with Top Accent Indicator Bars */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Completed Scans",
            value: safeStats.total_sessions,
            sub: "Inspection sessions",
            bar: "bg-fern-600",
            dot: "bg-fern-600",
            text: "text-fern-950 dark:text-fern-100",
          },
          {
            label: "Unique Tomatoes",
            value: safeStats.total_tomatoes,
            sub: "Unique count",
            bar: "bg-fern-100",
            dot: "bg-fern-100",
            text: "text-fern-900 dark:text-fern-100",
          },
          {
            label: "Marketable Yield",
            value: `${safeStats.marketable_pct}%`,
            sub: `${safeStats.total_ripe} ready for sale`,
            bar: "bg-fern-400",
            dot: "bg-fern-400",
            text: "text-fern-800 dark:text-fern-400",
          },
          {
            label: "Defect Rejects",
            value: `${safeStats.spoiled_pct}%`,
            sub: `${safeStats.total_spoiled} spoiled fruit`,
            bar: "bg-[#C2646E]",
            dot: "bg-[#C2646E]",
            text: "text-[#A94A54] dark:text-[#D8828B]",
          },
        ].map((kpi) => (
          <div key={kpi.label} className="surface-card-hover p-5 relative overflow-hidden">
            <div className={`absolute top-0 left-0 right-0 h-[3px] ${kpi.bar}`} />
            <div className="flex items-center gap-2 text-xs font-medium text-fern-600 dark:text-fern-400">
              <span className={`w-2 h-2 rounded-full ${kpi.dot}`} />
              <span>{kpi.label}</span>
            </div>
            <div className={`text-3xl font-bold tracking-tight num-mono mt-2.5 ${kpi.text}`}>
              {kpi.value}
            </div>
            <div className="text-[11px] text-fern-600/80 dark:text-fern-400/75 mt-1">
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Conditional Content: Clean Empty State when 0 scans, Rich Charts & Table once data exists */}
      {!hasData ? (
        <div className="surface-card p-10 text-center space-y-4">
          <div className="w-11 h-11 rounded-2xl bg-fern-800/50 border border-fern-400/30 text-fern-600 dark:text-fern-400 flex items-center justify-center mx-auto">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="max-w-md mx-auto">
            <h3 className="text-base font-semibold tracking-tight">
              Run your first scan to unlock trends
            </h3>
            <p className="text-xs text-fern-600 dark:text-fern-400 mt-1 leading-relaxed">
              Batch ripeness charts, quality ratios, and downloadable PDF summaries will appear here automatically after your first inspection.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              onClick={() => onNavigate("studio-live")}
              className="px-3.5 py-2 btn-secondary-clean text-xs inline-flex items-center gap-1.5"
            >
              <Camera className="w-3.5 h-3.5 text-fern-600 dark:text-fern-400" />
              <span>Live Camera</span>
            </button>
            <button
              onClick={() => onNavigate("studio-video")}
              className="px-3.5 py-2 btn-secondary-clean text-xs inline-flex items-center gap-1.5"
            >
              <Film className="w-3.5 h-3.5 text-fern-600 dark:text-fern-400" />
              <span>Video Stream</span>
            </button>
            <button
              onClick={() => onNavigate("studio-photo")}
              className="px-3.5 py-2 btn-secondary-clean text-xs inline-flex items-center gap-1.5"
            >
              <ImageIcon className="w-3.5 h-3.5 text-fern-600 dark:text-fern-400" />
              <span>Still Photo</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Charts Row */}
          <div className="grid lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 surface-card p-5">
              <div className="mb-4">
                <h3 className="text-sm font-semibold">Batch Quality Breakdown</h3>
                <p className="text-xs text-fern-600 dark:text-fern-400">
                  Ripeness distribution across recent scans
                </p>
              </div>

              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={recentTrend} barSize={24}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="rgba(143,184,174,0.14)"
                    />
                    <XAxis dataKey="name" stroke="#8FB8AE" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#8FB8AE" fontSize={11} allowDecimals={false} tickLine={false} axisLine={false} />
                    <Tooltip
                      cursor={{ fill: "rgba(143,184,174,0.08)" }}
                      contentStyle={{
                        backgroundColor: "#0A1412",
                        borderColor: "rgba(143,184,174,0.25)",
                        borderRadius: "12px",
                        color: "#DCEBE6",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="Unripe" stackId="a" fill={TONES.unripe} />
                    <Bar dataKey="Ripe" stackId="a" fill={TONES.ripe} />
                    <Bar dataKey="Overripe" stackId="a" fill={TONES.overripe} />
                    <Bar dataKey="Spoiled" stackId="a" fill={TONES.spoiled} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4 surface-card p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-semibold">Overall Ripeness Share</h3>
                <p className="text-xs text-fern-600 dark:text-fern-400">
                  {safeStats.total_tomatoes} tomatoes inspected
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
                          backgroundColor: "#0A1412",
                          borderColor: "rgba(143,184,174,0.25)",
                          borderRadius: "10px",
                          fontSize: "11px",
                          color: "#DCEBE6",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-fern-600 dark:text-fern-400">
                    0 tomatoes counted
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-fern-400/25 dark:border-fern-400/15 text-xs num-mono">
                {[
                  { name: "Unripe", val: safeStats.total_unripe, dot: "bg-fern-600" },
                  { name: "Ripe", val: safeStats.total_ripe, dot: "bg-fern-400" },
                  { name: "Overripe", val: safeStats.total_overripe, dot: "bg-[#C89B54]" },
                  { name: "Spoiled", val: safeStats.total_spoiled, dot: "bg-[#C2646E]" },
                ].map((item) => (
                  <div key={item.name} className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-fern-600 dark:text-fern-400">
                      <span className={`w-2 h-2 rounded-full ${item.dot}`} />
                      {item.name}
                    </span>
                    <span className="font-semibold">{item.val}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Recent Inspections Table */}
          <div className="surface-card p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold">Recent Inspections</h3>
                <p className="text-xs text-fern-600 dark:text-fern-400">
                  Click any row to view snapshot and full report
                </p>
              </div>
              <button
                onClick={() => onNavigate("history")}
                className="text-xs font-semibold text-fern-800 dark:text-fern-400 hover:underline"
              >
                View All
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs num-mono">
                <thead>
                  <tr className="border-b border-fern-400/25 dark:border-fern-400/15 text-fern-600 dark:text-fern-400 font-medium">
                    <th className="py-2.5 pr-3">Session</th>
                    <th className="py-2.5 px-3">Date &amp; Time</th>
                    <th className="py-2.5 px-3">Source</th>
                    <th className="py-2.5 px-3">Setting</th>
                    <th className="py-2.5 px-3">Total</th>
                    <th className="py-2.5 px-3">Unripe / Ripe / Over / Spoil</th>
                    <th className="py-2.5 pl-3 text-right">Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-fern-400/20 dark:divide-fern-400/10">
                  {items.slice(0, 6).map((item) => (
                    <tr
                      key={item.session_id}
                      onClick={() => onOpenReportModal(item)}
                      className="cursor-pointer hover:bg-fern-100/80 dark:hover:bg-fern-800/30 transition"
                    >
                      <td className="py-3 pr-3 font-semibold text-fern-800 dark:text-fern-100">
                        #{item.session_id}
                      </td>
                      <td className="py-3 px-3 text-fern-600 dark:text-fern-400">
                        {item.created_at}
                      </td>
                      <td className="py-3 px-3">{item.scan_mode}</td>
                      <td className="py-3 px-3 text-fern-600 dark:text-fern-400">
                        {item.environment}
                      </td>
                      <td className="py-3 px-3 font-bold">{item.total_count}</td>
                      <td className="py-3 px-3 text-fern-600 dark:text-fern-400">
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
                          <Download className="w-3 h-3 text-fern-600 dark:text-fern-400" />
                          <span>PDF</span>
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
