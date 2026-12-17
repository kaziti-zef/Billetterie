-- Le défaut CURRENT_TIMESTAMP dépendait du fuseau du serveur PostgreSQL (une colonne
-- "timestamp without time zone" lue comme UTC) : il pouvait dater les comptes dans le futur.
-- La colonne devient facultative ; l'API la renseigne elle-même, en UTC.
ALTER TABLE "users" ALTER COLUMN "sessionsValidFrom" DROP NOT NULL,
ALTER COLUMN "sessionsValidFrom" DROP DEFAULT;
UPDATE "users" SET "sessionsValidFrom" = NULL;
