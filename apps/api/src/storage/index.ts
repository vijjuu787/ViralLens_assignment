import { env } from "../config/env.js";
import { MemoryObjectStorage } from "./memory-storage.js";
import type { ObjectStorage } from "./object-storage.js";
import { S3ObjectStorage } from "./s3-storage.js";

let storage: ObjectStorage | undefined;

export function getObjectStorage(): ObjectStorage {
  if (!storage) {
    storage = env.NODE_ENV === "test" ? new MemoryObjectStorage() : new S3ObjectStorage();
  }
  return storage;
}

export async function ensureStorageReady(): Promise<void> {
  const current = getObjectStorage();
  if (current instanceof S3ObjectStorage) {
    await current.ensureBucket();
  }
}

export function resetObjectStorageForTests(): void {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("Storage reset is unavailable");
  }
  storage = new MemoryObjectStorage();
}

export function getMemoryStorageForTests(): MemoryObjectStorage {
  const current = getObjectStorage();
  if (!(current instanceof MemoryObjectStorage)) {
    throw new Error("Tests expect in-memory object storage");
  }
  return current;
}
