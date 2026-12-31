-- SQLite has no "IF NOT EXISTS" for columns. When `prisma db push` already added these, scripts/setup.js skips this
ALTER TABLE "Device" ADD COLUMN "deepCleanVisits" INTEGER;
ALTER TABLE "Device" ADD COLUMN "deepCleanedAt" DATETIME;
