import assert from 'node:assert/strict'
import { webcrypto } from 'node:crypto'
import { suite, test } from 'node:test'
import { defaults, seal } from 'iron-webcrypto'
import { ADMIN, SESSION_PASSWORD, createBrowser, registerAdmin, startApp } from './helpers.js'
import { enableOidc, getCallbackUrl, startProvider, useProvider } from './provider.js'

const LINK = { link: true }

/** Start the app with OIDC enabled and the admin linked to the provider's user. */
async function startLinkedApp(t) {
  const app = await startApp(t)
  const provider = await startProvider(t)
  const admin = await registerAdmin(app)
  await enableOidc(app, admin, provider)
  assert.equal((await useProvider(admin, LINK)).location, '/profile')
  return { app, provider, admin }
}

suite('oidc login', { concurrency: true }, () => {
  test('nothing is offered until OIDC is enabled', async (t) => {
    const app = await startApp(t)
    const provider = await startProvider(t)
    const admin = await registerAdmin(app)
    const browser = createBrowser(app.url)

    const expectDisabled = async () => {
      assert.equal((await browser.request('/api/auth/status')).data.oidc, null)
      assert.equal((await browser.request('/api/auth/oidc/login')).status, 404)
      assert.equal((await browser.request('/api/auth/oidc/callback')).status, 404)
      assert.equal((await admin.request('/api/oidc/link')).data.provider, null)
      assert.equal((await admin.request('/api/oidc/link', { method: 'POST', body: {} })).status, 404)
    }
    await expectDisabled()
    await enableOidc(app, admin, provider, { enabled: false })
    await expectDisabled()

    await enableOidc(app, admin, provider, { providerName: 'Authentik' })
    const { oidc } = (await browser.request('/api/auth/status')).data
    assert.deepEqual(oidc, { providerName: 'Authentik', loginUrl: `${app.url}/api/auth/oidc/login` })
  })

  test('a linked user can log in for 7 days, and unlink again', async (t) => {
    const { app, admin } = await startLinkedApp(t)
    const browser = createBrowser(app.url)

    const login = await useProvider(browser)
    assert.equal(login.location, '/')
    assert.match(login.cookies.join('\n'), /^h3=.*Max-Age=604800/im)
    assert.equal((await browser.request('/api/settings')).data.user.email, ADMIN.email)
    assert.equal((await browser.request('/api/auth/status')).data.isAdmin, true)

    assert.equal((await admin.request('/api/oidc/link')).data.isLinked, true)
    await admin.request('/api/oidc/link', { method: 'DELETE' })
    assert.equal((await admin.request('/api/oidc/link')).data.isLinked, false)
    assert.equal((await useProvider(createBrowser(app.url))).location, '/login?sso=not_linked')
  })

  test('an unknown user is refused', async (t) => {
    const { app, provider } = await startLinkedApp(t)
    provider.user = { sub: 'user-2', name: 'Admin', email: ADMIN.email }
    const browser = createBrowser(app.url)
    assert.equal((await useProvider(browser)).location, '/login?sso=not_linked')
    assert.equal((await browser.request('/api/pets')).status, 401)
  })

  test('a provider account can only be linked to one user', async (t) => {
    const { app, admin } = await startLinkedApp(t)
    const member = { name: 'Member', email: 'member@example.com', password: 'member-password' }
    await admin.request('/api/users', { method: 'POST', body: member })
    const browser = createBrowser(app.url)
    await browser.request('/api/auth/login', { method: 'POST', body: member })

    assert.equal((await useProvider(browser, LINK)).location, '/profile?sso=already_linked')
    assert.equal((await browser.request('/api/oidc/link')).data.isLinked, false)
  })

  test('linking needs a logged-in user, also when returning from the provider', async (t) => {
    const { app, admin } = await startLinkedApp(t)
    assert.equal((await createBrowser(app.url).request('/api/oidc/link', { method: 'POST', body: {} })).status, 401)

    const callbackUrl = await getCallbackUrl(admin, LINK)
    await admin.request('/api/auth/logout', { method: 'POST', body: {} })
    assert.equal((await admin.request(callbackUrl)).location, '/login?sso=login_first')
    assert.equal((await admin.request('/api/pets')).status, 401)
  })

  test('a link is not saved when another user logged in meanwhile', async (t) => {
    const { app, provider, admin } = await startLinkedApp(t)
    const member = { name: 'Member', email: 'member@example.com', password: 'member-password' }
    await admin.request('/api/users', { method: 'POST', body: member })

    provider.user = { sub: 'user-2' }
    const callbackUrl = await getCallbackUrl(admin, LINK)
    await admin.request('/api/auth/login', { method: 'POST', body: member })
    assert.equal((await admin.request(callbackUrl)).location, '/login?sso=login_first')
    assert.equal((await admin.request('/api/oidc/link')).data.isLinked, false)
  })

  test('another website cannot start linking', async (t) => {
    const { admin } = await startLinkedApp(t)
    assert.equal((await admin.request('/api/oidc/link', { method: 'POST' })).status, 415)
  })

  test('providers that only accept the client secret in the body work', async (t) => {
    const { app, provider } = await startLinkedApp(t)
    provider.authMethods = ['client_secret_post']
    assert.equal((await useProvider(createBrowser(app.url))).location, '/')
  })

  test('a response only works once, and only in the browser that started the login', async (t) => {
    const { app } = await startLinkedApp(t)
    const browser = createBrowser(app.url)
    const callbackUrl = await getCallbackUrl(browser)
    const cookies = [...browser.cookies]

    const other = createBrowser(app.url)
    assert.equal((await other.request(callbackUrl)).location, '/login?sso=failed')
    await getCallbackUrl(other) // Also with a login of its own
    assert.equal((await other.request(callbackUrl)).location, '/login?sso=failed')

    assert.equal((await browser.request(callbackUrl)).location, '/')
    const replay = createBrowser(app.url)
    for (const [name, value] of cookies) replay.cookies.set(name, value)
    assert.equal((await replay.request(callbackUrl)).location, '/login?sso=failed')
  })

  test('invalid ID tokens are refused', async (t) => {
    const { app, provider } = await startLinkedApp(t)
    const past = Math.floor(Date.now() / 1000) - 3600
    const attempts = [
      { useWrongKey: true },
      { idToken: { nonce: 'other' } },
      { idToken: { aud: 'other-app' } },
      { idToken: { iss: 'https://other.example.com' } },
      { idToken: { iat: past, exp: past + 60 } }
    ]
    for (const attempt of attempts) {
      Object.assign(provider, { useWrongKey: false, idToken: {} }, attempt)
      const browser = createBrowser(app.url)
      assert.equal((await useProvider(browser)).location, '/login?sso=failed', JSON.stringify(attempt))
      assert.equal((await browser.request('/api/pets')).status, 401)
    }
    Object.assign(provider, { useWrongKey: false, idToken: {} })
    assert.equal((await useProvider(createBrowser(app.url))).location, '/')
  })

  test('an expired session is refused, even when the browser keeps the cookie', async (t) => {
    const { app } = await startLinkedApp(t)
    const { rows } = await app.db.execute('SELECT id FROM User')
    const browserWithSession = async (expiresAt) => {
      const session = { id: 'test', createdAt: Date.now(), data: { userId: rows[0].id, expiresAt } }
      const browser = createBrowser(app.url)
      browser.cookies.set('h3', await seal(webcrypto, session, SESSION_PASSWORD, defaults))
      return browser
    }
    assert.equal((await (await browserWithSession(Date.now() + 60_000)).request('/api/pets')).status, 200)
    assert.equal((await (await browserWithSession(Date.now() - 1)).request('/api/pets')).status, 401)
    assert.equal((await (await browserWithSession(undefined)).request('/api/pets')).status, 200) // Older versions
  })

  test('cookies are HTTPS-only when the dashboard URL uses HTTPS', async (t) => {
    const app = await startApp(t)
    const provider = await startProvider(t)
    const admin = await registerAdmin(app)
    await enableOidc(app, admin, provider, { dashboardUrl: 'https://pawbby.example.com' })
    const { location, cookies } = await admin.request('/api/auth/oidc/login')
    assert.equal(new URL(location).searchParams.get('redirect_uri'), 'https://pawbby.example.com/api/auth/oidc/callback')
    assert.match(cookies.join('\n'), /^pawbby_oidc=.*Secure/im)

    // The reverse proxy sends the callback to the app over HTTP
    const throughProxy = async (options) => {
      const { pathname, search } = new URL(await getCallbackUrl(admin, options))
      return await admin.request(pathname + search)
    }
    assert.equal((await throughProxy(LINK)).location, '/profile')
    const login = await throughProxy()
    assert.equal(login.location, '/')
    assert.match(login.cookies.join('\n'), /^h3=.*Secure/im)
  })

  test('password login still works when the provider is offline', async (t) => {
    const app = await startApp(t)
    const admin = await registerAdmin(app)
    await enableOidc(app, admin, { issuer: 'http://127.0.0.1:1', clientId: 'pawbby', clientSecret: 'secret' })
    const browser = createBrowser(app.url)
    assert.equal((await browser.request('/api/auth/oidc/login')).location, '/login?sso=unavailable')
    assert.equal((await browser.request('/api/auth/login', { method: 'POST', body: ADMIN })).status, 200)
  })
})
