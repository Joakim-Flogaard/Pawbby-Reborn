import prisma from '../../utils/prisma'
import { requireJsonRequest } from '../../utils/csrf'
import { findEnabledOidcConfig, getOidcConfig, startProviderLogin } from '../../utils/oidc'

// The logged-in user's own link to the provider
export default defineEventHandler(async (event) => {
  const user = await prisma.user.findUnique({ where: { id: event.context.userId }, include: { identity: true } })
  if (!user) throw createError({ statusCode: 404, statusMessage: 'User not found' })

  if (event.method === 'GET') {
    const config = await findEnabledOidcConfig()
    return {
      hasPassword: !!user.passwordHash,
      provider: config && { name: config.providerName, dashboardUrl: config.dashboardUrl },
      isLinked: !!user.identity
    }
  }

  if (event.method === 'POST') {
    // Returns the URL to open. /api/auth/oidc/callback saves the link when the user comes back.
    requireJsonRequest(event)
    return { url: await startProviderLogin(event, await getOidcConfig(), user.id) }
  }

  if (event.method === 'DELETE') {
    if (!user.passwordHash) {
      throw createError({ statusCode: 400, statusMessage: 'You cannot unlink an account without a password' })
    }
    await prisma.userIdentity.deleteMany({ where: { userId: user.id } })
    return { success: true }
  }
})
