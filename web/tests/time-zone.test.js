import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerAdmin, startApp } from './helpers.js'

const HOUR = 3600 * 1000

test('today and the days in the charts are those of the user, and not of the server', async (t) => {
  const app = await startApp(t, { TZ: 'UTC' })
  const admin = await registerAdmin(app)
  await app.db.batch([
    "INSERT INTO Device (id, name, deviceId) VALUES ('box', 'Box', 'device')",
    "INSERT INTO Pet (id, name, weight) VALUES ('milo', 'Milo', 4)",
    // One visit in each of the last 60 hours, except now, as the clock may just pass the hour
    ...Array.from({ length: 60 }, (_, i) => ({
      sql: "INSERT INTO LitterEvent (id, petId, type, weight, duration, deviceId, timestamp) VALUES (?, 'milo', 'toileted', 4, 60, 'box', ?)",
      args: [`visit${i}`, new Date(Date.now() - (i + 0.5) * HOUR).toISOString()]
    }))
  ], 'write')

  // Between them, these are always on two dates. One is half an hour off, and one does not exist
  for (const timezone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Asia/Kolkata', 'Europe/Amsterdam', 'Not/A_Zone']) {
    await admin.request('/api/settings', { method: 'POST', body: { user: { timezone } } })
    const format = new Intl.DateTimeFormat('en-CA', { timeZone: timezone === 'Not/A_Zone' ? 'UTC' : timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
    const { rows } = await app.db.execute('SELECT timestamp FROM LitterEvent')
    const dates = rows.map((row) => format.format(new Date(row.timestamp)))
    const count = (date) => dates.filter((other) => other === date).length
    const today = format.format(Date.now())

    const [box] = (await admin.request('/api/devices')).data.devices
    assert.equal(box.todayToileted, count(today), timezone)
    const { labels, charts } = (await admin.request('/api/history?deviceId=box&days=3')).data
    assert.equal(labels.at(-1), today, timezone)
    assert.deepEqual(charts.visits[0].data, labels.map(count), timezone)
  }
})
