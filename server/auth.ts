import crypto from "node:crypto";
import type { Request, Response } from "express";

export interface AuthUser {
  id: string;
  username: string;
}

interface StoredUser {
  id: string;
  username: string;
  displayName: string;
  salt: string;
  hash: string;
  failedAttempts: number;
  lockedUntil: number | null;
}

const USERNAME_PATTERN = /^[a-z0-9_.-]{3,30}$/;
const MIN_PASSWORD_LENGTH = 10;
const MAX_PASSWORD_LENGTH = 128;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;
const SESSION_MS = 8 * 60 * 60 * 1000;
const COOKIE_NAME = "cloudvault_session";

const COMMON_PASSWORDS = new Set([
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
  "iloveyou123",
]);

const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString("hex");

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, actualSalt, 64).toString("hex");
  return { salt: actualSalt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

// Seed default local account matching original auth.py
const defaultUsername = (process.env.APP_USERNAME || "Laxmi").trim();
const defaultPassword = process.env.APP_PASSWORD || "Laxmi@123";
const defaultCreds = hashPassword(defaultPassword);

const usersByKey = new Map<string, StoredUser>();
usersByKey.set(defaultUsername.toLowerCase(), {
  id: "local-default-user",
  username: defaultUsername.toLowerCase(),
  displayName: defaultUsername,
  salt: defaultCreds.salt,
  hash: defaultCreds.hash,
  failedAttempts: 0,
  lockedUntil: null,
});

export function validateRegistration(
  username: string,
  password: string,
  confirmPassword: string
): string | null {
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

export function registerUser(
  username: string,
  password: string,
  confirmPassword: string
): { error?: string; user?: AuthUser } {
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
  const newUser: StoredUser = {
    id: crypto.randomUUID(),
    username: key,
    displayName: raw,
    salt: creds.salt,
    hash: creds.hash,
    failedAttempts: 0,
    lockedUntil: null,
  };
  usersByKey.set(key, newUser);

  return {
    user: { id: newUser.id, username: newUser.displayName },
  };
}

export function authenticateUser(
  username: string,
  password: string
): { error?: string; user?: AuthUser } {
  const raw = (username || "").trim();
  if (!raw || !password) {
    return { error: "Please enter both your username and password." };
  }

  const key = raw.toLowerCase();
  const record = usersByKey.get(key);
  if (!record) {
    // Timing equalization
    verifyPassword(password, defaultCreds.salt, defaultCreds.hash);
    return { error: "Invalid username or password. Please try again." };
  }

  const now = Date.now();
  if (record.lockedUntil && record.lockedUntil > now) {
    return {
      error: "Too many failed attempts. Please wait a few minutes and try again.",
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
    user: { id: record.id, username: record.displayName },
  };
}

function signToken(payload: { id: string; username: string; exp: number }): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): AuthUser | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8")) as {
      id: string;
      username: string;
      exp: number;
    };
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

function parseCookies(header?: string): Record<string, string> {
  const result: Record<string, string> = {};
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

export function setSessionCookie(req: Request, res: Response, user: AuthUser): void {
  const token = signToken({
    id: user.id,
    username: user.username,
    exp: Date.now() + SESSION_MS,
  });
  const isSecure =
    req.secure ||
    req.headers["x-forwarded-proto"] === "https" ||
    process.env.NODE_ENV === "production";

  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: isSecure ? "none" : "lax",
    secure: isSecure,
    maxAge: SESSION_MS,
    path: "/",
  });
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isSecure =
    req.secure ||
    req.headers["x-forwarded-proto"] === "https" ||
    process.env.NODE_ENV === "production";

  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: isSecure ? "none" : "lax",
    secure: isSecure,
    path: "/",
  });
}

export function getSessionUser(req: Request): AuthUser | null {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[COOKIE_NAME];
  if (!token) return null;
  return verifyToken(token);
}
