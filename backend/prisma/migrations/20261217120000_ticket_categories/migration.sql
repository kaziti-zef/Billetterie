-- Classes de billets (Standard, VIP, Couple…) : un prix, un nombre de personnes et un template par classe.
-- Reprise des données existantes : chaque événement reçoit une classe « Standard » (prix 0, 1 personne)
-- à laquelle sont rattachés son template et tous ses billets.

-- 1. Table des classes
CREATE TABLE "ticket_categories" (
    "id" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "seats" INTEGER NOT NULL DEFAULT 1,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ticket_categories_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ticket_categories_eventId_position_idx" ON "ticket_categories"("eventId", "position");
CREATE UNIQUE INDEX "ticket_categories_eventId_name_key" ON "ticket_categories"("eventId", "name");
ALTER TABLE "ticket_categories" ADD CONSTRAINT "ticket_categories_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 2. Une classe « Standard » par événement existant (dates en UTC, comme celles écrites par l'API)
INSERT INTO "ticket_categories" ("id", "eventId", "name", "price", "seats", "position", "createdAt", "updatedAt")
SELECT gen_random_uuid(), "id", 'Standard', 0, 1, 0, (now() AT TIME ZONE 'UTC'), (now() AT TIME ZONE 'UTC')
FROM "events";

-- 3. Templates : rattachés à la classe Standard de leur événement
DROP INDEX "ticket_templates_eventId_key";
ALTER TABLE "ticket_templates" ADD COLUMN "categoryId" UUID;
UPDATE "ticket_templates" t
SET "categoryId" = c."id"
FROM "ticket_categories" c
WHERE c."eventId" = t."eventId" AND c."name" = 'Standard';
ALTER TABLE "ticket_templates" ALTER COLUMN "categoryId" SET NOT NULL;
CREATE UNIQUE INDEX "ticket_templates_categoryId_key" ON "ticket_templates"("categoryId");
CREATE INDEX "ticket_templates_eventId_idx" ON "ticket_templates"("eventId");
ALTER TABLE "ticket_templates" ADD CONSTRAINT "ticket_templates_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ticket_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 4. Billets : classe, prix figé à la création, deuxième personne (billet couple)
ALTER TABLE "tickets"
ADD COLUMN "categoryId" UUID,
ADD COLUMN "price" INTEGER,
ADD COLUMN "secondFirstName" TEXT,
ADD COLUMN "secondLastName" TEXT;
UPDATE "tickets" t
SET "categoryId" = c."id", "price" = 0
FROM "ticket_categories" c
WHERE c."eventId" = t."eventId" AND c."name" = 'Standard';
ALTER TABLE "tickets" ALTER COLUMN "categoryId" SET NOT NULL;
ALTER TABLE "tickets" ALTER COLUMN "price" SET NOT NULL;
CREATE INDEX "tickets_categoryId_idx" ON "tickets"("categoryId");
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ticket_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
