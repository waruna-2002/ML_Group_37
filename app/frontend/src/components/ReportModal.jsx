import React from "react";
import { CheckCircle2, Download, Eye, ShieldAlert, X } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

const CATEGORY_COLORS = {
  unripe: "#10b981",
  ripe: "#f97316",
  overripe: "#f59e0b",
  spoiled: "#a855f7",
};

const CATEGORY_GUIDANCE = {
  unripe: "Not ready for sale; retain on vine or allow controlled ripening.",
  ripe: "Grade A market-ready produce; suitable for fresh retail distribution.",
  overripe: "Short shelf life; prioritize immediate local sale or paste processing.",
  spoiled: "Defect priority reject; isolate immediately to prevent rot spread.",
};

// In-app interactive report preview modal shown before or alongside A4 PDF download
export default function ReportModal({ report, onClose }) {
  if (!report) return null;

  const counts = report.counts || { unripe: 0, ripe: 0, overripe: 0, spoiled: 0 };
  const pcts = report.percentages || { unripe: 0, ripe: 0, overripe: 0, spoiled: 0 };

  const pieData = [
    { name: "Unripe", value: counts.unripe, color: CATEGORY_COLORS.unripe },
    { name: "Ripe", value: counts.ripe, color: CATEGORY_COLORS.ripe },
    { name: "Overripe", value: counts.overripe, color: CATEGORY_COLORS.overripe },
    { name: "Spoiled", value: counts.spoiled, color: CATEGORY_COLORS.spoiled },
  ].filter((d) => d.value > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto glass-panel rounded-3xl border border-slate-200 dark:border-slate-700/80 p-5 sm:p-7">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 mb-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Inspection Report #{report.session_id}</span>
            </div>
            <h2 className="text-xl font-extrabold tracking-tight">
              Quality &amp; Yield Inspection Summary
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {report.scan_mode} | {report.environment} | {report.created_at} | Spoilage Threshold:{" "}
              {report.spoiled_threshold}
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-200/70 dark:bg-obsidian-800 text-slate-600 dark:text-slate-300 hover:text-rose-500 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 4 Summary KPI Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-5">
          <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-obsidian-800/80 border border-slate-200 dark:border-slate-700/60">
            <div className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
              Total Counted
            </div>
            <div className="text-2xl font-extrabold mt-0.5">{report.total_count}</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-orange-500/10 border border-orange-500/30">
            <div className="text-[11px] font-bold uppercase text-orange-600 dark:text-orange-300">
              Marketable Ripe
            </div>
            <div className="text-2xl font-extrabold text-orange-500 mt-0.5">
              {counts.ripe}{" "}
              <span className="text-xs font-semibold">({pcts.ripe}%)</span>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30">
            <div className="text-[11px] font-bold uppercase text-amber-600 dark:text-amber-300">
              Urgent Overripe
            </div>
            <div className="text-2xl font-extrabold text-amber-500 mt-0.5">
              {counts.overripe}{" "}
              <span className="text-xs font-semibold">({pcts.overripe}%)</span>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-purple-500/10 border border-purple-500/30">
            <div className="text-[11px] font-bold uppercase text-purple-600 dark:text-purple-300">
              Spoiled Rejects
            </div>
            <div className="text-2xl font-extrabold text-purple-500 mt-0.5">
              {counts.spoiled}{" "}
              <span className="text-xs font-semibold">({pcts.spoiled}%)</span>
            </div>
          </div>
        </div>

        {/* Visual Snapshot + Donut Distribution Grid */}
        <div className="grid md:grid-cols-12 gap-5 mb-5">
          {/* Annotated Snapshot Frame */}
          <div className="md:col-span-7 rounded-2xl overflow-hidden bg-obsidian-950 border border-slate-800 flex flex-col">
            <div className="px-3.5 py-2 border-b border-slate-800 flex items-center gap-2 text-xs font-semibold text-slate-300">
              <Eye className="w-3.5 h-3.5 text-emerald-400" />
              <span>Annotated Inspection Snapshot</span>
            </div>
            <div className="flex-1 min-h-[210px] flex items-center justify-center p-2">
              {report.snapshot_url ? (
                <img
                  src={report.snapshot_url}
                  alt="Inspection snapshot"
                  className="max-h-60 w-auto object-contain rounded-lg"
                />
              ) : (
                <span className="text-xs text-slate-500">
                  No snapshot captured for this session.
                </span>
              )}
            </div>
          </div>

          {/* Interactive Donut & Category Guidance */}
          <div className="md:col-span-5 glass-card p-4 flex flex-col justify-between">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
              Category Share
            </div>
            <div className="h-40">
              {pieData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={38}
                      outerRadius={62}
                      paddingAngle={3}
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  0 tomatoes recorded
                </div>
              )}
            </div>

            <div className="space-y-1.5 text-[11px]">
              {["unripe", "ripe", "overripe", "spoiled"].map((cls) => (
                <div key={cls} className="flex items-start justify-between gap-2">
                  <span className="font-bold capitalize">{cls}:</span>
                  <span className="text-slate-500 dark:text-slate-400 text-right">
                    {counts[cls]} ({pcts[cls]}%) - {CATEGORY_GUIDANCE[cls].split(";")[0]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Responsible AI Note & PDF Download Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              Visual counts reflect visible camera angles. Verify hidden-side defects during critical sorting.
            </span>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-200/80 dark:bg-obsidian-800 hover:bg-slate-300 dark:hover:bg-slate-700 transition"
            >
              Close
            </button>
            <a
              href={report.pdf_download_url}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-600/25 inline-flex items-center gap-2 transition"
            >
              <Download className="w-4 h-4" />
              <span>Download 1-Page A4 PDF</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
