import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { suite, test } from 'node:test'
import { createClient } from '@libsql/client'
import { ADMIN, createBrowser, registerAdmin, startApp } from './helpers.js'

const MEMBER = { name: 'Private member', email: 'private-member@example.com', password: 'member-password' }

/** Start the app and fill every private field with a text that starts with "private". */
async function startAppWithData(t) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pawbby-test-'))
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }))
  const app = await startApp(t, { TMPDIR: tempDir, TEMP: tempDir, TMP: tempDir })
  const admin = await registerAdmin(app)
  await admin.request('/api/users', { method: 'POST', body: MEMBER })
  await app.db.batch([
    `UPDATE User SET avatarUrl = 'private-avatar', apiKey = 'private-api-key', webhookUrl = 'https://private-webhook',
      mqttHost = 'private-host', mqttUsername = 'private-mqtt-user', mqttPassword = 'private-mqtt-password', mqttBaseTopic = 'private-topic'`,
    `INSERT INTO Device (id, name, deviceId, ipAddress, localKey, tuyaClientId, tuyaClientSecret)
      VALUES ('box', 'private-box', 'private-device', 'private-ip', 'private-local-key', 'private-client', 'private-secret')`,
    `INSERT INTO Pet (id, name, weight, imageBase64) VALUES ('cat', 'private-cat', 4.2, 'private-photo')`,
    `INSERT INTO VetVisit (id, petId, date, weight, reason, notes) VALUES ('visit', 'cat', '2020-01-01', 4.2, 'private-reason', 'private-notes')`,
    `INSERT INTO LitterEvent (id, petId, weight, type, deviceId, rawData) VALUES ('event', 'cat', 4.2, 'toileted', 'box', '{"dps":{}}')`,
    `INSERT INTO OidcConfig (id, issuer, clientId, clientSecret, dashboardUrl)
      VALUES (1, 'https://private-issuer', 'private-oidc', 'private-oidc-secret', 'https://private-dashboard')`,
    `INSERT INTO UserIdentity (id, userId, issuer, subject) SELECT 'link', id, 'https://private-issuer', 'private-subject' FROM User LIMIT 1`
  ], 'write')

  const download = async (browser) => {
    const cookie = [...browser.cookies].map(([name, value]) => `${name}=${value}`).join('; ')
    const res = await fetch(`${app.url}/api/export-anonymized-db`, { headers: { cookie, referer: `${app.url}/settings` } })
    return { status: res.status, content: Buffer.from(await res.arrayBuffer()) }
  }
  /** Wait until the app deleted its copy. */
  const waitForCleanUp = async () => {
    for (let i = 0; i < 100 && fs.readdirSync(tempDir).length; i++) await new Promise((resolve) => setTimeout(resolve, 20))
    assert.deepEqual(fs.readdirSync(tempDir), [])
  }
  return { app, admin, download, waitForCleanUp }
}

suite('export', { concurrency: true }, () => {
  test('the anonymized export has the events, but nothing private', async (t) => {
    const { app, admin, download, waitForCleanUp } = await startAppWithData(t)
    const { status, content } = await download(admin)
    assert.equal(status, 200)

    const text = content.toString('latin1')
    const { rows: users } = await app.db.execute('SELECT id, passwordHash FROM User')
    assert.deepEqual(text.match(/private[\w-]*/gi), null)
    for (const secret of [ADMIN.email, ...users.map((user) => user.passwordHash)]) assert.ok(!text.includes(secret), secret)

    const file = `${app.dbFile}.download`
    fs.writeFileSync(file, content)
    const db = createClient({ url: `file:${file}` })
    t.after(() => db.close())
    assert.equal((await db.execute('SELECT * FROM User')).rows.length, 2)
    assert.equal((await db.execute('SELECT * FROM VetVisit')).rows.length, 0)
    const { rows } = await db.execute('SELECT Pet.name, LitterEvent.rawData FROM LitterEvent JOIN Pet ON Pet.id = petId')
    assert.deepEqual({ ...rows[0] }, { name: 'Pet 1', rawData: '{"dps":{}}' })

    // The copy is deleted, the real database is unchanged, and it can be exported again
    await waitForCleanUp()
    assert.equal((await app.db.execute('SELECT name FROM Pet')).rows[0].name, 'private-cat')
    assert.equal((await download(admin)).status, 200)
  })

  test('a failed export leaves no copy behind', async (t) => {
    const { app, admin, download, waitForCleanUp } = await startAppWithData(t)
    await app.db.execute('DROP TABLE UserIdentity')
    await app.db.execute('DROP TABLE OidcConfig')
    assert.equal((await download(admin)).status, 500)
    await waitForCleanUp()
  })

  test('only admins can export', async (t) => {
    const { app, download } = await startAppWithData(t)
    const member = createBrowser(app.url)
    assert.equal((await download(member)).status, 401)
    await member.request('/api/auth/login', { method: 'POST', body: MEMBER })
    assert.equal((await download(member)).status, 403)
  })
})
