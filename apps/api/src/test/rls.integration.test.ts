import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { Client, Pool, type PoolClient } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { insertPrivateGraph, type PrivateGraph } from "./fixtures.js";
import { prepareTestEnv, resetTestData } from "./prepare-database.js";

const database = await prepareTestEnv();
const { prisma } = await import("../config/prisma.js");
const { PrismaClient } = await import("../generated/prisma/client.js");
const { withUserContext } = await import("../db/user-context.js");
const { assertRuntimeRoleEnforcesRls } = await import("../db/runtime-role.js");

interface Fixture {
  userA: string;
  userB: string;
  graphA: PrivateGraph;
  graphB: PrivateGraph;
}

let appPool: Pool;
let fixture: Fixture;

async function asUser<T>(userId: string, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await appPool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.current_user_id', $1, true)", [userId]);
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

function isRlsViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "42501";
}

async function withAdmin<T>(fn: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: database.adminUrl });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

describe("row level security", { concurrency: 1 }, () => {
  before(async () => {
    appPool = new Pool({ connectionString: database.appUrl, max: 4 });
  });

  beforeEach(async () => {
    await resetTestData(database.adminUrl);
    fixture = await withAdmin(async (client) => {
      const userA = await client.query<{ id: string }>(
        "INSERT INTO users (name, email, password_hash) VALUES ('A', 'a@example.com', 'x') RETURNING id",
      );
      const userB = await client.query<{ id: string }>(
        "INSERT INTO users (name, email, password_hash) VALUES ('B', 'b@example.com', 'x') RETURNING id",
      );
      const idA = userA.rows[0]?.id;
      const idB = userB.rows[0]?.id;
      if (!idA || !idB) {
        throw new Error("failed to seed users");
      }
      return {
        userA: idA,
        userB: idB,
        graphA: await insertPrivateGraph(database.adminUrl, idA, "alpha"),
        graphB: await insertPrivateGraph(database.adminUrl, idB, "beta"),
      };
    });
  });

  after(async () => {
    await appPool.end();
    await prisma.$disconnect();
  });

  test("user A cannot select user B documents", async () => {
    const rows = await asUser(fixture.userA, (client) => client.query<{ id: string }>("SELECT id FROM documents"));
    const ids = rows.rows.map((row) => row.id);
    assert.ok(ids.includes(fixture.graphA.documentId));
    assert.equal(ids.includes(fixture.graphB.documentId), false);
  });

  test("user A cannot insert records owned by user B", async () => {
    await assert.rejects(
      () =>
        asUser(fixture.userA, (client) =>
          client.query(
            `INSERT INTO documents (user_id, title, original_file_name, mime_type, file_size, checksum)
             VALUES ($1, 'nope', 'nope.pdf', 'application/pdf', 1, 'nope')`,
            [fixture.userB],
          ),
        ),
      isRlsViolation,
    );

    await assert.rejects(
      () =>
        asUser(fixture.userA, (client) =>
          client.query(
            `INSERT INTO document_versions (document_id, version_number, storage_key, checksum)
             VALUES ($1, 2, 'stolen', 'stolen')`,
            [fixture.graphB.documentId],
          ),
        ),
      isRlsViolation,
    );

    await assert.rejects(
      () =>
        asUser(fixture.userA, (client) =>
          client.query(
            `INSERT INTO chunks (version_id, content, page_number, chunk_index)
             VALUES ($1, 'stolen', 1, 1)`,
            [fixture.graphB.versionId],
          ),
        ),
      isRlsViolation,
    );

    await assert.rejects(
      () =>
        asUser(fixture.userA, (client) =>
          client.query("INSERT INTO conversations (user_id, title) VALUES ($1, 'stolen')", [fixture.userB]),
        ),
      isRlsViolation,
    );

    await assert.rejects(
      () =>
        asUser(fixture.userA, (client) =>
          client.query(
            "INSERT INTO messages (conversation_id, role, content) VALUES ($1, 'USER', 'stolen')",
            [fixture.graphB.conversationId],
          ),
        ),
      isRlsViolation,
    );

    const ownDocument = await asUser(fixture.userA, (client) =>
      client.query(
        `INSERT INTO documents (user_id, title, original_file_name, mime_type, file_size, checksum)
         VALUES ($1, 'mine', 'mine.pdf', 'application/pdf', 1, 'mine')
         RETURNING id`,
        [fixture.userA],
      ),
    );
    assert.equal(ownDocument.rowCount, 1);
  });

  test("user A cannot update user B records", async () => {
    const documents = await asUser(fixture.userA, (client) =>
      client.query("UPDATE documents SET title = 'hacked' WHERE id = $1", [fixture.graphB.documentId]),
    );
    const versions = await asUser(fixture.userA, (client) =>
      client.query("UPDATE document_versions SET checksum = 'hacked' WHERE id = $1", [fixture.graphB.versionId]),
    );
    const chunks = await asUser(fixture.userA, (client) =>
      client.query("UPDATE chunks SET content = 'hacked' WHERE id = $1", [fixture.graphB.chunkId]),
    );
    const conversations = await asUser(fixture.userA, (client) =>
      client.query("UPDATE conversations SET title = 'hacked' WHERE id = $1", [fixture.graphB.conversationId]),
    );
    const messages = await asUser(fixture.userA, (client) =>
      client.query("UPDATE messages SET content = 'hacked' WHERE id = $1", [fixture.graphB.messageId]),
    );

    assert.equal(documents.rowCount, 0);
    assert.equal(versions.rowCount, 0);
    assert.equal(chunks.rowCount, 0);
    assert.equal(conversations.rowCount, 0);
    assert.equal(messages.rowCount, 0);

    const own = await asUser(fixture.userA, (client) =>
      client.query("UPDATE documents SET title = 'renamed' WHERE id = $1", [fixture.graphA.documentId]),
    );
    assert.equal(own.rowCount, 1);

    const stored = await withAdmin((client) =>
      client.query<{ title: string }>("SELECT title FROM documents WHERE id = $1", [fixture.graphB.documentId]),
    );
    assert.equal(stored.rows[0]?.title, "beta document");
  });

  test("user A cannot delete user B records", async () => {
    const documents = await asUser(fixture.userA, (client) =>
      client.query("DELETE FROM documents WHERE id = $1", [fixture.graphB.documentId]),
    );
    const versions = await asUser(fixture.userA, (client) =>
      client.query("DELETE FROM document_versions WHERE id = $1", [fixture.graphB.versionId]),
    );
    const chunks = await asUser(fixture.userA, (client) =>
      client.query("DELETE FROM chunks WHERE id = $1", [fixture.graphB.chunkId]),
    );
    const conversations = await asUser(fixture.userA, (client) =>
      client.query("DELETE FROM conversations WHERE id = $1", [fixture.graphB.conversationId]),
    );
    const messages = await asUser(fixture.userA, (client) =>
      client.query("DELETE FROM messages WHERE id = $1", [fixture.graphB.messageId]),
    );

    assert.equal(documents.rowCount, 0);
    assert.equal(versions.rowCount, 0);
    assert.equal(chunks.rowCount, 0);
    assert.equal(conversations.rowCount, 0);
    assert.equal(messages.rowCount, 0);

    const remaining = await withAdmin((client) =>
      client.query("SELECT id FROM documents WHERE id = $1", [fixture.graphB.documentId]),
    );
    assert.equal(remaining.rowCount, 1);

    const removed = await asUser(fixture.userA, (client) =>
      client.query("DELETE FROM documents WHERE id = $1", [fixture.graphA.documentId]),
    );
    assert.equal(removed.rowCount, 1);
  });

  test("user context does not leak across pooled connections", async () => {
    const pool = new Pool({ connectionString: database.appUrl, max: 1 });
    const first = await pool.connect();
    try {
      await first.query("BEGIN");
      await first.query("SELECT set_config('app.current_user_id', $1, true)", [fixture.userA]);
      const during = await first.query<{ id: string }>("SELECT id FROM documents");
      assert.deepEqual(
        during.rows.map((row) => row.id),
        [fixture.graphA.documentId],
      );
      await first.query("COMMIT");
    } finally {
      first.release();
    }

    const second = await pool.connect();
    try {
      const setting = await second.query<{ value: string }>(
        "SELECT current_setting('app.current_user_id', true) AS value",
      );
      assert.equal(setting.rows[0]?.value, "");
      const leaked = await second.query("SELECT id FROM documents");
      assert.equal(leaked.rowCount, 0);
    } finally {
      second.release();
      await pool.end();
    }

    const scoped = await withUserContext(fixture.userA, (tx) => tx.document.findMany());
    assert.equal(scoped.length, 1);
    assert.equal(scoped[0]?.userId, fixture.userA);

    const unscoped = await prisma.document.findMany();
    assert.equal(unscoped.length, 0);

    const switched = await withUserContext(fixture.userB, (tx) => tx.document.findMany());
    assert.equal(switched.length, 1);
    assert.equal(switched[0]?.userId, fixture.userB);
  });

  test("worker role cannot bypass row level security", async () => {
    const worker = new Client({ connectionString: database.workerUrl });
    await worker.connect();
    try {
      const role = await worker.query<{ rolsuper: boolean; rolbypassrls: boolean; role_name: string }>(
        "SELECT rolsuper, rolbypassrls, current_user AS role_name FROM pg_roles WHERE rolname = current_user",
      );
      assert.equal(role.rows[0]?.role_name, "virallens_worker");
      assert.equal(role.rows[0]?.rolsuper, false);
      assert.equal(role.rows[0]?.rolbypassrls, false);

      await worker.query("BEGIN");
      const hidden = await worker.query("SELECT id FROM documents");
      assert.equal(hidden.rowCount, 0);
      await worker.query("SELECT set_config('app.current_user_id', $1, true)", [fixture.userA]);
      const visible = await worker.query<{ id: string }>("SELECT id FROM documents");
      assert.deepEqual(
        visible.rows.map((row) => row.id),
        [fixture.graphA.documentId],
      );
      await worker.query("ROLLBACK");
    } finally {
      await worker.end();
    }
  });

  test("runtime role check rejects the migration superuser", async () => {
    await assertRuntimeRoleEnforcesRls();

    const admin = new PrismaClient({
      adapter: new PrismaPg({ connectionString: database.adminUrl }),
    });
    try {
      await assert.rejects(() => assertRuntimeRoleEnforcesRls(admin), /bypasses row-level security/);
    } finally {
      await admin.$disconnect();
    }
  });

  test("related rows stay on one document version and version numbers are unique", async () => {
    await withAdmin(async (client) => {
      const second = await client.query<{ id: string }>(
        `INSERT INTO document_versions (document_id, version_number, storage_key, checksum, status)
         VALUES ($1, 2, 'v2', 'v2', 'PROCESSING')
         RETURNING id`,
        [fixture.graphA.documentId],
      );
      const secondId = second.rows[0]?.id;
      assert.ok(secondId);

      await assert.rejects(
        () =>
          client.query(
            `INSERT INTO chunks (version_id, parent_id, content, page_number, chunk_index)
             VALUES ($1, $2, 'mixed', 1, 1)`,
            [secondId, fixture.graphA.chunkId],
          ),
        (error: unknown) => {
          assert.equal((error as { code?: string }).code, "23514");
          return true;
        },
      );

      await assert.rejects(
        () =>
          client.query(
            `INSERT INTO document_versions (document_id, version_number, storage_key, checksum)
             VALUES ($1, 1, 'duplicate', 'duplicate')`,
            [fixture.graphA.documentId],
          ),
        (error: unknown) => {
          assert.equal((error as { code?: string }).code, "23505");
          return true;
        },
      );

      await client.query("DELETE FROM users WHERE id = $1", [fixture.userA]);
      const documents = await client.query("SELECT id FROM documents WHERE user_id = $1", [fixture.userA]);
      assert.equal(documents.rowCount, 0);
    });
  });
});
