import { describe, expect, it } from "vitest";
import { MAX_PDF_BYTES, validatePdfFile } from "@/lib/validations/pdf";

describe("validatePdfFile", () => {
  it("accepts a PDF", () => {
    expect(validatePdfFile({ name: "report.pdf", type: "application/pdf", size: 1200 })).toBeNull();
  });

  it("rejects other file types", () => {
    expect(validatePdfFile({ name: "notes.txt", type: "text/plain", size: 20 })).toMatch(/PDF/);
  });

  it("rejects an empty file and a file over the size limit", () => {
    expect(validatePdfFile({ name: "empty.pdf", type: "application/pdf", size: 0 })).toMatch(/empty/);
    expect(
      validatePdfFile({ name: "large.pdf", type: "application/pdf", size: MAX_PDF_BYTES + 1 }),
    ).toMatch(/smaller/);
  });
});
