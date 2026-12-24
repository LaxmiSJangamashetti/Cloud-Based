export type RiskLevel = "Low" | "Medium" | "High";

export type FileType = "txt" | "pdf" | "docx" | "unknown";

export interface Finding {
  type: string;
  severity: RiskLevel;
  masked_value: string;
}

export interface ScanReport {
  id: string;
  file_name: string;
  file_type: FileType;
  scan_date: string;
  total_findings: number;
  risk_level: RiskLevel;
  detected_types: string[];
}

export interface ScanResponse {
  report: ScanReport | null;
  cloud_saved: boolean;
  cloud_warning?: string;
  findings: Finding[];
  total_findings: number;
  risk_level: RiskLevel;
  masked_text: string;
  detected_types: string[];
}

export interface AuthUser {
  id: string;
  username: string;
}

export interface AppConfig {
  storageMode: "supabase" | "memory";
}
