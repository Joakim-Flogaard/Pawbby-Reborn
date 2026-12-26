import prisma from '../../utils/prisma'
import { requireJsonRequest } from '../../utils/csrf'
import { parseHttpUrl } from '../../utils/oidc'

export default defineEventHandler(async (event) => {
  if (event.context.userRole !== 'ADMIN') {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden - Admins only' })
  }

  const saved = await prisma.oidcConfig.findFirst()

  if (event.method === 'GET') {
    if (!saved) return { config: null }

    // Never send the client secret to the browser
    const { id, clientSecret, ...config } = saved
    return { config }
  }

  if (event.method === 'POST') {
    requireJsonRequest(event)
    const body = await readBody(event)
    const issuer = parseHttpUrl(body.issuer, 'Issuer URL').href

    const data = {
      enabled: body.enabled === true,
      providerName: String(body.providerName || '').trim() || 'SSO',
      issuer,
      clientId: String(body.clientId || '').trim(),
      // An empty secret means "keep the current one", but never send it to a new provider
      clientSecret: String(body.clientSecret || '').trim() || (saved?.issuer === issuer ? saved.clientSecret : ''),
      dashboardUrl: parseHttpUrl(body.dashboardUrl, 'Dashboard URL').origin,
      autoCreateUsers: body.autoCreateUsers === true,
      groupsClaim: String(body.groupsClaim || '').trim() || 'groups',
      adminGroup: String(body.adminGroup || '').trim() || null,
      allowedGroup: String(body.allowedGroup || '').trim() || null
    }
    if (!data.clientId || !data.clientSecret) {
      throw createError({ statusCode: 400, statusMessage: 'Client ID and client secret are required' })
    }

    await prisma.oidcConfig.upsert({ where: { id: 1 }, create: data, update: data })
    return { success: true }
  }
})
