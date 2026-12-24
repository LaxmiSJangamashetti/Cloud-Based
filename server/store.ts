import crypto from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { FileType } from "./fileReader.ts";

export interface ScanReport {
  id: string;
  user_id: string;
  file_name: string;
  file_type: FileType;
  scan_date: string;
  total_findings: number;
  risk_level: "Low" | "Medium" | "High";
  detected_types: string[];
}

const supabaseUrl = process.env.SUPABASE_URL?.trim() || "";
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY?.trim() || "";

let supabaseClient: SupabaseClient | null = null;
if (supabaseUrl && supabaseSecretKey && /^https?:\/\//i.test(supabaseUrl)) {
  supabaseClient = createClient(supabaseUrl, supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const storageMode: "supabase" | "memory" = supabaseClient
  ? "supabase"
  : "memory";

// In-memory store keyed by user_id (mocked fallback when Supabase env vars are not set)
const memoryReports = new Map<string, ScanReport[]>();

export function formatCloudError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (message.toLowerCase().includes("getaddrinfo") || message.toLowerCase().includes("fetch failed")) {
    return "The Supabase project URL could not be resolved. Check SUPABASE_URL in your environment variables.";
  }
  return message;
}

export async function listReports(userId: string): Promise<ScanReport[]> {
  if (supabaseClient) {
    const { data, error } = await supabaseClient
      .from("scan_reports")
      .select("id, file_name, file_type, scan_date, total_findings, risk_level, detected_types")
      .order("scan_date", { ascending: false });

    if (error) {
      throw new Error(formatCloudError(error));
    }

    return (data || []).map((row) => ({
      id: String(row.id),
      user_id: userId,
      file_name: String(row.file_name || "document"),
      file_type: (row.file_type as FileType) || "unknown",
      scan_date: String(row.scan_date || new Date().toISOString()),
      total_findings: Number(row.total_findings || 0),
      risk_level: (row.risk_level as "Low" | "Medium" | "High") || "Low",
      detected_types: Array.isArray(row.detected_types) ? row.detected_types : [],
    }));
  }

  return [...(memoryReports.get(userId) || [])].sort(
    (a, b) => new Date(b.scan_date).getTime() - new Date(a.scan_date).getTime()
  );
}

export async function insertReport(input: {
  userId: string;
  fileName: string;
  fileType: FileType;
  totalFindings: number;
  riskLevel: "Low" | "Medium" | "High";
  detectedTypes: string[];
}): Promise<ScanReport> {
  const report: ScanReport = {
    id: crypto.randomUUID(),
    user_id: input.userId,
    file_name: input.fileName,
    file_type: input.fileType,
    scan_date: new Date().toISOString(),
    total_findings: input.totalFindings,
    risk_level: input.riskLevel,
    detected_types: input.detectedTypes,
  };

  if (supabaseClient) {
    const { data, error } = await supabaseClient
      .from("scan_reports")
      .insert({
        file_name: report.file_name,
        total_findings: report.total_findings,
        risk_level: report.risk_level,
      })
      .select("id, file_name, scan_date, total_findings, risk_level")
      .single();

    if (error) {
      throw new Error(formatCloudError(error));
    }

    return {
      ...report,
      id: String(data?.id ?? report.id),
      scan_date: String(data?.scan_date ?? report.scan_date),
    };
  }

  const existing = memoryReports.get(input.userId) || [];
  existing.unshift(report);
  memoryReports.set(input.userId, existing);
  return report;
}

export async function deleteReport(userId: string, reportId: string): Promise<boolean> {
  if (supabaseClient) {
    const { error } = await supabaseClient
      .from("scan_reports")
      .delete()
      .eq("id", reportId);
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
