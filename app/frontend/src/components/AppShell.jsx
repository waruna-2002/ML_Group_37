import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  FileText,
  Film,
  Image as ImageIcon,
  LogIn,
  LogOut,
  Maximize2,
  Menu,
  Minimize2,
  Moon,
  QrCode,
  Sun,
  X,
} from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import ConnectPhoneModal from "./ConnectPhoneModal";

const NAV_ITEMS = [
  { id: "studio-live", label: "Live Camera", icon: Camera },
  { id: "studio-video", label: "Video Stream", icon: Film },
  { id: "studio-photo", label: "Still Photo", icon: ImageIcon },
  { id: "history", label: "Reports", icon: FileText },
];

// Minimal icon-only left rail, clean top bar, and animated vertical right page title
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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const currentLabel =
    NAV_ITEMS.find((n) => n.id === activeView)?.label || "Live Camera";

  // Track outgoing and incoming vertical page title for top-to-bottom swap animation
  const [titleState, setTitleState] = useState({
    current: currentLabel,
    outgoing: null,
    seq: 0,
  });
  const exitTimerRef = useRef(null);

  useEffect(() => {
    setTitleState((prev) => {
      if (prev.current === currentLabel) return prev;
      return {
        current: currentLabel,
        outgoing: prev.current,
        seq: prev.seq + 1,
      };
    });

    if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    exitTimerRef.current = setTimeout(() => {
      setTitleState((prev) => ({ ...prev, outgoing: null }));
    }, 420);

    return () => {
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    };
  }, [currentLabel]);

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

  const handleSelect = (id) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const isTrained = Boolean(systemInfo?.is_trained);

  return (
    <div className="min-h-screen flex bg-page text-ink">
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
        />
      )}

      {/* Left Icon-Only Rail (Desktop) + Labeled Drawer (Mobile) */}
      <aside
        className={`fixed lg:sticky lg:top-0 inset-y-0 left-0 z-50 h-screen flex flex-col bg-sidebar border-r border-line transition-transform duration-200 w-[220px] lg:w-[68px] shrink-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        {/* Brand Logo */}
        <div className="h-14 px-4 lg:px-0 flex items-center justify-between lg:justify-center border-b border-line">
          <button
            onClick={() => handleSelect("studio-live")}
            className="group relative flex items-center gap-2.5 focus:outline-none"
          >
            <img
              src="/logo.png"
              alt="TomatoVision"
              className="w-8 h-8 object-contain shrink-0 transition-transform duration-200 group-hover:scale-105"
            />
            <span className="lg:hidden font-semibold text-sm tracking-tight">
              TomatoVision
            </span>
            <span className="hidden lg:block pointer-events-none absolute left-full ml-3.5 px-2.5 py-1 rounded-lg bg-card border border-line text-xs font-medium text-ink whitespace-nowrap shadow-lg opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 z-50">
              TomatoVision
            </span>
          </button>

          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1 text-muted hover:text-ink"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Primary Navigation Icons with Hover Tooltips */}
        <nav className="flex-1 py-4 px-2.5 flex flex-col items-stretch lg:items-center gap-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelect(item.id)}
                className={`group relative w-full lg:w-11 lg:h-11 flex items-center lg:justify-center gap-3 px-3 lg:px-0 py-2.5 lg:py-0 rounded-xl text-[13px] font-medium transition-all ${
                  active
                    ? "bg-navbg text-navtext font-semibold"
                    : "text-muted hover:text-ink hover:bg-card"
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0 stroke-[1.9]" />
                <span className="lg:hidden truncate">{item.label}</span>

                {/* Desktop Hover Tooltip */}
                <span className="hidden lg:block pointer-events-none absolute left-full ml-3.5 px-2.5 py-1 rounded-lg bg-card border border-line text-xs font-medium text-ink whitespace-nowrap shadow-lg opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 z-50">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Utility Icons with Hover Tooltips */}
        <div className="p-2.5 border-t border-line flex flex-col items-stretch lg:items-center gap-1.5">
          <button
            onClick={() => setPhoneModalOpen(true)}
            className="group relative w-full lg:w-11 lg:h-11 flex items-center lg:justify-center gap-3 px-3 lg:px-0 py-2 lg:py-0 rounded-xl text-xs font-medium text-muted hover:text-ink hover:bg-card transition"
          >
            <QrCode className="w-[18px] h-[18px] shrink-0" />
            <span className="lg:hidden">Connect Phone</span>
            <span className="hidden lg:block pointer-events-none absolute left-full ml-3.5 px-2.5 py-1 rounded-lg bg-card border border-line text-xs font-medium text-ink whitespace-nowrap shadow-lg opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 z-50">
              Connect Phone
            </span>
          </button>

          <button
            onClick={toggleTheme}
            className="group relative w-full lg:w-11 lg:h-11 flex items-center lg:justify-center gap-3 px-3 lg:px-0 py-2 lg:py-0 rounded-xl text-xs font-medium text-muted hover:text-ink hover:bg-card transition"
          >
            {dark ? (
              <Sun className="w-[18px] h-[18px] shrink-0" />
            ) : (
              <Moon className="w-[18px] h-[18px] shrink-0" />
            )}
            <span className="lg:hidden">{dark ? "Light Theme" : "Dark Theme"}</span>
            <span className="hidden lg:block pointer-events-none absolute left-full ml-3.5 px-2.5 py-1 rounded-lg bg-card border border-line text-xs font-medium text-ink whitespace-nowrap shadow-lg opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 z-50">
              {dark ? "Light Theme" : "Dark Theme"}
            </span>
          </button>

          {user && (
            <button
              onClick={onLogout}
              className="group relative w-full lg:w-11 lg:h-11 flex items-center lg:justify-center gap-3 px-3 lg:px-0 py-2 lg:py-0 rounded-xl text-xs font-medium text-muted hover:text-ink hover:bg-card transition"
            >
              <div className="w-7 h-7 rounded-full bg-navbg text-navtext font-bold text-xs flex items-center justify-center shrink-0">
                {user.full_name?.slice(0, 1).toUpperCase() || "U"}
              </div>
              <span className="lg:hidden truncate flex-1 text-left">
                {user.full_name}
              </span>
              <LogOut className="w-3.5 h-3.5 lg:hidden shrink-0" />
              <span className="hidden lg:block pointer-events-none absolute left-full ml-3.5 px-2.5 py-1 rounded-lg bg-card border border-line text-xs font-medium text-ink whitespace-nowrap shadow-lg opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 z-50">
                Sign Out ({user.full_name})
              </span>
            </button>
          )}
        </div>
      </aside>

      {/* Center Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 px-4 lg:px-8 flex items-center justify-between border-b border-line bg-page/90 backdrop-blur-xl sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-lg surface-subtle"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="lg:hidden text-sm font-semibold tracking-tight">
              {currentLabel}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Single model status pill */}
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-sidebar border border-line text-[11px] font-medium text-ink">
              <span
                className={`w-2 h-2 rounded-full ${isTrained ? "bg-healthy" : "bg-warn"}`}
              />
              <span>{isTrained ? "AI Model Active" : "Demo Preview"}</span>
            </div>

            {/* Presentation fullscreen toggle */}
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

            {!user && (
              <button
                onClick={() => onOpenAuthModal("login")}
                className="px-3.5 py-1.5 btn-secondary-clean text-xs inline-flex items-center gap-1.5"
              >
                <LogIn className="w-3.5 h-3.5 text-muted" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </header>

        <main
          key={activeView}
          className="flex-1 p-4 lg:p-8 max-w-[1380px] w-full mx-auto animate-fade-up"
        >
          {children}
        </main>
      </div>

      {/* Right Vertical Active Page Title Rail with Top-to-Bottom Swap Animation */}
      <aside
        aria-hidden="true"
        className="hidden lg:flex sticky top-0 h-screen w-12 shrink-0 border-l border-line bg-sidebar/60 flex-col items-center justify-center relative overflow-hidden select-none"
      >
        <div className="w-[1px] h-12 bg-line mb-6 shrink-0" />

        <div className="relative flex-1 w-full flex items-center justify-center overflow-hidden">
          {titleState.outgoing && (
            <div
              key={`out-${titleState.seq}`}
              className="absolute inset-0 flex items-center justify-center animate-vtitle-out"
            >
              <span
                className="text-[11px] font-semibold uppercase tracking-[0.34em] text-muted whitespace-nowrap"
                style={{ writingMode: "vertical-rl" }}
              >
                {titleState.outgoing}
              </span>
            </div>
          )}

          <div
            key={`in-${titleState.seq}`}
            className="absolute inset-0 flex items-center justify-center animate-vtitle-in"
          >
            <span
              className="text-[11px] font-semibold uppercase tracking-[0.34em] text-ink whitespace-nowrap"
              style={{ writingMode: "vertical-rl" }}
            >
              {titleState.current}
            </span>
          </div>
        </div>

        <div className="mt-6 flex flex-col items-center gap-3 shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-brand" />
          <div className="w-[1px] h-12 bg-line" />
        </div>
      </aside>

      <ConnectPhoneModal
        open={phoneModalOpen}
        onClose={() => setPhoneModalOpen(false)}
        systemInfo={systemInfo}
      />
    </div>
  );
}
