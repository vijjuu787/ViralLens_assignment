export interface PositionedCell {
  text: string;
  x: number;
}

export interface PositionedLine {
  y: number;
  x: number;
  height: number;
  cells: PositionedCell[];
  text: string;
}

export interface DraftTable {
  headers: string[];
  rows: string[][];
  pageNumber: number;
}

export interface DraftList {
  ordered: boolean;
  items: string[];
}

export interface DraftPage {
  pageNumber: number;
  text: string;
  headings: string[];
  paragraphs: string[];
  lists: DraftList[];
  tables: DraftTable[];
  extractionMethod: "TEXT" | "OCR";
  ocrError: string | null;
}

export interface DraftMetadata {
  title: string | null;
  author: string | null;
  creationDate: string | null;
}

export interface DraftDocument {
  totalPages: number;
  metadata: DraftMetadata;
  extractionMethod: "TEXT" | "OCR" | "MIXED";
  pages: DraftPage[];
  errorMessage: string | null;
}

export interface PageStructure {
  text: string;
  headings: string[];
  paragraphs: string[];
  lists: DraftList[];
  tables: DraftTable[];
}

/**
 * OCR engines implement this. The pipeline depends on the interface so a later
 * provider can replace Tesseract without changing page or storage code.
 */
export interface OcrProvider {
  recognize(image: Buffer): Promise<string>;
  dispose(): Promise<void>;
}
