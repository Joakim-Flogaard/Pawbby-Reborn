import { getOidcConfig, startProviderLogin } from '../../../utils/oidc'

export default defineEventHandler(async (event) => {
  const config = await getOidcConfig()
  try {
    return sendRedirect(event, await startProviderLogin(event, config))
  } catch {
    return sendRedirect(event, '/login?sso=unavailable') // The reason is already logged
  }
})
