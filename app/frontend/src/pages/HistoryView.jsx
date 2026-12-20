import React, { useState } from "react";
import { Download, LogIn, Search } from "lucide-react";

// Inspection Reports tab: shows saved archive when signed in, or clean optional sign-in card for guests
export default function HistoryView({
  user,
  history = [],
  onOpenReportModal,
  onOpenAuthModal,
}) {
  const [modeFilter, setModeFilter] = useState("ALL");
  const [envFilter, setEnvFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  if (!user) {
    return (
      <div className="surface-card p-10 text-center max-w-lg mx-auto my-8 space-y-4">
        <h2 className="text-base font-semibold tracking-tight">
          Saved Inspection History is Optional
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
          You can perform Live Camera, Video Stream, and Still Photo scans right now in Guest Mode and download A4 PDF reports immediately. Sign in only if you want your scan history stored permanently across sessions.
        </p>
        <div className="flex items-center justify-center gap-2.5 pt-2">
          <button
            onClick={() => onOpenAuthModal("login")}
            className="px-4 py-2 btn-primary-clean text-xs inline-flex items-center gap-1.5"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign In</span>
          </button>
          <button
            onClick={() => onOpenAuthModal("register")}
            className="px-4 py-2 btn-secondary-clean text-xs"
          >
            Create Account
          </button>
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
      `#${item.session_id}`.includes(q) ||
      item.created_at.toLowerCase().includes(q) ||
      item.scan_mode.toLowerCase().includes(q) ||
      item.environment.toLowerCase().includes(q);
    return modeOk && envOk && searchOk;
  });

  return (
    <div className="surface-card p-5 sm:p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold">Inspection Archive</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {filtered.length} of {history.length} sessions &middot; Click any row to preview report
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search sessions..."
              className="pl-8 pr-3 py-1.5 rounded-xl text-xs surface-subtle focus:outline-none focus:border-zinc-500"
            />
          </div>

          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl text-xs surface-subtle focus:outline-none"
          >
            <option value="ALL">All Modes</option>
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

      {filtered.length === 0 ? (
        <div className="py-14 text-center text-xs text-zinc-400">
          No matching inspection records.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs num-mono">
            <thead>
              <tr className="border-b border-zinc-200/80 dark:border-white/[0.06] text-zinc-400 font-medium">
                <th className="py-2.5 pr-3">Session</th>
                <th className="py-2.5 px-3">Date &amp; Time</th>
                <th className="py-2.5 px-3">Mode</th>
                <th className="py-2.5 px-3">Setting</th>
                <th className="py-2.5 px-3">Thresh</th>
                <th className="py-2.5 px-3">Total</th>
                <th className="py-2.5 px-3">Unripe</th>
                <th className="py-2.5 px-3">Ripe</th>
                <th className="py-2.5 px-3">Overripe</th>
                <th className="py-2.5 px-3">Spoiled</th>
                <th className="py-2.5 pl-3 text-right">Export</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/60 dark:divide-white/[0.04]">
              {filtered.map((item) => (
                <tr
                  key={item.session_id}
                  onClick={() => onOpenReportModal(item)}
                  className="cursor-pointer hover:bg-zinc-100/80 dark:hover:bg-white/[0.03] transition"
                >
                  <td className="py-3 pr-3 font-semibold">#{item.session_id}</td>
                  <td className="py-3 px-3 text-zinc-500">{item.created_at}</td>
                  <td className="py-3 px-3">{item.scan_mode}</td>
                  <td className="py-3 px-3 text-zinc-500">{item.environment}</td>
                  <td className="py-3 px-3 text-zinc-500">{item.spoiled_threshold}</td>
                  <td className="py-3 px-3 font-semibold">{item.total_count}</td>
                  <td className="py-3 px-3 text-zinc-500">{item.counts.unripe}</td>
                  <td className="py-3 px-3 font-medium">{item.counts.ripe}</td>
                  <td className="py-3 px-3 text-zinc-500">{item.counts.overripe}</td>
                  <td className="py-3 px-3 text-zinc-500">{item.counts.spoiled}</td>
                  <td
                    className="py-3 pl-3 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <a
                      href={item.pdf_download_url}
                      className="px-2.5 py-1 btn-secondary-clean text-[11px] inline-flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" />
                      <span>A4 PDF</span>
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
