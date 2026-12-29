import assert from 'node:assert/strict'
import { suite, test } from 'node:test'
import { createBrowser, registerAdmin, startApp } from './helpers.js'
import { startProvider } from './provider.js'

const CONFIG = {
  providerName: 'Authentik',
  issuer: 'https://auth.example.com/application/o/pawbby/',
  clientId: 'pawbby',
  clientSecret: 'top-secret',
  dashboardUrl: 'https://pawbby.example.com/'
}

suite('oidc settings', { concurrency: true }, () => {
  test('settings are saved without ever returning the client secret', async (t) => {
    const app = await startApp(t)
    const admin = await registerAdmin(app)
    assert.equal((await admin.request('/api/oidc/config')).data.config, null)

    assert.equal((await admin.request('/api/oidc/config', { method: 'POST', body: CONFIG })).status, 200)
    const { data } = await admin.request('/api/oidc/config')
    assert.equal(data.config.issuer, CONFIG.issuer)
    assert.equal(data.config.dashboardUrl, 'https://pawbby.example.com')
    assert.ok(!JSON.stringify(data).includes(CONFIG.clientSecret))

    // An empty secret keeps the saved one
    await admin.request('/api/oidc/config', { method: 'POST', body: { ...CONFIG, clientId: 'other', clientSecret: '' } })
    const { rows } = await app.db.execute('SELECT clientId, clientSecret FROM OidcConfig')
    assert.equal(rows.length, 1)
    assert.equal(rows[0].clientId, 'other')
    assert.equal(rows[0].clientSecret, CONFIG.clientSecret)

    // But it is never sent to another provider
    const other = { ...CONFIG, issuer: 'https://other.example.com', clientSecret: '' }
    assert.equal((await admin.request('/api/oidc/config', { method: 'POST', body: other })).status, 400)
  })

  test('invalid settings are rejected', async (t) => {
    const app = await startApp(t)
    const admin = await registerAdmin(app)
    for (const invalid of [{ issuer: 'auth.example.com' }, { issuer: 'file:///etc/passwd' }, { dashboardUrl: '' }, { clientId: ' ' }, { clientSecret: '' }]) {
      const { status } = await admin.request('/api/oidc/config', { method: 'POST', body: { ...CONFIG, ...invalid } })
      assert.equal(status, 400, JSON.stringify(invalid))
    }
    assert.equal((await admin.request('/api/oidc/config')).data.config, null)
  })

  test('another website cannot change or test the settings', async (t) => {
    const app = await startApp(t)
    const admin = await registerAdmin(app)
    const cookie = [...admin.cookies].map(([name, value]) => `${name}=${value}`).join('; ')

    // What a browser can send to another website without asking for permission
    for (const path of ['/api/oidc/config', '/api/oidc/test']) {
      for (const contentType of [undefined, 'text/plain', 'application/x-www-form-urlencoded']) {
        const { status } = await fetch(app.url + path, {
          method: 'POST',
          headers: { cookie, ...(contentType && { 'content-type': contentType }) },
          body: new TextEncoder().encode(JSON.stringify(CONFIG))
        })
        assert.equal(status, 415, `${path} ${contentType}`)
      }
    }
    assert.equal((await admin.request('/api/oidc/config')).data.config, null)
  })

  test('only admins can read, change or test the settings', async (t) => {
    const app = await startApp(t)
    const admin = await registerAdmin(app)
    const member = { name: 'Member', email: 'member@example.com', password: 'member-password' }
    await admin.request('/api/users', { method: 'POST', body: member })
    const browser = createBrowser(app.url)

    const expectStatus = async (expected) => {
      assert.equal((await browser.request('/api/oidc/config')).status, expected)
      assert.equal((await browser.request('/api/oidc/config', { method: 'POST', body: CONFIG })).status, expected)
      assert.equal((await browser.request('/api/oidc/test', { method: 'POST', body: CONFIG })).status, expected)
    }
    await expectStatus(401)
    await browser.request('/api/auth/login', { method: 'POST', body: member })
    await expectStatus(403)
  })

  test('the connection test accepts a real provider and rejects anything else', async (t) => {
    const app = await startApp(t)
    const provider = await startProvider(t)
    const admin = await registerAdmin(app)
    const testIssuer = (issuer) => admin.request('/api/oidc/test', { method: 'POST', body: { issuer } })

    assert.equal((await testIssuer(provider.issuer)).status, 200)
    assert.equal((await testIssuer(`${provider.issuer}/wrong`)).status, 502)
    assert.equal((await testIssuer(app.url)).status, 502)
    assert.equal((await testIssuer('not a url')).status, 400)
  })
})
