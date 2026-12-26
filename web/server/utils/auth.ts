import crypto from 'crypto'
import prisma from './prisma'

/** False only before setup and when upgrading from a version without passwords. */
export async function anyUserHasPassword(): Promise<boolean> {
  return !!(await prisma.user.findFirst({ where: { passwordHash: { not: null } } }))
}

/**
 * The first account. Its settings are used for notifications, MQTT and the litter box, and it
 * always has a password. So it stays an admin and cannot be deleted. SQLite's rowid is used,
 * because IDs start with the time and are out of order when the clock was wrong.
 */
export async function getPrimaryUserId(): Promise<string | undefined> {
  const [user] = await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM User ORDER BY rowid LIMIT 1`
  return user?.id
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex')
  // scrypt is a memory-hard KDF. 64 bytes for key length
  const hash = crypto.scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${hash}`
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false
  const [salt, hash] = storedHash.split(':')
  
  try {
    const verifyHash = crypto.scryptSync(password, salt, 64).toString('hex')
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(verifyHash, 'hex'))
  } catch (e) {
    return false
  }
}
