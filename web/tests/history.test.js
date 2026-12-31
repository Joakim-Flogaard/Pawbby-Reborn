import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerAdmin, startApp } from './helpers.js'

test('the charts can cover a longer time', async (t) => {
  const app = await startApp(t)
  const admin = await registerAdmin(app)
  const visit = (id, days) => ({
    sql: "INSERT INTO LitterEvent (id, petId, type, weight, duration, deviceId, timestamp) VALUES (?, 'milo', 'toileted', 4, 60, 'box', ?)",
    args: [id, new Date(Date.now() - days * 24 * 3600 * 1000).toISOString()]
  })
  await app.db.batch([
    "INSERT INTO Device (id, name, deviceId) VALUES ('box', 'Box', 'device')",
    "INSERT INTO Pet (id, name, weight) VALUES ('milo', 'Milo', 4)",
    visit('today', 0), visit('weeks', 20), visit('months', 80)
  ], 'write')

  const load = async (days) => {
    const { labels, charts } = (await admin.request(`/api/history?deviceId=box&days=${days}`)).data
    return [labels.length, charts.visits[0].data.length, charts.visits[0].data.reduce((a, b) => a + b)]
  }
  assert.deepEqual(await load(7), [7, 7, 1])
  assert.deepEqual(await load(30), [30, 30, 2])
  assert.deepEqual(await load(90), [90, 90, 3])

  // Other values do not make the server calculate millions of days
  assert.deepEqual(await load('invalid'), [7, 7, 1])
  assert.deepEqual(await load(''), [7, 7, 1])
  for (const days of [-5, -0.5, 0, '0.5']) assert.deepEqual(await load(days), [1, 1, 1], String(days))
  assert.deepEqual(await load(1e9), [365, 365, 3])
  assert.deepEqual(await load(30.5), [30, 30, 2])
})
