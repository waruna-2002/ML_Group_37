import React, { useState } from "react";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  Film,
  Image as ImageIcon,
  LayoutGrid,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Plus,
  Scan,
  Sun,
  X,
} from "lucide-react";
import { useTheme } from "../context/ThemeContext";

// Minimalist monochrome sidebar supporting both Guest one-off mode and Logged-In history mode
export default function AppShell({
  user,
  activeView,
  onNavigate,
  onOpenAuthModal,
  onLogout,
  systemInfo,
  children,
}) {
  const { dark, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const navItems = [
    { id: "dashboard", label: "Overview", icon: LayoutGrid },
    { id: "studio-live", label: "Live Camera", icon: Camera },
    { id: "studio-video", label: "Video Stream", icon: Film },
    { id: "studio-photo", label: "Still Photo", icon: ImageIcon },
    { id: "history", label: "Reports", icon: FileText },
  ];

  const handleSelect = (id) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const copyWifiUrl = () => {
    if (systemInfo?.mobile_url && navigator.clipboard) {
      navigator.clipboard.writeText(systemInfo.mobile_url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  const isTrained = Boolean(systemInfo?.is_trained);

  return (
    <div className="min-h-screen flex bg-zinc-50 dark:bg-carbon-950 text-zinc-900 dark:text-zinc-100">
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Slim Monochrome Left Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 flex flex-col bg-white dark:bg-carbon-950 border-r border-zinc-200/85 dark:border-white/[0.07] transition-all duration-200 ${
          collapsed ? "w-[68px]" : "w-[236px]"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        <div className="h-14 px-4 flex items-center justify-between border-b border-zinc-200/80 dark:border-white/[0.06]">
          <button
            onClick={() => handleSelect("dashboard")}
            className="flex items-center gap-2.5 text-left focus:outline-none"
          >
            <div className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 flex items-center justify-center shrink-0">
              <Scan className="w-4 h-4" />
            </div>
            {!collapsed && (
              <div>
                <div className="font-semibold text-sm tracking-tight leading-none">
                  TomatoVision
                </div>
                <div className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-1">
                  ML_Group_37
                </div>
              </div>
            )}
          </button>

          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:flex w-6 h-6 rounded-md items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
            title="Collapse sidebar"
          >
            {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1 text-zinc-400 hover:text-zinc-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 py-4 px-2.5 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelect(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors ${
                  active
                    ? "bg-zinc-900 text-white dark:bg-white/[0.09] dark:text-white"
                    : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.04]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0 stroke-[1.8]" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}

          {!collapsed && systemInfo?.mobile_url && (
            <div className="mt-6 mx-0.5 p-3 surface-subtle">
              <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                <span>Phone Camera URL</span>
                <button
                  onClick={copyWifiUrl}
                  className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-200 hover:underline"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <div className="text-[11px] font-mono text-zinc-400 dark:text-zinc-500 truncate">
                {systemInfo.mobile_url}
              </div>
            </div>
          )}
        </nav>

        {/* Bottom Appearance & Optional History Account Footer */}
        <div className="p-2.5 border-t border-zinc-200/80 dark:border-white/[0.06] space-y-1.5">
          <button
            onClick={toggleTheme}
            className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.05] transition"
          >
            {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {!collapsed && <span>{dark ? "Light Appearance" : "Dark Appearance"}</span>}
          </button>

          {user ? (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl surface-subtle">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-full bg-zinc-900 dark:bg-zinc-200 text-white dark:text-zinc-950 font-semibold text-xs flex items-center justify-center shrink-0">
                  {user.full_name?.slice(0, 1).toUpperCase() || "U"}
                </div>
                {!collapsed && (
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate">{user.full_name}</div>
                    <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                      History Sync On
                    </div>
                  </div>
                )}
              </div>
              <button
                onClick={onLogout}
                title="Sign Out to Guest Mode"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => onOpenAuthModal("login")}
              title="Sign in to save inspection history"
              className="w-full flex items-center justify-center gap-2 px-3 py-2 btn-secondary-clean text-xs"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              {!collapsed && <span>Sign In for History</span>}
            </button>
          )}
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 px-4 lg:px-8 flex items-center justify-between border-b border-zinc-200/80 dark:border-white/[0.06] bg-white/80 dark:bg-carbon-950/80 backdrop-blur-md sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-lg surface-subtle"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-sm font-semibold tracking-tight">
              {navItems.find((n) => n.id === activeView)?.label || "Console"}
            </h1>
            {!user && (
              <span className="hidden sm:inline-flex px-2 py-0.5 rounded-md surface-subtle text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                Guest Mode
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full surface-subtle text-[11px] text-zinc-500 dark:text-zinc-400">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isTrained ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              <span>{isTrained ? "Trained Model Active" : "Preview Mode (Untrained)"}</span>
            </div>

            {!user && (
              <button
                onClick={() => onOpenAuthModal("login")}
                className="px-3 py-1.5 btn-secondary-clean text-xs inline-flex items-center gap-1.5"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}

            {!activeView.startsWith("studio-") && (
              <button
                onClick={() => handleSelect("studio-live")}
                className="px-3 py-1.5 btn-primary-clean text-xs inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Scan</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1400px] w-full mx-auto animate-fade-up">
          {children}
        </main>
      </div>
    </div>
  );
}
