import type { H3Event } from 'h3'
import type { OidcConfig } from '@prisma/client'
import * as client from 'openid-client'
import prisma from './prisma'

/** The OIDC settings, or null when OIDC is not set up or turned off. */
export async function findEnabledOidcConfig() {
  return await prisma.oidcConfig.findFirst({ where: { enabled: true } })
}

/** The OIDC settings, or a 404 error when OIDC is not set up or turned off. */
export async function getOidcConfig() {
  const config = await findEnabledOidcConfig()
  if (!config) throw createError({ statusCode: 404, statusMessage: 'OIDC is not enabled' })
  return config
}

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
  const clientAuth: client.ClientAuth = (server, metadata, body, headers) => {
    const methods = server.token_endpoint_auth_methods_supported ?? ['client_secret_basic']
    if (!methods.includes('client_secret_basic')) {
      return client.ClientSecretPost(clientSecret)(server, metadata, body, headers)
    }
    // openid-client's own version also encodes characters like "-", which not every
    // provider decodes. URLSearchParams only encodes what is necessary.
    const encode = (value: string) => new URLSearchParams({ v: value }).toString().slice(2)
    headers.set('authorization', `Basic ${btoa(`${encode(clientId)}:${encode(clientSecret)}`)}`)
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

interface PendingLogin {
  codeVerifier: string
  nonce: string
  state: string
  linkUserId?: string
  expiresAt: number
}

// Logins that are waiting for the user to return from the provider, by a random ID in
// the user's cookie. They stay on the server, so they cannot be read or changed.
const pendingLogins = new Map<string, PendingLogin>()
const PENDING_COOKIE = 'pawbby_oidc'
const PENDING_COOKIE_PATH = '/api/auth/oidc'
const PENDING_MINUTES = 10
const MAX_PENDING_LOGINS = 1000

function getCallbackUrl(config: OidcConfig) {
  return `${config.dashboardUrl}/api/auth/oidc/callback`
}

/** Start a login, or link an account to `linkUserId`. Returns the provider's URL to open. */
export async function startProviderLogin(event: H3Event, config: OidcConfig, linkUserId?: string): Promise<string> {
  const server = await discoverProvider(new URL(config.issuer), config.clientId, config.clientSecret)

  const login: PendingLogin = {
    codeVerifier: client.randomPKCECodeVerifier(),
    nonce: client.randomNonce(),
    state: client.randomState(),
    linkUserId,
    expiresAt: Date.now() + PENDING_MINUTES * 60 * 1000
  }

  // Forget logins that were never finished. A Map is ordered, so the first is the oldest.
  for (const [id, pending] of pendingLogins) {
    if (pending.expiresAt > Date.now() && pendingLogins.size < MAX_PENDING_LOGINS) break
    pendingLogins.delete(id)
  }
  const id = client.randomState()
  pendingLogins.set(id, login)
  setCookie(event, PENDING_COOKIE, id, {
    path: PENDING_COOKIE_PATH,
    maxAge: PENDING_MINUTES * 60,
    httpOnly: true,
    sameSite: 'lax',
    secure: config.dashboardUrl.startsWith('https:')
  })

  // Some providers only send the groups when asked, and refuse the request when this client may not
  const needsGroupsScope = (config.adminGroup || config.allowedGroup) && server.serverMetadata().scopes_supported?.includes('groups')

  return client.buildAuthorizationUrl(server, {
    redirect_uri: getCallbackUrl(config),
    scope: needsGroupsScope ? 'openid profile email groups' : 'openid profile email',
    state: login.state,
    nonce: login.nonce,
    code_challenge: await client.calculatePKCECodeChallenge(login.codeVerifier),
    code_challenge_method: 'S256'
  }).href
}

/** Verify the provider's response after the user returns. Throws when anything is wrong. */
export async function finishProviderLogin(event: H3Event, config: OidcConfig) {
  // 1. Find the login this browser started. It can only be used once.
  const id = getCookie(event, PENDING_COOKIE) || ''
  const login = pendingLogins.get(id)
  pendingLogins.delete(id)
  deleteCookie(event, PENDING_COOKIE, { path: PENDING_COOKIE_PATH })
  if (!login || login.expiresAt < Date.now()) throw new Error('No login was started in this browser, or it expired')

  // 2. Exchange the code for an ID token. This also checks the state, nonce and signature.
  // The public URL is used, because this server may only see the reverse proxy's request.
  const url = new URL(getCallbackUrl(config))
  url.search = getRequestURL(event).search
  const server = await discoverProvider(new URL(config.issuer), config.clientId, config.clientSecret)
  const tokens = await client.authorizationCodeGrant(server, url, {
    pkceCodeVerifier: login.codeVerifier,
    expectedNonce: login.nonce,
    expectedState: login.state,
    idTokenExpected: true
  })

  // 3. Some providers only send the name and email in a separate response
  const { iss, sub, ...claims } = tokens.claims()!
  const userInfo = server.serverMetadata().userinfo_endpoint
    ? await client.fetchUserInfo(server, tokens.access_token, sub)
    : {}
  return { issuer: iss, subject: sub, claims: { ...claims, ...userInfo } as Record<string, unknown>, linkUserId: login.linkUserId }
}
