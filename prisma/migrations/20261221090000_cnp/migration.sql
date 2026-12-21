-- CreateEnum
CREATE TYPE "CnpTermKind" AS ENUM ('TITLE', 'ILLUSTRATIVE', 'EXAMPLE');

-- CreateEnum
CREATE TYPE "CnpElementKind" AS ENUM ('MAIN_DUTY', 'EMPLOYMENT_REQUIREMENT', 'ADDITIONAL_INFORMATION', 'INCLUSION', 'EXCLUSION');

-- CreateTable
CREATE TABLE "cnp_unit_group" (
    "code" TEXT NOT NULL,
    "teer" INTEGER NOT NULL,
    "titleFr" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "version" TEXT NOT NULL,

    CONSTRAINT "cnp_unit_group_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "cnp_term" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "kind" "CnpTermKind" NOT NULL,
    "text" TEXT NOT NULL,
    "normalized" TEXT NOT NULL,

    CONSTRAINT "cnp_term_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cnp_element" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "kind" "CnpElementKind" NOT NULL,
    "position" INTEGER NOT NULL,
    "text" TEXT NOT NULL,

    CONSTRAINT "cnp_element_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cnp_term_code_locale_idx" ON "cnp_term"("code", "locale");

-- CreateIndex
CREATE INDEX "cnp_element_code_locale_kind_idx" ON "cnp_element"("code", "locale", "kind");

-- AddForeignKey
ALTER TABLE "cnp_term" ADD CONSTRAINT "cnp_term_code_fkey" FOREIGN KEY ("code") REFERENCES "cnp_unit_group"("code") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cnp_element" ADD CONSTRAINT "cnp_element_code_fkey" FOREIGN KEY ("code") REFERENCES "cnp_unit_group"("code") ON DELETE CASCADE ON UPDATE CASCADE;

