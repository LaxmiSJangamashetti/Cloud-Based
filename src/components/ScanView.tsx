import { useRef, useState, type DragEvent } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Upload,
  X,
} from "lucide-react";
import { scanDocumentFile, scanDocumentText } from "../api.ts";
import type { ScanResponse } from "../types.ts";

interface ScanViewProps {
  onScanComplete: () => void;
}

const SAMPLE_DOCUMENT = `Employee Verification Summary (Fictional Sample)
Name: Rahul Sharma
Email: rahul.sharma@example.com
Phone: +91 9876543210
Aadhaar: 1234-5678-9012
Backup Card: 4532 8910 2234 7781
Office IP Address: 192.168.1.10
Notes: Confirm details internally before external distribution.`;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ScanView({ onScanComplete }: ScanViewProps) {
  const [inputMode, setInputMode] = useState<"upload" | "paste">("upload");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pastedName, setPastedName] = useState("sample-document.txt");
  const [pastedText, setPastedText] = useState("");
  const [dragging, setDragging] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const acceptFile = (file: File | undefined) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".txt") && !lower.endsWith(".pdf") && !lower.endsWith(".docx")) {
      setError("Unsupported file format. Please choose a TXT, PDF, or DOCX file.");
      return;
    }
    setError(null);
    setResult(null);
    setSelectedFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    acceptFile(e.dataTransfer.files?.[0]);
  };

  const handleRunScan = async () => {
    setError(null);
    setScanning(true);
    try {
      const response =
        inputMode === "upload"
          ? await (async () => {
              if (!selectedFile) throw new Error("Please select a document to scan.");
              return scanDocumentFile(selectedFile);
            })()
          : await scanDocumentText(pastedText, pastedName);

      setResult(response);
      onScanComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Document processing failed.");
    } finally {
      setScanning(false);
    }
  };

  const handleLoadSample = () => {
    setError(null);
    setResult(null);
    setInputMode("paste");
    setPastedName("sample-verification.txt");
    setPastedText(SAMPLE_DOCUMENT);
  };

  const handleDownloadMasked = () => {
    if (!result) return;
    const blob = new Blob([result.masked_text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "masked_report.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyMasked = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.masked_text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy text to clipboard.");
    }
  };

  const canScan =
    inputMode === "upload" ? Boolean(selectedFile) : pastedText.trim().length > 0;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Scan Document</h1>
          <p className="page-subtitle">
            Detect and redact sensitive identifiers before sharing files externally.
          </p>
        </div>

        <div className="segmented" role="tablist" aria-label="Document input method">
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === "upload"}
            className={`seg-btn ${inputMode === "upload" ? "active" : ""}`}
            onClick={() => {
              setInputMode("upload");
              setError(null);
            }}
          >
            Upload File
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === "paste"}
            className={`seg-btn ${inputMode === "paste" ? "active" : ""}`}
            onClick={() => {
              setInputMode("paste");
              setError(null);
            }}
          >
            Paste Text
          </button>
        </div>
      </div>

      <section className="panel">
        {inputMode === "upload" ? (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.pdf,.docx"
              style={{ display: "none" }}
              onChange={(e) => acceptFile(e.target.files?.[0])}
            />
            <div
              role="button"
              tabIndex={0}
              className={`dropzone ${dragging ? "dragging" : ""}`}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
            >
              <span className="dropzone-icon" aria-hidden="true">
                <Upload size={20} />
              </span>
              <span className="dropzone-title">
                Drop a document here, or click to browse
              </span>
              <span className="dropzone-sub">
                Supports TXT, PDF, and DOCX files up to 15 MB
              </span>
            </div>

            {selectedFile && (
              <div className="selected-file-row">
                <div className="selected-file-info">
                  <FileText size={18} style={{ color: "var(--accent)", flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div className="selected-file-name">{selectedFile.name}</div>
                    <div className="selected-file-meta mono-num">
                      {formatBytes(selectedFile.size)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    setSelectedFile(null);
                    setResult(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  aria-label="Remove selected file"
                >
                  <X size={16} />
                  <span>Remove</span>
                </button>
              </div>
            )}
          </>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="field">
              <label className="field-label" htmlFor="pasted-doc-name">
                Document Label
              </label>
              <input
                id="pasted-doc-name"
                className="field-input"
                type="text"
                value={pastedName}
                onChange={(e) => setPastedName(e.target.value)}
                placeholder="e.g. client-notes.txt"
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="pasted-doc-text">
                Document Text
              </label>
              <textarea
                id="pasted-doc-text"
                className="scan-textarea"
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="Paste document contents here to scan for emails, phone numbers, Aadhaar, card numbers, and IP addresses..."
              />
            </div>
          </div>
        )}

        {error && (
          <div className="alert-banner alert-error" role="alert" style={{ marginTop: 16 }}>
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        <div className="scan-actions">
          <div className="pattern-list" aria-label="Detection patterns">
            <span>Detects: Email</span>
            <span>·</span>
            <span>Indian Phone</span>
            <span>·</span>
            <span>Aadhaar-like</span>
            <span>·</span>
            <span>Credit Card-like</span>
            <span>·</span>
            <span>IP Address</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={handleLoadSample}
              disabled={scanning}
            >
              Try Sample Text
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={handleRunScan}
              disabled={!canScan || scanning}
            >
              {scanning ? (
                <>
                  <span className="spinner-sm" aria-hidden="true" />
                  <span>Scanning...</span>
                </>
              ) : (
                <span>Scan &amp; Mask Document</span>
              )}
            </button>
          </div>
        </div>
      </section>

      {result && (
        <>
          <div
            className={`alert-banner ${result.cloud_saved ? "alert-success" : "alert-warning"}`}
            role="status"
          >
            {result.cloud_saved ? (
              <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            ) : (
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            )}
            <span>
              {result.cloud_saved
                ? "Scan completed. Privacy-safe summary metadata saved to history; raw text and personal values were not stored."
                : `Scan completed, but history could not be updated: ${result.cloud_warning || "unknown error"}`}
            </span>
          </div>

          <div className="results-grid">
            <div className="kpi-card">
              <span className="kpi-label">Total Findings</span>
              <span className="kpi-value">{result.total_findings}</span>
              <span className="kpi-meta">Matched identifiers</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Overall Risk Level</span>
              <span className={`kpi-value kpi-value-${result.risk_level.toLowerCase()}`}>
                {result.risk_level}
              </span>
              <span className="kpi-meta">Based on highest severity found</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Categories Matched</span>
              <span className="kpi-value">{result.detected_types.length}</span>
              <span className="kpi-meta">
                {result.detected_types.length > 0
                  ? result.detected_types.join(", ")
                  : "Clean document"}
              </span>
            </div>
          </div>

          <div className="results-split">
            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">Detected Information</h2>
                <span className="panel-meta mono-num">
                  {result.findings.length} items
                </span>
              </div>
              {result.findings.length === 0 ? (
                <p className="cell-muted">
                  No sensitive personal information patterns were detected in this document.
                </p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Data Type</th>
                        <th>Severity</th>
                        <th>Masked Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.findings.map((item, idx) => (
                        <tr key={`${item.type}-${idx}`}>
                          <td>{item.type}</td>
                          <td>
                            <span className={`risk-text risk-${item.severity}`}>
                              {item.severity}
                            </span>
                          </td>
                          <td className="cell-mono">{item.masked_value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">Masked Preview</h2>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={handleCopyMasked}
                  >
                    {copied ? <Check size={15} /> : <Copy size={15} />}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-download"
                    onClick={handleDownloadMasked}
                    style={{ minHeight: 34, padding: "6px 12px", fontSize: 13 }}
                  >
                    <Download size={14} />
                    <span>Download TXT</span>
                  </button>
                </div>
              </div>
              <div className="preview-area" aria-label="Redacted document content">
                {result.masked_text}
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}
