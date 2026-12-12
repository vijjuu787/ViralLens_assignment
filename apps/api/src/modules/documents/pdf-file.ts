import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { open } from "node:fs/promises";
import path from "node:path";
import { HttpError } from "../../middleware/error-handler.js";

const PDF_HEADER = Buffer.from("%PDF-");
const PDF_EOF = Buffer.from("%%EOF");

function stripControls(value: string): string {
  let result = "";
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code >= 32 && code !== 127) {
      result += char;
    }
  }
  return result;
}

export function sanitizeFilename(original: string): string {
  const normalized = original.replace(/\\/g, "/");
  const base = path.basename(normalized);
  const withoutControls = stripControls(base);
  const cleaned = withoutControls
    .replace(/[^A-Za-z0-9._() -]/g, "_")
    .replace(/^\.+/, "")
    .trim()
    .slice(0, 180);
  const withExtension = cleaned.toLowerCase().endsWith(".pdf") ? cleaned : `${cleaned}.pdf`;
  if (withExtension === ".pdf" || withExtension === "_.pdf") {
    return "document.pdf";
  }
  return withExtension;
}

export function titleFromFilename(filename: string): string {
  const title = filename.replace(/\.pdf$/i, "").trim().slice(0, 200);
  return title || "Document";
}

export async function inspectPdf(filePath: string, size: number): Promise<void> {
  if (!Number.isSafeInteger(size) || size <= 0) {
    throw new HttpError(400, "The uploaded file is empty");
  }

  const handle = await open(filePath, "r");
  try {
    const header = Buffer.alloc(PDF_HEADER.length);
    const headerRead = await handle.read(header, 0, header.length, 0);
    if (headerRead.bytesRead < PDF_HEADER.length || !header.subarray(0, headerRead.bytesRead).equals(PDF_HEADER)) {
      throw new HttpError(400, "The file is not a valid PDF");
    }

    const tailSize = Math.min(1024, size);
    const tail = Buffer.alloc(tailSize);
    const tailRead = await handle.read(tail, 0, tailSize, size - tailSize);
    if (!tail.subarray(0, tailRead.bytesRead).includes(PDF_EOF)) {
      throw new HttpError(400, "The PDF file is corrupted or incomplete");
    }
  } finally {
    await handle.close();
  }
}

export function checksumFile(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const stream = createReadStream(filePath);
    stream.on("error", reject);
    stream.on("data", (chunk) => {
      hash.update(chunk);
    });
    stream.on("end", () => {
      resolve(hash.digest("hex"));
    });
  });
}
