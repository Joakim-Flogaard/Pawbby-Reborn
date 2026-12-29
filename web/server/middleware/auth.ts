import { getSessionUser } from '../utils/session'

export default defineEventHandler(async (event) => {
  // 1. Always allow auth endpoints (login, setup, logout)
  if (event.path.startsWith('/api/auth/')) {
    return
  }

  // 2. We only want to protect /api/* endpoints
  if (!event.path.startsWith('/api/')) {
    return
  }
  
  // 3. We allow the Tuya update webhook from the device to pass through if it exists.
  // We already have webhook validation in those routes.
  if (event.path.startsWith('/api/webhook/')) {
    return
  }

  // 4. The external API (Home Assistant & other integrations) authenticates with a
  // Bearer API key inside each handler, not the dashboard session cookie. Let it
  // through here so that Bearer check can actually run.
  if (event.path.startsWith('/api/external/')) {
    return
  }

  // 4. Verify the session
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
