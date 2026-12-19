import React, { useState } from "react";
import {
  Activity,
  Camera,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileText,
  Film,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Smartphone,
  Sun,
  X,
} from "lucide-react";
import { useTheme } from "../context/ThemeContext";

// Collapsible left sidebar layout with responsive mobile drawer and Dark/Light switch
export default function AppShell({
  user,
  activeView,
  onNavigate,
  onLogout,
  systemInfo,
  children,
}) {
  const { dark, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const navItems = [
    { id: "dashboard", label: "Analytics Overview", icon: LayoutDashboard },
    { id: "studio-live", label: "Live Camera Studio", icon: Camera },
    { id: "studio-video", label: "Video Stream Lab", icon: Film },
    { id: "studio-photo", label: "Photo & Grad-CAM", icon: ImageIcon },
    { id: "history", label: "Inspection Reports", icon: FileText },
  ];

  const handleSelect = (id) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const copyWifiUrl = () => {
    if (systemInfo?.mobile_url && navigator.clipboard) {
      navigator.clipboard.writeText(systemInfo.mobile_url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const isTrained = Boolean(systemInfo?.is_trained);

  return (
    <div className="min-h-screen flex bg-slate-100 dark:bg-obsidian-950 text-slate-900 dark:text-slate-100">
      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Left Collapsible Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 flex flex-col glass-panel border-r border-slate-200/80 dark:border-slate-800/80 transition-all duration-300 ${
          collapsed ? "w-20" : "w-72"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800/80">
          <button
            onClick={() => handleSelect("landing")}
            className="flex items-center gap-3 text-left focus:outline-none"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-rose-500 flex items-center justify-center shadow-lg shadow-emerald-500/20 shrink-0">
              <Activity className="w-5 h-5 text-white" />
            </div>
            {!collapsed && (
              <div>
                <div className="font-bold tracking-tight text-base leading-tight">
                  TomatoVision
                </div>
                <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  AI Grading Studio | Group 37
                </div>
              </div>
            )}
          </button>

          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:flex w-7 h-7 rounded-lg items-center justify-center text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
            title="Toggle sidebar width"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>

          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Menu */}
        <nav className="flex-1 py-5 px-3 space-y-1.5 overflow-y-auto">
          {!collapsed && (
            <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Workspace Modules
            </div>
          )}
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelect(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? "bg-gradient-to-r from-emerald-500/20 to-teal-500/10 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                <Icon
                  className={`w-5 h-5 shrink-0 ${
                    active ? "text-emerald-500 dark:text-emerald-400" : ""
                  }`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}

          {/* Mobile Phone Wi-Fi HTTPS Quick Connect Card */}
          {!collapsed && systemInfo?.mobile_url && (
            <div className="mt-6 mx-1 p-3.5 rounded-xl bg-slate-100/90 dark:bg-obsidian-800/80 border border-slate-200 dark:border-slate-700/70">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                <Smartphone className="w-3.5 h-3.5 text-emerald-500" />
                <span>Mobile Camera Link</span>
              </div>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all mb-2">
                {systemInfo.mobile_url}
              </div>
              <button
                onClick={copyWifiUrl}
                className="w-full py-1.5 px-2.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition"
              >
                {copied ? "Copied Wi-Fi Link" : "Copy Phone URL"}
              </button>
            </div>
          )}
        </nav>

        {/* Bottom User Profile & Theme Footer */}
        <div className="p-3 border-t border-slate-200/70 dark:border-slate-800/80 space-y-2">
          <button
            onClick={toggleTheme}
            className="w-full flex items-center justify-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-200/70 dark:bg-obsidian-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300/70 dark:hover:bg-slate-700 transition"
          >
            {dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
            {!collapsed && <span>{dark ? "Switch to Light Mode" : "Switch to Dark Studio"}</span>}
          </button>

          {user && (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-slate-100 dark:bg-obsidian-800/60">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-400 text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {user.full_name?.slice(0, 1).toUpperCase() || "U"}
                </div>
                {!collapsed && (
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{user.full_name}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {user.email}
                    </div>
                  </div>
                )}
              </div>
              <button
                onClick={onLogout}
                title="Sign Out"
                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 transition shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Glass Status Header */}
        <header className="h-16 px-4 lg:px-8 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800/80 bg-white/75 dark:bg-obsidian-900/60 backdrop-blur-md sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-200/70 dark:bg-obsidian-800 text-slate-700 dark:text-slate-200"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-base lg:text-lg font-bold tracking-tight">
                {navItems.find((n) => n.id === activeView)?.label || "Vision Workspace"}
              </h1>
              <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400">
                SLTC CCS4340 Machine Learning | YOLOv8 + ByteTrack + Deep CNN Pipeline
              </p>
            </div>
          </div>

          {/* Engine Live Status Badge */}
          <div className="flex items-center gap-2.5">
            <div
              className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                isTrained
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-300"
                  : "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300"
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span className="hidden md:inline">
                {systemInfo?.model_status || "Connecting AI Engine..."}
              </span>
              <span className="md:hidden">{isTrained ? "Trained AI" : "Preview Mode"}</span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-7 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
