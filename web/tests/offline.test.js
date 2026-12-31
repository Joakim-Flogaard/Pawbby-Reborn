import assert from 'node:assert/strict'
import { suite, test } from 'node:test'
import { createFakeBox, waitFor } from './fake-box.js'
import { registerAdmin, startApp } from './helpers.js'
import { APP_ENV, startReceiver } from './webhook-receiver.js'

const SECONDS = 2
async function start(t, { online, delay = SECONDS } = {}) {
  const box = await createFakeBox({ online })
  const app = await startApp(t, {
    ...box.env,
    NODE_OPTIONS: `${APP_ENV.NODE_OPTIONS} ${box.env.NODE_OPTIONS}`,
    OFFLINE_ALERT_MINUTES: String(delay / 60)
  })
  const admin = await registerAdmin(app)
  const { url, received } = await startReceiver(t)
  const deviceId = await box.addTo(admin)
  const save = (user) => admin.request('/api/settings', { method: 'POST', body: { user } })
  await save({ webhookUrl: url, webhookTextOnly: true, notifyPushError: true })
  const reports = async () => (await admin.request(`/api/events?deviceId=${deviceId}`)).data.events
    .map(({ type }) => type).filter((type) => type.startsWith('device-'))
  return { box, save, received, reports }
}
const wait = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000))

suite('offline', { concurrency: true }, () => {
  test('an outage and its end are each reported once', async (t) => {
    const { box, received, reports } = await start(t)
    await box.send({ 116: 'work_idle' }) // Waits for the connection
    await wait(SECONDS * 2)
    assert.deepEqual(await reports(), [])

    await box.setOnline(false)
    await waitFor(() => received.length)
    await wait(SECONDS * 2)
    assert.deepEqual(await reports(), ['device-offline'])

    await box.setOnline(true)
    await waitFor(() => received.length > 1, 30000)
    await wait(SECONDS)
    assert.deepEqual(await reports(), ['device-online', 'device-offline'])
    assert.deepEqual(received.map(({ body }) => body), [
      '📡 Box is offline. Visits and warnings are missed until it is back.',
      '✅ Box is online again.'
    ])
  })

  test('a box that never connects is reported, without a message when hardware alerts are off', async (t) => {
    const { save, received, reports } = await start(t, { online: false, delay: 4 })
    await save({ notifyPushError: false })
    await waitFor(async () => (await reports()).length)
    assert.deepEqual(await reports(), ['device-offline'])
    assert.equal(received.length, 0)
  })

  test('a short interruption is not reported', async (t) => {
    const { box, received, reports } = await start(t, { delay: 60 })
    await box.send({ 116: 'work_idle' })
    await box.setOnline(false)
    await wait(1)
    await box.setOnline(true)
    await box.send({ 116: 'work_idle', 112: 3000 })
    assert.deepEqual(await reports(), [])
    assert.equal(received.length, 0)
  })
})
