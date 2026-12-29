import { SESSION_CONFIG } from '../../utils/session'

export default defineEventHandler(async (event) => {
  const session = await useSession(event, {
    ...SESSION_CONFIG,
    cookie: { ...SESSION_CONFIG.cookie, maxAge: 0 } // Expire immediately
  })
  await session.clear()

  return { success: true }
})
