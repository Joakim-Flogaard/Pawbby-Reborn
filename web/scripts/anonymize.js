import { PrismaLibSql } from '@prisma/adapter-libsql';
import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';

const envPath = path.resolve('.env');
let dbUrl = process.env.DATABASE_URL;

if (!dbUrl && fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  const match = envContent.match(/^DATABASE_URL="(.*)"$/m) || envContent.match(/^DATABASE_URL=(.*)$/m);
  if (match) {
    dbUrl = match[1].replace(/['"]/g, '');
  }
}

if (!dbUrl) {
  dbUrl = 'file:./dev.db';
}

let dbPath;
if (dbUrl.startsWith('file:')) {
  const rawPath = dbUrl.substring(5);
  // In Prisma, "file:./..." is relative to the prisma/ directory
  if (rawPath.startsWith('./')) {
    dbPath = path.resolve('prisma', rawPath);
    if (!fs.existsSync(dbPath)) {
      // Fallback to project root since some setups place it there
      dbPath = path.resolve(process.cwd(), rawPath);
    }
  } else {
    dbPath = path.resolve(rawPath);
  }
} else {
  console.error('❌ Error: DATABASE_URL must be a local file path.');
  process.exit(1);
}

const src = dbPath;
const dest = process.argv[2] || path.join(path.dirname(src), 'share.db');

if (!fs.existsSync(src)) {
  console.error(`❌ Error: Database not found at ${src}`);
  process.exit(1);
}

async function anonymize(prisma) {
  await prisma.device.updateMany({
    data: {
      name: 'Litter box',
      deviceId: 'REDACTED',
      localKey: 'REDACTED',
      ipAddress: 'REDACTED',
      tuyaClientId: null,
      tuyaClientSecret: null
    }
  });

  // Remove the OpenID Connect settings and linked accounts
  await prisma.oidcConfig.deleteMany();
  await prisma.userIdentity.deleteMany();

  const users = await prisma.user.findMany({ select: { id: true }, orderBy: { id: 'asc' } });
  for (const [i, { id }] of users.entries()) {
    await prisma.user.update({
      where: { id },
      data: {
        name: `User ${i + 1}`,
        email: `user${i + 1}@example.com`,
        avatarUrl: null,
        passwordHash: null,
        apiKey: null,
        webhookUrl: null,
        mqttHost: null,
        mqttUsername: null,
        mqttPassword: null,
        mqttBaseTopic: null
      }
    });
  }

  await prisma.vetVisit.deleteMany();

  const pets = await prisma.pet.findMany({ select: { id: true }, orderBy: { id: 'asc' } });
  for (const [i, { id }] of pets.entries()) {
    await prisma.pet.update({ where: { id }, data: { name: `Pet ${i + 1}`, imageBase64: null } });
  }

  // SQLite keeps old values in unused parts of the file, so write it again without them
  await prisma.$executeRawUnsafe('VACUUM');
}

fs.copyFileSync(src, dest);
const prisma = new PrismaClient({ adapter: new PrismaLibSql({ url: `file:${dest}` }) });
try {
  console.log('🔒 Redacting sensitive information...');
  await anonymize(prisma);
  await prisma.$disconnect();
  console.log('🎉 Success! Your database is now anonymized and completely safe to share.');
  console.log(`👉 You can find the safe file here: ${dest}`);
} catch (e) {
  console.error('❌ Failed to anonymize:', e);
  process.exitCode = 1;
  await prisma.$disconnect();
  try {
    fs.rmSync(dest, { force: true });
  } catch {
    // Windows can keep the file locked until this process ends
    console.error(`⚠️ Delete this file, because it still has private data: ${dest}`);
  }
}
