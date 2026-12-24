import { useCallback, useEffect, useState } from "react";
import { Menu, RefreshCw } from "lucide-react";
import { fetchConfig, fetchCurrentUser, fetchReports, logout } from "./api.ts";
import { AuthPage } from "./components/AuthPage.tsx";
import { DashboardView } from "./components/DashboardView.tsx";
import { HistoryView } from "./components/HistoryView.tsx";
import { ScanView } from "./components/ScanView.tsx";
import { Sidebar, type NavPage } from "./components/Sidebar.tsx";
import type { AuthUser, ScanReport } from "./types.ts";

const PAGE_LABELS: Record<NavPage, string> = {
  dashboard: "Dashboard",
  scan: "Scan Document",
  history: "Cloud History",
};

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [storageMode, setStorageMode] = useState<"supabase" | "memory">("memory");
  const [activePage, setActivePage] = useState<NavPage>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [reports, setReports] = useState<ScanReport[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [reportsError, setReportsError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoadingReports(true);
    setReportsError(null);
    try {
      const data = await fetchReports();
      setReports(data);
    } catch (err) {
      setReportsError(err instanceof Error ? err.message : "Failed to load reports.");
    } finally {
      setLoadingReports(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [config, currentUser] = await Promise.all([
          fetchConfig().catch(() => ({ storageMode: "memory" as const })),
          fetchCurrentUser().catch(() => null),
        ]);
        if (!active) return;
        setStorageMode(config.storageMode);
        setUser(currentUser);
      } finally {
        if (active) setBooting(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (user) {
      loadReports();
    } else {
      setReports([]);
      setReportsError(null);
    }
  }, [user, loadReports]);

  const handleLogout = async () => {
    await logout().catch(() => undefined);
    setUser(null);
    setActivePage("dashboard");
  };

  if (booting) {
    return (
      <div className="boot-screen" role="status" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <span>Loading CloudVault...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthPage
        storageMode={storageMode}
        onAuthenticated={(authenticatedUser) => {
          setUser(authenticatedUser);
          setActivePage("dashboard");
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        user={user}
        storageMode={storageMode}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="workspace">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>
            <div className="breadcrumb">
              <span>CloudVault</span>
              <span aria-hidden="true">/</span>
              <span className="breadcrumb-current">{PAGE_LABELS[activePage]}</span>
            </div>
          </div>

          <button
            type="button"
            className="btn-secondary"
            onClick={loadReports}
            disabled={loadingReports}
          >
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>
        </header>

        <main className="main-content">
          {activePage === "dashboard" && (
            <DashboardView
              username={user.username}
              reports={reports}
              loading={loadingReports}
              error={reportsError}
              onStartScan={() => setActivePage("scan")}
              onViewHistory={() => setActivePage("history")}
            />
          )}

          {activePage === "scan" && (
            <ScanView onScanComplete={loadReports} />
          )}

          {activePage === "history" && (
            <HistoryView
              reports={reports}
              loading={loadingReports}
              error={reportsError}
              onRefresh={loadReports}
              onStartScan={() => setActivePage("scan")}
            />
          )}
        </main>

        <footer className="app-footer">
          CloudVault · Personal Data Leak Detector
        </footer>
      </div>
    </div>
  );
}
