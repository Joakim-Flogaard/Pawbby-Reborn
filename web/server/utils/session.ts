import type { H3Event } from 'h3'
import prisma from './prisma'

export const SESSION_CONFIG = {
  password: process.env.SESSION_PASSWORD || 'pawbby-reborn-local-secret-32-chars!',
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
