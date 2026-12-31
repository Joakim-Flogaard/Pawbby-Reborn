-- SQLite has no "IF NOT EXISTS" for columns. When `prisma db push` already added them, scripts/setup.js skips this
ALTER TABLE "Pet" ADD COLUMN "healthAlerts" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Pet" ADD COLUMN "noVisitHours" INTEGER DEFAULT 24;
ALTER TABLE "Pet" ADD COLUMN "visitIncreasePercent" INTEGER DEFAULT 100;
ALTER TABLE "Pet" ADD COLUMN "weightChangePercent" INTEGER DEFAULT 5;
