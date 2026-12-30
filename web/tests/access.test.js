import assert from 'node:assert/strict'
import { suite, test } from 'node:test'
import { createBrowser, registerAdmin, startApp } from './helpers.js'

const MEMBER = { name: 'Member', email: 'member@example.com', password: 'member-password' }

/** Start the app with a litter box, and return an admin, a normal user and a visitor. */
async function startAppWithUsers(t) {
  const app = await startApp(t)
  const admin = await registerAdmin(app)
  await admin.request('/api/users', { method: 'POST', body: MEMBER })
  const member = createBrowser(app.url)
  await member.request('/api/auth/login', { method: 'POST', body: MEMBER })
  await app.db.execute(`INSERT INTO Device (id, name, mode, deviceId, localKey, tuyaClientId, tuyaClientSecret)
    VALUES ('box', 'Box', 'cloud', 'device', 'the-local-key', 'the-client-id', 'the-client-secret')`)
  return { app, admin, member, visitor: createBrowser(app.url) }
}

suite('access', { concurrency: true }, () => {
  test('only admins can create an API key', async (t) => {
    const { app, admin, member, visitor } = await startAppWithUsers(t)
    const createKey = (browser) => browser.request('/api/auth/api-key', { method: 'POST', body: {} })
    const { data } = await createKey(admin)
    assert.ok(data.apiKey)

    assert.equal((await createKey(visitor)).status, 403)
    assert.equal((await createKey(member)).status, 403)
    const { rows } = await app.db.execute("SELECT apiKey FROM User WHERE role = 'ADMIN'")
    assert.equal(rows[0].apiKey, data.apiKey)
  })

  test('only admins can start an update or reach other systems', async (t) => {
    const { admin, member, visitor } = await startAppWithUsers(t)
    for (const [path, method] of [
      ['/api/update', 'POST'],
      ['/api/webhook/test', 'POST'],
      ['/api/mqtt/test', 'POST'],
      ['/api/setup/tuya/qr', 'POST'],
      ['/api/setup/tuya/status', 'GET'],
      ['/api/devices/discover', 'GET']
    ]) {
      const options = { method, ...(method === 'POST' && { body: {} }) }
      assert.equal((await visitor.request(path, options)).status, 401, path)
      const { status, data } = await member.request(path, options)
      assert.equal(status, 403, path)
      assert.equal(data.statusMessage, 'Forbidden - Admins only', path)
    }
    // An admin gets past that check, and is only told that the URL is missing
    assert.equal((await admin.request('/api/webhook/test', { method: 'POST', body: {} })).status, 400)
  })

  test('another website cannot make changes with the session of an admin', async (t) => {
    const { app, admin } = await startAppWithUsers(t)
    const cookie = [...admin.cookies].map(([name, value]) => `${name}=${value}`).join('; ')
    const newUser = { name: 'New', email: 'new@example.com', password: 'new-password' }
    for (const [path, method, body] of [
      ['/api/users', 'POST', newUser],
      ['/api/auth/setup', 'POST', newUser],
      ['/api/auth/api-key', 'POST', {}],
      ['/api/settings', 'POST', { user: { mqttHost: 'attacker.example.com' } }],
      ['/api/devices', 'PUT', { id: 'box', name: 'Changed' }]
    ]) {
      // What a browser can send to another website without asking for permission
      for (const contentType of [undefined, 'text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data']) {
        const { status } = await fetch(app.url + path, {
          method,
          headers: { cookie, ...(contentType && { 'content-type': contentType }) },
          body: new TextEncoder().encode(JSON.stringify(body))
        })
        assert.equal(status, 415, `${path} ${contentType}`)
      }
    }
    const { rows } = await app.db.execute('SELECT mqttHost, apiKey FROM User')
    assert.equal(rows.length, 2)
    for (const { mqttHost, apiKey } of rows) assert.deepEqual([mqttHost, apiKey], [null, null])
  })

  test('the external API only needs its key', async (t) => {
    const { app, admin } = await startAppWithUsers(t)
    const { data } = await admin.request('/api/auth/api-key', { method: 'POST', body: {} })
    const send = (key) => fetch(`${app.url}/api/external/action`, { method: 'POST', headers: { authorization: `Bearer ${key}` } })
    assert.equal((await send('wrong')).status, 401)
    assert.notEqual((await send(data.apiKey)).status, 401)
    assert.notEqual((await send(data.apiKey)).status, 415)
  })

  test('only admins see the keys of the litter box', async (t) => {
    const { app, admin, member } = await startAppWithUsers(t)
    const reset = { method: 'PUT', body: { id: 'box', deodorizerDuration: 60 } }

    for (const { status, data } of [await member.request('/api/devices'), await member.request('/api/devices', reset)]) {
      assert.equal(status, 200)
      assert.match(JSON.stringify(data), /"name":"Box"/)
      assert.doesNotMatch(JSON.stringify(data), /the-local-key|the-client-id|the-client-secret/)
    }
    for (const { data } of [await admin.request('/api/devices'), await admin.request('/api/devices', reset)]) {
      assert.match(JSON.stringify(data), /the-local-key/)
      assert.doesNotMatch(JSON.stringify(data), /the-client-secret/)
    }
    const { rows } = await app.db.execute('SELECT deodorizerDuration, tuyaClientSecret FROM Device')
    assert.equal(rows[0].deodorizerDuration, 60)
    assert.equal(rows[0].tuyaClientSecret, 'the-client-secret')
  })

  test('no response contains a password hash', async (t) => {
    const { app, admin, member } = await startAppWithUsers(t)
    const { rows } = await app.db.execute('SELECT passwordHash FROM User')
    assert.equal(rows.length, 2)
    const newUser = { name: 'New', email: 'new@example.com', password: 'new-password' }

    for (const [browser, path, method, body] of [
      [admin, '/api/settings', 'GET'],
      [member, '/api/settings', 'GET'],
      [member, '/api/settings', 'POST', { user: { name: 'Renamed' } }],
      [admin, '/api/users', 'GET'],
      [admin, '/api/users', 'POST', newUser],
      [admin, '/api/auth/setup', 'POST', { ...newUser, email: 'other@example.com' }],
      [member, '/api/auth/login', 'POST', MEMBER],
      [member, '/api/auth/status', 'GET'],
      [member, '/api/oidc/link', 'GET']
    ]) {
      const { status, data } = await browser.request(path, { method, body })
      const text = JSON.stringify(data)
      assert.equal(status, 200, `${method} ${path}`)
      assert.doesNotMatch(text, /passwordHash/, `${method} ${path}`)
      for (const { passwordHash } of rows) assert.ok(!text.includes(passwordHash), `${method} ${path}`)
    }

    // The settings page still gets the fields that it shows
    const { user } = (await admin.request('/api/settings')).data
    assert.equal(user.email, 'admin@example.com')
    for (const field of ['apiKey', 'mqttPassword', 'webhookUrl']) assert.ok(field in user, field)
  })
})
