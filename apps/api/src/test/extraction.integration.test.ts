import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { Worker } from "bullmq";
import request from "supertest";
import type { Agent } from "supertest";
import { corruptedPdf, structuredPdf } from "./pdf-fixtures.js";
import { prepareTestEnv, resetTestData } from "./prepare-database.js";

const database = await prepareTestEnv();
const { createApp } = await import("../app.js");
const { prisma } = await import("../config/prisma.js");
const { withUserContext } = await import("../db/user-context.js");
const { resetRateLimits } = await import("../middleware/rate-limit.js");
const { setOcrProviderForTests } =
  await import("../modules/pdf-parser/services/ocr.service.js");
const { closeDocumentQueue, getDocumentQueue } =
  await import("../queues/document-queue.js");
const { getRedisOptions } = await import("../queues/connection.js");
const { DOCUMENT_QUEUE_NAME, EXTRACT_PDF_JOB_NAME } = await import("../queues/names.js");
const { processExtractPdfJob } = await import("../modules/pdf-parser/pdf-parser.job.js");
const { resetObjectStorageForTests } = await import("../storage/index.js");

const app = createApp();
const password = "StrongPassword123!";
const passwordPdfPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../modules/pdf-parser/__tests__/fixtures/password-protected.pdf",
);

const worker = new Worker(
  DOCUMENT_QUEUE_NAME,
  async (job) => {
    if (job.name === EXTRACT_PDF_JOB_NAME) {
      await processExtractPdfJob(job.data);
    }
  },
  { connection: getRedisOptions(), concurrency: 1 },
);

async function register(
  name: string,
  email: string,
): Promise<{ agent: Agent; id: string }> {
  const agent = request.agent(app);
  const response = await agent.post("/api/auth/signup").send({ name, email, password });
  assert.equal(response.status, 201);
  return { agent, id: response.body.user.id as string };
}

function uploadPdf(agent: Agent, contents: Buffer, filename: string) {
  return agent
    .post("/api/documents/upload")
    .attach("file", contents, { filename, contentType: "application/pdf" });
}

async function waitForTerminalStatus(agent: Agent, documentId: string): Promise<string> {
  const started = Date.now();
  let status = "";
  while (Date.now() - started < 20_000) {
    const response = await agent.get(`/api/documents/${documentId}`);
    status = String(response.body?.document?.status ?? "");
    if (status === "READY" || status === "FAILED") {
      return status;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Document stayed ${status || "unknown"}`);
}

describe("pdf extraction api", { concurrency: 1 }, () => {
  before(async () => {
    await worker.waitUntilReady();
    await worker.pause();
  });

  beforeEach(async () => {
    resetRateLimits();
    resetObjectStorageForTests();
    setOcrProviderForTests({
      async recognize(): Promise<string> {
        throw new Error("OCR should not run");
      },
      async dispose(): Promise<void> {
        return undefined;
      },
    });
    await worker.pause();
    await getDocumentQueue().drain(true);
    await resetTestData(database.adminUrl);
  });

  after(async () => {
    setOcrProviderForTests(null);
    await worker.close();
    await closeDocumentQueue();
    await prisma.$disconnect();
  });

  test("stores extracted pages and rejects a second request", async () => {
    const user = await register("Owner", "owner@example.com");
    const uploaded = await uploadPdf(user.agent, await structuredPdf(), "quarterly.pdf");
    assert.equal(uploaded.status, 201);
    const documentId = uploaded.body.document.id as string;

    const first = await user.agent.post(`/api/documents/${documentId}/process`).send({});
    assert.equal(first.status, 202);
    assert.equal(first.body.status, "PROCESSING");
    assert.equal(typeof first.body.versionId, "string");

    const duplicate = await user.agent
      .post(`/api/documents/${documentId}/process`)
      .send({});
    assert.equal(duplicate.status, 409);

    await worker.resume();
    assert.equal(await waitForTerminalStatus(user.agent, documentId), "READY");

    const content = await user.agent.get(
      `/api/documents/${documentId}/extracted-content`,
    );
    assert.equal(content.status, 200);
    assert.equal(content.body.extraction.status, "READY");
    assert.equal(content.body.extraction.extractionMethod, "TEXT");
    assert.equal(content.body.extraction.documentId, documentId);
    assert.equal(content.body.extraction.versionId, first.body.versionId);
    assert.equal(content.body.extraction.metadata.title, "Quarterly Report");
    assert.equal(content.body.extraction.pages[0].pageNumber, 1);
    assert.deepEqual(content.body.extraction.pages[0].tables[0].headers, [
      "Item",
      "Qty",
      "Price",
    ]);
    assert.equal(JSON.stringify(content.body).includes("storageKey"), false);

    const page = await user.agent.get(`/api/documents/${documentId}/pages/1`);
    assert.equal(page.status, 200);
    assert.equal(page.body.page.pageNumber, 1);
    assert.deepEqual(page.body.page.headings, ["Revenue Summary"]);

    const missing = await user.agent.get(`/api/documents/${documentId}/pages/9`);
    assert.equal(missing.status, 404);

    const again = await user.agent.post(`/api/documents/${documentId}/process`).send({});
    assert.equal(again.status, 409);

    const forced = await user.agent
      .post(`/api/documents/${documentId}/process`)
      .send({ force: true });
    assert.equal(forced.status, 202);
    assert.equal(await waitForTerminalStatus(user.agent, documentId), "READY");

    const rows = await withUserContext(user.id, (tx) => tx.documentExtraction.count());
    assert.equal(rows, 1);
  });

  test("hides extracted content from other users", async () => {
    const owner = await register("Owner", "owner@example.com");
    const other = await register("Other", "other@example.com");
    const uploaded = await uploadPdf(owner.agent, await structuredPdf(), "private.pdf");
    const documentId = uploaded.body.document.id as string;
    await worker.resume();
    const queued = await owner.agent
      .post(`/api/documents/${documentId}/process`)
      .send({});
    assert.equal(queued.status, 202);
    assert.equal(await waitForTerminalStatus(owner.agent, documentId), "READY");

    const content = await other.agent.get(
      `/api/documents/${documentId}/extracted-content`,
    );
    assert.equal(content.status, 404);
    const page = await other.agent.get(`/api/documents/${documentId}/pages/1`);
    assert.equal(page.status, 404);
    const process = await other.agent
      .post(`/api/documents/${documentId}/process`)
      .send({ force: true });
    assert.equal(process.status, 404);

    const hidden = await withUserContext(other.id, (tx) =>
      tx.documentExtraction.findFirst({ where: { documentId } }),
    );
    assert.equal(hidden, null);

    const anonymous = await request(app).get(
      `/api/documents/${documentId}/extracted-content`,
    );
    assert.equal(anonymous.status, 401);
    const badId = await owner.agent.get("/api/documents/not-a-uuid/extracted-content");
    assert.equal(badId.status, 400);
  });

  test("marks a corrupted PDF as failed and does not mark it ready", async () => {
    const user = await register("Owner", "owner@example.com");
    const uploaded = await uploadPdf(user.agent, corruptedPdf(), "broken.pdf");
    assert.equal(uploaded.status, 201);
    const documentId = uploaded.body.document.id as string;
    await worker.resume();
    const queued = await user.agent.post(`/api/documents/${documentId}/process`).send({});
    assert.equal(queued.status, 202);
    assert.equal(await waitForTerminalStatus(user.agent, documentId), "FAILED");

    const document = await user.agent.get(`/api/documents/${documentId}`);
    assert.match(document.body.document.errorMessage, /could not be read/);
    const content = await user.agent.get(
      `/api/documents/${documentId}/extracted-content`,
    );
    assert.equal(content.status, 200);
    assert.equal(content.body.extraction.status, "FAILED");
    assert.equal(content.body.extraction.pages.length, 0);
    const page = await user.agent.get(`/api/documents/${documentId}/pages/1`);
    assert.equal(page.status, 409);
  });

  test("marks a password-protected PDF as failed", async () => {
    const user = await register("Owner", "owner@example.com");
    const bytes = await readFile(passwordPdfPath);
    const uploaded = await uploadPdf(user.agent, bytes, "secret.pdf");
    assert.equal(uploaded.status, 201);
    const documentId = uploaded.body.document.id as string;
    await worker.resume();
    assert.equal(
      (await user.agent.post(`/api/documents/${documentId}/process`).send({})).status,
      202,
    );
    assert.equal(await waitForTerminalStatus(user.agent, documentId), "FAILED");
    const document = await user.agent.get(`/api/documents/${documentId}`);
    assert.match(document.body.document.errorMessage, /password-protected/);
    assert.equal(String(document.body.document.errorMessage).includes("%PDF"), false);
  });
});
