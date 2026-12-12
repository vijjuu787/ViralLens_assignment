import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { PdfExtractionError } from "../pdf-parser.errors.js";
import type { OcrProvider } from "../pdf-parser.types.js";
import { extractPdfBytes } from "../services/text-extraction.service.js";
import {
  blankPdf,
  corruptedPdf,
  mixedPdf,
  multiPagePdf,
  scannedPdf,
  structuredPdf,
} from "../../../test/pdf-fixtures.js";

function ocrReturning(text: string, images: Buffer[] = []): OcrProvider {
  return {
    async recognize(image: Buffer): Promise<string> {
      images.push(Buffer.from(image));
      return text;
    },
    async dispose(): Promise<void> {
      return undefined;
    },
  };
}

function ocrFailing(message: string): OcrProvider {
  return {
    async recognize(): Promise<string> {
      throw new Error(message);
    },
    async dispose(): Promise<void> {
      return undefined;
    },
  };
}

describe("pdf extraction", () => {
  test("extracts headings, paragraphs, and lists from a text PDF", async () => {
    const extracted = await extractPdfBytes(await structuredPdf());
    assert.equal(extracted.totalPages, 1);
    assert.equal(extracted.extractionMethod, "TEXT");
    assert.equal(extracted.metadata.title, "Quarterly Report");
    assert.equal(extracted.metadata.author, "Ada Lovelace");
    assert.equal(extracted.metadata.creationDate, "2024-06-01T00:00:00Z");
    const page = extracted.pages[0];
    assert.ok(page);
    assert.equal(page.pageNumber, 1);
    assert.equal(page.extractionMethod, "TEXT");
    assert.deepEqual(page.headings, ["Revenue Summary"]);
    assert.equal(page.paragraphs[0], "Alpha beta gamma delta. Epsilon zeta eta theta.");
    assert.equal(page.paragraphs[1], "This paragraph stands alone after a larger gap.");
    assert.equal(page.paragraphs.includes("Revenue Summary"), false);
    assert.deepEqual(page.lists, [
      { ordered: false, items: ["Fresh fruit", "Dried fruit"] },
    ]);
  });

  test("preserves page numbers for a multi-page PDF", async () => {
    const extracted = await extractPdfBytes(await multiPagePdf());
    assert.equal(extracted.totalPages, 2);
    assert.equal(extracted.pages[0]?.pageNumber, 1);
    assert.equal(extracted.pages[1]?.pageNumber, 2);
    assert.match(extracted.pages[0]?.text ?? "", /Page one body/);
    assert.match(extracted.pages[1]?.text ?? "", /Page two body/);
    assert.equal((extracted.pages[0]?.text ?? "").includes("Page two"), false);
  });

  test("keeps table columns and rows out of paragraphs", async () => {
    const extracted = await extractPdfBytes(await structuredPdf());
    const table = extracted.pages[0]?.tables[0];
    assert.ok(table);
    assert.equal(table.pageNumber, 1);
    assert.deepEqual(table.headers, ["Item", "Qty", "Price"]);
    assert.deepEqual(table.rows, [
      ["Apples", "2", "1.50"],
      ["Pears", "4", "2.00"],
    ]);
    assert.equal(
      extracted.pages[0]?.paragraphs.some((paragraph) => paragraph.includes("Apples")),
      false,
    );
  });

  test("runs OCR for a scanned page and keeps the page number", async () => {
    const images: Buffer[] = [];
    const extracted = await extractPdfBytes(await scannedPdf(), {
      ocr: ocrReturning(
        "Revenue Summary\n\nItem | Qty\nApples | 2\n\n- Fresh fruit",
        images,
      ),
    });
    assert.equal(extracted.extractionMethod, "OCR");
    assert.equal(extracted.pages.length, 1);
    assert.equal(extracted.pages[0]?.pageNumber, 1);
    assert.equal(extracted.pages[0]?.extractionMethod, "OCR");
    assert.deepEqual(extracted.pages[0]?.headings, ["Revenue Summary"]);
    assert.deepEqual(extracted.pages[0]?.tables[0]?.headers, ["Item", "Qty"]);
    assert.deepEqual(extracted.pages[0]?.tables[0]?.rows, [["Apples", "2"]]);
    assert.deepEqual(extracted.pages[0]?.lists, [
      { ordered: false, items: ["Fresh fruit"] },
    ]);
    assert.equal(images.length, 1);
    assert.equal(images[0]?.subarray(0, 4).toString("hex"), "89504e47");
  });

  test("uses text extraction and OCR together for a mixed PDF", async () => {
    const extracted = await extractPdfBytes(await mixedPdf(), {
      ocr: ocrReturning("Scanned body from the image page."),
    });
    assert.equal(extracted.extractionMethod, "MIXED");
    assert.equal(extracted.totalPages, 2);
    assert.equal(extracted.pages[0]?.extractionMethod, "TEXT");
    assert.match(extracted.pages[0]?.text ?? "", /enough extracted text/);
    assert.equal(extracted.pages[1]?.extractionMethod, "OCR");
    assert.equal(extracted.pages[1]?.pageNumber, 2);
    assert.match(extracted.pages[1]?.text ?? "", /Scanned body/);
  });

  test("accepts an empty page without classifying it as scanned", async () => {
    const extracted = await extractPdfBytes(await blankPdf(), {
      ocr: ocrFailing("OCR should not run for a blank page"),
    });
    assert.equal(extracted.extractionMethod, "TEXT");
    assert.equal(extracted.totalPages, 1);
    assert.equal(extracted.pages[0]?.text, "");
    assert.deepEqual(extracted.pages[0]?.paragraphs, []);
    assert.deepEqual(extracted.pages[0]?.tables, []);
    assert.equal(extracted.errorMessage, null);
  });

  test("rejects a corrupted PDF", async () => {
    await assert.rejects(extractPdfBytes(corruptedPdf()), (error: unknown) => {
      assert.ok(error instanceof PdfExtractionError);
      assert.equal(error.code, "MALFORMED");
      assert.match(error.message, /could not be read/);
      return true;
    });
  });

  test("rejects a password-protected PDF", async () => {
    const bytes = await readFile(
      fileURLToPath(new URL("./fixtures/password-protected.pdf", import.meta.url)),
    );
    await assert.rejects(extractPdfBytes(bytes), (error: unknown) => {
      assert.ok(error instanceof PdfExtractionError);
      assert.equal(error.code, "PASSWORD");
      assert.match(error.message, /password-protected/);
      assert.equal(error.message.includes("secret"), false);
      return true;
    });
  });

  test("fails the document when OCR fails for every scanned page", async () => {
    await assert.rejects(
      extractPdfBytes(await scannedPdf(), {
        ocr: ocrFailing("tesseract crashed on secret text"),
      }),
      (error: unknown) => {
        assert.ok(error instanceof PdfExtractionError);
        assert.equal(error.code, "OCR");
        assert.match(error.message, /could not be extracted/);
        assert.equal(error.message.includes("secret text"), false);
        return true;
      },
    );
  });

  test("keeps digital pages when OCR fails on a scanned page", async () => {
    const extracted = await extractPdfBytes(await mixedPdf(), {
      ocr: ocrFailing("engine down"),
    });
    assert.equal(extracted.extractionMethod, "MIXED");
    assert.match(extracted.pages[0]?.text ?? "", /enough extracted text/);
    assert.equal(extracted.pages[1]?.text, "");
    assert.equal(extracted.pages[1]?.ocrError, "OCR failed");
    assert.equal(extracted.errorMessage, "OCR failed for page 2");
  });
});
