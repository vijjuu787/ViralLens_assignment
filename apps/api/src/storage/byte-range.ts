import { HttpError } from "../middleware/error-handler.js";

export interface ByteRange {
  start: number;
  end: number;
}

export function parseByteRange(header: string | undefined, size: number): ByteRange | null {
  if (!header) {
    return null;
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || size <= 0) {
    throw new HttpError(416, "Invalid range");
  }

  const startText = match[1] ?? "";
  const endText = match[2] ?? "";
  let start: number;
  let end: number;

  if (startText === "" && endText !== "") {
    const suffix = Number(endText);
    if (!Number.isInteger(suffix) || suffix <= 0) {
      throw new HttpError(416, "Invalid range");
    }
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else if (startText !== "") {
    start = Number(startText);
    end = endText === "" ? size - 1 : Number(endText);
  } else {
    throw new HttpError(416, "Invalid range");
  }

  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || start >= size) {
    throw new HttpError(416, "Invalid range");
  }

  return { start, end: Math.min(end, size - 1) };
}

export function clampSignedExpiry(expiresInSeconds: number | undefined): number {
  const requested = expiresInSeconds ?? 60;
  if (!Number.isFinite(requested)) {
    return 60;
  }
  return Math.min(120, Math.max(1, Math.floor(requested)));
}
