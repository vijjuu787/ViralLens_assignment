import { Client } from "pg";

export interface PrivateGraph {
  documentId: string;
  versionId: string;
  chunkId: string;
  conversationId: string;
  messageId: string;
  secondMessageId: string;
}

function requiredId(value: string | undefined, label: string): string {
  if (!value) {
    throw new Error(`${label} insert did not return an id`);
  }
  return value;
}

export async function insertPrivateGraph(adminUrl: string, userId: string, label: string): Promise<PrivateGraph> {
  const client = new Client({ connectionString: adminUrl });
  await client.connect();

  try {
    const document = await client.query<{ id: string }>(
      `INSERT INTO documents (user_id, title, original_file_name, mime_type, file_size, checksum, status)
       VALUES ($1, $2, $3, 'application/pdf', 128, $4, 'UPLOADED')
       RETURNING id`,
      [userId, `${label} document`, `${label}.pdf`, `${label}-checksum`],
    );
    const documentId = requiredId(document.rows[0]?.id, "document");

    const version = await client.query<{ id: string }>(
      `INSERT INTO document_versions (document_id, version_number, storage_key, checksum, status)
       VALUES ($1, 1, $2, $3, 'READY')
       RETURNING id`,
      [documentId, `${label}-storage`, `${label}-version`],
    );
    const versionId = requiredId(version.rows[0]?.id, "version");

    await client.query("UPDATE documents SET active_version_id = $1 WHERE id = $2", [versionId, documentId]);

    const chunk = await client.query<{ id: string }>(
      `INSERT INTO chunks (version_id, content, page_number, chunk_index)
       VALUES ($1, $2, 1, 0)
       RETURNING id`,
      [versionId, `${label} chunk`],
    );
    const chunkId = requiredId(chunk.rows[0]?.id, "chunk");

    const conversation = await client.query<{ id: string }>(
      `INSERT INTO conversations (user_id, title) VALUES ($1, $2) RETURNING id`,
      [userId, `${label} conversation`],
    );
    const conversationId = requiredId(conversation.rows[0]?.id, "conversation");

    const firstMessage = await client.query<{ id: string }>(
      `INSERT INTO messages (conversation_id, role, content, created_at)
       VALUES ($1, 'USER', $2, '2026-01-01T00:00:00.000Z')
       RETURNING id`,
      [conversationId, `${label} message first`],
    );
    const secondMessage = await client.query<{ id: string }>(
      `INSERT INTO messages (conversation_id, role, content, created_at)
       VALUES ($1, 'ASSISTANT', $2, '2026-01-01T00:00:01.000Z')
       RETURNING id`,
      [conversationId, `${label} message second`],
    );

    return {
      documentId,
      versionId,
      chunkId,
      conversationId,
      messageId: requiredId(firstMessage.rows[0]?.id, "message"),
      secondMessageId: requiredId(secondMessage.rows[0]?.id, "second message"),
    };
  } finally {
    await client.end();
  }
}
