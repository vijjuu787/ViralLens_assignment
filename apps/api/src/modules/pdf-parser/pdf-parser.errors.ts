export type PdfFailureCode =
  "PASSWORD" | "MALFORMED" | "EMPTY" | "OCR" | "STORAGE" | "UNKNOWN";

export class PdfExtractionError extends Error {
  readonly code: PdfFailureCode;

  constructor(code: PdfFailureCode, message: string) {
    super(message);
    this.name = "PdfExtractionError";
    this.code = code;
  }
}
