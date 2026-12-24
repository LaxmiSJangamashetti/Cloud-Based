export interface Finding {
  type: string;
  severity: "Low" | "Medium" | "High";
  masked_value: string;
}

export interface ScanResult {
  findings: Finding[];
  total_findings: number;
  risk_level: "Low" | "Medium" | "High";
  masked_text: string;
  detected_types: string[];
}

interface PatternDefinition {
  regex: RegExp;
  severity: "Low" | "Medium" | "High";
}

const PATTERNS: Record<string, PatternDefinition> = {
  "Email Address": {
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    severity: "Medium",
  },
  "Aadhaar-like Number": {
    regex: /(?<!\d)(?:\d{4}[- ]?){2}\d{4}(?!\d)/g,
    severity: "High",
  },
  "Indian Phone Number": {
    regex: /(?<!\d)(?:\+91[- ]?)?[6-9]\d{9}(?!\d)/g,
    severity: "Medium",
  },
  "Credit Card-like Number": {
    regex: /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g,
    severity: "High",
  },
  "IP Address": {
    regex: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
    severity: "Low",
  },
};

export function maskData(value: string, dataType: string): string {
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

export function scanText(text: string): ScanResult {
  const matches: Array<{
    start: number;
    end: number;
    value: string;
    type: string;
    severity: "Low" | "Medium" | "High";
  }> = [];

  for (const [dataType, details] of Object.entries(PATTERNS)) {
    const regex = new RegExp(details.regex.source, details.regex.flags);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      matches.push({
        start: match.index,
        end: match.index + match[0].length,
        value: match[0],
        type: dataType,
        severity: details.severity,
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

  const findings: Finding[] = [];
  const replacements: Array<{ start: number; end: number; replacement: string }> = [];
  let previousEnd = -1;

  for (const match of matches) {
    if (match.start < previousEnd) continue;

    const maskedValue = maskData(match.value, match.type);
    findings.push({
      type: match.type,
      severity: match.severity,
      masked_value: maskedValue,
    });
    replacements.push({
      start: match.start,
      end: match.end,
      replacement: maskedValue,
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

  let riskLevel: "Low" | "Medium" | "High" = "Low";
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
    detected_types: detectedTypes,
  };
}
