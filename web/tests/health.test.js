import assert from 'node:assert/strict'
import { suite, test } from 'node:test'
import { waitFor } from './fake-box.js'
import { registerAdmin, startApp } from './helpers.js'
import { startBroker } from './mqtt-broker.js'
import { APP_ENV, startReceiver } from './webhook-receiver.js'

const HOUR = 3600 * 1000
const DAY = 24 * HOUR

async function start(t) {
  const app = await startApp(t, APP_ENV)
  const admin = await registerAdmin(app)
  const { url, received } = await startReceiver(t)
  await admin.request('/api/settings', { method: 'POST', body: { user: { webhookUrl: url, webhookTextOnly: true } } })
  await app.db.batch([
    "INSERT INTO Device (id, name, deviceId) VALUES ('box', 'Box', 'device'), ('second', 'Second box', 'device-2')",
    "INSERT INTO Pet (id, name, weight) VALUES ('milo', 'Milo', 4)"
  ], 'write')

  const now = Date.now()
  const insert = (type, times, { petId = 'milo', weight = null, deviceId = 'box' } = {}) => app.db.batch(times.map((ago) => ({
    sql: "INSERT INTO LitterEvent (id, petId, type, weight, deviceId, timestamp) VALUES (?, ?, ?, ?, ?, ?)",
    args: [crypto.randomUUID(), petId, type, weight, deviceId, new Date(now - ago).toISOString()]
  })), 'write')
  /** The box sends a message every 5 minutes while it is online. */
  const online = (from, to = 0, deviceId = 'box') => insert('tuya-raw-data', Array.from({ length: (from - to) / (HOUR / 12) + 1 }, (_, i) => to + i * HOUR / 12), { petId: null, deviceId })

  /** Save the settings of the cat, which also checks it, and return its alerts. */
  const check = async (limits = {}) => {
    const { status } = await admin.request('/api/pets', { method: 'POST', body: { id: 'milo', name: 'Milo', weight: 4, healthAlerts: true, ...limits } })
    assert.equal(status, 200)
    return (await admin.request('/api/events?deviceId=box')).data.events.filter(({ type }) => type.startsWith('health-'))
  }
  return { admin, insert, online, check, received }
}

suite('health alerts', { concurrency: true }, () => {
  test('no visit is reported once, and only when the box was online long enough', async (t) => {
    const { insert, online, check, received } = await start(t)
    await insert('toileted', [30 * HOUR])
    await online(30 * HOUR, 20 * HOUR)
    await online(10 * HOUR)
    assert.deepEqual(await check(), []) // 20 of the 30 hours

    await insert('toileted', [5 * HOUR], { petId: null })
    const [alert, ...others] = await check({ noVisitHours: 18 })
    assert.equal(others.length, 0)
    assert.deepEqual([alert.type, alert.petId, alert.details.hours], ['health-no-visit', 'milo', 30])
    assert.equal((await check({ noVisitHours: 18 })).length, 1)
    assert.deepEqual(received.map(({ body }) => body), ['🚨 Milo has not used the litter box for 30 hours. Unknown cats used it since then (1×), which could be Milo.'])
  })

  test('with several boxes, only those that the cat could have used have to be online', async (t) => {
    const boxes = async (t, use) => {
      const { insert, online, check } = await start(t)
      await insert('toileted', [30 * HOUR])
      await online(60 * HOUR)
      await use((ago) => insert('toileted', [ago], { deviceId: 'second' }), (from, to) => online(from, to, 'second'))
      return (await check()).map(({ type }) => type)
    }
    const [wentOffline, notUsedLately, unplugged] = await Promise.all([
      boxes(t, async (visit, online) => { await visit(5 * DAY); await online(60 * HOUR, 29 * HOUR) }),
      boxes(t, async (visit, online) => { await visit(40 * DAY); await online(60 * HOUR, 29 * HOUR) }),
      boxes(t, async (visit, online) => { await visit(10 * DAY); await online(11 * DAY, 9 * DAY) })
    ])
    assert.deepEqual(wentOffline, []) // The cat could have used it after it went offline
    assert.deepEqual(notUsedLately, ['health-no-visit'])
    assert.deepEqual(unplugged, ['health-no-visit']) // The cat already used the other box without it
  })

  test('many visits are compared with the usual number', async (t) => {
    const { insert, check, received } = await start(t)
    // Twice a day for 6 days. The days without any visit do not lower the usual number
    await insert('toileted', [1, 2, 3, 8, 9, 10].flatMap((day) => [day * DAY + HOUR, day * DAY + 9 * HOUR]))
    await insert('toileted', [1, 2, 3, 4].map((hours) => hours * HOUR))
    assert.deepEqual(await check(), []) // Twice as many, but only 2 more
    await insert('toileted', [5 * HOUR])
    assert.deepEqual(await check({ visitIncreasePercent: 200 }), [])
    assert.deepEqual(await check({ visitIncreasePercent: null }), [])
    const [alert] = await check({ visitIncreasePercent: 100 })
    assert.deepEqual([alert.type, alert.details], ['health-many-visits', { count: 5, usual: 2 }])
    assert.equal((await check()).length, 1)
    assert.deepEqual(received.map(({ body }) => body), ['🚨 Milo used the litter box 5 times in 24 hours. The usual number is 2.'])
  })

  test('a weight change is compared with a month ago', async (t) => {
    const { insert, check, received } = await start(t)
    await insert('toileted', [25, 27, 29, 31, 33].map((day) => day * DAY), { weight: 4 })
    await insert('toileted', [1, 2, 3, 4].map((day) => day * DAY), { weight: 3.7 })
    assert.deepEqual(await check(), []) // Too few visits
    await insert('toileted', [5 * DAY], { weight: 6 }) // One wrong weight does not matter
    assert.deepEqual(await check({ weightChangePercent: 8 }), [])
    const [alert] = await check({ weightChangePercent: 5 })
    assert.deepEqual([alert.type, alert.weight, alert.details], ['health-weight', '3.7kg', { fromWeight: 4, percent: 7.5, from: '4.0kg' }])
    assert.deepEqual(received.map(({ body }) => body), ['🚨 Milo lost 7.5% in a month: from 4.00 kg to 3.70 kg.'])
  })

  test('alerts are sent to Home Assistant', async (t) => {
    const { admin, insert, online, check } = await start(t)
    const { port, getMessages } = await startBroker(t)
    const config = () => getMessages('homeassistant/event/pawbby_pet_milo/health_alert/config')
    await admin.request('/api/settings', { method: 'POST', body: { user: { mqttEnabled: true, mqttHost: '127.0.0.1', mqttPort: port } } })
    await waitFor(() => config().length)
    assert.equal(config().at(-1).body, null) // Alerts are off

    await insert('toileted', [30 * HOUR])
    await online(30 * HOUR)
    await check()
    await waitFor(() => getMessages('pawbby/events').length)
    const { body, retain } = config().at(-1)
    assert.deepEqual([retain, body.state_topic, body.event_types.includes('health-no-visit')], [true, 'pawbby/pet/milo/event', true])
    const [alert, ...others] = getMessages('pawbby/pet/milo/event')
    assert.equal(others.length, 0)
    assert.equal(alert.retain, false) // Or Home Assistant would repeat it after a restart
    const { timestamp, ...details } = alert.body
    assert.ok(Date.parse(timestamp))
    assert.deepEqual(details, { event_type: 'health-no-visit', petId: 'milo', pet: 'Milo', hours: 30, message: '🚨 Milo has not used the litter box for 30 hours.' })

    await check({ healthAlerts: false })
    await waitFor(() => config().at(-1).body === null)
  })

  test('alerts are off by default, and limits are checked', async (t) => {
    const { admin, insert, online, received } = await start(t)
    await insert('toileted', [30 * HOUR])
    await online(30 * HOUR)
    const save = (body) => admin.request('/api/pets', { method: 'POST', body: { id: 'milo', name: 'Milo', weight: 4, ...body } })
    const { data } = await save({})
    assert.deepEqual([data.healthAlerts, data.noVisitHours, data.visitIncreasePercent, data.weightChangePercent], [false, 24, 100, 5])
    assert.equal((await save({ noVisitHours: '' })).data.noVisitHours, null)
    assert.equal((await save({})).data.noVisitHours, null)
    for (const noVisitHours of [0, 5, 97, 24.5, '24', true]) assert.equal((await save({ noVisitHours })).status, 400, String(noVisitHours))
    assert.equal(received.length, 0)
  })
})
