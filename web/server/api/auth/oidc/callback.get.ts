import type { H3Event } from 'h3'
import type { OidcConfig } from '@prisma/client'
import prisma from '../../../utils/prisma'
import { getPrimaryUserId } from '../../../utils/auth'
import { finishProviderLogin, getOidcConfig } from '../../../utils/oidc'
import { getSessionUser, startSession } from '../../../utils/session'

const SEVEN_DAYS = 60 * 60 * 24 * 7

/** Create a user from the provider's name and email, or return why that is not possible. */
async function createUser(issuer: string, subject: string, claims: Record<string, unknown>): Promise<{ userId: string } | { error: string }> {
  const email = String(claims.email || '').trim().toLowerCase()
  if (!email) return { error: 'no_email' }

  // The user has to link an existing account, because the provider may not have verified the email.
  // Profile changes keep the case of an email, so compare in lower case.
  const existing = await prisma.$queryRaw<unknown[]>`SELECT id FROM User WHERE lower(email) = ${email}`
  if (existing.length) return { error: 'email_exists' }

  const user = await prisma.user.create({
    data: {
      name: String(claims.name || claims.preferred_username || email),
      email,
      role: 'USER',
      identity: { create: { issuer, subject } }
    }
  })
  return { userId: user.id }
}

/** Finish the login and return the page to open next. */
async function handleCallback(event: H3Event, config: OidcConfig): Promise<string> {
  const { issuer, subject, claims, linkUserId } = await finishProviderLogin(event, config)
  const identity = await prisma.userIdentity.findUnique({ where: { issuer_subject: { issuer, subject } } })

  // 1. Link the provider account to the user who asked for it
  if (linkUserId) {
    const user = await getSessionUser(event)
    if (user?.id !== linkUserId) return '/login?sso=login_first'
    if (identity && identity.userId !== user.id) return '/profile?sso=already_linked'

    await prisma.userIdentity.upsert({
      where: { userId: user.id },
      create: { userId: user.id, issuer, subject },
      update: { issuer, subject }
    })
    return '/profile'
  }

  // 2. Check the user's groups
  const groups = [claims[config.groupsClaim] ?? []].flat()
  const isInAdminGroup = !!config.adminGroup && groups.includes(config.adminGroup)
  if (config.allowedGroup && !isInAdminGroup && !groups.includes(config.allowedGroup)) {
    return '/login?sso=not_allowed'
  }

  // 3. Find the user this provider account is linked to, and create one if there is none
  let userId = identity?.userId
  if (!userId) {
    if (!config.autoCreateUsers) return '/login?sso=not_linked'

    const created = await createUser(issuer, subject, claims)
    if ('error' in created) return `/login?sso=${created.error}`
    userId = created.userId
  }

  // 4. Update the role. The first account always stays an admin.
  if (config.adminGroup) {
    const isAdmin = isInAdminGroup || userId === await getPrimaryUserId()
    await prisma.user.update({ where: { id: userId }, data: { role: isAdmin ? 'ADMIN' : 'USER' } })
  }

  await startSession(event, userId, {
    maxAge: SEVEN_DAYS,
    secure: config.dashboardUrl.startsWith('https:')
  })
  return '/'
}

export default defineEventHandler(async (event) => {
  const config = await getOidcConfig()
  try {
    return sendRedirect(event, await handleCallback(event, config))
  } catch (e) {
    console.error('[OIDC] Login failed:', e)

    // Logged-in users were linking their account
    const page = (await getSessionUser(event)) ? '/profile' : '/login'
    return sendRedirect(event, `${page}?sso=failed`)
  }
})
