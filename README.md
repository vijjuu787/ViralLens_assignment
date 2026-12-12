# ViralLens

ViralLens is a multi-user document chat application. People sign in, keep private PDFs, and will later ask questions answered from their own documents. This phase stores the data model and authenticates users. Uploads, PDF parsing, embeddings, and retrieval are not implemented yet.

## Architecture

```text
Browser (Next.js, port 3000)
        |
        |  HTTP, cookies
        v
Express API (port 5000, role virallens_app)
        |
        +--> PostgreSQL 17 + pgvector (host port 5433)
        |       migrations run as the database owner
        |       API queries run as virallens_app under row-level security
        |
        +--> Redis 7 (host port 6380)
                |
                +--> BullMQ document queue
                        |
                        +--> worker process (virallens_worker when it queries Postgres)
```

The frontend and API run on the host. PostgreSQL and Redis run in Docker. Shared TypeScript types live in `packages/shared`.

Host ports are 5433 and 6380 so ViralLens does not take over a Postgres or Redis instance already using 5432 and 6379.

## Database architecture

PostgreSQL is the source of truth. Prisma owns the schema and migrations. The API uses the generated client through `@prisma/adapter-pg`.

| Model | Table | Ownership |
| --- | --- | --- |
| User | `users` | Account. Email is unique. Only a password hash is stored. |
| Document | `documents` | Exactly one user. Indexed by `user_id` and `status`. |
| DocumentVersion | `document_versions` | Many versions per document. `(document_id, version_number)` is unique. |
| Chunk | `chunks` | Belongs to one version. Optional parent chunk on that same version. Indexed by `version_id`, `parent_id`, and `chunk_index`. |
| Conversation | `conversations` | Exactly one user. Indexed by `user_id`. |
| Message | `messages` | Belongs to one conversation. Indexed by `(conversation_id, created_at)` so reads stay ordered. |

`chunks.embedding` is a nullable `vector(1536)` column. 1536 is a placeholder dimension until an embedding model is chosen. Nothing writes embeddings yet, and there is no similarity index yet.

Deleting a user deletes that user's documents and conversations. Deleting a document deletes its versions and their chunks. Deleting a conversation deletes its messages. Deleting a parent chunk clears `parent_id` on its children. `documents.active_version_id` is a deferred foreign key: removing a version clears the pointer, including when a document delete cascades to its versions.

A trigger rejects a chunk whose parent belongs to a different document version.

### Entity relationships

```mermaid
erDiagram
  users ||--o{ documents : owns
  users ||--o{ conversations : owns
  documents ||--o{ document_versions : has
  documents o|..o| document_versions : active_version
  document_versions ||--o{ chunks : contains
  chunks o|--o{ chunks : parent
  conversations ||--o{ messages : contains
```

## Roles and row-level security

`DATABASE_URL` is the migration role. In local Docker that user is a superuser, and superusers bypass row-level security even when it is forced. Application queries must not use that login.

The RLS migration creates two more logins:

| Role | Used by | Privileges |
| --- | --- | --- |
| `virallens_app` | API process (`DATABASE_APP_URL`) | `NOSUPERUSER`, `NOBYPASSRLS`, DML on application tables |
| `virallens_worker` | Future document worker (`DATABASE_WORKER_URL`) | Same restrictions as the API role |

Local passwords match the Docker defaults (`virallens_app` / `virallens_worker`). Rotate both passwords in any shared or production database, and keep the new values only in the environment. Do not point `DATABASE_APP_URL` or `DATABASE_WORKER_URL` at the migration user. The API checks `rolsuper` and `rolbypassrls` on startup and exits if the runtime role can bypass RLS.

RLS is enabled and forced on `documents`, `document_versions`, `chunks`, `conversations`, and `messages`. Policies compare `app.current_user_id()` with the owning user, directly or through the parent row. `users` is not under RLS because signup and login must look up an account before a session exists. The API never returns `password_hash`.

Every protected query runs inside a transaction that calls:

```sql
SELECT set_config('app.current_user_id', '<authenticated-user-uuid>', true);
```

The third argument makes the setting local to that transaction. It is cleared on commit or rollback, so a connection returned to the pool cannot keep the previous request's identity. An empty setting fails closed: policies compare against NULL and match no rows.

The worker does not query Postgres yet. When it does, it must connect as `virallens_worker` and call `withUserContext` with the owning user id taken from the trusted job payload created by the authenticated API. The worker role cannot read every tenant by default.

## Authentication flow

1. `POST /api/auth/signup` validates the body, stores a bcrypt hash (cost 12), and sets an HTTP-only cookie.
2. `POST /api/auth/login` checks the hash. Unknown emails and wrong passwords return the same `401` message: `Invalid email or password`. Login is limited to 10 attempts per 15 minutes per client IP.
3. Later requests send the cookie. `requireAuth` verifies the JWT signature, expiry, issuer, and audience, then loads the user from Postgres.
4. `GET /api/auth/me` returns the signed-in user. `POST /api/auth/logout` clears the cookie with the same attributes used to set it.
5. Protected handlers read the user id from `request.auth`. They ignore `userId` in the body, query string, or path when deciding who is signed in.

Access tokens are HS256 JWTs. The default lifetime is 15 minutes (`JWT_ACCESS_EXPIRES_IN`). The cookie `access_token` is `HttpOnly`, `Path=/`, and `SameSite=Lax`. `COOKIE_SECURE=false` is for local HTTP. Production must set `COOKIE_SECURE=true` so the cookie is HTTPS-only. `SameSite=None` is rejected unless the cookie is secure.

The JWT secret lives in `JWT_ACCESS_SECRET` (at least 32 characters). It is not written into source or migrations.

Passwords and tokens are not written to logs. Morgan records the request line, not the body or the `Cookie` header.

## Ownership authorization

Row-level security is the database boundary. `apps/api/src/utils/ownership.ts` is the application boundary. Document, version, chunk, conversation, and message reads go through `withUserContext` and a `where` clause on the authenticated user. A row that belongs to someone else is a `404`, so the API does not reveal that it exists.

| Method | Path | Behavior |
| --- | --- | --- |
| POST | `/api/auth/signup` | Create an account and set the cookie |
| POST | `/api/auth/login` | Check credentials and set the cookie |
| POST | `/api/auth/logout` | Clear the cookie |
| GET | `/api/auth/me` | Current user |
| GET | `/api/protected/test` | Requires a signed-in user |
| GET | `/api/documents` | Documents owned by the signed-in user |
| GET | `/api/documents/:id` | One owned document, or 404 |
| GET | `/api/documents/:id/versions/:versionId` | One owned version, or 404 |
| GET | `/api/documents/:id/versions/:versionId/chunks/:chunkId` | One owned chunk, or 404 |
| GET | `/api/conversations/:id` | One owned conversation, or 404 |
| GET | `/api/conversations/:id/messages` | Owned messages, oldest first |
| GET | `/api/conversations/:id/messages/:messageId` | One owned message, or 404 |

Document upload, file download, conversation listing, conversation creation, message sending, and citation payloads are not implemented. The web app calls those routes and shows the missing contract instead of a fake success. See [Frontend](#frontend).

## Prerequisites

- Node.js 22 or newer
- npm 10 or newer
- Docker with Docker Compose

## Installation

```bash
npm install
cp .env.example .env
```

Fill in `.env`. For the Docker Compose services in this repo:

```bash
DATABASE_URL=postgresql://virallens:virallens@localhost:5433/virallens
DATABASE_APP_URL=postgresql://virallens_app:virallens_app@localhost:5433/virallens
DATABASE_WORKER_URL=postgresql://virallens_worker:virallens_worker@localhost:5433/virallens
REDIS_URL=redis://localhost:6380
API_PORT=5000
NEXT_PUBLIC_API_URL=http://localhost:5000
NODE_ENV=development
CORS_ORIGIN=http://localhost:3000
JWT_ACCESS_SECRET=replace-with-a-unique-secret-at-least-32-chars
JWT_ACCESS_EXPIRES_IN=15m
COOKIE_SECURE=false
COOKIE_SAME_SITE=lax
COOKIE_DOMAIN=
```

`DATABASE_URL` is only for Prisma migrations. The API connects with `DATABASE_APP_URL`. `.env` is gitignored. Do not commit secrets.

Generate `JWT_ACCESS_SECRET` with `openssl rand -base64 32`.

## Migrations

```bash
npm run db:up
npm run db:migrate
```

`npm run db:migrate` creates a migration when the schema changed and applies pending SQL. On a machine that should only apply checked-in migrations:

```bash
npm run db:deploy -w @virallens/api
```

That applies, in order:

1. `20251212120000_enable_pgvector` enables the `vector` extension.
2. `20261212072247_auth_schema` creates the tables, unique email, version uniqueness, foreign keys, and indexes.
3. `20261212072330_rls_policies` creates the runtime roles, forces RLS, and adds the policies.

`npm run db:generate` regenerates the Prisma client into `apps/api/src/generated` (not committed). `npm run dev` does this before starting the API.

## Start the app

```bash
npm run dev
```

- Web: http://localhost:3000
- API health: http://localhost:5000/api/health

On macOS, AirPlay Receiver often occupies port 5000. If the API exits with `EADDRINUSE`, set `API_PORT` and `NEXT_PUBLIC_API_URL` to another port, such as `5050`.

The document worker is a separate process and is not started by `npm run dev`:

```bash
npm run dev:worker
```

The browser client sends cookies (`withCredentials`). CORS allows `CORS_ORIGIN` and credentials. It does not use a wildcard origin.

## Frontend

The Next.js app is `apps/web`. Sign-in uses the HTTP-only `access_token` cookie. The browser does not store access tokens in `localStorage`.

| Route | Purpose |
| --- | --- |
| `/` | Product home |
| `/signup`, `/login` | Account forms. Signed-in visitors go to the dashboard. |
| `/dashboard` | Document counts, recent documents, upload, recent conversations |
| `/documents` | Search, status filter, upload-date sort, and client-side pages |
| `/documents/[id]?page=` | Document details and the PDF viewer |
| `/chat` | Conversation history |
| `/chat/new?documentId=` | New conversation for one owned document |
| `/chat/[conversationId]` | Existing conversation and its messages |
| `/settings` | Name, email, and logout |

`npm run dev` and `npm run build` copy the PDF.js worker to `apps/web/public/pdf.worker.min.mjs` before starting Next.js. That file is generated and gitignored.

Frontend tests:

```bash
npm run build -w @virallens/shared
npm run test -w @virallens/web
```

`npm test` runs those tests before the API integration tests.

### Missing API contracts

These screens are wired, and the current API returns 404:

| Method | Path | Expected contract |
| --- | --- | --- |
| POST | `/api/documents` | Multipart field `file` (`application/pdf`). `{ success: true, document: DocumentSummary }` |
| DELETE | `/api/documents/:id` | `{ success: true }` |
| GET, HEAD | `/api/documents/:id/file` | PDF bytes with `Range` and credentials. Do not return storage keys. |
| GET | `/api/conversations` | `{ success: true, conversations }`. Optional `documentId`, `documentTitle`, and `preview`. |
| POST | `/api/conversations` | `{ documentId, title? }` → `{ success: true, conversation }` |
| DELETE | `/api/conversations/:id` | `{ success: true }` |
| POST | `/api/conversations/:id/messages` | `{ content, documentId? }` → `{ success: true, message, reply? }`. `reply.citations` may include `reference`, `documentId`, `documentName`, `pageNumber`, `snippet`, and normalized `boundingBoxes`. |

There is no streaming chat route. Document status values are `UPLOADED`, `PROCESSING`, `READY`, `FAILED`, and `DELETING`. Page count and progress render only when a response includes `pageCount` or `progress`. The list endpoints do not accept search, sort, or pagination query parameters, so those controls run in the browser.

## Testing

Tests use a real `virallens_test` database on the same Postgres instance. They create that database, apply migrations, and truncate between cases. They do not mock row-level security.

```bash
npm test
```

Postgres must already be running (`npm run db:up`). `DATABASE_URL` and `REDIS_URL` in `.env` are required so the harness can reach the server. The harness sets `DATABASE_APP_URL`, `DATABASE_WORKER_URL`, and a test JWT secret itself.

Covered cases include signup, duplicate and invalid emails, weak passwords, login, logout, unauthenticated and authenticated protected routes, cross-user document, conversation, message, chunk, and version access, and RLS select, insert, update, delete, plus pooled-connection context.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js app and the Express API |
| `npm run dev:web` | Start Next.js |
| `npm run dev:api` | Start Express |
| `npm run dev:worker` | Start the BullMQ worker placeholder |
| `npm run db:up` | Start PostgreSQL and Redis |
| `npm run db:down` | Stop PostgreSQL and Redis |
| `npm run db:migrate` | Create and apply Prisma migrations |
| `npm run db:studio` | Open Prisma Studio |
| `npm test` | Run web tests, then API integration tests against PostgreSQL |
| `npm run test -w @virallens/web` | Run frontend unit tests |
| `npm run build` | Build the shared package, API, and web app |
| `npm run lint` | Lint all workspaces |
| `npm run typecheck` | Typecheck all workspaces |

## Project layout

```text
apps/web                          Next.js App Router UI
apps/api/src/modules/auth         Signup, login, logout, cookies
apps/api/src/modules/documents    Owned document, version, and chunk reads
apps/api/src/modules/conversations
apps/api/src/middleware           Auth, validation, rate limit, errors
apps/api/src/db                   Transaction user context and role check
apps/api/prisma                   Schema and migrations
packages/shared                   Types shared by the web app and API
```
