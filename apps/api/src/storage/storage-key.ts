const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STORAGE_KEY_PATTERN =
  /^users\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/documents\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/i;

export function documentStorageKey(userId: string, documentId: string): string {
  if (!UUID_PATTERN.test(userId) || !UUID_PATTERN.test(documentId)) {
    throw new Error("Invalid storage identity");
  }

  return `users/${userId}/documents/${documentId}/${documentId}.pdf`;
}

export function assertSafeStorageKey(key: string): void {
  if (key.includes("..") || key.includes("\\") || key.startsWith("/") || !STORAGE_KEY_PATTERN.test(key)) {
    throw new Error("Unsafe storage key");
  }
}

export function assertDeletableStorageKey(key: string): void {
  if (
    key.length === 0 ||
    key.length > 512 ||
    key.includes("..") ||
    key.includes("\\") ||
    key.startsWith("/") ||
    key.includes("\0") ||
    !/^[A-Za-z0-9._/-]+$/.test(key)
  ) {
    throw new Error("Unsafe storage key");
  }
}
