import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerAdmin, startApp } from './helpers.js'

test('the timeline gets the details that its texts need', async (t) => {
  const app = await startApp(t)
  const admin = await registerAdmin(app)
  const event = (id, type, weight, duration, rawData) => ({
    sql: "INSERT INTO LitterEvent (id, type, weight, duration, rawData, deviceId, timestamp) VALUES (?, ?, ?, ?, ?, 'box', ?)",
    args: [id, type, weight, duration, rawData, new Date().toISOString()]
  })
  await app.db.batch([
    "INSERT INTO Device (id, name, deviceId) VALUES ('box', 'Box', 'device')",
    event('visit', 'toileted', 4.25, 60, 'raw data of the visit'),
    event('setting', 'settings-changed', null, null, '{"setting":"auto_clean","description":"Auto-clean turned on"}'),
    event('pod', 'reset-deodorizer', null, null, '{"duration":30}'),
    event('broken', 'settings-changed', null, null, 'not JSON')
  ], 'write')

  const getEvents = async () => {
    const { status, data } = await admin.request('/api/events?deviceId=box')
    assert.equal(status, 200)
    return Object.fromEntries(data.events.map(({ id, weight, duration, details }) => [id, { weight, duration, details }]))
  }
  const events = await getEvents()
  assert.deepEqual(events.visit, { weight: '4.3kg', duration: 60, details: null })
  assert.deepEqual(events.setting.details, { setting: 'auto_clean', description: 'Auto-clean turned on' })
  assert.deepEqual(events.pod.details, { duration: 30 })
  assert.equal(events.broken.details, null)

  await admin.request('/api/settings', { method: 'POST', body: { user: { weightUnit: 'lb' } } })
  assert.equal((await getEvents()).visit.weight, '9.4lbs')
})
