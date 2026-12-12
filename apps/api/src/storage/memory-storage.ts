import { Readable } from "node:stream";
import { HttpError } from "../middleware/error-handler.js";
import { clampSignedExpiry, parseByteRange } from "./byte-range.js";
import type { ObjectStorage, StoredObject } from "./object-storage.js";
import { assertDeletableStorageKey, assertSafeStorageKey } from "./storage-key.js";

interface StoredBody {
  body: Buffer;
  contentType: string;
}

/**
 * In-process stand-in used by automated tests. It is not a public bucket.
 */
export class MemoryObjectStorage implements ObjectStorage {
  private readonly objects = new Map<string, StoredBody>();
  failUploads = 0;

  async uploadFile(key: string, source: Readable, size: number, contentType: string): Promise<void> {
    assertSafeStorageKey(key);
    if (this.failUploads > 0) {
      this.failUploads -= 1;
      source.destroy();
      throw new Error("storage unavailable");
    }

    const chunks: Buffer[] = [];
    for await (const chunk of source) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }

    const body = Buffer.concat(chunks);
    if (body.length !== size) {
      throw new Error("Uploaded object size did not match");
    }

    this.objects.set(key, { body, contentType });
  }

  async deleteFile(key: string): Promise<void> {
    assertDeletableStorageKey(key);
    this.objects.delete(key);
  }

  async getFile(key: string, rangeHeader?: string): Promise<StoredObject> {
    assertSafeStorageKey(key);
    const stored = this.objects.get(key);
    if (!stored) {
      throw new HttpError(404, "Document not found");
    }

    const range = parseByteRange(rangeHeader, stored.body.length);
    if (!range) {
      return {
        stream: Readable.from(stored.body),
        contentType: stored.contentType,
        contentLength: stored.body.length,
        totalSize: stored.body.length,
        statusCode: 200,
      };
    }

    const slice = stored.body.subarray(range.start, range.end + 1);
    return {
      stream: Readable.from(slice),
      contentType: stored.contentType,
      contentLength: slice.length,
      totalSize: stored.body.length,
      statusCode: 206,
      contentRange: `bytes ${range.start}-${range.end}/${stored.body.length}`,
    };
  }

  async getSignedDownloadUrl(key: string, expiresInSeconds?: number): Promise<string> {
    assertSafeStorageKey(key);
    if (!this.objects.has(key)) {
      throw new HttpError(404, "Document not found");
    }
    const expires = clampSignedExpiry(expiresInSeconds);
    return `memory://download?expires=${expires}`;
  }

  has(key: string): boolean {
    return this.objects.has(key);
  }

  size(): number {
    return this.objects.size;
  }

  clear(): void {
    this.objects.clear();
    this.failUploads = 0;
  }
}
