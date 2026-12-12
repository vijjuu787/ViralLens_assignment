-- CreateEnum
CREATE TYPE "extraction_method" AS ENUM ('TEXT', 'OCR', 'MIXED');

-- CreateEnum
CREATE TYPE "extraction_status" AS ENUM ('PROCESSING', 'READY', 'FAILED');

-- CreateTable
CREATE TABLE "document_extractions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "status" "extraction_status" NOT NULL DEFAULT 'PROCESSING',
    "extraction_method" "extraction_method",
    "total_pages" INTEGER NOT NULL DEFAULT 0,
    "title" TEXT,
    "author" TEXT,
    "creation_date" TEXT,
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_extractions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "extracted_pages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "extraction_id" UUID NOT NULL,
    "page_number" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "headings" JSONB NOT NULL DEFAULT '[]',
    "paragraphs" JSONB NOT NULL DEFAULT '[]',
    "lists" JSONB NOT NULL DEFAULT '[]',
    "extraction_method" "extraction_method" NOT NULL,
    "ocr_error" TEXT,

    CONSTRAINT "extracted_pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "extracted_tables" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "page_id" UUID NOT NULL,
    "page_number" INTEGER NOT NULL,
    "table_index" INTEGER NOT NULL,
    "headers" JSONB NOT NULL,
    "rows" JSONB NOT NULL,

    CONSTRAINT "extracted_tables_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "document_extractions_version_id_key" ON "document_extractions"("version_id");

-- CreateIndex
CREATE INDEX "document_extractions_user_id_idx" ON "document_extractions"("user_id");

-- CreateIndex
CREATE INDEX "document_extractions_document_id_idx" ON "document_extractions"("document_id");

-- CreateIndex
CREATE INDEX "document_extractions_status_idx" ON "document_extractions"("status");

-- CreateIndex
CREATE UNIQUE INDEX "extracted_pages_extraction_id_page_number_key" ON "extracted_pages"("extraction_id", "page_number");

-- CreateIndex
CREATE UNIQUE INDEX "extracted_tables_page_id_table_index_key" ON "extracted_tables"("page_id", "table_index");

-- CreateIndex
CREATE INDEX "extracted_tables_page_number_idx" ON "extracted_tables"("page_number");

-- AddForeignKey
ALTER TABLE "document_extractions" ADD CONSTRAINT "document_extractions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_extractions" ADD CONSTRAINT "document_extractions_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_extractions" ADD CONSTRAINT "document_extractions_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "document_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "extracted_pages" ADD CONSTRAINT "extracted_pages_extraction_id_fkey" FOREIGN KEY ("extraction_id") REFERENCES "document_extractions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "extracted_tables" ADD CONSTRAINT "extracted_tables_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "extracted_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

GRANT SELECT, INSERT, UPDATE, DELETE ON "document_extractions", "extracted_pages", "extracted_tables" TO virallens_app, virallens_worker;

-- Page text and tables are reachable only through an extraction owned by the session user.
ALTER TABLE "document_extractions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "document_extractions" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS document_extractions_tenant_isolation ON "document_extractions";
CREATE POLICY document_extractions_tenant_isolation ON "document_extractions"
  FOR ALL
  TO virallens_app, virallens_worker
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id());

ALTER TABLE "extracted_pages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "extracted_pages" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS extracted_pages_tenant_isolation ON "extracted_pages";
CREATE POLICY extracted_pages_tenant_isolation ON "extracted_pages"
  FOR ALL
  TO virallens_app, virallens_worker
  USING (
    EXISTS (
      SELECT 1
      FROM document_extractions AS owned
      WHERE owned.id = extracted_pages.extraction_id
        AND owned.user_id = app_current_user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM document_extractions AS owned
      WHERE owned.id = extracted_pages.extraction_id
        AND owned.user_id = app_current_user_id()
    )
  );

ALTER TABLE "extracted_tables" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "extracted_tables" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS extracted_tables_tenant_isolation ON "extracted_tables";
CREATE POLICY extracted_tables_tenant_isolation ON "extracted_tables"
  FOR ALL
  TO virallens_app, virallens_worker
  USING (
    EXISTS (
      SELECT 1
      FROM extracted_pages AS page
      JOIN document_extractions AS owned ON owned.id = page.extraction_id
      WHERE page.id = extracted_tables.page_id
        AND owned.user_id = app_current_user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM extracted_pages AS page
      JOIN document_extractions AS owned ON owned.id = page.extraction_id
      WHERE page.id = extracted_tables.page_id
        AND owned.user_id = app_current_user_id()
    )
  );
