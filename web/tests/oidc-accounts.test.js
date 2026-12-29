import assert from 'node:assert/strict'
import { suite, test } from 'node:test'
import { ADMIN, createBrowser, registerAdmin, startApp } from './helpers.js'
import { enableOidc, getCallbackUrl, startProvider, useProvider } from './provider.js'

async function startOidcApp(t, settings) {
  const app = await startApp(t)
  const provider = await startProvider(t)
  const admin = await registerAdmin(app)
  await enableOidc(app, admin, provider, { autoCreateUsers: true, ...settings })
  return { app, provider, admin }
}

suite('oidc accounts', { concurrency: true }, () => {
  test('the first login creates a user, and later logins use the same one', async (t) => {
    const { app, provider, admin } = await startOidcApp(t)
    provider.user = { sub: 'user-1', name: 'Jane', email: 'Jane@Example.com' }

    const browser = createBrowser(app.url)
    assert.equal((await useProvider(browser)).location, '/')
    const { user } = (await browser.request('/api/settings')).data
    assert.equal(user.name, 'Jane')
    assert.equal(user.email, 'jane@example.com')
    assert.equal(user.role, 'USER')
    assert.equal((await browser.request('/api/users')).status, 403)

    // Also when the email at the provider changes
    provider.user = { ...provider.user, email: 'new@example.com' }
    assert.equal((await useProvider(createBrowser(app.url))).location, '/')
    assert.equal((await admin.request('/api/users')).data.length, 2)
  })

  test('two first logins at the same time create one user', async (t) => {
    const { app, admin } = await startOidcApp(t)
    const browsers = Array.from({ length: 5 }, () => createBrowser(app.url))
    const urls = await Promise.all(browsers.map((browser) => getCallbackUrl(browser)))
    const results = await Promise.all(browsers.map((browser, i) => browser.request(urls[i])))
    for (const { status } of results) assert.equal(status, 302)
    assert.ok(results.some(({ location }) => location === '/'))
    assert.equal((await admin.request('/api/users')).data.length, 2)
  })

  test('no user is created when the admin turned that off', async (t) => {
    const { app, admin } = await startOidcApp(t, { autoCreateUsers: false })
    assert.equal((await useProvider(createBrowser(app.url))).location, '/login?sso=not_linked')
    assert.equal((await admin.request('/api/users')).data.length, 1)
  })

  test('an existing account is never taken over by its email', async (t) => {
    const { app, provider, admin } = await startOidcApp(t)
    provider.user = { sub: 'user-1', name: 'Jane', email: ADMIN.email, email_verified: true }
    const browser = createBrowser(app.url)
    assert.equal((await useProvider(browser)).location, '/login?sso=email_exists')

    await admin.request('/api/settings', { method: 'POST', body: { user: { email: 'Admin@Example.com' } } })
    assert.equal((await useProvider(browser)).location, '/login?sso=email_exists')
    assert.equal((await browser.request('/api/pets')).status, 401)
  })

  test('the name and email can come from the user info response', async (t) => {
    const { app, provider } = await startOidcApp(t)
    provider.user = { sub: 'user-1' }
    assert.equal((await useProvider(createBrowser(app.url))).location, '/login?sso=no_email')

    provider.userInfo = { sub: 'user-1', preferred_username: 'jane', email: 'jane@example.com' }
    const browser = createBrowser(app.url)
    assert.equal((await useProvider(browser)).location, '/')
    assert.equal((await browser.request('/api/settings')).data.user.name, 'jane')

    // A response about someone else is refused
    provider.userInfo = { sub: 'user-2', email: 'other@example.com' }
    assert.equal((await useProvider(createBrowser(app.url))).location, '/login?sso=failed')
  })

  test('a user without a password cannot unlink, set a password or be claimed', async (t) => {
    const { app } = await startOidcApp(t)
    const browser = createBrowser(app.url)
    await useProvider(browser)

    assert.equal((await browser.request('/api/oidc/link')).data.hasPassword, false)
    assert.equal((await browser.request('/api/oidc/link', { method: 'DELETE' })).status, 400)
    const body = { currentPassword: 'x', newPassword: 'new-password' }
    assert.equal((await browser.request('/api/auth/password', { method: 'POST', body })).status, 401)

    const anonymous = createBrowser(app.url)
    const claim = { name: 'Jane', email: 'jane@example.com', password: 'claimed-password' }
    assert.equal((await anonymous.request('/api/auth/setup', { method: 'POST', body: claim })).status, 403)
    assert.equal((await anonymous.request('/api/auth/login', { method: 'POST', body: claim })).status, 401)
  })

  test('deleting a user also removes the link', async (t) => {
    const { app, admin } = await startOidcApp(t)
    const browser = createBrowser(app.url)
    await useProvider(browser)
    const { data: users } = await admin.request('/api/users')
    const { id } = users.find((user) => user.role === 'USER')

    assert.equal((await admin.request(`/api/users?id=${id}`, { method: 'DELETE' })).status, 200)
    assert.equal((await browser.request('/api/pets')).status, 401)
    assert.equal((await app.db.execute('SELECT * FROM UserIdentity')).rows.length, 0)
  })
})
