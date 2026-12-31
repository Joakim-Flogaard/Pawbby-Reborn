import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerAdmin, startApp } from './helpers.js'
import { APP_ENV, startReceiver } from './webhook-receiver.js'

const DAY = 24 * 3600 * 1000

test('a deodorizing pod is reported once when it is almost used up, and once when it is', async (t) => {
  const app = await startApp(t, APP_ENV)
  const admin = await registerAdmin(app)
  const { url, received } = await startReceiver(t)
  const { data: { device } } = await admin.request('/api/devices', { method: 'POST', body: { name: 'Box', deviceId: 'fake' } })
  const saveUser = (user) => admin.request('/api/settings', { method: 'POST', body: { user } })
  await saveUser({ webhookUrl: url, webhookTextOnly: true, notifyPushError: true })

  /** Save when the pod was replaced, which also checks it, and return what was reported so far. */
  const check = async (daysAgo, deodorizerDuration = 30) => {
    const deodorizerLastReset = new Date(Date.now() - daysAgo * DAY).toISOString()
    const { status } = await admin.request('/api/devices', { method: 'PUT', body: { id: device.id, deodorizerLastReset, deodorizerDuration } })
    assert.equal(status, 200)
    const { data } = await admin.request(`/api/events?deviceId=${device.id}`)
    return data.events.map(({ type }) => type).filter((type) => type.startsWith('deodorizer-')).reverse()
  }

  assert.deepEqual(await check(26.9), [])
  assert.deepEqual(await check(27.1), ['deodorizer-low'])
  assert.deepEqual(await check(28.5), ['deodorizer-low'])
  assert.deepEqual(await check(30.1, 60), ['deodorizer-low'])
  assert.deepEqual(await check(30.1), ['deodorizer-low', 'deodorizer-empty'])
  assert.deepEqual(await check(40), ['deodorizer-low', 'deodorizer-empty'])

  // A new pod is reported again. Without hardware alerts, only on the timeline
  assert.equal((await check(0)).length, 2)
  await new Promise((resolve) => setTimeout(resolve, 500))
  assert.deepEqual(received.map(({ body }) => body), [
    '🌸 The deodorizing pod of Box runs out in 3 days.',
    '🌸 The deodorizing pod of Box has run out. Replace it and reset its counter.'
  ])
  await saveUser({ notifyPushError: false })
  await app.db.execute("UPDATE LitterEvent SET timestamp = '2020-01-01T00:00:00.000Z' WHERE type LIKE 'deodorizer-%'")
  assert.deepEqual((await check(29.5)).length, 3)
  await new Promise((resolve) => setTimeout(resolve, 500))
  assert.equal(received.length, 2)
})
