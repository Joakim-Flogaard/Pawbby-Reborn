import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerAdmin, startApp } from './helpers.js'

test('visits by unknown cats are counted separately and in the totals', async (t) => {
  const app = await startApp(t)
  const admin = await registerAdmin(app)
  const now = Date.now()
  const event = (id, petId, type = 'toileted', weight = 4, timestamp = now) => ({
    sql: "INSERT INTO LitterEvent (id, petId, type, weight, duration, deviceId, timestamp) VALUES (?, ?, ?, ?, 60, 'box', ?)",
    args: [id, petId, type, weight, new Date(timestamp).toISOString()]
  })
  await app.db.batch([
    "INSERT INTO Device (id, name, deviceId) VALUES ('box', 'Box', 'device'), ('other', 'Other box', 'device2')",
    "INSERT INTO Pet (id, name, weight) VALUES ('milo', 'Milo', 4)",
    event('known', 'milo'),
    event('unknown', null, 'toileted', 6),
    event('not-weighed', null, 'toileted', null),
    event('deleted-cat', 'deleted', 'toileted', 8),
    event('quick', null, 'quick-visit'),
    event('older', null, 'toileted', 5, now - 3 * 24 * 3600 * 1000)
  ], 'write')

  const { apiKey } = (await admin.request('/api/auth/api-key', { method: 'POST', body: {} })).data
  const getCounts = async () => {
    const { devices } = (await admin.request('/api/devices')).data
    const external = await (await fetch(`${app.url}/api/external/state?deviceId=box`, { headers: { authorization: `Bearer ${apiKey}` } })).json()
    const [box, other] = ['box', 'other'].map((id) => devices.find((device) => device.id === id))
    assert.deepEqual([other.todayToileted, other.todayUnknown], [0, 0])
    assert.deepEqual([external.todayToileted, external.todayUnknown], [box.todayToileted, box.todayUnknown])
    return [box.todayToileted, box.todayUnknown]
  }
  assert.deepEqual(await getCounts(), [4, 3])

  const { charts } = (await admin.request('/api/history?deviceId=box&days=7')).data
  const today = (chart) => Object.fromEntries(charts[chart].map(({ label, data }) => [label, data.at(-1)]))
  assert.deepEqual(today('visits'), { Milo: 1, 'Unknown cats': 3 })
  assert.deepEqual(today('weight'), { Milo: 4, 'Unknown cats': 7 }) // Without the visit that was not weighed
  assert.equal(charts.visits.find(({ label }) => label === 'Unknown cats').data.reduce((a, b) => a + b), 4)

  await admin.request('/api/events', { method: 'PUT', body: { id: 'unknown', petId: 'milo' } })
  assert.deepEqual(await getCounts(), [4, 2])
})
