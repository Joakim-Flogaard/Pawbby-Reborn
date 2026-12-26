import prisma from '../../utils/prisma'
import { anyUserHasPassword } from '../../utils/auth'
import { findEnabledOidcConfig } from '../../utils/oidc'
import { getSessionUser } from '../../utils/session'

export default defineEventHandler(async (event) => {
  // Check if the session exists and its user is still in the DB
  const sessionUser = await getSessionUser(event)

  // Check if any user exists in the DB
  const firstUser = await prisma.user.findFirst()
  const hasPassword = await anyUserHasPassword()

  const oidc = await findEnabledOidcConfig()

  const isAuthenticated = !!sessionUser
  const isAdmin = sessionUser?.role === 'ADMIN'

  return {
    isAuthenticated,
    isAdmin,
    hasUser: !!firstUser,
    hasPassword,
    legacyName: firstUser && !hasPassword ? firstUser.name : null,
    legacyEmail: firstUser && !hasPassword ? firstUser.email : null,
    // The login always starts at the dashboard URL, so its cookie is sent to the callback
    oidc: oidc && { providerName: oidc.providerName, loginUrl: `${oidc.dashboardUrl}/api/auth/oidc/login` }
  }
})
