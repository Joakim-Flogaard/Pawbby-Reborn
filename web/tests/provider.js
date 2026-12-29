import crypto from 'node:crypto'
import http from 'node:http'

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
const otherKey = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey

function signJwt(claims, key) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const content = `${encode({ alg: 'RS256', kid: 'test' })}.${encode(claims)}`
  return `${content}.${crypto.sign('sha256', Buffer.from(content), key).toString('base64url')}`
}

/**
 * Start a local OpenID Connect provider for test `t`. It uses plain HTTP.
 * Set `provider.user` to choose who logs in, `provider.userInfo` to send a separate
 * user info response, and `provider.idToken` or `provider.useWrongKey` to send a bad
 * ID token.
 */
export async function startProvider(t) {
  const codes = new Map()
  const server = http.createServer(async (req, res) => {
    const { pathname, searchParams } = new URL(req.url, provider.issuer)
    const sendJson = (data) => {
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify(data))
    }

    if (pathname === '/.well-known/openid-configuration') {
      return sendJson({
        issuer: provider.issuer,
        authorization_endpoint: `${provider.issuer}/authorize`,
        token_endpoint: `${provider.issuer}/token`,
        jwks_uri: `${provider.issuer}/jwks`,
        userinfo_endpoint: provider.userInfo && `${provider.issuer}/userinfo`,
        token_endpoint_auth_methods_supported: provider.authMethods,
        scopes_supported: provider.scopes,
        response_types_supported: ['code'],
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256']
      })
    }

    if (pathname === '/jwks') {
      return sendJson({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'test', alg: 'RS256', use: 'sig' }] })
    }

    // The user is always logged in here, so go straight back with a code. Codes can be used
    // more than once, because the app itself must refuse a second attempt.
    if (pathname === '/authorize') {
      const code = crypto.randomUUID()
      codes.set(code, { request: Object.fromEntries(searchParams), user: provider.user })
      const callback = new URL(searchParams.get('redirect_uri'))
      callback.searchParams.set('code', code)
      callback.searchParams.set('state', searchParams.get('state'))
      res.writeHead(302, { location: callback.href })
      return res.end()
    }

    if (pathname === '/userinfo') return sendJson(provider.userInfo)

    if (pathname === '/token') {
      let body = ''
      for await (const chunk of req) body += chunk
      const params = new URLSearchParams(body)
      const { request, user } = codes.get(params.get('code')) ?? {}

      const usesPost = provider.authMethods?.includes('client_secret_post')
      const isPostValid = params.get('client_id') === provider.clientId && params.get('client_secret') === provider.clientSecret
      const credentials = Buffer.from(`${provider.clientId}:${provider.clientSecret}`).toString('base64')
      const challenge = crypto.createHash('sha256').update(params.get('code_verifier') ?? '').digest('base64url')
      const isClientValid = usesPost ? isPostValid : req.headers.authorization === `Basic ${credentials}`
      if (!isClientValid || request?.code_challenge !== challenge || request.redirect_uri !== params.get('redirect_uri')) {
        res.statusCode = 400
        return sendJson({ error: 'invalid_grant' })
      }

      const now = Math.floor(Date.now() / 1000)
      const claims = { iss: provider.issuer, aud: provider.clientId, iat: now, exp: now + 60, nonce: request.nonce, ...user, ...provider.idToken }
      return sendJson({
        access_token: 'test',
        token_type: 'Bearer',
        id_token: signJwt(claims, provider.useWrongKey ? otherKey : privateKey)
      })
    }

    res.statusCode = 404
    res.end()
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => { server.close(); server.closeAllConnections() })

  const provider = {
    issuer: `http://127.0.0.1:${server.address().port}`,
    clientId: 'pawbby-reborn',
    clientSecret: 'provider-secret',
    user: { sub: 'user-1', name: 'Jane', email: 'jane@example.com' }
  }
  return provider
}

/** Save and enable the provider in the app's settings. */
export async function enableOidc(app, admin, provider, settings = {}) {
  const { issuer, clientId, clientSecret } = provider
  const { status, data } = await admin.request('/api/oidc/config', {
    method: 'POST',
    body: { enabled: true, issuer, clientId, clientSecret, dashboardUrl: app.url, ...settings }
  })
  if (status !== 200) throw new Error(`Saving the settings failed: ${JSON.stringify(data)}`)
}

/** Start a login, or a link with `{ link: true }`, and return the callback URL without opening it. */
export async function getCallbackUrl(browser, { link = false } = {}) {
  const url = link
    ? (await browser.request('/api/oidc/link', { method: 'POST', body: {} })).data.url
    : (await browser.request('/api/auth/oidc/login')).location
  const res = await fetch(url, { redirect: 'manual' })
  return res.headers.get('location')
}

/** Log in, or link, with the provider and return the app's final response. */
export async function useProvider(browser, options) {
  return await browser.request(await getCallbackUrl(browser, options))
}
