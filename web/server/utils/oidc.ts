import * as client from 'openid-client'

/** Parse an http(s) URL entered by an admin, or throw a 400 error that names the field. */
export function parseHttpUrl(value: unknown, field: string): URL {
  const url = URL.parse(String(value ?? '').trim())
  if (!url || !['http:', 'https:'].includes(url.protocol)) {
    throw createError({ statusCode: 400, statusMessage: `${field} must be a valid http or https URL` })
  }
  return url
}

/** Load the provider's endpoints and keys from its discovery document. */
export async function discoverProvider(issuer: URL, clientId: string, clientSecret: string) {
  // Use the method the provider supports. "Basic" is the default in the OIDC specification.
  const clientAuth: client.ClientAuth = (server, ...args) => {
    const methods = server.token_endpoint_auth_methods_supported ?? ['client_secret_basic']
    const auth = methods.includes('client_secret_basic') ? client.ClientSecretBasic : client.ClientSecretPost
    return auth(clientSecret)(server, ...args)
  }

  try {
    return await client.discovery(issuer, clientId, { [client.clockTolerance]: 30 }, clientAuth, {
      // Also verify the ID token's signature, not only the connection it came from
      execute: [client.enableNonRepudiationChecks, ...(issuer.protocol === 'http:' ? [client.allowInsecureRequests] : [])],
      timeout: 10
    })
  } catch (e: any) {
    console.error('[OIDC] Discovery failed:', e)
    throw createError({ statusCode: 502, statusMessage: `Could not load the provider: ${e.cause?.message || e.message}` })
  }
}
