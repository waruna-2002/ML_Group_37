import React, { useState } from "react";
import { Download, Eye, Filter, Search } from "lucide-react";

// Dedicated searchable and filterable inspection report archive page
export default function HistoryView({ history = [], onOpenReportModal }) {
  const [modeFilter, setModeFilter] = useState("ALL");
  const [envFilter, setEnvFilter] = useState("ALL");
  const [search, setSearch] = useState("");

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
    <div className="glass-card p-5 sm:p-6 space-y-5">
      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-extrabold">Saved Inspection Reports Archive</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Showing {filtered.length} of {history.length} recorded tomato inspections
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, date, mode..."
              className="pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-obsidian-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-obsidian-800 border border-slate-200 dark:border-slate-700 focus:outline-none"
            >
              <option value="ALL">All Modes</option>
              <option value="Live Camera">Live Camera</option>
              <option value="Uploaded Video">Uploaded Video</option>
              <option value="Uploaded Photo">Uploaded Photo</option>
            </select>
          </div>

          <select
            value={envFilter}
            onChange={(e) => setEnvFilter(e.target.value)}
            className="px-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-obsidian-800 border border-slate-200 dark:border-slate-700 focus:outline-none"
          >
            <option value="ALL">All Environments</option>
            <option value="Farm">Farm / On-Vine</option>
            <option value="Harvested">Harvested Batch</option>
          </select>
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="py-14 text-center text-xs text-slate-400">
          No matching inspection records found.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase">
                <th className="py-3 pr-3">ID</th>
                <th className="py-3 px-3">Timestamp</th>
                <th className="py-3 px-3">Input Mode</th>
                <th className="py-3 px-3">Environment</th>
                <th className="py-3 px-3">Threshold</th>
                <th className="py-3 px-3">Total</th>
                <th className="py-3 px-3">Unripe</th>
                <th className="py-3 px-3">Ripe</th>
                <th className="py-3 px-3">Overripe</th>
                <th className="py-3 px-3">Spoiled</th>
                <th className="py-3 pl-3 text-right">Report</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
              {filtered.map((item) => (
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
                  <td className="py-3 px-3 font-mono">{item.spoiled_threshold}</td>
                  <td className="py-3 px-3 font-extrabold text-sm">{item.total_count}</td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 font-bold">
                      {item.counts.unripe}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-500 font-bold">
                      {item.counts.ripe}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 font-bold">
                      {item.counts.overripe}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-500 font-bold">
                      {item.counts.spoiled}
                    </span>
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
                        <span>A4 PDF</span>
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
  );
}
