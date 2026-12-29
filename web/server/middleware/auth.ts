import { requireJsonRequest } from '../utils/csrf'
import { getSessionUser } from '../utils/session'

export default defineEventHandler(async (event) => {
  // 1. We only want to protect /api/* endpoints
  if (!event.path.startsWith('/api/')) {
    return
  }

  // 2. The external API (Home Assistant & other integrations) authenticates with a
  // Bearer API key inside each handler, not the dashboard session cookie. Let it
  // through here so that Bearer check can actually run.
  if (event.path.startsWith('/api/external/')) {
    return
  }

  // 3. Refuse changes sent by another website or by another app on this host. Browsers
  // already ask for permission before they send a DELETE.
  if (event.method === 'POST' || event.method === 'PUT') {
    requireJsonRequest(event)
  }

  // 4. Always allow auth endpoints (login, setup, logout). They check the session themselves when needed.
  if (event.path.startsWith('/api/auth/')) {
    return
  }

  // 5. Verify the session
  const user = await getSessionUser(event)

  if (!user) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized - Please log in to access the local dashboard'
    })
  }
  
  // Attach user ID and role to the context so we can use it in API routes if needed
  event.context.userId = user.id
  event.context.userRole = user.role
})
