import React, { useCallback, useEffect, useState } from "react";
import AppShell from "./components/AppShell";
import IntroSplash from "./components/IntroSplash";
import ReportModal from "./components/ReportModal";
import AuthPage from "./pages/AuthPage";
import DashboardView from "./pages/DashboardView";
import HistoryView from "./pages/HistoryView";
import VisionStudioView from "./pages/VisionStudioView";

// Map URL path directly to workspace view (no public landing page)
function resolveWorkspaceView(pathname) {
  if (pathname === "/history") return "history";
  if (pathname === "/studio" || pathname === "/scanner") return "studio-live";
  return "dashboard";
}

// Root SPA: plays smooth IntroSplash -> Minimalist Login -> Clean Monochrome Dashboard
export default function App() {
  const [view, setView] = useState(() => resolveWorkspaceView(window.location.pathname));
  const [authTab, setAuthTab] = useState(
    window.location.pathname === "/register" ? "register" : "login"
  );
  const [user, setUser] = useState(null);
  const [showSplash, setShowSplash] = useState(true);
  const [systemInfo, setSystemInfo] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [modalReport, setModalReport] = useState(null);

  const fetchDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard");
      if (res.ok) setDashboard(await res.json());
    } catch (_err) {
      // Ignore offline transient failure
    }
  }, []);

  useEffect(() => {
    const minSplashTimer = new Promise((resolve) => setTimeout(resolve, 1100));

    async function boot() {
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
          }
        }
      } finally {
        await minSplashTimer;
        setShowSplash(false);
      }
    }
    boot();
  }, [fetchDashboard]);

  const navigate = (nextView) => {
    setView(nextView);
    const urlMap = {
      dashboard: "/dashboard",
      "studio-live": "/studio",
      "studio-video": "/studio",
      "studio-photo": "/studio",
      history: "/history",
    };
    const targetUrl = urlMap[nextView] || "/dashboard";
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
    setAuthTab("login");
    window.history.pushState({}, "", "/login");
  };

  const handleReportGenerated = async (report) => {
    setModalReport(report);
    await fetchDashboard();
  };

  // Step 1: Smooth Optical Reticle Intro Splash
  if (showSplash) {
    return <IntroSplash />;
  }

  // Step 2: Centered Minimalist Login Screen (if not signed in)
  if (!user) {
    return <AuthPage initialTab={authTab} onSuccess={handleAuthSuccess} />;
  }

  const studioMode =
    view === "studio-video" ? "video" : view === "studio-photo" ? "photo" : "live";

  // Step 3: Clean Monochrome Dashboard & Vision Studio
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
