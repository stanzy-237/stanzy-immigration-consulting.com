-- CreateTable
CREATE TABLE "loe_case" (
    "key" TEXT NOT NULL,
    "titleFr" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "guide" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "loe_case_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "loe_letter" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "status" "AiRunStatus" NOT NULL DEFAULT 'RUNNING',
    "language" TEXT NOT NULL,
    "caseKey" TEXT,
    "request" TEXT NOT NULL,
    "notes" TEXT,
    "documentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "loe_letter_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "loe_letter_runId_key" ON "loe_letter"("runId");

-- CreateIndex
CREATE UNIQUE INDEX "loe_letter_documentId_key" ON "loe_letter"("documentId");

-- CreateIndex
CREATE INDEX "loe_letter_accountId_updatedAt_idx" ON "loe_letter"("accountId", "updatedAt");

-- AddForeignKey
ALTER TABLE "loe_letter" ADD CONSTRAINT "loe_letter_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loe_letter" ADD CONSTRAINT "loe_letter_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "ai_document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Seed: the Modèles internes (#198). The AI picks one; the Tableau de bord edits them later.
INSERT INTO "loe_case" ("key", "titleFr", "titleEn", "guide", "position", "active", "updatedAt") VALUES
('ORIGIN_OF_FUNDS', 'Origine des fonds', 'Origin of funds',
 'Expliquer d''où vient l''argent de la preuve de fonds : chaque source (épargne sur salaire, vente d''un bien, don d''un proche, prêt, héritage), son montant, sa date et le document qui la prouve. Expliquer tout gros dépôt récent du relevé et dire que les fonds sont disponibles, non empruntés (sauf si c''est le cas) et transférables au Canada.',
 1, true, CURRENT_TIMESTAMP),
('EMPLOYMENT_GAP', 'Période sans emploi ou études', 'Gap in employment or studies',
 'Pour chaque période sans emploi ni études : les dates de début et de fin, ce que la personne faisait (recherche d''emploi, famille, santé, formation, voyage), et comment elle subvenait à ses besoins. Rester factuel, une période par paragraphe, dans l''ordre chronologique.',
 2, true, CURRENT_TIMESTAMP),
('NAME_MISMATCH', 'Nom différent selon les documents', 'Name mismatch across documents',
 'Lister chaque forme du nom et le document où elle apparaît, expliquer la raison de l''écart (mariage, faute de transcription, ordre des noms, nom coutumier), et affirmer que toutes ces formes désignent la même personne. Citer le document qui le prouve (acte de mariage, jugement, déclaration).',
 3, true, CURRENT_TIMESTAMP),
('NO_EMPLOYER_LETTER', 'Lettre d''employeur impossible', 'Employer letter not available',
 'Expliquer pourquoi la lettre de référence de l''employeur ne peut pas être obtenue (entreprise fermée, conflit, employeur injoignable) et les démarches faites pour l''obtenir. Lister les autres preuves fournies à la place (contrat, bulletins de paie, CNPS, relevés bancaires) et décrire le poste : titre, dates, heures, salaire, tâches principales.',
 4, true, CURRENT_TIMESTAMP),
('MISSING_DOCUMENT', 'Document manquant', 'Missing document',
 'Nommer le document demandé qui manque, expliquer pourquoi il ne peut pas être fourni (n''existe pas dans le pays, délai de l''administration, perte), les démarches faites avec leurs dates, et le document fourni à la place. Proposer de l''envoyer dès réception si c''est le cas.',
 5, true, CURRENT_TIMESTAMP),
('OTHER', 'Autre', 'Other',
 'Expliquer clairement le point soulevé : le fait, sa cause, ses dates, et les documents qui le prouvent. Un paragraphe par idée, sans détail inutile.',
 6, true, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
