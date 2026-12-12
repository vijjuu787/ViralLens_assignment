import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PdfExtractionError } from "../pdf-parser.errors.js";
import type { DraftDocument, DraftPage, OcrProvider } from "../pdf-parser.types.js";
import {
  buildPlainTextStructure,
  buildPositionedStructure,
  layoutLines,
} from "./document-structure.service.js";
import { createOcrProvider } from "./ocr.service.js";
import {
  countImageOperators,
  imageOperatorCodes,
  renderPageImages,
  type PdfImagePage,
  type PdfOperatorList,
} from "./page-image.service.js";
import {
  formatOcrPageErrors,
  pageNeedsOcr,
  resolveDocumentMethod,
} from "./scanned-detection.service.js";

const require = createRequire(import.meta.url);

interface PdfPage extends PdfImagePage {
  getTextContent(): Promise<{ items: unknown[] }>;
  cleanup(): void;
}

interface PdfDocument {
  numPages: number;
  getPage(pageNumber: number): Promise<PdfPage>;
  getMetadata(): Promise<{ info?: unknown }>;
  destroy(): Promise<void>;
}

interface PdfLoadingTask {
  promise: Promise<PdfDocument>;
  destroy(): Promise<void>;
}

interface PdfjsModule {
  getDocument(params: {
    data: Uint8Array;
    verbosity?: number;
    isEvalSupported?: boolean;
    disableFontFace?: boolean;
  }): PdfLoadingTask;
  OPS: Record<string, number>;
}

export interface ExtractPdfOptions {
  ocr?: OcrProvider;
}

function isPdfjsModule(value: unknown): value is PdfjsModule {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.getDocument === "function" &&
    typeof record.OPS === "object" &&
    record.OPS !== null
  );
}

let pdfjsModule: Promise<PdfjsModule> | undefined;

function loadPdfjs(): Promise<PdfjsModule> {
  if (!pdfjsModule) {
    pdfjsModule = (async () => {
      const pdfjsPath = require.resolve("pdfjs-dist/legacy/build/pdf.mjs");
      const loaded: unknown = await import(pathToFileURL(pdfjsPath).href);
      if (!isPdfjsModule(loaded)) {
        throw new Error("pdfjs module did not load");
      }
      return loaded;
    })();
  }
  return pdfjsModule;
}

function optionalString(info: Record<string, unknown>, key: string): string | null {
  const value = info[key];
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 500) : null;
}

function pdfDateToIso(value: string | null): string | null {
  if (!value) {
    return null;
  }
  const match = /^D:(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(value);
  if (!match) {
    return value;
  }
  const [, year, month, day, hour, minute, second] = match;
  return `${year}-${month}-${day}T${hour}:${minute}:${second}Z`;
}

function readMetadata(info: unknown): DraftDocument["metadata"] {
  if (!info || typeof info !== "object") {
    return { title: null, author: null, creationDate: null };
  }
  const record = info as Record<string, unknown>;
  return {
    title: optionalString(record, "Title"),
    author: optionalString(record, "Author"),
    creationDate: pdfDateToIso(optionalString(record, "CreationDate")),
  };
}

function loadFailure(error: unknown): PdfExtractionError {
  if (error instanceof PdfExtractionError) {
    return error;
  }
  if (error instanceof Error && error.name === "PasswordException") {
    return new PdfExtractionError(
      "PASSWORD",
      "This PDF is password-protected and cannot be processed",
    );
  }
  return new PdfExtractionError("MALFORMED", "The PDF could not be read");
}

async function recognizePage(
  provider: OcrProvider,
  images: Buffer[],
  pageNumber: number,
): Promise<DraftPage> {
  if (images.length === 0) {
    console.error(`OCR failed page=${pageNumber} code=no-image`);
    return emptyOcrPage(pageNumber);
  }

  try {
    const parts: string[] = [];
    for (const image of images) {
      const text = (await provider.recognize(image)).trim();
      if (text.length > 0) {
        parts.push(text);
      }
    }
    const recognized = parts.join("\n").trim();
    if (recognized.length === 0) {
      console.error(`OCR failed page=${pageNumber} code=empty`);
      return emptyOcrPage(pageNumber);
    }
    const structure = buildPlainTextStructure(recognized, pageNumber);
    return {
      pageNumber,
      ...structure,
      extractionMethod: "OCR",
      ocrError: null,
    };
  } catch (error) {
    console.error(
      `OCR failed page=${pageNumber} code=${error instanceof Error ? error.name : "Error"}`,
    );
    return emptyOcrPage(pageNumber);
  }
}

function emptyOcrPage(pageNumber: number): DraftPage {
  return {
    pageNumber,
    text: "",
    headings: [],
    paragraphs: [],
    lists: [],
    tables: [],
    extractionMethod: "OCR",
    ocrError: "OCR failed",
  };
}

async function extractOpenDocument(
  pdf: PdfDocument,
  imageOps: Set<number>,
  workDir: string,
  resolveOcr: () => OcrProvider,
): Promise<DraftDocument> {
  if (pdf.numPages <= 0) {
    throw new PdfExtractionError("EMPTY", "The PDF has no pages");
  }

  const metadataResult = await pdf.getMetadata();
  const pages: DraftPage[] = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    try {
      const operatorList: PdfOperatorList = await page.getOperatorList();
      const imageCount = countImageOperators(operatorList.fnArray, imageOps);
      const content = await page.getTextContent();
      const structure = buildPositionedStructure(layoutLines(content.items), pageNumber);
      if (!pageNeedsOcr(structure.text, imageCount)) {
        pages.push({
          pageNumber,
          ...structure,
          extractionMethod: "TEXT",
          ocrError: null,
        });
        continue;
      }

      try {
        const images = await renderPageImages(
          page,
          operatorList,
          imageOps,
          workDir,
          pageNumber,
        );
        pages.push(await recognizePage(resolveOcr(), images, pageNumber));
      } catch (error) {
        console.error(
          `OCR failed page=${pageNumber} code=${error instanceof Error ? error.name : "Error"}`,
        );
        pages.push(emptyOcrPage(pageNumber));
      }
    } finally {
      page.cleanup();
    }
  }

  const failedPages = pages
    .filter((page) => page.ocrError)
    .map((page) => page.pageNumber);
  const hasContent = pages.some(
    (page) =>
      page.text.trim().length > 0 ||
      page.headings.length > 0 ||
      page.paragraphs.length > 0 ||
      page.tables.length > 0,
  );
  if (!hasContent && failedPages.length > 0) {
    throw new PdfExtractionError(
      "OCR",
      "Text could not be extracted from the scanned pages",
    );
  }

  return {
    totalPages: pdf.numPages,
    metadata: readMetadata(metadataResult.info),
    extractionMethod: resolveDocumentMethod(pages),
    pages,
    errorMessage: formatOcrPageErrors(failedPages),
  };
}

export async function extractPdfBytes(
  bytes: Buffer,
  options: ExtractPdfOptions = {},
): Promise<DraftDocument> {
  const workDir = await mkdtemp(path.join(os.tmpdir(), "virallens-pdf-"));
  let ownedOcr: OcrProvider | undefined;
  try {
    const pdfjs = await loadPdfjs();
    const task = pdfjs.getDocument({
      data: Uint8Array.from(bytes),
      verbosity: 0,
      isEvalSupported: false,
      disableFontFace: true,
    });
    let pdf: PdfDocument | undefined;
    try {
      pdf = await task.promise;
      return await extractOpenDocument(
        pdf,
        imageOperatorCodes(pdfjs.OPS),
        workDir,
        () => {
          if (options.ocr) {
            return options.ocr;
          }
          if (!ownedOcr) {
            ownedOcr = createOcrProvider();
          }
          return ownedOcr;
        },
      );
    } catch (error) {
      throw loadFailure(error);
    } finally {
      await pdf?.destroy().catch(() => undefined);
      await task.destroy().catch(() => undefined);
    }
  } finally {
    await ownedOcr?.dispose().catch(() => undefined);
    await rm(workDir, { recursive: true, force: true });
  }
}

export async function extractPdfAtPath(
  filePath: string,
  options: ExtractPdfOptions = {},
): Promise<DraftDocument> {
  const bytes = await readFile(filePath);
  return extractPdfBytes(bytes, options);
}
