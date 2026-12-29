import type { H3Event } from 'h3'
import type { OidcConfig } from '@prisma/client'
import prisma from '../../../utils/prisma'
import { finishProviderLogin, getOidcConfig } from '../../../utils/oidc'
import { getSessionUser, startSession } from '../../../utils/session'

const SEVEN_DAYS = 60 * 60 * 24 * 7

/** Finish the login and return the page to open next. */
async function handleCallback(event: H3Event, config: OidcConfig): Promise<string> {
  const { issuer, subject, linkUserId } = await finishProviderLogin(event, config)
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

  // 2. Or log in the user this provider account is linked to
  if (!identity) return '/login?sso=not_linked'

  await startSession(event, identity.userId, {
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
