import React, { useState } from "react";
import { Download, FileText, LogIn, Search } from "lucide-react";

// Clean Midnight Fern reports page displaying active session or saved account inspections
export default function HistoryView({
  user,
  history = [],
  onOpenReportModal,
  onOpenAuthModal,
  onStartScan,
}) {
  const [modeFilter, setModeFilter] = useState("ALL");
  const [envFilter, setEnvFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  if (history.length === 0) {
    return (
      <div className="surface-card p-10 text-center max-w-lg mx-auto my-8 space-y-4">
        <div className="w-11 h-11 rounded-2xl bg-fern-800/50 border border-fern-400/30 text-fern-600 dark:text-fern-400 flex items-center justify-center mx-auto">
          <FileText className="w-5 h-5" />
        </div>
        <h2 className="text-base font-semibold tracking-tight">
          No inspection reports yet
        </h2>
        <p className="text-xs text-fern-600 dark:text-fern-400 leading-relaxed">
          {user
            ? "Run a Live Camera, Video, or Photo scan to save downloadable A4 PDF reports to your account."
            : "Start a scan to download one-off PDF reports immediately, or sign in if you want your report history saved across visits."}
        </p>
        <div className="flex items-center justify-center gap-2.5 pt-1">
          <button onClick={onStartScan} className="px-4 py-2 btn-primary-clean text-xs">
            Start Scan
          </button>
          {!user && (
            <button
              onClick={() => onOpenAuthModal("login")}
              className="px-4 py-2 btn-secondary-clean text-xs inline-flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5 text-fern-600 dark:text-fern-400" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const filtered = history.filter((item) => {
    const modeOk = modeFilter === "ALL" || item.scan_mode === modeFilter;
    const envOk = envFilter === "ALL" || item.environment.includes(envFilter);
    const q = search.trim().toLowerCase();
    const searchOk =
      !q ||
      `#${item.session_id}`.toLowerCase().includes(q) ||
      item.created_at.toLowerCase().includes(q) ||
      item.scan_mode.toLowerCase().includes(q) ||
      item.environment.toLowerCase().includes(q);
    return modeOk && envOk && searchOk;
  });

  return (
    <div className="surface-card p-5 sm:p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold">Inspection Reports</h2>
          <p className="text-xs text-fern-600 dark:text-fern-400">
            {filtered.length} of {history.length} reports &middot; Click any row to preview summary
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-fern-600 dark:text-fern-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reports..."
              className="pl-8 pr-3 py-1.5 rounded-xl text-xs surface-subtle focus:outline-none focus:border-fern-400"
            />
          </div>

          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl text-xs surface-subtle focus:outline-none"
          >
            <option value="ALL">All Sources</option>
            <option value="Live Camera">Live Camera</option>
            <option value="Uploaded Video">Uploaded Video</option>
            <option value="Uploaded Photo">Uploaded Photo</option>
          </select>

          <select
            value={envFilter}
            onChange={(e) => setEnvFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl text-xs surface-subtle focus:outline-none"
          >
            <option value="ALL">All Settings</option>
            <option value="Farm">Farm / On-Vine</option>
            <option value="Harvested">Harvested Batch</option>
          </select>
        </div>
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
              <th className="py-2.5 px-3">Unripe</th>
              <th className="py-2.5 px-3">Ripe</th>
              <th className="py-2.5 px-3">Overripe</th>
              <th className="py-2.5 px-3">Spoiled</th>
              <th className="py-2.5 pl-3 text-right">PDF</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-fern-400/20 dark:divide-fern-400/10">
            {filtered.map((item) => (
              <tr
                key={item.session_id}
                onClick={() => onOpenReportModal(item)}
                className="cursor-pointer hover:bg-fern-100/80 dark:hover:bg-fern-800/30 transition"
              >
                <td className="py-3 pr-3 font-semibold text-fern-800 dark:text-fern-100">
                  #{item.session_id}
                </td>
                <td className="py-3 px-3 text-fern-600 dark:text-fern-400">{item.created_at}</td>
                <td className="py-3 px-3">{item.scan_mode}</td>
                <td className="py-3 px-3 text-fern-600 dark:text-fern-400">{item.environment}</td>
                <td className="py-3 px-3 font-bold">{item.total_count}</td>
                <td className="py-3 px-3 text-fern-600 dark:text-fern-400">{item.counts.unripe}</td>
                <td className="py-3 px-3 font-semibold text-fern-800 dark:text-fern-400">
                  {item.counts.ripe}
                </td>
                <td className="py-3 px-3 text-fern-600 dark:text-fern-400">{item.counts.overripe}</td>
                <td className="py-3 px-3 text-fern-600 dark:text-fern-400">{item.counts.spoiled}</td>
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
  );
}
