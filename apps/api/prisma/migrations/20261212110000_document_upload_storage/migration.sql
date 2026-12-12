-- New values are appended. Existing UPLOADED, PROCESSING, READY, FAILED, and DELETING
-- values stay in place so current rows and policies remain valid.
-- PostgreSQL 12+ allows ADD VALUE inside the migration transaction when the new
-- value is not used in this same transaction.
ALTER TYPE "document_status" ADD VALUE 'QUEUED';
ALTER TYPE "document_status" ADD VALUE 'COMPLETED';

ALTER TABLE "documents" ADD COLUMN "error_message" TEXT;

-- One checksum per user. Document versions keep their own checksum column.
CREATE UNIQUE INDEX "documents_user_id_checksum_key" ON "documents"("user_id", "checksum");

CREATE INDEX "documents_user_id_status_idx" ON "documents"("user_id", "status");

CREATE INDEX "documents_user_id_created_at_idx" ON "documents"("user_id", "created_at");
