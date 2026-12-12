import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { open, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, test } from "node:test";
import { Client } from "pg";
import request from "supertest";
import type { Agent } from "supertest";
import { prepareTestEnv, resetTestData } from "./prepare-database.js";

const database = await prepareTestEnv();
const { createApp } = await import("../app.js");
const { prisma } = await import("../config/prisma.js");
const { resetRateLimits } = await import("../middleware/rate-limit.js");
const { setDocumentInsertForTests } = await import("../modules/documents/documents.service.js");
const { getMemoryStorageForTests, resetObjectStorageForTests } = await import("../storage/index.js");

const app = createApp();
const password = "StrongPassword123!";
const samplePdf = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);
const otherPdf = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

function sha256(contents: Buffer): string {
  return createHash("sha256").update(contents).digest("hex");
}

async function adminQuery<T extends Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const client = new Client({ connectionString: database.adminUrl });
  await client.connect();
  try {
    const result = await client.query(text, params);
    return result.rows as T[];
  } finally {
    await client.end();
  }
}

async function documentCount(): Promise<number> {
  const rows = await adminQuery<{ count: string }>("SELECT count(*)::text AS count FROM documents");
  return Number(rows[0]?.count ?? 0);
}

function bufferFromChunk(chunk: unknown): Buffer {
  if (Buffer.isBuffer(chunk)) {
    return chunk;
  }
  if (typeof chunk === "string") {
    return Buffer.from(chunk);
  }
  return Buffer.from(chunk as Uint8Array);
}

async function register(name: string, email: string): Promise<{ agent: Agent; id: string }> {
  const agent = request.agent(app);
  const response = await agent.post("/api/auth/signup").send({ name, email, password });
  assert.equal(response.status, 201);
  return { agent, id: response.body.user.id as string };
}

function uploadPdf(agent: Agent, contents: Buffer, filename: string, fields?: Record<string, string>) {
  const requestBuilder = agent.post("/api/documents/upload");
  for (const [key, value] of Object.entries(fields ?? {})) {
    requestBuilder.field(key, value);
  }
  return requestBuilder.attach("file", contents, { filename, contentType: "application/pdf" });
}

describe("document upload", { concurrency: 1 }, () => {
  beforeEach(async () => {
    resetRateLimits();
    resetObjectStorageForTests();
    setDocumentInsertForTests(null);
    await resetTestData(database.adminUrl);
  });

  after(async () => {
    setDocumentInsertForTests(null);
    await prisma.$disconnect();
  });

  test("uploads a PDF for the authenticated user", async () => {
    const user = await register("Owner", "owner@example.com");
    const response = await uploadPdf(user.agent, samplePdf, "../../annual report.pdf", {
      userId: "00000000-0000-4000-8000-000000000099",
    });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(response.body.document.filename, "annual report.pdf");
    assert.equal(response.body.document.size, samplePdf.length);
    assert.equal(response.body.document.checksum, sha256(samplePdf));
    assert.equal(response.body.document.status, "UPLOADED");
    assert.equal(typeof response.body.document.id, "string");
    assert.equal(typeof response.body.document.createdAt, "string");
    assert.equal(JSON.stringify(response.body).includes("storageKey"), false);
    assert.equal(JSON.stringify(response.body).includes("storage_key"), false);
    assert.equal(JSON.stringify(response.body).includes("users/"), false);

    const rows = await adminQuery<{
      user_id: string;
      original_file_name: string;
      storage_key: string;
    }>(
      `SELECT d.user_id, d.original_file_name, v.storage_key
       FROM documents AS d
       JOIN document_versions AS v ON v.document_id = d.id
       WHERE d.id = $1`,
      [response.body.document.id],
    );
    assert.equal(rows.length, 1);
    const stored = rows[0];
    assert.ok(stored);
    assert.equal(stored.user_id, user.id);
    assert.equal(stored.original_file_name, "annual report.pdf");
    assert.match(
      stored.storage_key,
      new RegExp(`^users/${user.id}/documents/${response.body.document.id}/${response.body.document.id}\\.pdf$`),
    );
    assert.equal(getMemoryStorageForTests().has(stored.storage_key), true);
  });

  test("rejects an upload without authentication", async () => {
    const response = await request(app)
      .post("/api/documents/upload")
      .attach("file", samplePdf, { filename: "report.pdf", contentType: "application/pdf" });
    assert.equal(response.status, 401);
  });

  test("rejects a non-PDF file", async () => {
    const user = await register("Owner", "owner@example.com");
    const response = await user.agent
      .post("/api/documents/upload")
      .attach("file", Buffer.from("hello"), { filename: "notes.txt", contentType: "text/plain" });
    assert.equal(response.status, 400);
    assert.equal(getMemoryStorageForTests().size(), 0);
  });

  test("rejects a file whose PDF signature is invalid", async () => {
    const user = await register("Owner", "owner@example.com");
    const response = await uploadPdf(user.agent, Buffer.from("not a pdf %%EOF"), "notes.pdf");
    assert.equal(response.status, 400);
    assert.equal(getMemoryStorageForTests().size(), 0);
  });

  test("rejects an empty PDF", async () => {
    const user = await register("Owner", "owner@example.com");
    const response = await uploadPdf(user.agent, Buffer.alloc(0), "empty.pdf");
    assert.equal(response.status, 400);
    assert.match(response.body.message, /empty|Invalid file|PDF/i);
  });

  test("rejects a corrupted PDF", async () => {
    const user = await register("Owner", "owner@example.com");
    const response = await uploadPdf(user.agent, Buffer.from("%PDF-1.4\ntruncated"), "broken.pdf");
    assert.equal(response.status, 400);
    assert.equal(getMemoryStorageForTests().size(), 0);
  });

  test("rejects a file larger than 25 MB", async () => {
    const user = await register("Owner", "owner@example.com");
    const bigPath = path.join(os.tmpdir(), `virallens-oversize-${randomUUID()}.bin`);
    const handle = await open(bigPath, "w");
    try {
      await handle.write(Buffer.from("%PDF-1.4\n"));
      const eof = Buffer.from("\n%%EOF\n");
      await handle.write(Buffer.from("x"), 0, 1, 25 * 1024 * 1024);
      await handle.write(eof, 0, eof.length, 25 * 1024 * 1024 + 1);
    } finally {
      await handle.close();
    }

    try {
      const response = await user.agent
        .post("/api/documents/upload")
        .attach("file", bigPath, { filename: "huge.pdf", contentType: "application/pdf" });
      assert.equal(response.status, 413);
      assert.equal(getMemoryStorageForTests().size(), 0);
      assert.equal(await documentCount(), 0);
    } finally {
      await rm(bigPath, { force: true });
    }
  });

  test("rejects a duplicate upload for the same user", async () => {
    const user = await register("Owner", "owner@example.com");
    const first = await uploadPdf(user.agent, samplePdf, "report.pdf");
    assert.equal(first.status, 201);
    const second = await uploadPdf(user.agent, samplePdf, "copy.pdf");
    assert.equal(second.status, 409);
    assert.equal(getMemoryStorageForTests().size(), 1);
    assert.equal(await documentCount(), 1);
  });

  test("lets two users upload the same PDF", async () => {
    const userA = await register("User A", "a@example.com");
    const userB = await register("User B", "b@example.com");
    const first = await uploadPdf(userA.agent, samplePdf, "shared.pdf");
    const second = await uploadPdf(userB.agent, samplePdf, "shared.pdf");
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.notEqual(first.body.document.id, second.body.document.id);
    assert.equal(first.body.document.checksum, second.body.document.checksum);
    assert.equal(getMemoryStorageForTests().size(), 2);
  });

  test("hides another user's document", async () => {
    const userA = await register("User A", "a@example.com");
    const userB = await register("User B", "b@example.com");
    const uploaded = await uploadPdf(userA.agent, samplePdf, "private.pdf");
    assert.equal(uploaded.status, 201);
    const documentId = uploaded.body.document.id as string;

    const listed = await userB.agent.get("/api/documents");
    assert.equal(listed.status, 200);
    assert.equal(listed.body.documents.length, 0);

    const fetched = await userB.agent.get(`/api/documents/${documentId}`);
    assert.equal(fetched.status, 404);
    const downloaded = await userB.agent.get(`/api/documents/${documentId}/download`);
    assert.equal(downloaded.status, 404);
    const removed = await userB.agent.delete(`/api/documents/${documentId}`);
    assert.equal(removed.status, 404);
    const remaining = await adminQuery<{ count: string }>(
      "SELECT count(*)::text AS count FROM documents WHERE id = $1",
      [documentId],
    );
    assert.equal(Number(remaining[0]?.count ?? 0), 1);
  });

  test("removes the stored object when the database insert fails", async () => {
    const user = await register("Owner", "owner@example.com");
    setDocumentInsertForTests(() => Promise.reject(new Error("database unavailable")));
    const response = await uploadPdf(user.agent, samplePdf, "report.pdf");
    assert.equal(response.status, 500);
    assert.equal(response.body.message, "Internal server error");
    assert.equal(JSON.stringify(response.body).includes("database unavailable"), false);
    assert.equal(getMemoryStorageForTests().size(), 0);
    assert.equal(await documentCount(), 0);
  });

  test("does not create a document when storage fails", async () => {
    const user = await register("Owner", "owner@example.com");
    getMemoryStorageForTests().failUploads = 1;
    const response = await uploadPdf(user.agent, samplePdf, "report.pdf");
    assert.equal(response.status, 500);
    assert.equal(response.body.message, "Internal server error");
    assert.equal(getMemoryStorageForTests().size(), 0);
    assert.equal(await documentCount(), 0);
  });

  test("downloads an owned PDF", async () => {
    const user = await register("Owner", "owner@example.com");
    const uploaded = await uploadPdf(user.agent, samplePdf, "report.pdf");
    assert.equal(uploaded.status, 201);
    const documentId = uploaded.body.document.id as string;

    const head = await user.agent.head(`/api/documents/${documentId}/download`);
    assert.equal(head.status, 200);
    assert.equal(head.headers["content-type"], "application/pdf");
    assert.equal(head.headers["content-length"], String(samplePdf.length));

    const response = await user.agent
      .get(`/api/documents/${documentId}/download`)
      .buffer(true)
      .parse((incoming, callback) => {
        const chunks: Buffer[] = [];
        incoming.on("data", (chunk: unknown) => {
          chunks.push(bufferFromChunk(chunk));
        });
        incoming.on("end", () => {
          callback(null, Buffer.concat(chunks));
        });
        incoming.on("error", (error: Error) => {
          callback(error, Buffer.alloc(0));
        });
      });
    assert.equal(response.status, 200);
    assert.equal(response.headers["content-type"], "application/pdf");
    assert.equal(response.headers["x-content-type-options"], "nosniff");
    assert.ok(Buffer.isBuffer(response.body));
    assert.ok(response.body.equals(samplePdf));
    assert.equal(String(response.headers["content-disposition"]).includes("storage"), false);
  });

  test("deletes the document and the stored object", async () => {
    const user = await register("Owner", "owner@example.com");
    const uploaded = await uploadPdf(user.agent, samplePdf, "report.pdf");
    const documentId = uploaded.body.document.id as string;
    const removed = await user.agent.delete(`/api/documents/${documentId}`);
    assert.equal(removed.status, 200);
    assert.equal(removed.body.success, true);
    assert.equal(getMemoryStorageForTests().size(), 0);
    assert.equal(await documentCount(), 0);

    const fetched = await user.agent.get(`/api/documents/${documentId}`);
    assert.equal(fetched.status, 404);
    const downloaded = await user.agent.get(`/api/documents/${documentId}/download`);
    assert.equal(downloaded.status, 404);
  });

  test("filters by status and paginates newest first", async () => {
    const user = await register("Owner", "owner@example.com");
    const first = await uploadPdf(user.agent, samplePdf, "older.pdf");
    const second = await uploadPdf(user.agent, otherPdf, "newer.pdf");
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);

    const page = await user.agent.get("/api/documents").query({ page: 1, pageSize: 1 });
    assert.equal(page.status, 200);
    assert.equal(page.body.pagination.total, 2);
    assert.equal(page.body.documents.length, 1);
    assert.equal(page.body.documents[0].id, second.body.document.id);
    assert.equal(JSON.stringify(page.body).includes("storageKey"), false);

    const filtered = await user.agent.get("/api/documents").query({ status: "FAILED" });
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.documents.length, 0);
    assert.equal(filtered.body.pagination.total, 0);

    const uploaded = await user.agent.get("/api/documents").query({ status: "UPLOADED" });
    assert.equal(uploaded.body.pagination.total, 2);
  });
});
