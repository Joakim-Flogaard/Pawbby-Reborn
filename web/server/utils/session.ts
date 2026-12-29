import crypto from 'node:crypto'
import fs from 'node:fs'
import type { H3Event } from 'h3'
import prisma from './prisma'

/** Get the secret that signs the sessions. It is created once and stored next to the database. */
function getSessionPassword(): string {
  if (process.env.SESSION_PASSWORD) return process.env.SESSION_PASSWORD

  const file = `${(process.env.DATABASE_URL || 'file:./dev.db').replace(/^file:/, '')}.session-secret`
  try {
    if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), { mode: 0o600 })
    const password = fs.readFileSync(file, 'utf8').trim()
    if (password.length >= 32) return password
    console.error(`[Session] ${file} is too short. Delete it to create a new one.`)
  } catch (e) {
    console.error(`[Session] Could not store the session secret in ${file}:`, e)
  }
  console.error('[Session] Everyone has to log in again after the next restart.')
  return crypto.randomBytes(32).toString('hex')
}

export const SESSION_CONFIG = {
  password: getSessionPassword(),
  cookie: {
    secure: false,
    sameSite: 'lax' as const // Do not send the session along with requests from other websites
  }
}

const TEN_YEARS = 60 * 60 * 24 * 365 * 10

/** Log a user in by storing their ID in the session cookie. */
export async function startSession(event: H3Event, userId: string, { maxAge = TEN_YEARS, secure = false } = {}) {
  const session = await useSession(event, {
    ...SESSION_CONFIG,
    cookie: { ...SESSION_CONFIG.cookie, maxAge, secure }
  })
  await session.update({ userId, expiresAt: Date.now() + maxAge * 1000 })
}

/**
 * Get the logged-in user, or null. The user is read from the database on every call,
 * so a changed role or a deleted account takes effect immediately.
 */
export async function getSessionUser(event: H3Event) {
  const session = await useSession(event, SESSION_CONFIG)
  if (!session.data.userId) return null

  // Sessions from older versions have no expiry date
  if (session.data.expiresAt && session.data.expiresAt < Date.now()) {
    await session.clear()
    return null
  }

  const user = await prisma.user.findUnique({ where: { id: session.data.userId } })
  if (!user) await session.clear()
  return user
}
