import { mkdir } from "node:fs/promises";
import type { OcrProvider } from "../pdf-parser.types.js";

let providerFactory: () => OcrProvider = () => createTesseractOcrProvider();

export function createOcrProvider(): OcrProvider {
  return providerFactory();
}

export function setOcrProviderForTests(provider: OcrProvider | null): void {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("OCR test hook is unavailable");
  }
  providerFactory = provider ? () => provider : () => createTesseractOcrProvider();
}

interface TesseractWorker {
  recognize(image: Buffer): Promise<{ data: { text?: string | null } }>;
  terminate(): Promise<unknown>;
}

export function createTesseractOcrProvider(): OcrProvider {
  let workerPromise: Promise<TesseractWorker> | undefined;

  return {
    async recognize(image: Buffer): Promise<string> {
      const worker = await loadWorker();
      const result = await worker.recognize(image);
      return result.data.text ?? "";
    },
    async dispose(): Promise<void> {
      if (!workerPromise) {
        return;
      }
      const worker = await workerPromise;
      workerPromise = undefined;
      await worker.terminate();
    },
  };

  async function loadWorker(): Promise<TesseractWorker> {
    if (!workerPromise) {
      workerPromise = (async () => {
        const { createWorker } = await import("tesseract.js");
        const { env } = await import("../../../config/env.js");
        await mkdir(env.OCR_CACHE_DIR, { recursive: true });
        return createWorker(env.OCR_LANGUAGE, undefined, {
          cachePath: env.OCR_CACHE_DIR,
          logger: () => undefined,
        });
      })();
    }
    return workerPromise;
  }
}
