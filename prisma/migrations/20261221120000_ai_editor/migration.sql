-- The shared editor (#196): a document's formatted body, and a Retouche's output.
ALTER TABLE "ai_document" ADD COLUMN "body" JSONB;
ALTER TABLE "ai_run" ADD COLUMN "output" TEXT;
