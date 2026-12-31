-- "IF NOT EXISTS", because upgrades and Docker create the table with `prisma db push`
CREATE TABLE IF NOT EXISTS "VetVisit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "petId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "weight" REAL,
    "reason" TEXT,
    "notes" TEXT,
    CONSTRAINT "VetVisit_petId_fkey" FOREIGN KEY ("petId") REFERENCES "Pet" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "VetVisit_petId_date_idx" ON "VetVisit"("petId", "date");
