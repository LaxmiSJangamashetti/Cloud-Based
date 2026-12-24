import path from "node:path";
import mammoth from "mammoth";
import { extractText } from "unpdf";

export type FileType = "txt" | "pdf" | "docx" | "unknown";

export function getFileType(fileName: string): FileType {
  const ext = path.extname(fileName).toLowerCase().replace(".", "");
  if (ext === "txt" || ext === "pdf" || ext === "docx") {
    return ext;
  }
  return "unknown";
}

export async function readDocumentBuffer(
  fileName: string,
  buffer: Buffer
): Promise<string> {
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
        mergePages: true,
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
