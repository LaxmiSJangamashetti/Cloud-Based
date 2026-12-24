import { Cloud, FileSearch, History, LayoutDashboard, LogOut, X } from "lucide-react";
import type { AuthUser } from "../types.ts";

export type NavPage = "dashboard" | "scan" | "history";

interface SidebarProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  user: AuthUser;
  storageMode: "supabase" | "memory";
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: typeof LayoutDashboard }> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "scan", label: "Scan Document", icon: FileSearch },
  { id: "history", label: "Cloud History", icon: History },
];

export function Sidebar({
  activePage,
  onNavigate,
  user,
  storageMode,
  onLogout,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const initials = user.username
    .trim()
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      <div
        className={`sidebar-backdrop ${mobileOpen ? "open" : ""}`}
        onClick={onCloseMobile}
        aria-hidden="true"
      />
      <aside className={`sidebar ${mobileOpen ? "open" : ""}`} aria-label="Main navigation">
        <div
          className="sidebar-brand"
          style={{ justifyContent: "space-between" }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span className="brand-mark" aria-hidden="true">
              <Cloud size={18} strokeWidth={2.2} />
            </span>
            <span>CloudVault</span>
          </div>
          {mobileOpen && (
            <button
              type="button"
              className="btn-ghost"
              onClick={onCloseMobile}
              aria-label="Close navigation"
            >
              <X size={18} />
            </button>
          )}
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${isActive ? "active" : ""}`}
                onClick={() => {
                  onNavigate(item.id);
                  onCloseMobile();
                }}
                aria-current={isActive ? "page" : undefined}
              >
                <Icon size={18} strokeWidth={1.9} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-storage">
            <strong>{storageMode === "supabase" ? "Supabase Connected" : "Local Session Storage"}</strong>
            <span>Zero-PII metadata mode</span>
          </div>

          <div className="sidebar-user">
            <div className="user-identity">
              <span className="user-avatar" aria-hidden="true">
                {initials}
              </span>
              <div style={{ minWidth: 0 }}>
                <div className="user-name">{user.username}</div>
                <div className="user-role">Workspace owner</div>
              </div>
            </div>
            <button
              type="button"
              className="btn-ghost"
              onClick={onLogout}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
