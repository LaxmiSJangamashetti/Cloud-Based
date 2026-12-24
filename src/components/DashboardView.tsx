import { useMemo } from "react";
import { FileSearch } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ScanReport } from "../types.ts";

interface DashboardViewProps {
  username: string;
  reports: ScanReport[];
  loading: boolean;
  error: string | null;
  onStartScan: () => void;
  onViewHistory: () => void;
}

const RISK_COLORS: Record<string, string> = {
  Low: "#5BB98C",
  Medium: "#E6B45E",
  High: "#DC6E7D",
};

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

function formatDay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
  }).format(date);
}

export function DashboardView({
  username,
  reports,
  loading,
  error,
  onStartScan,
  onViewHistory,
}: DashboardViewProps) {
  const stats = useMemo(() => {
    const totalScans = reports.length;
    const totalFindings = reports.reduce(
      (sum, r) => sum + (r.total_findings || 0),
      0
    );
    const highRiskCount = reports.filter((r) => r.risk_level === "High").length;
    const uniqueCategories = new Set<string>();
    const categoryCounts: Record<string, number> = {};
    const dailyCounts: Record<string, { label: string; scans: number; sortKey: number }> = {};
    const riskCounts: Record<"Low" | "Medium" | "High", number> = {
      Low: 0,
      Medium: 0,
      High: 0,
    };

    for (const report of reports) {
      if (report.risk_level in riskCounts) {
        riskCounts[report.risk_level] += 1;
      }
      for (const cat of report.detected_types || []) {
        uniqueCategories.add(cat);
        categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
      }
      const d = new Date(report.scan_date);
      if (!Number.isNaN(d.getTime())) {
        const dayKey = formatDay(report.scan_date);
        const startOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
        if (!dailyCounts[dayKey]) {
          dailyCounts[dayKey] = { label: dayKey, scans: 0, sortKey: startOfDay };
        }
        dailyCounts[dayKey].scans += 1;
      }
    }

    const activityData = Object.values(dailyCounts)
      .sort((a, b) => a.sortKey - b.sortKey)
      .map(({ label, scans }) => ({ date: label, scans }));

    const riskData = (["Low", "Medium", "High"] as const).map((name) => ({
      name,
      value: riskCounts[name],
      color: RISK_COLORS[name],
    }));

    const categoryData = Object.entries(categoryCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    return {
      totalScans,
      totalFindings,
      highRiskCount,
      categoryCount: uniqueCategories.size,
      activityData,
      riskData,
      categoryData,
    };
  }, [reports]);

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Welcome back, {username}</h1>
          <p className="page-subtitle">
            Monitor document scan activity, sensitive findings, and risk exposure.
          </p>
        </div>
        <button type="button" className="btn-primary" onClick={onStartScan}>
          <FileSearch size={16} />
          <span>Scan Document</span>
        </button>
      </div>

      {error && (
        <div className="alert-banner alert-error" role="alert">
          <span>Unable to load dashboard analytics: {error}</span>
        </div>
      )}

      <div className="kpi-grid" aria-label="Key metrics">
        <div className="kpi-card">
          <span className="kpi-label">Total Scans</span>
          <span className="kpi-value">
            {loading ? <span className="skeleton" style={{ display: "inline-block", width: 52, height: 32 }} /> : stats.totalScans}
          </span>
          <span className="kpi-meta">Documents analyzed</span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Data Findings</span>
          <span className="kpi-value">
            {loading ? <span className="skeleton" style={{ display: "inline-block", width: 52, height: 32 }} /> : stats.totalFindings}
          </span>
          <span className="kpi-meta">Sensitive patterns masked</span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">High Risk Files</span>
          <span className={`kpi-value ${!loading && stats.highRiskCount > 0 ? "kpi-value-high" : ""}`}>
            {loading ? <span className="skeleton" style={{ display: "inline-block", width: 52, height: 32 }} /> : stats.highRiskCount}
          </span>
          <span className="kpi-meta">Require review before sharing</span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Detected Categories</span>
          <span className="kpi-value">
            {loading ? <span className="skeleton" style={{ display: "inline-block", width: 52, height: 32 }} /> : stats.categoryCount}
          </span>
          <span className="kpi-meta">Unique identifier types</span>
        </div>
      </div>

      {loading ? (
        <div className="panel" style={{ minHeight: 280 }}>
          <div className="skeleton" style={{ width: 180, height: 20, marginBottom: 20 }} />
          <div className="skeleton" style={{ width: "100%", height: 200 }} />
        </div>
      ) : reports.length === 0 ? (
        <div className="empty-state">
          <span className="empty-icon" aria-hidden="true">
            <FileSearch size={22} />
          </span>
          <h2 className="empty-title">Your dashboard is ready</h2>
          <p className="empty-desc">
            Upload a TXT, PDF, or DOCX document—or try the built-in sample—to
            detect sensitive data, generate a redacted copy, and populate risk analytics.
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
        <>
          <div className="charts-row">
            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">Scan Activity</h2>
                <span className="panel-meta">Daily volume (IST)</span>
              </div>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={stats.activityData}
                    margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="scanFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2B5B84" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#2B5B84" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EBF0F5" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: "#6C7F96", fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: "#6C7F96", fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        border: "1px solid #E2E8F0",
                        borderRadius: 8,
                        fontSize: 13,
                        color: "#1A2C42",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="scans"
                      name="Scans"
                      stroke="#2B5B84"
                      strokeWidth={2.5}
                      fill="url(#scanFill)"
                      activeDot={{ r: 5, fill: "#2B5B84" }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">Risk Distribution</h2>
                <span className="panel-meta">By document</span>
              </div>
              <div className="donut-wrap">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats.riskData.filter((item) => item.value > 0)}
                      dataKey="value"
                      nameKey="name"
                      innerRadius="64%"
                      outerRadius="88%"
                      paddingAngle={3}
                      stroke="#FFFFFF"
                      strokeWidth={3}
                    >
                      {stats.riskData
                        .filter((item) => item.value > 0)
                        .map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        border: "1px solid #E2E8F0",
                        borderRadius: 8,
                        fontSize: 13,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="donut-center">
                  <span className="donut-total">{stats.totalScans}</span>
                  <span className="donut-label">Scans</span>
                </div>
              </div>
              <div className="donut-legend">
                {stats.riskData.map((entry) => (
                  <span key={entry.name} className="legend-item">
                    <span
                      className="legend-swatch"
                      style={{ backgroundColor: entry.color }}
                      aria-hidden="true"
                    />
                    <span>
                      {entry.name}: {entry.value}
                    </span>
                  </span>
                ))}
              </div>
            </section>
          </div>

          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Detected Data Categories</h2>
              <span className="panel-meta">Occurrences across scans</span>
            </div>
            {stats.categoryData.length === 0 ? (
              <p className="cell-muted">No sensitive data categories detected in your scans yet.</p>
            ) : (
              <div style={{ width: "100%", height: Math.max(180, stats.categoryData.length * 46) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stats.categoryData}
                    layout="vertical"
                    margin={{ top: 4, right: 28, left: 24, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#EBF0F5" horizontal={false} />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fill: "#6C7F96", fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={165}
                      tick={{ fill: "#4A5D75", fontSize: 13 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        border: "1px solid #E2E8F0",
                        borderRadius: 8,
                        fontSize: 13,
                      }}
                    />
                    <Bar
                      dataKey="count"
                      name="Files"
                      fill="#5A83A8"
                      radius={[0, 6, 6, 0]}
                      barSize={22}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Recent Activity</h2>
              <button type="button" className="btn-ghost" onClick={onViewHistory}>
                View all history
              </button>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Document</th>
                    <th>Type</th>
                    <th>Scanned</th>
                    <th className="num">Findings</th>
                    <th>Risk Level</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.slice(0, 5).map((report) => (
                    <tr key={report.id}>
                      <td className="cell-file">{report.file_name}</td>
                      <td className="cell-muted">{report.file_type.toUpperCase()}</td>
                      <td className="cell-muted mono-num">{formatDate(report.scan_date)}</td>
                      <td className="num">{report.total_findings}</td>
                      <td>
                        <span className={`risk-text risk-${report.risk_level}`}>
                          {report.risk_level} Risk
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}
