import { formatBytes } from "@/lib/format";

export const MAX_PDF_BYTES = 25 * 1024 * 1024;

export function validatePdfFile(file: Pick<File, "name" | "size" | "type">): string | null {
  const extensionOk = file.name.toLowerCase().endsWith(".pdf");
  const typeOk = file.type === "application/pdf" || file.type === "";
  if (!extensionOk || !typeOk) {
    return "Only PDF files can be uploaded.";
  }
  if (file.size <= 0) {
    return "The selected file is empty.";
  }
  if (file.size > MAX_PDF_BYTES) {
    return `PDF must be ${formatBytes(MAX_PDF_BYTES)} or smaller.`;
  }
  return null;
}
