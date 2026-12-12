import assert from "node:assert/strict";
import { after, beforeEach, describe, test } from "node:test";
import request from "supertest";
import type { Agent } from "supertest";
import { insertPrivateGraph, type PrivateGraph } from "./fixtures.js";
import { prepareTestEnv, resetTestData } from "./prepare-database.js";

const database = await prepareTestEnv();
const { createApp } = await import("../app.js");
const { prisma } = await import("../config/prisma.js");
const { resetRateLimits } = await import("../middleware/rate-limit.js");

const app = createApp();
const password = "StrongPassword123!";

interface Account {
  agent: Agent;
  id: string;
  graph: PrivateGraph;
}

async function register(name: string, email: string, label: string): Promise<Account> {
  const agent = request.agent(app);
  const response = await agent.post("/api/auth/signup").send({ name, email, password });
  assert.equal(response.status, 201);
  const id = response.body.user.id as string;
  const graph = await insertPrivateGraph(database.adminUrl, id, label);
  return { agent, id, graph };
}

describe("authorization", { concurrency: 1 }, () => {
  let userA: Account;
  let userB: Account;

  beforeEach(async () => {
    resetRateLimits();
    await resetTestData(database.adminUrl);
    userA = await register("User A", "a@example.com", "alpha");
    userB = await register("User B", "b@example.com", "beta");
  });

  after(async () => {
    await prisma.$disconnect();
  });

  test("user A cannot access user B documents", async () => {
    const hidden = await userA.agent.get(`/api/documents/${userB.graph.documentId}`);
    assert.equal(hidden.status, 404);
    assert.equal(JSON.stringify(hidden.body).includes("beta"), false);

    const listed = await userA.agent.get("/api/documents").query({ userId: userB.id });
    assert.equal(listed.status, 200);
    assert.equal(listed.body.documents.length, 1);
    assert.equal(listed.body.documents[0].id, userA.graph.documentId);
    assert.equal(JSON.stringify(listed.body).includes("beta"), false);

    const own = await userB.agent.get(`/api/documents/${userB.graph.documentId}`);
    assert.equal(own.status, 200);
    assert.equal(own.body.document.title, "beta document");

    const unauthenticated = await request(app).get("/api/documents");
    assert.equal(unauthenticated.status, 401);
  });

  test("user A cannot access user B conversations", async () => {
    const hidden = await userA.agent.get(`/api/conversations/${userB.graph.conversationId}`);
    assert.equal(hidden.status, 404);
    assert.equal(JSON.stringify(hidden.body).includes("beta"), false);

    const own = await userB.agent.get(`/api/conversations/${userB.graph.conversationId}`);
    assert.equal(own.status, 200);
    assert.equal(own.body.conversation.title, "beta conversation");
  });

  test("user A cannot access user B messages", async () => {
    const hidden = await userA.agent.get(
      `/api/conversations/${userB.graph.conversationId}/messages/${userB.graph.messageId}`,
    );
    assert.equal(hidden.status, 404);
    assert.equal(JSON.stringify(hidden.body).includes("beta"), false);

    const hiddenList = await userA.agent.get(`/api/conversations/${userB.graph.conversationId}/messages`);
    assert.equal(hiddenList.status, 404);

    const own = await userB.agent.get(`/api/conversations/${userB.graph.conversationId}/messages`);
    assert.equal(own.status, 200);
    assert.deepEqual(
      own.body.messages.map((message: { content: string }) => message.content),
      ["beta message first", "beta message second"],
    );
  });

  test("user A cannot access user B chunks", async () => {
    const hidden = await userA.agent.get(
      `/api/documents/${userB.graph.documentId}/versions/${userB.graph.versionId}/chunks/${userB.graph.chunkId}`,
    );
    assert.equal(hidden.status, 404);
    assert.equal(JSON.stringify(hidden.body).includes("beta"), false);

    const own = await userB.agent.get(
      `/api/documents/${userB.graph.documentId}/versions/${userB.graph.versionId}/chunks/${userB.graph.chunkId}`,
    );
    assert.equal(own.status, 200);
    assert.equal(own.body.chunk.content, "beta chunk");
  });

  test("user A cannot access user B document versions", async () => {
    const hidden = await userA.agent.get(
      `/api/documents/${userB.graph.documentId}/versions/${userB.graph.versionId}`,
    );
    assert.equal(hidden.status, 404);
    assert.equal(JSON.stringify(hidden.body).includes("beta"), false);

    const own = await userB.agent.get(
      `/api/documents/${userB.graph.documentId}/versions/${userB.graph.versionId}`,
    );
    assert.equal(own.status, 200);
    assert.equal(own.body.version.id, userB.graph.versionId);
    assert.equal(own.body.version.versionNumber, 1);
  });
});
