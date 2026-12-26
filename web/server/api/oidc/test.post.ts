import { requireJsonRequest } from '../../utils/csrf'
import { discoverProvider, parseHttpUrl } from '../../utils/oidc'

// Checks that the provider can be reached and has a valid discovery document, so the
// admin can verify the issuer URL before saving. The client credentials are not checked.
export default defineEventHandler(async (event) => {
  if (event.context.userRole !== 'ADMIN') {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden - Admins only' })
  }

  requireJsonRequest(event)
  const body = await readBody(event)
  await discoverProvider(parseHttpUrl(body.issuer, 'Issuer URL'), 'test', 'test')
  return { success: true }
})
