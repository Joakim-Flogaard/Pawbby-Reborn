import assert from 'node:assert/strict'
import { test } from 'node:test'
import { waitFor } from './fake-box.js'
import { ADMIN, createBrowser, registerAdmin, startApp } from './helpers.js'
import { APP_ENV, startReceiver } from './webhook-receiver.js'

test('a deep clean is due once after a number of visits, until it is done', async (t) => {
  const app = await startApp(t, APP_ENV)
  const admin = await registerAdmin(app)
  const { url, received } = await startReceiver(t)
  await admin.request('/api/settings', { method: 'POST', body: { user: { webhookUrl: url, webhookTextOnly: true, notifyPushError: true } } })
  const { data: { device: { id } } } = await admin.request('/api/devices', { method: 'POST', body: { name: 'Box', deviceId: 'fake' } })
  await admin.request('/api/users', { method: 'POST', body: { name: 'Member', email: 'member@example.com', password: 'member-password' } })
  const member = createBrowser(app.url)
  await member.request('/api/auth/login', { method: 'POST', body: { ...ADMIN, email: 'member@example.com', password: 'member-password' } })

  const save = async (change, status = 200) => assert.equal((await member.request('/api/devices', { method: 'PUT', body: { id, ...change } })).status, status)
  const getDevice = async () => (await member.request('/api/devices')).data.devices[0]
  const getEvents = async () => (await member.request(`/api/events?deviceId=${id}`)).data.events.filter(({ type }) => type.startsWith('deep-')).reverse()
  let visits = 0
  const visit = async (count, type = 'toileted') => {
    for (let i = 0; i < count; i++) {
      await app.db.execute({ sql: 'INSERT INTO LitterEvent (id, deviceId, type, timestamp) VALUES (?, ?, ?, ?)', args: [`visit${visits++}`, id, type, new Date().toISOString()] })
    }
  }

  await visit(12) // Before it is turned on, so these do not count
  assert.equal((await getDevice()).deepCleanCount, null)
  for (const value of [0, 9, 1001, 10.5, '50', true]) await save({ deepCleanVisits: value }, 400)
  await save({ deepCleanVisits: 10 })
  assert.equal((await getDevice()).deepCleanCount, 0)

  await visit(9)
  await visit(5, 'quick-visit')
  await save({ deepCleanVisits: 10 }) // Checks, and does not start again
  assert.equal((await getDevice()).deepCleanCount, 9)
  assert.deepEqual(await getEvents(), [])

  await visit(1)
  await save({ deepCleanVisits: 10 })
  await save({ deepCleanVisits: 10 })
  await waitFor(() => received.length)
  assert.deepEqual((await getEvents()).map(({ type, details }) => [type, details?.count]), [['deep-clean-due', 10]])

  // A higher number is a new reminder
  await save({ deepCleanVisits: 20 })
  await visit(10)
  await save({ deepCleanVisits: 20 })
  await waitFor(() => received.length === 2)
  assert.deepEqual(received.map(({ body }) => body), [10, 20].map((count) => `🧽 Box was used ${count} times since its last deep clean. Time to wash it.`))

  await save({ deepCleaned: true })
  assert.equal((await getDevice()).deepCleanCount, 0)
  assert.deepEqual((await getEvents()).map(({ type }) => type), ['deep-clean-due', 'deep-clean-due', 'deep-cleaned'])
  await save({ deepCleanVisits: null })
  assert.equal((await getDevice()).deepCleanCount, null)
  assert.equal(received.length, 2)
})
