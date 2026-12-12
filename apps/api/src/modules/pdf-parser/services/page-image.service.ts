import { writeFile } from "node:fs/promises";
import path from "node:path";
import { createCanvas, ImageData } from "@napi-rs/canvas";

const MAX_PIXELS = 20_000_000;

export interface PdfBitmap {
  width?: number;
  height?: number;
  kind?: number;
  data?: Uint8Array | Uint8ClampedArray;
}

export interface PdfOperatorList {
  fnArray: number[];
  argsArray: unknown[][];
}

export interface PdfImagePage {
  getOperatorList(): Promise<PdfOperatorList>;
  objs: { get(name: string, callback: (value: unknown) => void): void };
}

const IMAGE_OP_NAMES = [
  "paintImageXObject",
  "paintImageXObjectRepeat",
  "paintImageMaskXObject",
  "paintInlineImageXObject",
  "paintInlineImageXObjectGroup",
];

export function imageOperatorCodes(ops: Record<string, number>): Set<number> {
  const codes = new Set<number>();
  for (const name of IMAGE_OP_NAMES) {
    const code = ops[name];
    if (typeof code === "number") {
      codes.add(code);
    }
  }
  return codes;
}

export function countImageOperators(fnArray: number[], imageOps: Set<number>): number {
  return fnArray.reduce((count, code) => (imageOps.has(code) ? count + 1 : count), 0);
}

function isBitmap(value: unknown): value is PdfBitmap {
  return typeof value === "object" && value !== null && "data" in value;
}

function readImage(page: PdfImagePage, name: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("image timeout"));
    }, 10_000);
    page.objs.get(name, (value: unknown) => {
      clearTimeout(timer);
      resolve(value);
    });
  });
}

function toRgba(image: PdfBitmap): Uint8ClampedArray | null {
  const width = image.width ?? 0;
  const height = image.height ?? 0;
  const data = image.data;
  if (!data || width <= 0 || height <= 0 || width * height > MAX_PIXELS) {
    return null;
  }

  const rgba = new Uint8ClampedArray(width * height * 4);
  if (image.kind === 3 || data.length === width * height * 4) {
    rgba.set(data);
    return rgba;
  }

  if (image.kind === 2 || data.length === width * height * 3) {
    for (let source = 0, target = 0; source + 2 < data.length; source += 3, target += 4) {
      rgba[target] = data[source] ?? 0;
      rgba[target + 1] = data[source + 1] ?? 0;
      rgba[target + 2] = data[source + 2] ?? 0;
      rgba[target + 3] = 255;
    }
    return rgba;
  }

  if (image.kind === 1) {
    let bitIndex = 0;
    const pixelCount = width * height;
    for (let pixel = 0; pixel < pixelCount; pixel += 1) {
      const byte = data[Math.floor(bitIndex / 8)] ?? 0;
      const bit = (byte >> (7 - (bitIndex % 8))) & 1;
      const value = bit === 0 ? 0 : 255;
      const offset = pixel * 4;
      rgba[offset] = value;
      rgba[offset + 1] = value;
      rgba[offset + 2] = value;
      rgba[offset + 3] = 255;
      bitIndex += 1;
      if ((pixel + 1) % width === 0) {
        bitIndex = Math.ceil(bitIndex / 8) * 8;
      }
    }
    return rgba;
  }

  return null;
}

function encodeBitmap(image: PdfBitmap): Buffer | null {
  const data = image.data;
  if (data && data.length > 2 && data[0] === 0xff && data[1] === 0xd8) {
    return Buffer.from(data);
  }

  const width = image.width ?? 0;
  const height = image.height ?? 0;
  const rgba = toRgba(image);
  if (!rgba) {
    return null;
  }

  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.putImageData(new ImageData(rgba, width, height), 0, 0);
  return canvas.toBuffer("image/png");
}

export async function renderPageImages(
  page: PdfImagePage,
  operatorList: PdfOperatorList,
  imageOps: Set<number>,
  workDir: string,
  pageNumber: number,
): Promise<Buffer[]> {
  const names: string[] = [];
  for (let index = 0; index < operatorList.fnArray.length; index += 1) {
    const code = operatorList.fnArray[index];
    if (code === undefined || !imageOps.has(code)) {
      continue;
    }
    const args = operatorList.argsArray[index];
    const name = args?.[0];
    if (typeof name === "string" && name.length > 0) {
      names.push(name);
    }
  }

  const encoded: Array<{ buffer: Buffer; area: number }> = [];
  for (const [index, name] of names.entries()) {
    let value: unknown;
    try {
      value = await readImage(page, name);
    } catch (error) {
      console.error(
        `Could not read an embedded image on page ${pageNumber} (${error instanceof Error ? error.name : "Error"})`,
      );
      continue;
    }
    if (!isBitmap(value)) {
      continue;
    }
    const buffer = encodeBitmap(value);
    if (!buffer) {
      continue;
    }
    await writeFile(path.join(workDir, `page-${pageNumber}-image-${index}.png`), buffer);
    encoded.push({ buffer, area: (value.width ?? 0) * (value.height ?? 0) });
  }

  encoded.sort((left, right) => right.area - left.area);
  const largest = encoded[0]?.area ?? 0;
  if (largest <= 0) {
    return encoded.map((image) => image.buffer);
  }
  return encoded
    .filter((image) => image.area >= largest * 0.1)
    .map((image) => image.buffer);
}
