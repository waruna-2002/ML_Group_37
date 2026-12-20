import React from "react";
import { Download, LogIn, X } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

const TONES = {
  unripe: "#34d399",
  ripe: "#f43f5e",
  overripe: "#fbbf24",
  spoiled: "#a78bfa",
};

const ACTIONS = {
  unripe: "Retain on vine or hold for controlled ripening",
  ripe: "Marketable Grade A fresh retail quality",
  overripe: "Short shelf life; prioritize rapid local sale or paste",
  spoiled: "Defect reject; isolate immediately from clean crates",
};

// Report preview modal working for both Guest one-off scans and Signed-In saved scans
export default function ReportModal({ report, onClose, onOpenAuthModal }) {
  if (!report) return null;

  const counts = report.counts || { unripe: 0, ripe: 0, overripe: 0, spoiled: 0 };
  const pcts = report.percentages || { unripe: 0, ripe: 0, overripe: 0, spoiled: 0 };
  const isSaved = report.saved_to_history !== false;

  const pieData = [
    { name: "Unripe", value: counts.unripe, color: TONES.unripe },
    { name: "Ripe", value: counts.ripe, color: TONES.ripe },
    { name: "Overripe", value: counts.overripe, color: TONES.overripe },
    { name: "Spoiled", value: counts.spoiled, color: TONES.spoiled },
  ].filter((d) => d.value > 0);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto surface-card p-6 sm:p-7 shadow-2xl animate-fade-up"
      >
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-zinc-200/80 dark:border-white/[0.07]">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              Inspection Report #{report.session_id} {!isSaved && " (One-Off Guest Scan)"}
            </div>
            <h2 className="text-lg font-semibold tracking-tight mt-0.5">
              Batch Quality Summary
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              {report.scan_mode} &middot; {report.environment} &middot; {report.created_at} &middot; Threshold {report.spoiled_threshold}
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg surface-subtle text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-5">
          {[
            { label: "Total Fruit", val: report.total_count, sub: "100%", dot: "bg-zinc-400" },
            { label: "Marketable Ripe", val: counts.ripe, sub: `${pcts.ripe}%`, dot: "bg-rose-500" },
            { label: "Urgent Overripe", val: counts.overripe, sub: `${pcts.overripe}%`, dot: "bg-amber-400" },
            { label: "Spoiled Rejects", val: counts.spoiled, sub: `${pcts.spoiled}%`, dot: "bg-violet-400" },
          ].map((k) => (
            <div key={k.label} className="p-3.5 surface-subtle">
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                <span className={`w-1.5 h-1.5 rounded-full ${k.dot}`} />
                <span>{k.label}</span>
              </div>
              <div className="text-2xl font-semibold num-mono mt-1">
                {k.val}{" "}
                <span className="text-xs font-normal text-zinc-400">({k.sub})</span>
              </div>
            </div>
          ))}
        </div>

        <div className="grid md:grid-cols-12 gap-4 mb-6">
          <div className="md:col-span-7 rounded-xl overflow-hidden bg-carbon-950 border border-white/[0.07] flex items-center justify-center min-h-[210px] p-2">
            {report.snapshot_url ? (
              <img
                src={report.snapshot_url}
                alt="Annotated inspection frame"
                className="max-h-56 w-auto object-contain rounded-lg"
              />
            ) : (
              <span className="text-xs text-zinc-500">No frame snapshot recorded</span>
            )}
          </div>

          <div className="md:col-span-5 surface-subtle p-4 flex flex-col justify-between">
            <div className="h-36">
              {pieData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={36}
                      outerRadius={56}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {pieData.map((entry) => (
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
                <div className="h-full flex items-center justify-center text-xs text-zinc-500">
                  Zero detections
                </div>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-zinc-200/70 dark:border-white/[0.06] text-[11px]">
              {["unripe", "ripe", "overripe", "spoiled"].map((cls) => (
                <div key={cls} className="flex items-center justify-between gap-2">
                  <span className="capitalize font-medium">{cls}</span>
                  <span className="text-zinc-500 dark:text-zinc-400 truncate text-right">
                    {ACTIONS[cls]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-zinc-200/80 dark:border-white/[0.07]">
          {isSaved ? (
            <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
              Saved to your personal inspection history
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                if (onOpenAuthModal) onOpenAuthModal("login");
              }}
              className="text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white inline-flex items-center gap-1.5 underline underline-offset-2"
            >
              <LogIn className="w-3 h-3" />
              <span>One-off guest scan (not saved) - Sign in to save future history</span>
            </button>
          )}

          <div className="flex items-center gap-2.5">
            <button onClick={onClose} className="px-4 py-2 btn-secondary-clean text-xs">
              Close
            </button>
            <a
              href={report.pdf_download_url}
              className="px-4 py-2 btn-primary-clean text-xs inline-flex items-center gap-2"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download A4 PDF</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
