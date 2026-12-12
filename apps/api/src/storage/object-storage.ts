import type { Readable } from "node:stream";

export interface StoredObject {
  stream: Readable;
  contentType: string;
  contentLength: number;
  totalSize: number;
  statusCode: 200 | 206;
  contentRange?: string;
}

/**
 * Private object storage. Document routes depend on this interface so the
 * provider can change without changing the upload API.
 */
export interface ObjectStorage {
  uploadFile(key: string, source: Readable, size: number, contentType: string): Promise<void>;
  deleteFile(key: string): Promise<void>;
  getFile(key: string, rangeHeader?: string): Promise<StoredObject>;
  getSignedDownloadUrl(key: string, expiresInSeconds?: number): Promise<string>;
}
