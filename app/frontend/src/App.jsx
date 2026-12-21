import React, { useCallback, useEffect, useMemo, useState } from "react";
import AppShell from "./components/AppShell";
import AuthModal from "./components/AuthModal";
import IntroSplash from "./components/IntroSplash";
import ReportModal from "./components/ReportModal";
import HistoryView from "./pages/HistoryView";
import VisionStudioView from "./pages/VisionStudioView";

function resolveWorkspaceView(pathname) {
  if (pathname === "/history") return "history";
  if (pathname === "/video") return "studio-video";
  if (pathname === "/photo") return "studio-photo";
  return "studio-live";
}

// Root SPA: Intro animation -> Live Camera / Video / Photo / Reports
export default function App() {
  const [view, setView] = useState(() => resolveWorkspaceView(window.location.pathname));
  const [user, setUser] = useState(null);
  const [bootReady, setBootReady] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const [systemInfo, setSystemInfo] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [guestScans, setGuestScans] = useState([]);
  const [modalReport, setModalReport] = useState(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState("login");

  const fetchDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard");
      if (res.ok) {
        const data = await res.json();
        setDashboard(data);
        setUser(data.user || null);
      }
    } catch (_err) {
      // Ignore transient network drop
    }
  }, []);

  useEffect(() => {
    let fallbackTimer = null;

    async function boot() {
      try {
        const sysRes = await fetch("/api/system/info");
        if (sysRes.ok) setSystemInfo(await sysRes.json());
        await fetchDashboard();
      } finally {
        setBootReady(true);
      }
    }

    fetch("/static/intro.mp4", { method: "HEAD" })
      .then((res) => {
        if (!res.ok) {
          fallbackTimer = setTimeout(() => setSplashDone(true), 1200);
        } else {
          fallbackTimer = setTimeout(() => setSplashDone(true), 8000);
        }
      })
      .catch(() => {
        fallbackTimer = setTimeout(() => setSplashDone(true), 1200);
      });

    boot();
    return () => {
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, [fetchDashboard]);

  const navigate = (nextView) => {
    setView(nextView);
    const urlMap = {
      "studio-live": "/studio",
      "studio-video": "/video",
      "studio-photo": "/photo",
      history: "/history",
    };
    const targetUrl = urlMap[nextView] || "/studio";
    if (window.location.pathname !== targetUrl) {
      window.history.pushState({}, "", targetUrl);
    }
  };

  const openAuthModal = (tab = "login") => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  };

  const handleAuthSuccess = async (loggedInUser) => {
    setUser(loggedInUser);
    setAuthModalOpen(false);
    await fetchDashboard();
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setGuestScans([]);
    await fetchDashboard();
  };

  const handleReportGenerated = async (report) => {
    setModalReport(report);
    if (user) {
      await fetchDashboard();
    } else {
      setGuestScans((prev) => {
        const exists = prev.some((r) => r.session_id === report.session_id);
        return exists ? prev : [report, ...prev];
      });
    }
  };

  const activeHistory = useMemo(
    () => (user ? dashboard?.history || [] : guestScans),
    [user, dashboard, guestScans]
  );

  if (!splashDone || !bootReady) {
    return <IntroSplash onComplete={() => setSplashDone(true)} />;
  }

  const studioMode =
    view === "studio-video" ? "video" : view === "studio-photo" ? "photo" : "live";

  return (
    <>
      <AppShell
        user={user}
        activeView={view}
        onNavigate={navigate}
        onOpenAuthModal={openAuthModal}
        onLogout={handleLogout}
        systemInfo={systemInfo}
      >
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
            user={user}
            history={activeHistory}
            onOpenReportModal={(rep) => setModalReport(rep)}
            onOpenAuthModal={openAuthModal}
            onStartScan={() => navigate("studio-live")}
          />
        )}
      </AppShell>

      <ReportModal
        report={modalReport}
        onClose={() => setModalReport(null)}
        onOpenAuthModal={openAuthModal}
      />

      <AuthModal
        open={authModalOpen}
        initialTab={authModalTab}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />
    </>
  );
}
