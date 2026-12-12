-- Runtime roles are not superusers, do not own these tables, and cannot bypass RLS.
-- Passwords below are local Docker defaults, matching the published Postgres role.
-- Rotate them in any shared or production environment and store the new values only
-- in DATABASE_APP_URL and DATABASE_WORKER_URL.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'virallens_app') THEN
    CREATE ROLE virallens_app
      LOGIN
      NOSUPERUSER
      NOBYPASSRLS
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      PASSWORD 'virallens_app';
  ELSE
    ALTER ROLE virallens_app WITH
      LOGIN
      NOSUPERUSER
      NOBYPASSRLS
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      PASSWORD 'virallens_app';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'virallens_worker') THEN
    CREATE ROLE virallens_worker
      LOGIN
      NOSUPERUSER
      NOBYPASSRLS
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      PASSWORD 'virallens_worker';
  ELSE
    ALTER ROLE virallens_worker WITH
      LOGIN
      NOSUPERUSER
      NOBYPASSRLS
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      PASSWORD 'virallens_worker';
  END IF;
END
$$;

DO $$
BEGIN
  EXECUTE format(
    'GRANT CONNECT ON DATABASE %I TO virallens_app, virallens_worker',
    current_database()
  );
END
$$;

GRANT USAGE ON SCHEMA public TO virallens_app, virallens_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO virallens_app, virallens_worker;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO virallens_app, virallens_worker;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO virallens_app, virallens_worker;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO virallens_app, virallens_worker;

-- Missing or blank session context yields NULL, and every policy comparison fails closed.
CREATE OR REPLACE FUNCTION app_current_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT CASE
    WHEN NULLIF(current_setting('app.current_user_id', true), '') IS NULL THEN NULL::uuid
    ELSE NULLIF(current_setting('app.current_user_id', true), '')::uuid
  END
$$;

REVOKE ALL ON FUNCTION app_current_user_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_current_user_id() TO virallens_app, virallens_worker;

-- A child chunk cannot point at a parent stored on a different document version.
CREATE OR REPLACE FUNCTION chunks_enforce_same_version_parent()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.parent_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM chunks AS parent
    WHERE parent.id = NEW.parent_id
      AND parent.version_id = NEW.version_id
  ) THEN
    RAISE EXCEPTION 'chunk parent must belong to the same document version'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION chunks_enforce_same_version_parent() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION chunks_enforce_same_version_parent() TO virallens_app, virallens_worker;

DROP TRIGGER IF EXISTS chunks_same_version_parent ON chunks;
CREATE TRIGGER chunks_same_version_parent
  BEFORE INSERT OR UPDATE OF parent_id, version_id ON chunks
  FOR EACH ROW
  EXECUTE FUNCTION chunks_enforce_same_version_parent();

ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS documents_tenant_isolation ON documents;
CREATE POLICY documents_tenant_isolation ON documents
  FOR ALL
  TO virallens_app, virallens_worker
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id());

ALTER TABLE document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_versions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS document_versions_tenant_isolation ON document_versions;
CREATE POLICY document_versions_tenant_isolation ON document_versions
  FOR ALL
  TO virallens_app, virallens_worker
  USING (
    EXISTS (
      SELECT 1
      FROM documents AS owned
      WHERE owned.id = document_versions.document_id
        AND owned.user_id = app_current_user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM documents AS owned
      WHERE owned.id = document_versions.document_id
        AND owned.user_id = app_current_user_id()
    )
  );

ALTER TABLE chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE chunks FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS chunks_tenant_isolation ON chunks;
CREATE POLICY chunks_tenant_isolation ON chunks
  FOR ALL
  TO virallens_app, virallens_worker
  USING (
    EXISTS (
      SELECT 1
      FROM document_versions AS version
      JOIN documents AS owned ON owned.id = version.document_id
      WHERE version.id = chunks.version_id
        AND owned.user_id = app_current_user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM document_versions AS version
      JOIN documents AS owned ON owned.id = version.document_id
      WHERE version.id = chunks.version_id
        AND owned.user_id = app_current_user_id()
    )
  );

ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS conversations_tenant_isolation ON conversations;
CREATE POLICY conversations_tenant_isolation ON conversations
  FOR ALL
  TO virallens_app, virallens_worker
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id());

ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS messages_tenant_isolation ON messages;
CREATE POLICY messages_tenant_isolation ON messages
  FOR ALL
  TO virallens_app, virallens_worker
  USING (
    EXISTS (
      SELECT 1
      FROM conversations AS owned
      WHERE owned.id = messages.conversation_id
        AND owned.user_id = app_current_user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM conversations AS owned
      WHERE owned.id = messages.conversation_id
        AND owned.user_id = app_current_user_id()
    )
  );
