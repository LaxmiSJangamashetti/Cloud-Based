import type { AppConfig, AuthUser, ScanReport, ScanResponse } from "./types.ts";

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      (data as { error?: string; details?: string }).error ||
      (data as { details?: string }).details ||
      `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export async function fetchConfig(): Promise<AppConfig> {
  const res = await fetch("/api/config", { credentials: "include" });
  return parseJson<AppConfig>(res);
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const res = await fetch("/api/auth/me", { credentials: "include" });
  const data = await parseJson<{ user: AuthUser | null }>(res);
  return data.user;
}

export async function login(username: string, password: string): Promise<AuthUser> {
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ username, password }),
  });
  const data = await parseJson<{ user: AuthUser }>(res);
  return data.user;
}

export async function register(
  username: string,
  password: string,
  confirmPassword: string
): Promise<{ ok: boolean; message: string }> {
  const res = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ username, password, confirmPassword }),
  });
  return parseJson<{ ok: boolean; message: string }>(res);
}

export async function logout(): Promise<void> {
  await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "include",
  });
}

export async function fetchReports(): Promise<ScanReport[]> {
  const res = await fetch("/api/reports", { credentials: "include" });
  const data = await parseJson<{ reports: ScanReport[] }>(res);
  return data.reports;
}

export async function removeReport(id: string): Promise<void> {
  const res = await fetch(`/api/reports/${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "include",
  });
  await parseJson<{ ok: boolean }>(res);
}

export async function scanDocumentFile(file: File): Promise<ScanResponse> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch("/api/scan", {
    method: "POST",
    credentials: "include",
    body: formData,
  });
  return parseJson<ScanResponse>(res);
}

export async function scanDocumentText(
  text: string,
  fileName: string
): Promise<ScanResponse> {
  const res = await fetch("/api/scan-text", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ text, fileName }),
  });
  return parseJson<ScanResponse>(res);
}
