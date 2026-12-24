// server.ts
import "dotenv/config";
import express from "express";
import multer from "multer";
import path2 from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";

// server/auth.ts
import crypto from "node:crypto";
var USERNAME_PATTERN = /^[a-z0-9_.-]{3,30}$/;
var MIN_PASSWORD_LENGTH = 10;
var MAX_PASSWORD_LENGTH = 128;
var MAX_FAILED_ATTEMPTS = 5;
var LOCK_MS = 15 * 60 * 1e3;
var SESSION_MS = 8 * 60 * 60 * 1e3;
var COOKIE_NAME = "cloudvault_session";
var COMMON_PASSWORDS = /* @__PURE__ */ new Set([
  "password",
  "password1",
  "password123",
  "passw0rd123",
  "1234567890",
  "12345678910",
  "qwertyuiop",
  "qwerty12345",
  "letmein123",
  "welcome123",
  "admin12345",
  "iloveyou123"
]);
var SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString("hex");
function hashPassword(password, salt) {
  const actualSalt = salt || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, actualSalt, 64).toString("hex");
  return { salt: actualSalt, hash: derived };
}
function verifyPassword(password, salt, expectedHash) {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}
var defaultUsername = (process.env.APP_USERNAME || "Laxmi").trim();
var defaultPassword = process.env.APP_PASSWORD || "Laxmi@123";
var defaultCreds = hashPassword(defaultPassword);
var usersByKey = /* @__PURE__ */ new Map();
usersByKey.set(defaultUsername.toLowerCase(), {
  id: "local-default-user",
  username: defaultUsername.toLowerCase(),
  displayName: defaultUsername,
  salt: defaultCreds.salt,
  hash: defaultCreds.hash,
  failedAttempts: 0,
  lockedUntil: null
});
function validateRegistration(username, password, confirmPassword) {
  const normalized = (username || "").trim().toLowerCase();
  if (!USERNAME_PATTERN.test(normalized)) {
    return "Username must be 3 to 30 characters using only letters, numbers, dots, underscores, or hyphens.";
  }
  const digitCount = (normalized.match(/\d/g) || []).length;
  if (digitCount >= 7) {
    return "Username looks like a phone number. Please choose a non-identifying username.";
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `Password must be at most ${MAX_PASSWORD_LENGTH} characters long.`;
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return "Password must contain at least one letter and one number.";
  }
  if (password.toLowerCase().includes(normalized)) {
    return "Password must not contain your username.";
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    return "That password is too common. Please choose a stronger one.";
  }
  if (password !== confirmPassword) {
    return "Passwords do not match.";
  }
  return null;
}
function registerUser(username, password, confirmPassword) {
  const validationError = validateRegistration(username, password, confirmPassword);
  if (validationError) {
    return { error: validationError };
  }
  const raw = username.trim();
  const key = raw.toLowerCase();
  if (usersByKey.has(key)) {
    return { error: "That username is already taken. Please choose another one." };
  }
  const creds = hashPassword(password);
  const newUser = {
    id: crypto.randomUUID(),
    username: key,
    displayName: raw,
    salt: creds.salt,
    hash: creds.hash,
    failedAttempts: 0,
    lockedUntil: null
  };
  usersByKey.set(key, newUser);
  return {
    user: { id: newUser.id, username: newUser.displayName }
  };
}
function authenticateUser(username, password) {
  const raw = (username || "").trim();
  if (!raw || !password) {
    return { error: "Please enter both your username and password." };
  }
  const key = raw.toLowerCase();
  const record = usersByKey.get(key);
  if (!record) {
    verifyPassword(password, defaultCreds.salt, defaultCreds.hash);
    return { error: "Invalid username or password. Please try again." };
  }
  const now = Date.now();
  if (record.lockedUntil && record.lockedUntil > now) {
    return {
      error: "Too many failed attempts. Please wait a few minutes and try again."
    };
  }
  if (!verifyPassword(password, record.salt, record.hash)) {
    record.failedAttempts += 1;
    if (record.failedAttempts >= MAX_FAILED_ATTEMPTS) {
      record.failedAttempts = 0;
      record.lockedUntil = now + LOCK_MS;
    }
    return { error: "Invalid username or password. Please try again." };
  }
  record.failedAttempts = 0;
  record.lockedUntil = null;
  return {
    user: { id: record.id, username: record.displayName }
  };
}
function signToken(payload) {
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifyToken(token) {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8"));
    if (!parsed.id || !parsed.username || typeof parsed.exp !== "number") {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return { id: parsed.id, username: parsed.username };
  } catch {
    return null;
  }
}
function parseCookies(header) {
  const result = {};
  if (!header) return result;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}
function setSessionCookie(req, res, user) {
  const token = signToken({
    id: user.id,
    username: user.username,
    exp: Date.now() + SESSION_MS
  });
  const isSecure = req.secure || req.headers["x-forwarded-proto"] === "https" || process.env.NODE_ENV === "production";
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: isSecure ? "none" : "lax",
    secure: isSecure,
    maxAge: SESSION_MS,
    path: "/"
  });
}
function clearSessionCookie(req, res) {
  const isSecure = req.secure || req.headers["x-forwarded-proto"] === "https" || process.env.NODE_ENV === "production";
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: isSecure ? "none" : "lax",
    secure: isSecure,
    path: "/"
  });
}
function getSessionUser(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[COOKIE_NAME];
  if (!token) return null;
  return verifyToken(token);
}

// server/detector.ts
var PATTERNS = {
  "Email Address": {
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    severity: "Medium"
  },
  "Aadhaar-like Number": {
    regex: /(?<!\d)(?:\d{4}[- ]?){2}\d{4}(?!\d)/g,
    severity: "High"
  },
  "Indian Phone Number": {
    regex: /(?<!\d)(?:\+91[- ]?)?[6-9]\d{9}(?!\d)/g,
    severity: "Medium"
  },
  "Credit Card-like Number": {
    regex: /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g,
    severity: "High"
  },
  "IP Address": {
    regex: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
    severity: "Low"
  }
};
function maskData(value, dataType) {
  if (dataType === "Email Address") {
    const atIndex = value.indexOf("@");
    const name = value.slice(0, atIndex);
    const domain = value.slice(atIndex + 1);
    return `${name[0]}****@${domain}`;
  }
  if (dataType === "Aadhaar-like Number") {
    const digits = value.replace(/\D/g, "");
    return `XXXX-XXXX-${digits.slice(-4)}`;
  }
  if (dataType === "Indian Phone Number") {
    const digits = value.replace(/\D/g, "");
    return `******${digits.slice(-4)}`;
  }
  if (dataType === "Credit Card-like Number") {
    const digits = value.replace(/\D/g, "");
    return `XXXX-XXXX-XXXX-${digits.slice(-4)}`;
  }
  if (dataType === "IP Address") {
    return "***.***.***.***";
  }
  return "****";
}
function scanText(text) {
  const matches = [];
  for (const [dataType, details] of Object.entries(PATTERNS)) {
    const regex = new RegExp(details.regex.source, details.regex.flags);
    let match;
    while ((match = regex.exec(text)) !== null) {
      matches.push({
        start: match.index,
        end: match.index + match[0].length,
        value: match[0],
        type: dataType,
        severity: details.severity
      });
      if (match[0].length === 0) {
        regex.lastIndex++;
      }
    }
  }
  matches.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return b.end - b.start - (a.end - a.start);
  });
  const findings = [];
  const replacements = [];
  let previousEnd = -1;
  for (const match of matches) {
    if (match.start < previousEnd) continue;
    const maskedValue = maskData(match.value, match.type);
    findings.push({
      type: match.type,
      severity: match.severity,
      masked_value: maskedValue
    });
    replacements.push({
      start: match.start,
      end: match.end,
      replacement: maskedValue
    });
    previousEnd = match.end;
  }
  let maskedText = text;
  const sortedReplacements = [...replacements].sort((a, b) => b.start - a.start);
  for (const { start, end, replacement } of sortedReplacements) {
    maskedText = maskedText.slice(0, start) + replacement + maskedText.slice(end);
  }
  const highCount = findings.filter((item) => item.severity === "High").length;
  const mediumCount = findings.filter((item) => item.severity === "Medium").length;
  let riskLevel = "Low";
  if (highCount > 0) {
    riskLevel = "High";
  } else if (mediumCount > 0) {
    riskLevel = "Medium";
  }
  const detectedTypes = Array.from(new Set(findings.map((item) => item.type)));
  return {
    findings,
    total_findings: findings.length,
    risk_level: riskLevel,
    masked_text: maskedText,
    detected_types: detectedTypes
  };
}

// server/fileReader.ts
import path from "node:path";
import mammoth from "mammoth";
import { extractText } from "unpdf";
function getFileType(fileName) {
  const ext = path.extname(fileName).toLowerCase().replace(".", "");
  if (ext === "txt" || ext === "pdf" || ext === "docx") {
    return ext;
  }
  return "unknown";
}
async function readDocumentBuffer(fileName, buffer) {
  if (!buffer || buffer.length === 0) {
    throw new Error("The selected document is empty");
  }
  const lower = fileName.toLowerCase();
  let text = "";
  if (lower.endsWith(".txt")) {
    text = buffer.toString("utf-8").replace(/^\uFEFF/, "");
  } else if (lower.endsWith(".pdf")) {
    try {
      const result = await extractText(new Uint8Array(buffer), {
        mergePages: true
      });
      text = Array.isArray(result.text) ? result.text.join("\n") : result.text;
    } catch {
      throw new Error("Could not read this PDF document");
    }
  } else if (lower.endsWith(".docx")) {
    try {
      const result = await mammoth.extractRawText({ buffer });
      text = result.value || "";
    } catch {
      throw new Error("Could not read this DOCX document");
    }
  } else {
    throw new Error("Unsupported file format. Please upload a TXT, PDF, or DOCX file.");
  }
  if (!text.trim()) {
    throw new Error("No readable text found in this document");
  }
  return text;
}

// server/store.ts
import crypto2 from "node:crypto";
import { createClient } from "@supabase/supabase-js";
var supabaseUrl = process.env.SUPABASE_URL?.trim() || "";
var supabaseSecretKey = process.env.SUPABASE_SECRET_KEY?.trim() || "";
var supabaseClient = null;
if (supabaseUrl && supabaseSecretKey && /^https?:\/\//i.test(supabaseUrl)) {
  supabaseClient = createClient(supabaseUrl, supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
var storageMode = supabaseClient ? "supabase" : "memory";
var memoryReports = /* @__PURE__ */ new Map();
function formatCloudError(error) {
  const message = error instanceof Error ? error.message : String(error);
  if (message.toLowerCase().includes("getaddrinfo") || message.toLowerCase().includes("fetch failed")) {
    return "The Supabase project URL could not be resolved. Check SUPABASE_URL in your environment variables.";
  }
  return message;
}
async function listReports(userId) {
  if (supabaseClient) {
    const { data, error } = await supabaseClient.from("scan_reports").select("id, file_name, file_type, scan_date, total_findings, risk_level, detected_types").order("scan_date", { ascending: false });
    if (error) {
      throw new Error(formatCloudError(error));
    }
    return (data || []).map((row) => ({
      id: String(row.id),
      user_id: userId,
      file_name: String(row.file_name || "document"),
      file_type: row.file_type || "unknown",
      scan_date: String(row.scan_date || (/* @__PURE__ */ new Date()).toISOString()),
      total_findings: Number(row.total_findings || 0),
      risk_level: row.risk_level || "Low",
      detected_types: Array.isArray(row.detected_types) ? row.detected_types : []
    }));
  }
  return [...memoryReports.get(userId) || []].sort(
    (a, b) => new Date(b.scan_date).getTime() - new Date(a.scan_date).getTime()
  );
}
async function insertReport(input) {
  const report = {
    id: crypto2.randomUUID(),
    user_id: input.userId,
    file_name: input.fileName,
    file_type: input.fileType,
    scan_date: (/* @__PURE__ */ new Date()).toISOString(),
    total_findings: input.totalFindings,
    risk_level: input.riskLevel,
    detected_types: input.detectedTypes
  };
  if (supabaseClient) {
    const { data, error } = await supabaseClient.from("scan_reports").insert({
      file_name: report.file_name,
      total_findings: report.total_findings,
      risk_level: report.risk_level
    }).select("id, file_name, scan_date, total_findings, risk_level").single();
    if (error) {
      throw new Error(formatCloudError(error));
    }
    return {
      ...report,
      id: String(data?.id ?? report.id),
      scan_date: String(data?.scan_date ?? report.scan_date)
    };
  }
  const existing = memoryReports.get(input.userId) || [];
  existing.unshift(report);
  memoryReports.set(input.userId, existing);
  return report;
}
async function deleteReport(userId, reportId) {
  if (supabaseClient) {
    const { error } = await supabaseClient.from("scan_reports").delete().eq("id", reportId);
    if (error) {
      throw new Error(formatCloudError(error));
    }
    return true;
  }
  const existing = memoryReports.get(userId) || [];
  const next = existing.filter((item) => item.id !== reportId);
  if (next.length === existing.length) return false;
  memoryReports.set(userId, next);
  return true;
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path2.dirname(__filename);
var PORT = 3e3;
var isProduction = process.env.NODE_ENV === "production";
var app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "2mb" }));
var upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});
function requireAuth(req, res, next) {
  const user = getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in to continue." });
    return;
  }
  req.user = user;
  next();
}
function getReqUser(req) {
  return req.user;
}
app.get("/api/config", (_req, res) => {
  res.json({ storageMode });
});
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
    message: "Account created successfully. Please switch to Sign In to access your workspace."
  });
});
app.post("/api/auth/logout", (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});
app.get("/api/reports", requireAuth, async (req, res) => {
  try {
    const user = getReqUser(req);
    const reports = await listReports(user.id);
    res.json({ reports });
  } catch (error) {
    res.status(502).json({
      error: "Unable to load scan history.",
      details: formatCloudError(error)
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
      details: formatCloudError(error)
    });
  }
});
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
      let cloudWarning;
      try {
        savedReport = await insertReport({
          userId: user.id,
          fileName,
          fileType,
          totalFindings: result.total_findings,
          riskLevel: result.risk_level,
          detectedTypes: result.detected_types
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
        detected_types: result.detected_types
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Document processing failed.";
      res.status(400).json({ error: message });
    }
  }
);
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
    let cloudWarning;
    try {
      savedReport = await insertReport({
        userId: user.id,
        fileName,
        fileType,
        totalFindings: result.total_findings,
        riskLevel: result.risk_level,
        detectedTypes: result.detected_types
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
      detected_types: result.detected_types
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Text scan failed.";
    res.status(400).json({ error: message });
  }
});
app.get("/api/reports/export", requireAuth, async (req, res) => {
  try {
    const user = getReqUser(req);
    const reports = await listReports(user.id);
    const escapeCsv = (val) => {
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
        r.detected_types.join("; ")
      ])
    ];
    const csv = rows.map((row) => row.map(escapeCsv).join(",")).join("\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="cloud_scan_history.csv"');
    res.send(csv);
  } catch (error) {
    res.status(502).json({
      error: "Unable to export scan history.",
      details: formatCloudError(error)
    });
  }
});
app.use(
  (err, _req, res, next) => {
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
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path2.resolve(__dirname, "../dist");
    app.use(express.static(distPath));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path2.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CloudVault server running on http://0.0.0.0:${PORT} (${storageMode} storage)`);
  });
}
startServer();
