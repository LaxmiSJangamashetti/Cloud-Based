import "dotenv/config";
import express from "express";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";
import {
  authenticateUser,
  clearSessionCookie,
  getSessionUser,
  registerUser,
  setSessionCookie,
} from "./server/auth.ts";
import { scanText } from "./server/detector.ts";
import { getFileType, readDocumentBuffer } from "./server/fileReader.ts";
import {
  deleteReport,
  formatCloudError,
  insertReport,
  listReports,
  storageMode,
} from "./server/store.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;
const isProduction = process.env.NODE_ENV === "production";

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "2mb" }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const user = getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in to continue." });
    return;
  }
  (req as express.Request & { user?: { id: string; username: string } }).user = user;
  next();
}

function getReqUser(req: express.Request): { id: string; username: string } {
  return (req as express.Request & { user: { id: string; username: string } }).user;
}

// Public config
app.get("/api/config", (_req, res) => {
  res.json({ storageMode });
});

// Auth routes
app.get("/api/auth/me", (req, res) => {
  const user = getSessionUser(req);
  res.json({ user });
});

app.post("/api/auth/login", (req, res) => {
  const { username, password } = req.body ?? {};
  const result = authenticateUser(String(username ?? ""), String(password ?? ""));
  if (result.error || !result.user) {
    res.status(401).json({ error: result.error || "Invalid credentials." });
    return;
  }
  setSessionCookie(req, res, result.user);
  res.json({ user: result.user });
});

app.post("/api/auth/register", (req, res) => {
  const { username, password, confirmPassword } = req.body ?? {};
  const result = registerUser(
    String(username ?? ""),
    String(password ?? ""),
    String(confirmPassword ?? "")
  );
  if (result.error || !result.user) {
    res.status(400).json({ error: result.error || "Registration failed." });
    return;
  }
  res.status(201).json({
    ok: true,
    message:
      "Account created successfully. Please switch to Sign In to access your workspace.",
  });
});

app.post("/api/auth/logout", (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// Reports
app.get("/api/reports", requireAuth, async (req, res) => {
  try {
    const user = getReqUser(req);
    const reports = await listReports(user.id);
    res.json({ reports });
  } catch (error) {
    res.status(502).json({
      error: "Unable to load scan history.",
      details: formatCloudError(error),
    });
  }
});

app.delete("/api/reports/:id", requireAuth, async (req, res) => {
  try {
    const user = getReqUser(req);
    const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const removed = await deleteReport(user.id, rawId);
    if (!removed) {
      res.status(404).json({ error: "Report not found." });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    res.status(502).json({
      error: "Unable to remove report.",
      details: formatCloudError(error),
    });
  }
});

// Scan uploaded file
app.post(
  "/api/scan",
  requireAuth,
  upload.single("file"),
  async (req, res) => {
    try {
      const user = getReqUser(req);
      if (!req.file) {
        res.status(400).json({ error: "Please select a document to scan." });
        return;
      }

      const fileName = req.file.originalname || "document.txt";
      const fileType = getFileType(fileName);
      const documentText = await readDocumentBuffer(fileName, req.file.buffer);
      const result = scanText(documentText);

      let savedReport = null;
      let cloudSaved = false;
      let cloudWarning: string | undefined;

      try {
        savedReport = await insertReport({
          userId: user.id,
          fileName,
          fileType,
          totalFindings: result.total_findings,
          riskLevel: result.risk_level,
          detectedTypes: result.detected_types,
        });
        cloudSaved = true;
      } catch (saveError) {
        cloudWarning = formatCloudError(saveError);
      }

      res.json({
        report: savedReport,
        cloud_saved: cloudSaved,
        cloud_warning: cloudWarning,
        findings: result.findings,
        total_findings: result.total_findings,
        risk_level: result.risk_level,
        masked_text: result.masked_text,
        detected_types: result.detected_types,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Document processing failed.";
      res.status(400).json({ error: message });
    }
  }
);

// Scan raw pasted text or sample document
app.post("/api/scan-text", requireAuth, async (req, res) => {
  try {
    const user = getReqUser(req);
    const text = String(req.body?.text ?? "");
    const fileName = String(req.body?.fileName ?? "pasted-document.txt").trim() || "pasted-document.txt";

    if (!text.trim()) {
      res.status(400).json({ error: "Please enter or paste some text to scan." });
      return;
    }

    const result = scanText(text);
    const fileType = getFileType(fileName) === "unknown" ? "txt" : getFileType(fileName);

    let savedReport = null;
    let cloudSaved = false;
    let cloudWarning: string | undefined;

    try {
      savedReport = await insertReport({
        userId: user.id,
        fileName,
        fileType,
        totalFindings: result.total_findings,
        riskLevel: result.risk_level,
        detectedTypes: result.detected_types,
      });
      cloudSaved = true;
    } catch (saveError) {
      cloudWarning = formatCloudError(saveError);
    }

    res.json({
      report: savedReport,
      cloud_saved: cloudSaved,
      cloud_warning: cloudWarning,
      findings: result.findings,
      total_findings: result.total_findings,
      risk_level: result.risk_level,
      masked_text: result.masked_text,
      detected_types: result.detected_types,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Text scan failed.";
    res.status(400).json({ error: message });
  }
});

// CSV export
app.get("/api/reports/export", requireAuth, async (req, res) => {
  try {
    const user = getReqUser(req);
    const reports = await listReports(user.id);
    const escapeCsv = (val: unknown) => {
      const str = String(val ?? "");
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = [
      ["File Name", "Type", "Scan Date", "Total Findings", "Risk Level", "Detected Data Types"],
      ...reports.map((r) => [
        r.file_name,
        r.file_type.toUpperCase(),
        r.scan_date,
        r.total_findings,
        r.risk_level,
        r.detected_types.join("; "),
      ]),
    ];

    const csv = rows.map((row) => row.map(escapeCsv).join(",")).join("\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="cloud_scan_history.csv"');
    res.send(csv);
  } catch (error) {
    res.status(502).json({
      error: "Unable to export scan history.",
      details: formatCloudError(error),
    });
  }
});

// Handle multer file size errors cleanly
app.use(
  (
    err: Error & { code?: string },
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (err?.code === "LIMIT_FILE_SIZE") {
      res.status(413).json({ error: "File is too large. Maximum size is 15 MB." });
      return;
    }
    next(err);
  }
);

async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "../dist");
    app.use(express.static(distPath));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CloudVault server running on http://0.0.0.0:${PORT} (${storageMode} storage)`);
  });
}

startServer();
