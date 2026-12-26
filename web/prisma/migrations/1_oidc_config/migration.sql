-- "IF NOT EXISTS", because upgrades and Docker create the table with `prisma db push`
CREATE TABLE IF NOT EXISTS "OidcConfig" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "providerName" TEXT NOT NULL DEFAULT 'SSO',
    "issuer" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "clientSecret" TEXT NOT NULL,
    "dashboardUrl" TEXT NOT NULL,
    "autoCreateUsers" BOOLEAN NOT NULL DEFAULT false,
    "groupsClaim" TEXT NOT NULL DEFAULT 'groups',
    "adminGroup" TEXT,
    "allowedGroup" TEXT
);
