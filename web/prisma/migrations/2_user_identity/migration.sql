-- "IF NOT EXISTS", because upgrades and Docker create the table with `prisma db push`
CREATE TABLE IF NOT EXISTS "UserIdentity" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "issuer" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    CONSTRAINT "UserIdentity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "UserIdentity_userId_key" ON "UserIdentity"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "UserIdentity_issuer_subject_key" ON "UserIdentity"("issuer", "subject");
