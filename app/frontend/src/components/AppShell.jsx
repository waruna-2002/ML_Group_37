import React, { useEffect, useState } from "react";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  FileText,
  Film,
  Image as ImageIcon,
  LayoutGrid,
  LogIn,
  LogOut,
  Maximize2,
  Menu,
  Minimize2,
  Moon,
  QrCode,
  Scan,
  Sun,
  X,
} from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import ConnectPhoneModal from "./ConnectPhoneModal";

// High-contrast Obsidian + Cyan sidebar and compact top header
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
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  };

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

  const isTrained = Boolean(systemInfo?.is_trained);

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-obsidian-950 text-slate-900 dark:text-slate-100">
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Left Collapsible Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 flex flex-col bg-white dark:bg-obsidian-900 border-r border-slate-200/90 dark:border-white/[0.08] transition-all duration-200 ${
          collapsed ? "w-[70px]" : "w-[236px]"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        {/* Brand Header */}
        <div className="h-15 px-4 py-3.5 flex items-center justify-between border-b border-slate-200/80 dark:border-white/[0.07]">
          <button
            onClick={() => handleSelect("dashboard")}
            className="flex items-center gap-2.5 text-left focus:outline-none"
          >
            <div className="w-8 h-8 rounded-xl bg-cyan-400/15 border border-cyan-400/35 text-cyan-500 dark:text-cyan-400 flex items-center justify-center shrink-0">
              <Scan className="w-4 h-4" />
            </div>
            {!collapsed && (
              <div>
                <div className="font-bold text-sm tracking-tight leading-none">
                  TomatoVision
                </div>
                <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                  Quality &amp; Count Studio
                </div>
              </div>
            )}
          </button>

          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:flex w-6 h-6 rounded-md items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            title="Collapse sidebar"
          >
            {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Primary Navigation */}
        <nav className="flex-1 py-4 px-2.5 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelect(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all ${
                  active
                    ? "bg-cyan-400/12 text-cyan-600 dark:text-cyan-300 border border-cyan-400/30 shadow-xs"
                    : "text-slate-500 dark:text-slate-400 border border-transparent hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.04]"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 stroke-[1.9] ${
                    active ? "text-cyan-500 dark:text-cyan-400" : ""
                  }`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Clean Sidebar Utility Footer (Connect Phone QR + Theme + Optional User) */}
        <div className="p-2.5 border-t border-slate-200/80 dark:border-white/[0.07] space-y-1.5">
          <button
            onClick={() => setPhoneModalOpen(true)}
            title="Connect Phone Camera via QR"
            className="w-full flex items-center justify-center gap-2 px-3 py-2 btn-secondary-clean text-xs"
          >
            <QrCode className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-400 shrink-0" />
            {!collapsed && <span>Connect Phone</span>}
          </button>

          <button
            onClick={toggleTheme}
            title="Switch theme"
            className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition"
          >
            {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {!collapsed && <span>{dark ? "Light Theme" : "Dark Theme"}</span>}
          </button>

          {user && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl surface-subtle">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-full bg-cyan-400/20 border border-cyan-400/40 text-cyan-300 font-bold text-xs flex items-center justify-center shrink-0">
                  {user.full_name?.slice(0, 1).toUpperCase() || "U"}
                </div>
                {!collapsed && (
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{user.full_name}</div>
                    <div className="text-[10px] text-emerald-400 truncate">History Active</div>
                  </div>
                )}
              </div>
              <button
                onClick={onLogout}
                title="Sign Out"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 transition shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Uncluttered Top Header */}
        <header className="h-15 px-4 lg:px-8 flex items-center justify-between border-b border-slate-200/80 dark:border-white/[0.07] bg-white/85 dark:bg-obsidian-950/80 backdrop-blur-md sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-lg surface-subtle"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold tracking-tight">
              {navItems.find((n) => n.id === activeView)?.label || "Overview"}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Single Consolidated Status Pill */}
            <div className="flex items-center gap-2 px-3 py-1 rounded-full surface-subtle text-[11px] font-medium text-slate-600 dark:text-slate-300">
              <span
                className={`w-2 h-2 rounded-full ${
                  isTrained ? "bg-emerald-400" : "bg-cyan-400"
                }`}
              />
              <span>{isTrained ? "AI Model Active" : "Demo Preview"}</span>
            </div>

            {/* Presentation Fullscreen Toggle to hide browser tabs during live demo */}
            <button
              onClick={toggleFullscreen}
              title={isFullscreen ? "Exit Fullscreen" : "Fullscreen Demo Mode"}
              className="hidden sm:inline-flex p-2 btn-secondary-clean"
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>

            {/* Single Clean Sign-In Action in Header when Guest */}
            {!user && (
              <button
                onClick={() => onOpenAuthModal("login")}
                className="px-3.5 py-1.5 btn-secondary-clean text-xs inline-flex items-center gap-1.5"
              >
                <LogIn className="w-3.5 h-3.5 text-cyan-400" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1380px] w-full mx-auto animate-fade-up">
          {children}
        </main>
      </div>

      <ConnectPhoneModal
        open={phoneModalOpen}
        onClose={() => setPhoneModalOpen(false)}
        systemInfo={systemInfo}
      />
    </div>
  );
}
