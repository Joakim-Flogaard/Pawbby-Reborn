-- SQLite has no "IF NOT EXISTS" for columns. When `prisma db push` already added it, scripts/setup.js skips this
ALTER TABLE "User" ADD COLUMN "webhookTextOnly" BOOLEAN NOT NULL DEFAULT false;
