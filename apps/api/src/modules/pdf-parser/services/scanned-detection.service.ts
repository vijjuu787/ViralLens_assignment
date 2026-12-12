const MIN_DIGITAL_TEXT_CHARS = 20;

export function significantCharCount(text: string): number {
  return text.replace(/\s+/g, "").length;
}

/**
 * A page is scanned when it has an embedded image and almost no digital text.
 * A blank page with neither text nor images stays digital. One empty page does
 * not make the whole document scanned; the document method is decided later.
 */
export function pageNeedsOcr(text: string, embeddedImageCount: number): boolean {
  if (embeddedImageCount <= 0) {
    return false;
  }
  return significantCharCount(text) < MIN_DIGITAL_TEXT_CHARS;
}

export function resolveDocumentMethod(
  pages: Array<{
    extractionMethod: "TEXT" | "OCR";
    text: string;
    headings: string[];
    paragraphs: string[];
    tables: unknown[];
  }>,
): "TEXT" | "OCR" | "MIXED" {
  const usedOcr = pages.some((page) => page.extractionMethod === "OCR");
  const usedDigital = pages.some(
    (page) =>
      page.extractionMethod === "TEXT" &&
      (page.text.trim().length > 0 ||
        page.headings.length > 0 ||
        page.paragraphs.length > 0 ||
        page.tables.length > 0),
  );
  if (usedOcr && usedDigital) {
    return "MIXED";
  }
  if (usedOcr) {
    return "OCR";
  }
  return "TEXT";
}

export function formatOcrPageErrors(pageNumbers: number[]): string | null {
  if (pageNumbers.length === 0) {
    return null;
  }
  if (pageNumbers.length === 1) {
    return `OCR failed for page ${pageNumbers[0]}`;
  }
  return `OCR failed for pages ${pageNumbers.join(", ")}`;
}
