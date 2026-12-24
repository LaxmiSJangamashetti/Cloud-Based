import { useMemo, useState } from "react";
import { Download, History, Search, Trash2 } from "lucide-react";
import { removeReport } from "../api.ts";
import type { RiskLevel, ScanReport } from "../types.ts";

interface HistoryViewProps {
  reports: ScanReport[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onStartScan: () => void;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function HistoryView({
  reports,
  loading,
  error,
  onRefresh,
  onStartScan,
}: HistoryViewProps) {
  const [search, setSearch] = useState("");
  const [riskFilter, setRiskFilter] = useState<"All" | RiskLevel>("All");
  const [typeFilter, setTypeFilter] = useState("All");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const dataTypeOptions = useMemo(() => {
    const set = new Set<string>();
    for (const report of reports) {
      for (const t of report.detected_types || []) {
        set.add(t);
      }
    }
    return Array.from(set).sort();
  }, [reports]);

  const filteredReports = useMemo(() => {
    const query = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (query && !r.file_name.toLowerCase().includes(query)) return false;
      if (riskFilter !== "All" && r.risk_level !== riskFilter) return false;
      if (typeFilter !== "All" && !(r.detected_types || []).includes(typeFilter)) {
        return false;
      }
      return true;
    });
  }, [reports, search, riskFilter, typeFilter]);

  const handleDelete = async (id: string) => {
    setActionError(null);
    setDeletingId(id);
    try {
      await removeReport(id);
      onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not delete report.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Cloud History</h1>
          <p className="page-subtitle">
            Browse, filter, and export privacy-safe scan metadata.
          </p>
        </div>

        <a
          href="/api/reports/export"
          className="btn-download"
          style={{
            textDecoration: "none",
            pointerEvents: reports.length === 0 ? "none" : "auto",
            opacity: reports.length === 0 ? 0.5 : 1,
          }}
          download="cloud_scan_history.csv"
        >
          <Download size={16} />
          <span>Export CSV</span>
        </a>
      </div>

      {(error || actionError) && (
        <div className="alert-banner alert-error" role="alert">
          <span>{actionError || error}</span>
        </div>
      )}

      {loading ? (
        <div className="panel">
          <div className="skeleton" style={{ width: "100%", height: 36, marginBottom: 14 }} />
          <div className="skeleton" style={{ width: "100%", height: 42, marginBottom: 8 }} />
          <div className="skeleton" style={{ width: "100%", height: 42, marginBottom: 8 }} />
          <div className="skeleton" style={{ width: "100%", height: 42 }} />
        </div>
      ) : reports.length === 0 ? (
        <div className="empty-state">
          <span className="empty-icon" aria-hidden="true">
            <History size={22} />
          </span>
          <h2 className="empty-title">No scan reports yet</h2>
          <p className="empty-desc">
            Completed scans appear here with their document type, finding count,
            risk level, and detected categories.
          </p>
          <button
            type="button"
            className="btn-primary"
            style={{ marginTop: 6 }}
            onClick={onStartScan}
          >
            Scan Your First Document
          </button>
        </div>
      ) : (
        <section className="panel">
          <div className="filter-bar">
            <div className="search-wrap">
              <Search size={16} className="search-icon" aria-hidden="true" />
              <input
                type="search"
                className="search-input"
                placeholder="Search by file name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search scan history by file name"
              />
            </div>

            <div className="filter-controls">
              <div className="segmented" role="group" aria-label="Filter by risk level">
                {(["All", "Low", "Medium", "High"] as const).map((level) => (
                  <button
                    key={level}
                    type="button"
                    className={`seg-btn ${riskFilter === level ? "active" : ""}`}
                    onClick={() => setRiskFilter(level)}
                  >
                    {level}
                  </button>
                ))}
              </div>

              {dataTypeOptions.length > 0 && (
                <select
                  className="select-control"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  aria-label="Filter by detected data type"
                >
                  <option value="All">All categories</option>
                  {dataTypeOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="panel-meta mono-num" style={{ marginBottom: 12 }}>
            {filteredReports.length}{" "}
            {filteredReports.length === 1 ? "report" : "reports"} shown
          </div>

          {filteredReports.length === 0 ? (
            <p className="cell-muted" style={{ padding: "24px 0" }}>
              No reports match your current filters.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Document</th>
                    <th>Type</th>
                    <th>Scan Date</th>
                    <th className="num">Findings</th>
                    <th>Risk Level</th>
                    <th>Detected Categories</th>
                    <th className="num">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReports.map((report) => (
                    <tr key={report.id}>
                      <td className="cell-file">{report.file_name}</td>
                      <td className="cell-muted">{report.file_type.toUpperCase()}</td>
                      <td className="cell-muted mono-num">{formatDate(report.scan_date)}</td>
                      <td className="num">{report.total_findings}</td>
                      <td>
                        <span className={`risk-text risk-${report.risk_level}`}>
                          {report.risk_level}
                        </span>
                      </td>
                      <td className="cell-muted">
                        {report.detected_types && report.detected_types.length > 0
                          ? report.detected_types.join(" · ")
                          : "None"}
                      </td>
                      <td className="num">
                        <button
                          type="button"
                          className="btn-ghost btn-danger-ghost"
                          onClick={() => handleDelete(report.id)}
                          disabled={deletingId === report.id}
                          aria-label={`Delete report for ${report.file_name}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  );
}
