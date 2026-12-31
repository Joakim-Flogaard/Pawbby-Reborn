import assert from 'node:assert/strict'
import { suite, test } from 'node:test'
import { registerAdmin, startApp } from './helpers.js'

const HOUR = 3600 * 1000
const DAY = 24 * HOUR
const insert = (app, events) => app.db.batch(events.map(([id, type, time, rawData = null, deviceId = 'box']) => ({
  sql: 'INSERT INTO LitterEvent (id, type, timestamp, rawData, deviceId) VALUES (?, ?, ?, ?, ?)',
  args: [id, type, new Date(time).toISOString(), rawData, deviceId]
})), 'write')
const addDevice = (app) => app.db.execute("INSERT INTO Device (id, name, deviceId) VALUES ('box', 'Box', 'device')")

suite('event log', { concurrency: true }, () => {
  test('only loads the selected date, in every time zone', async (t) => {
    const app = await startApp(t)
    const admin = await registerAdmin(app)
    await addDevice(app)
    await insert(app, [
      ['oldest', 'empty', '2026-01-01T12:00:00Z'],
      ['raw', 'tuya-raw-data', '2025-01-01T12:00:00Z', '{}'],
      ['before', 'empty', '2026-03-09T09:59:00Z'],
      ['first', 'empty', '2026-03-09T10:00:00Z'], // Midnight in UTC+14
      ['last', 'empty', '2026-03-11T11:59:00Z'], // Just before midnight in UTC-12
      ['after', 'empty', '2026-03-11T12:00:00Z']
    ])
    const load = async (query) => (await admin.request(`/api/events?deviceId=box${query}`)).data
    const { events, oldest } = await load('&date=2026-03-10')
    assert.deepEqual(events.map(({ id }) => id), ['last', 'first'])
    assert.equal(oldest, '2026-01-01T12:00:00.000Z')
    assert.equal((await admin.request('/api/events?deviceId=box&date=invalid')).status, 400)

    await insert(app, Array.from({ length: 600 }, (_, i) => [`more-${i}`, 'empty', Date.parse('2026-04-01') + i * 1000]))
    const latest = (await load('')).events
    assert.equal(latest.length, 500)
    assert.equal(latest[0].id, 'more-599')
    assert.deepEqual((await admin.request('/api/events?deviceId=other')).data, { events: [], oldest: null })
  })

  const runCleanup = async (t, env) => {
    const app = await startApp(t, env)
    const admin = await registerAdmin(app)
    await addDevice(app)
    const now = Date.now()
    const raw = (id, days, dps, deviceId) => [id, 'tuya-raw-data', now - days * DAY, JSON.stringify({ dps }), deviceId]
    await insert(app, [
      raw('bin-full', 90, { 116: 'collect_full' }),
      raw('settings', 80, { 103: 'AAAA' }),
      raw('settings-old', 81, { 103: 'BBBB' }),
      raw('litter-low', 70, { 116: 'cat_litter_little' }),
      raw('recent', 29, { 112: 3000 }),
      raw('deleted-box', 40, { 112: 3000 }, null),
      ['visit', 'toileted', now - 400 * DAY],
      ...Array.from({ length: 2500 }, (_, i) => raw(`old-${i}`, 60 + i / 1000, { 112: 3000 }))
    ])
    const getState = async () => {
      const { status, wasteBin, litterLevel } = (await admin.request('/api/devices')).data.devices[0]
      return { status, wasteBin, litterLevel }
    }
    const before = await getState()
    await new Promise((resolve) => setTimeout(resolve, 8000))
    assert.deepEqual(await getState(), before)
    return { before, ids: (await app.db.execute('SELECT id FROM LitterEvent ORDER BY id')).rows.map(({ id }) => id) }
  }

  test('old raw messages are deleted, but not the ones that tell the state of the box', async (t) => {
    const { before, ids } = await runCleanup(t)
    assert.deepEqual([before.wasteBin, before.litterLevel], ['Full', 'Low'])
    assert.deepEqual(ids, ['bin-full', 'litter-low', 'recent', 'settings', 'visit'])
  })

  test('raw messages can be kept', async (t) => {
    assert.equal((await runCleanup(t, { RAW_MESSAGE_DAYS: '0' })).ids.length, 2507)
  })
})
