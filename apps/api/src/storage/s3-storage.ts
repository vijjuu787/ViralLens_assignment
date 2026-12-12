import {
  type BucketLocationConstraint,
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Readable } from "node:stream";
import { env } from "../config/env.js";
import { HttpError } from "../middleware/error-handler.js";
import { clampSignedExpiry, parseByteRange } from "./byte-range.js";
import type { ObjectStorage, StoredObject } from "./object-storage.js";
import { assertDeletableStorageKey, assertSafeStorageKey } from "./storage-key.js";

function asReadable(body: unknown): Readable {
  if (body instanceof Readable) {
    return body;
  }
  throw new Error("Storage response was not a stream");
}

function statusCode(error: unknown): number | undefined {
  if (!error || typeof error !== "object" || !("$metadata" in error)) {
    return undefined;
  }
  const metadata = error.$metadata;
  if (!metadata || typeof metadata !== "object" || !("httpStatusCode" in metadata)) {
    return undefined;
  }
  return typeof metadata.httpStatusCode === "number" ? metadata.httpStatusCode : undefined;
}

function isMissingBucket(error: unknown): boolean {
  const name = error instanceof Error ? error.name : "";
  return name === "NotFound" || name === "NoSuchBucket" || statusCode(error) === 404;
}

function isMissingObject(error: unknown): boolean {
  const name = error instanceof Error ? error.name : "";
  return name === "NoSuchKey" || name === "NotFound" || statusCode(error) === 404;
}

export class S3ObjectStorage implements ObjectStorage {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor() {
    const endpoint = env.MINIO_ENDPOINT;
    if (!endpoint || !env.MINIO_ACCESS_KEY || !env.MINIO_SECRET_KEY) {
      throw new Error("Object storage is not configured");
    }

    this.bucket = env.MINIO_BUCKET;
    this.client = new S3Client({
      region: env.MINIO_REGION,
      endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: env.MINIO_ACCESS_KEY,
        secretAccessKey: env.MINIO_SECRET_KEY,
      },
    });
  }

  async ensureBucket(): Promise<void> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch (error) {
      if (!isMissingBucket(error)) {
        throw error;
      }

      await this.client.send(
        new CreateBucketCommand({
          Bucket: this.bucket,
          ...(env.MINIO_REGION === "us-east-1"
            ? {}
            : {
                CreateBucketConfiguration: {
                  LocationConstraint: env.MINIO_REGION as BucketLocationConstraint,
                },
              }),
        }),
      );
    }
  }

  async uploadFile(key: string, source: Readable, size: number, contentType: string): Promise<void> {
    assertSafeStorageKey(key);
    const upload = new Upload({
      client: this.client,
      params: {
        Bucket: this.bucket,
        Key: key,
        Body: source,
        ContentType: contentType,
        ContentLength: size,
        CacheControl: "private, no-store",
      },
    });
    await upload.done();
  }

  async deleteFile(key: string): Promise<void> {
    assertDeletableStorageKey(key);
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }

  async getFile(key: string, rangeHeader?: string): Promise<StoredObject> {
    assertSafeStorageKey(key);
    const totalSize = await this.objectSize(key);
    const range = parseByteRange(rangeHeader, totalSize);
    const object = await this.readObject(key, range ? `bytes=${range.start}-${range.end}` : undefined);
    if (!range) {
      return {
        stream: object.stream,
        contentType: object.contentType,
        contentLength: totalSize,
        totalSize,
        statusCode: 200,
      };
    }

    return {
      stream: object.stream,
      contentType: object.contentType,
      contentLength: object.contentLength,
      totalSize,
      statusCode: 206,
      contentRange: object.contentRange ?? `bytes ${range.start}-${range.end}/${totalSize}`,
    };
  }

  async getSignedDownloadUrl(key: string, expiresInSeconds?: number): Promise<string> {
    assertSafeStorageKey(key);
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
      { expiresIn: clampSignedExpiry(expiresInSeconds) },
    );
  }

  private async objectSize(key: string): Promise<number> {
    try {
      const result = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );
      if (result.ContentLength === undefined) {
        throw new Error("Stored object is missing a content length");
      }
      return result.ContentLength;
    } catch (error) {
      if (isMissingObject(error)) {
        throw new HttpError(404, "Document not found");
      }
      throw error;
    }
  }

  private async readObject(
    key: string,
    range?: string,
  ): Promise<{ stream: Readable; contentType: string; contentLength: number; contentRange?: string }> {
    try {
      const result = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Range: range,
        }),
      );
      if (result.ContentLength === undefined) {
        throw new Error("Stored object is missing a content length");
      }
      return {
        stream: asReadable(result.Body),
        contentType: result.ContentType ?? "application/pdf",
        contentLength: result.ContentLength,
        contentRange: result.ContentRange,
      };
    } catch (error) {
      if (isMissingObject(error)) {
        throw new HttpError(404, "Document not found");
      }
      throw error;
    }
  }
}
