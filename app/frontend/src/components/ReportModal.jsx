import React from "react";
import { Download, LogIn, ShieldCheck, X } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { DOTS, TONES, TOOLTIP_STYLE } from "../theme";

const GRADE_ROWS = [
  {
    key: "unripe",
    code: "G-UNR",
    label: "Unripe",
    spec: "Green / Breaker",
    action: "Hold on vine or controlled ripening",
  },
  {
    key: "ripe",
    code: "G-RPE",
    label: "Ripe",
    spec: "Grade A Marketable",
    action: "Approve for fresh retail packing",
  },
  {
    key: "overripe",
    code: "G-OVR",
    label: "Overripe",
    spec: "Soft / Peak Red",
    action: "Priority local sale or paste processing",
  },
  {
    key: "spoiled",
    code: "G-SPL",
    label: "Spoiled",
    spec: "Rot / Defect Reject",
    action: "Isolate immediately from lot",
  },
];

function computeLotDisposition(total, ripePct, spoiledPct) {
  if (total <= 0) {
    return {
      badge: "NO FRUIT DETECTED",
      disposition: "Re-Inspect Lot",
      tone: "bg-sidebar text-muted border-line",
    };
  }
  if (spoiledPct >= 15) {
    return {
      badge: "HOLD - HIGH DEFECT",
      disposition: "Quarantine & Re-Sort",
      tone: "bg-defect/15 text-defect dark:text-coral border-defect/40",
    };
  }
  if (ripePct >= 65 && spoiledPct < 5) {
    return {
      badge: "GRADE A - EXPORT READY",
      disposition: "Approve for Dispatch",
      tone: "bg-healthy/15 text-healthy border-healthy/35",
    };
  }
  return {
    badge: "GRADE B - SORT REQUIRED",
    disposition: "Sort Before Packing",
    tone: "bg-warn/15 text-warn border-warn/35",
  };
}

// Industry-level Quality Assurance Certificate preview modal shown after each scan
export default function ReportModal({ report, onClose, onOpenAuthModal }) {
  if (!report) return null;

  const counts = report.counts || { unripe: 0, ripe: 0, overripe: 0, spoiled: 0 };
  const pcts = report.percentages || { unripe: 0, ripe: 0, overripe: 0, spoiled: 0 };
  const isSaved = report.saved_to_history !== false;
  const total = report.total_count || 0;
  const lot = computeLotDisposition(total, Number(pcts.ripe) || 0, Number(pcts.spoiled) || 0);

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
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto surface-card p-6 sm:p-7 relative animate-modal-in"
      >
        {/* Commercial Certificate Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-line">
          <div className="flex items-start gap-3">
            <img
              src="/logo.png"
              alt="TomatoVision"
              className="w-10 h-10 object-contain shrink-0 mt-0.5"
            />
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-muted">
                Document Ref: TV-QA-{report.session_id}
              </div>
              <h2 className="text-lg font-bold tracking-tight mt-0.5">
                Quality Assurance &amp; Grading Certificate
              </h2>
              <p className="text-xs text-muted mt-0.5">
                {report.scan_mode} &middot; {report.environment} &middot; {report.created_at}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold tracking-wide ${lot.tone}`}>
              {lot.badge}
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg surface-subtle text-muted hover:text-ink"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Executive KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-5">
          {[
            { label: "Total Counted", val: total, sub: "100%", bar: "bg-ink" },
            { label: "Marketable Grade A", val: counts.ripe, sub: `${pcts.ripe}%`, bar: "bg-healthy" },
            { label: "Urgent Processing", val: counts.overripe, sub: `${pcts.overripe}%`, bar: "bg-warn" },
            { label: "Defect Rejects", val: counts.spoiled, sub: `${pcts.spoiled}%`, bar: "bg-defect" },
          ].map((k) => (
            <div key={k.label} className="p-3.5 surface-subtle relative overflow-hidden">
              <div className={`absolute top-0 left-0 right-0 h-[2px] ${k.bar}`} />
              <div className="text-[11px] text-muted">{k.label}</div>
              <div className="text-2xl font-bold num-mono mt-1">
                {k.val}{" "}
                <span className="text-xs font-normal text-muted">({k.sub})</span>
              </div>
            </div>
          ))}
        </div>

        {/* Grading Schedule Table */}
        <div className="overflow-x-auto mb-5 rounded-xl border border-line">
          <table className="w-full text-left text-xs num-mono">
            <thead>
              <tr className="bg-sidebar border-b border-line text-muted font-semibold">
                <th className="py-2.5 px-3">Code</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3 text-center">Count</th>
                <th className="py-2.5 px-3 text-center">Share</th>
                <th className="py-2.5 px-3">Specification</th>
                <th className="py-2.5 px-3">Packinghouse Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {GRADE_ROWS.map((row) => (
                <tr key={row.key}>
                  <td className="py-2 px-3 font-semibold text-muted">{row.code}</td>
                  <td className="py-2 px-3 font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${DOTS[row.key]}`} />
                      {row.label}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-center font-semibold">{counts[row.key] || 0}</td>
                  <td className="py-2 px-3 text-center text-muted">{pcts[row.key] || 0}%</td>
                  <td className="py-2 px-3 text-muted">{row.spec}</td>
                  <td className="py-2 px-3 text-ink">{row.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Evidence Frame & Share Chart */}
        <div className="grid md:grid-cols-12 gap-4 mb-5">
          <div className="md:col-span-7 rounded-xl overflow-hidden bg-black border border-line flex items-center justify-center min-h-[200px] p-2">
            {report.snapshot_url ? (
              <img
                src={report.snapshot_url}
                alt="Inspection evidence frame"
                className="max-h-52 w-auto object-contain rounded-lg"
              />
            ) : (
              <span className="text-xs text-muted">No visual evidence frame captured</span>
            )}
          </div>

          <div className="md:col-span-5 surface-subtle p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs font-semibold mb-1">
              <span>Grade Share</span>
              <span className="text-[11px] font-medium text-muted inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-healthy" />
                {lot.disposition}
              </span>
            </div>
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
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-muted">
                  0 tomatoes detected
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-line">
          {isSaved ? (
            <span className="text-[11px] text-healthy font-medium">
              Saved to your QA report history
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                if (onOpenAuthModal) onOpenAuthModal("login");
              }}
              className="text-[11px] text-muted hover:text-ink inline-flex items-center gap-1.5 transition"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign in to archive future QA certificates</span>
            </button>
          )}

          <div className="flex items-center gap-2.5">
            <button onClick={onClose} className="px-4 py-2 btn-secondary-clean text-xs">
              Close
            </button>
            <a
              href={report.pdf_download_url}
              className="px-4 py-2 btn-healthy text-xs inline-flex items-center gap-2"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download A4 QA Certificate (PDF)</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
