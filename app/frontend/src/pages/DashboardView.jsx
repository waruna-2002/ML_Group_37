import React from "react";
import { Camera, Download, Film, Image as ImageIcon, Plus } from "lucide-react";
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
import { AXIS_COLOR, DOTS, GRID_COLOR, TONES, TOOLTIP_STYLE } from "../theme";
import AnimatedNumber from "../components/AnimatedNumber";

// Overview dashboard with a 65/35 split scan stage and 2x2 KPI grid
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

  const kpiCards = [
    {
      label: "Completed Scans",
      num: safeStats.total_sessions,
      decimals: 0,
      suffix: "",
      sub: "Inspection sessions",
      bar: "bg-muted/40",
      dot: "bg-muted/60",
      text: "text-ink",
    },
    {
      label: "Unique Tomatoes",
      num: safeStats.total_tomatoes,
      decimals: 0,
      suffix: "",
      sub: "Unique count",
      bar: "bg-ink",
      dot: "bg-ink",
      text: "text-ink",
    },
    {
      label: "Marketable Yield",
      num: safeStats.marketable_pct,
      decimals: 0,
      suffix: "%",
      sub: `${safeStats.total_ripe} ready for sale`,
      bar: "bg-healthy",
      dot: "bg-healthy",
      text: "text-healthy",
    },
    {
      label: "Defect Rejects",
      num: safeStats.spoiled_pct,
      decimals: 0,
      suffix: "%",
      sub: `${safeStats.total_spoiled} spoiled fruit`,
      bar: "bg-defect",
      dot: "bg-defect",
      text: "text-defect dark:text-coral",
    },
  ];

  return (
    <div className="space-y-6">
      {/* 2-Column Split: 65% Main Scan Stage + 35% 2x2 KPI Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] gap-5 items-stretch">
        {/* Left 65%: Main Scan Stage */}
        <div
          className="surface-card p-6 sm:p-8 flex flex-col justify-between gap-6 animate-card-in"
          style={{ animationDelay: "0ms" }}
        >
          <div className="space-y-2.5 max-w-xl">
            <div className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-muted">
              <span className="relative flex w-2 h-2">
                <span className="absolute inset-0 rounded-full bg-healthy animate-pulse-ring" />
                <span className="relative rounded-full w-2 h-2 bg-healthy" />
              </span>
              <span>Inspection Stage</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
              Tomato Quality &amp; Count Overview
            </h2>
            <p className="text-xs sm:text-sm text-muted leading-relaxed">
              Count unique tomatoes and grade ripeness across live camera feeds, field videos, or still photos with instant A4 PDF reports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => onNavigate("studio-live")}
              className="px-5 py-2.5 btn-primary-clean text-sm inline-flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4 stroke-[2.4]" />
              <span>Start Scan</span>
            </button>

            <button
              onClick={() => onNavigate("studio-live")}
              className="px-3.5 py-2.5 btn-secondary-clean text-xs inline-flex items-center gap-1.5"
            >
              <Camera className="w-3.5 h-3.5 text-muted" />
              <span>Live Camera</span>
            </button>

            <button
              onClick={() => onNavigate("studio-video")}
              className="px-3.5 py-2.5 btn-secondary-clean text-xs inline-flex items-center gap-1.5"
            >
              <Film className="w-3.5 h-3.5 text-muted" />
              <span>Video Stream</span>
            </button>

            <button
              onClick={() => onNavigate("studio-photo")}
              className="px-3.5 py-2.5 btn-secondary-clean text-xs inline-flex items-center gap-1.5"
            >
              <ImageIcon className="w-3.5 h-3.5 text-muted" />
              <span>Still Photo</span>
            </button>
          </div>

          <div className="pt-4 border-t border-line flex flex-wrap items-center justify-between gap-3 text-[11px] text-muted">
            <span>4 Ripeness Stages &middot; Unique Counting &middot; A4 PDF Export</span>
            {!hasData && <span>Trends appear below after your first scan</span>}
          </div>
        </div>

        {/* Right 35%: Compact 2x2 KPI Grid */}
        <div className="grid grid-cols-2 gap-4">
          {kpiCards.map((kpi, idx) => (
            <div
              key={kpi.label}
              className="surface-card-hover p-4 sm:p-5 relative overflow-hidden flex flex-col justify-between animate-card-in"
              style={{ animationDelay: `${(idx + 1) * 70}ms` }}
            >
              <div className={`absolute top-0 left-0 right-0 h-[2px] ${kpi.bar}`} />
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${kpi.dot}`} />
                <span className="truncate">{kpi.label}</span>
              </div>
              <div className={`text-2xl sm:text-3xl font-bold tracking-tight num-mono mt-3 ${kpi.text}`}>
                <AnimatedNumber value={kpi.num} decimals={kpi.decimals} suffix={kpi.suffix} />
              </div>
              <div className="text-[11px] text-muted mt-1 truncate">
                {kpi.sub}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Charts & Recent Inspections Table (only shown once at least one scan exists) */}
      {hasData && (
        <>
          <div className="grid lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 surface-card p-5">
              <div className="mb-4">
                <h3 className="text-sm font-semibold">Batch Quality Breakdown</h3>
                <p className="text-xs text-muted">
                  Ripeness distribution across recent scans
                </p>
              </div>

              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={recentTrend} barSize={24}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke={GRID_COLOR}
                    />
                    <XAxis dataKey="name" stroke={AXIS_COLOR} fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke={AXIS_COLOR} fontSize={11} allowDecimals={false} tickLine={false} axisLine={false} />
                    <Tooltip
                      cursor={{ fill: "rgba(154,164,178,0.08)" }}
                      contentStyle={TOOLTIP_STYLE}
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
                <p className="text-xs text-muted">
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
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-muted">
                    0 tomatoes counted
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-line text-xs num-mono">
                {[
                  { name: "Unripe", val: safeStats.total_unripe, dot: DOTS.unripe },
                  { name: "Ripe", val: safeStats.total_ripe, dot: DOTS.ripe },
                  { name: "Overripe", val: safeStats.total_overripe, dot: DOTS.overripe },
                  { name: "Spoiled", val: safeStats.total_spoiled, dot: DOTS.spoiled },
                ].map((item) => (
                  <div key={item.name} className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-muted">
                      <span className={`w-2 h-2 rounded-full ${item.dot}`} />
                      {item.name}
                    </span>
                    <span className="font-semibold">{item.val}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="surface-card p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold">Recent Inspections</h3>
                <p className="text-xs text-muted">
                  Click any row to view snapshot and full report
                </p>
              </div>
              <button
                onClick={() => onNavigate("history")}
                className="text-xs font-semibold text-muted hover:underline"
              >
                View All
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs num-mono">
                <thead>
                  <tr className="border-b border-line text-muted font-medium">
                    <th className="py-2.5 pr-3">Session</th>
                    <th className="py-2.5 px-3">Date &amp; Time</th>
                    <th className="py-2.5 px-3">Source</th>
                    <th className="py-2.5 px-3">Setting</th>
                    <th className="py-2.5 px-3">Total</th>
                    <th className="py-2.5 px-3">Unripe / Ripe / Over / Spoil</th>
                    <th className="py-2.5 pl-3 text-right">Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.slice(0, 6).map((item) => (
                    <tr
                      key={item.session_id}
                      onClick={() => onOpenReportModal(item)}
                      className="cursor-pointer hover:bg-sidebar transition"
                    >
                      <td className="py-3 pr-3 font-semibold text-ink">
                        #{item.session_id}
                      </td>
                      <td className="py-3 px-3 text-muted">
                        {item.created_at}
                      </td>
                      <td className="py-3 px-3">{item.scan_mode}</td>
                      <td className="py-3 px-3 text-muted">
                        {item.environment}
                      </td>
                      <td className="py-3 px-3 font-bold">{item.total_count}</td>
                      <td className="py-3 px-3 text-muted">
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
                          <Download className="w-3 h-3 text-muted" />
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
