import React, { useCallback, useEffect, useState } from "react";
import AppShell from "./components/AppShell";
import ReportModal from "./components/ReportModal";
import AuthPage from "./pages/AuthPage";
import DashboardView from "./pages/DashboardView";
import HistoryView from "./pages/HistoryView";
import LandingPage from "./pages/LandingPage";
import VisionStudioView from "./pages/VisionStudioView";

// Map browser pathname to internal SPA view identifier
function resolveInitialView(pathname) {
  if (pathname === "/login") return "auth-login";
  if (pathname === "/register") return "auth-register";
  if (pathname === "/dashboard") return "dashboard";
  if (pathname === "/history") return "history";
  if (pathname === "/studio" || pathname === "/scanner") return "studio-live";
  return "landing";
}

// Root SPA controller connecting Landing, Auth, Dashboard, Vision Studio, and Report Modal
export default function App() {
  const [view, setView] = useState(() => resolveInitialView(window.location.pathname));
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [systemInfo, setSystemInfo] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [modalReport, setModalReport] = useState(null);

  const fetchDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard");
      if (res.ok) {
        const data = await res.json();
        setDashboard(data);
      }
    } catch (_err) {
      // Ignore offline transient fetch failure
    }
  }, []);

  useEffect(() => {
    async function hydrateSession() {
      try {
        const [sysRes, authRes] = await Promise.all([
          fetch("/api/system/info"),
          fetch("/api/auth/me"),
        ]);
        if (sysRes.ok) setSystemInfo(await sysRes.json());
        if (authRes.ok) {
          const authData = await authRes.json();
          if (authData.authenticated && authData.user) {
            setUser(authData.user);
            await fetchDashboard();
            if (window.location.pathname === "/login" || window.location.pathname === "/register") {
              setView("dashboard");
              window.history.replaceState({}, "", "/dashboard");
            }
          }
        }
      } finally {
        setBooting(false);
      }
    }
    hydrateSession();
  }, [fetchDashboard]);

  const navigate = (nextView) => {
    setView(nextView);
    const urlMap = {
      landing: "/",
      "auth-login": "/login",
      "auth-register": "/register",
      dashboard: "/dashboard",
      "studio-live": "/studio",
      "studio-video": "/studio",
      "studio-photo": "/studio",
      history: "/history",
    };
    const targetUrl = urlMap[nextView] || "/";
    if (window.location.pathname !== targetUrl) {
      window.history.pushState({}, "", targetUrl);
    }
  };

  const handleAuthSuccess = async (loggedInUser) => {
    setUser(loggedInUser);
    await fetchDashboard();
    navigate("dashboard");
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setDashboard(null);
    navigate("landing");
  };

  const handleReportGenerated = async (report) => {
    setModalReport(report);
    await fetchDashboard();
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-obsidian-950 text-slate-500 text-xs font-semibold">
        Initializing TomatoVision AI Studio...
      </div>
    );
  }

  // Public Hero Landing View
  if (view === "landing") {
    return (
      <LandingPage
        user={user}
        onOpenStudio={() => navigate("dashboard")}
        onOpenAuth={(tab) => navigate(tab === "register" ? "auth-register" : "auth-login")}
      />
    );
  }

  // Unauthenticated views redirect to Glass Auth Screen
  if (!user || view === "auth-login" || view === "auth-register") {
    return (
      <AuthPage
        initialTab={view === "auth-register" ? "register" : "login"}
        onSuccess={handleAuthSuccess}
        onBackToLanding={() => navigate("landing")}
      />
    );
  }

  const studioMode =
    view === "studio-video" ? "video" : view === "studio-photo" ? "photo" : "live";

  return (
    <>
      <AppShell
        user={user}
        activeView={view}
        onNavigate={navigate}
        onLogout={handleLogout}
        systemInfo={systemInfo}
      >
        {view === "dashboard" && (
          <DashboardView
            dashboard={dashboard}
            onNavigate={navigate}
            onOpenReportModal={(rep) => setModalReport(rep)}
          />
        )}

        {view.startsWith("studio-") && (
          <VisionStudioView
            mode={studioMode}
            onModeChange={(m) => navigate(`studio-${m}`)}
            defaultThreshold={systemInfo?.default_threshold || 0.35}
            onReportGenerated={handleReportGenerated}
          />
        )}

        {view === "history" && (
          <HistoryView
            history={dashboard?.history || []}
            onOpenReportModal={(rep) => setModalReport(rep)}
          />
        )}
      </AppShell>

      <ReportModal report={modalReport} onClose={() => setModalReport(null)} />
    </>
  );
}
