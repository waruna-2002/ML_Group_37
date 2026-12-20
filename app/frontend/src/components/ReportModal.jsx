import React from "react";
import { Download, LogIn, X } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

const TONES = {
  unripe: "#34d399",
  ripe: "#22d3ee",
  overripe: "#fbbf24",
  spoiled: "#f43f5e",
};

const ACTIONS = {
  unripe: "Keep on plant or hold for ripening",
  ripe: "Ready for fresh market sale",
  overripe: "Sell quickly or use for sauce/paste",
  spoiled: "Remove immediately to protect good fruit",
};

// Clean report summary modal with Obsidian + Cyan accents and human-friendly labels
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
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto surface-card p-6 sm:p-7 relative animate-fade-up"
      >
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-white/[0.08]">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-500 dark:text-cyan-400">
              Inspection Report #{report.session_id}
            </div>
            <h2 className="text-lg font-bold tracking-tight mt-0.5">
              Tomato Batch Summary
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {report.scan_mode} &middot; {report.environment} &middot; {report.created_at}
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg surface-subtle text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-5">
          {[
            { label: "Unique Count", val: report.total_count, sub: "100%", dot: "bg-cyan-400" },
            { label: "Marketable", val: counts.ripe, sub: `${pcts.ripe}%`, dot: "bg-emerald-400" },
            { label: "Urgent Sale", val: counts.overripe, sub: `${pcts.overripe}%`, dot: "bg-amber-400" },
            { label: "Spoiled", val: counts.spoiled, sub: `${pcts.spoiled}%`, dot: "bg-rose-500" },
          ].map((k) => (
            <div key={k.label} className="p-3.5 surface-subtle">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <span className={`w-2 h-2 rounded-full ${k.dot}`} />
                <span>{k.label}</span>
              </div>
              <div className="text-2xl font-bold num-mono mt-1">
                {k.val}{" "}
                <span className="text-xs font-normal text-slate-400">({k.sub})</span>
              </div>
            </div>
          ))}
        </div>

        <div className="grid md:grid-cols-12 gap-4 mb-6">
          <div className="md:col-span-7 rounded-xl overflow-hidden bg-obsidian-950 border border-white/[0.08] flex items-center justify-center min-h-[210px] p-2">
            {report.snapshot_url ? (
              <img
                src={report.snapshot_url}
                alt="Inspection frame"
                className="max-h-56 w-auto object-contain rounded-lg"
              />
            ) : (
              <span className="text-xs text-slate-500">No frame preview available</span>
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
                        backgroundColor: "#0f1420",
                        borderColor: "rgba(255,255,255,0.1)",
                        borderRadius: "10px",
                        fontSize: "11px",
                        color: "#f8fafc",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-slate-500">
                  0 tomatoes detected
                </div>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.07] text-[11px]">
              {["unripe", "ripe", "overripe", "spoiled"].map((cls) => (
                <div key={cls} className="flex items-center justify-between gap-2">
                  <span className="capitalize font-semibold">{cls}</span>
                  <span className="text-slate-500 dark:text-slate-400 truncate text-right">
                    {ACTIONS[cls]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200/80 dark:border-white/[0.08]">
          {isSaved ? (
            <span className="text-[11px] text-emerald-500 font-medium">
              Saved to your account history
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                if (onOpenAuthModal) onOpenAuthModal("login");
              }}
              className="text-[11px] text-slate-400 hover:text-cyan-400 inline-flex items-center gap-1.5 transition"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign in to save future reports</span>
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
              <span>Download PDF</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
