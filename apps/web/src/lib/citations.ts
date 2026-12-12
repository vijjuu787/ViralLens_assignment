export interface CitationBoundingBox {
  pageNumber: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Citation {
  reference: number | null;
  documentId: string | null;
  documentName: string | null;
  pageNumber: number | null;
  snippet: string | null;
  boundingBoxes: CitationBoundingBox[];
}

export interface CitationTarget {
  documentId: string;
  pageNumber: number;
  snippet: string | null;
  boundingBoxes: CitationBoundingBox[];
}

const TARGET_KEY = "virallens:citation-target";

export function citationHref(citation: Pick<Citation, "documentId" | "pageNumber">): string | null {
  if (!citation.documentId || !citation.pageNumber) {
    return null;
  }
  return `/documents/${citation.documentId}?page=${citation.pageNumber}`;
}

export function parseCitations(value: unknown): Citation[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item) => {
    const citation = parseCitation(item);
    return citation ? [citation] : [];
  });
}

export function saveCitationTarget(citation: Citation): void {
  if (!citation.documentId || !citation.pageNumber || typeof sessionStorage === "undefined") {
    return;
  }

  const target: CitationTarget = {
    documentId: citation.documentId,
    pageNumber: citation.pageNumber,
    snippet: citation.snippet,
    boundingBoxes: citation.boundingBoxes,
  };
  sessionStorage.setItem(TARGET_KEY, JSON.stringify(target));
}

export function readCitationTarget(documentId: string): CitationTarget | null {
  if (typeof sessionStorage === "undefined") {
    return null;
  }

  const raw = sessionStorage.getItem(TARGET_KEY);
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<CitationTarget>;
    if (parsed.documentId !== documentId || typeof parsed.pageNumber !== "number") {
      return null;
    }
    return {
      documentId,
      pageNumber: parsed.pageNumber,
      snippet: typeof parsed.snippet === "string" ? parsed.snippet : null,
      boundingBoxes: Array.isArray(parsed.boundingBoxes) ? parsed.boundingBoxes.filter(isBox) : [],
    };
  } catch {
    return null;
  }
}

function parseCitation(value: unknown): Citation | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const raw = value as Record<string, unknown>;
  const documentId = typeof raw.documentId === "string" && raw.documentId.length > 0 ? raw.documentId : null;
  const documentName =
    typeof raw.documentName === "string" && raw.documentName.length > 0 ? raw.documentName : null;
  const pageNumber =
    typeof raw.pageNumber === "number" && Number.isInteger(raw.pageNumber) && raw.pageNumber > 0
      ? raw.pageNumber
      : null;
  const snippet = typeof raw.snippet === "string" && raw.snippet.length > 0 ? raw.snippet : null;
  const reference =
    typeof raw.reference === "number" && Number.isInteger(raw.reference) && raw.reference > 0
      ? raw.reference
      : null;

  if (!documentId && !documentName && !pageNumber && !snippet) {
    return null;
  }

  return {
    reference,
    documentId,
    documentName,
    pageNumber,
    snippet,
    boundingBoxes: Array.isArray(raw.boundingBoxes) ? raw.boundingBoxes.filter(isBox) : [],
  };
}

function isUnitInterval(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

function isBox(value: unknown): value is CitationBoundingBox {
  if (!value || typeof value !== "object") {
    return false;
  }
  const box = value as Partial<CitationBoundingBox>;
  return (
    typeof box.pageNumber === "number" &&
    Number.isInteger(box.pageNumber) &&
    box.pageNumber > 0 &&
    isUnitInterval(box.x) &&
    isUnitInterval(box.y) &&
    isUnitInterval(box.width) &&
    isUnitInterval(box.height)
  );
}
