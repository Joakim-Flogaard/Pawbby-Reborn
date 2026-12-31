import assert from 'node:assert/strict'
import { suite, test } from 'node:test'
import { createFakeBox, waitFor } from './fake-box.js'
import { ADMIN, createBrowser, getFreePort, registerAdmin, startApp } from './helpers.js'
import { APP_ENV, startReceiver } from './webhook-receiver.js'

// Runs inside the app: moves the clock forward, like after sleep, or stops the app
const PRELOAD = `
  import http from 'node:http'
  const { now } = Date
  let skipped = 0
  Date.now = () => now() + skipped
  http.createServer((req, res) => {
    if (req.url === '/stop') process.exit()
    skipped += Number(req.url.slice(1)) * 1000
    res.end()
  }).listen(Number(process.env.CLOCK_PORT), '127.0.0.1')`

const SECONDS = 2
async function startWithBox(t, { online, delay = SECONDS, ...env } = {}) {
  const box = await createFakeBox({ online })
  const clockPort = await getFreePort()
  const app = await startApp(t, {
    ...box.env,
    NODE_OPTIONS: `${APP_ENV.NODE_OPTIONS} ${box.env.NODE_OPTIONS} --import data:text/javascript,${encodeURIComponent(PRELOAD)}`,
    CLOCK_PORT: String(clockPort),
    OFFLINE_ALERT_MINUTES: String(delay / 60),
    ...env
  })
  const control = (path) => fetch(`http://127.0.0.1:${clockPort}/${path}`).catch(() => {}) // Stopping gives no answer
  return { box, app, sleep: control, stop: () => control('stop') }
}

async function start(t, options) {
  const { box, app, sleep, stop } = await startWithBox(t, options)
  const admin = await registerAdmin(app)
  const { url, received } = await startReceiver(t)
  const deviceId = await box.addTo(admin)
  const save = (user) => admin.request('/api/settings', { method: 'POST', body: { user } })
  await save({ webhookUrl: url, webhookTextOnly: true, notifyPushError: true })
  const reports = async (browser = admin) => (await browser.request(`/api/events?deviceId=${deviceId}`)).data.events
    .map(({ type }) => type).filter((type) => type.startsWith('device-'))

  /** Start the app again with the same database. */
  const restart = async (newOptions) => {
    await stop()
    const { app: restarted } = await startWithBox(t, { ...options, ...newOptions, DATABASE_URL: `file:${app.dbFile}` })
    const browser = createBrowser(restarted.url)
    await browser.request('/api/auth/login', { method: 'POST', body: ADMIN })
    return () => reports(browser)
  }
  return { box, save, received, reports, sleep, restart }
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

  test('an outage continues when the app restarts', async (t) => {
    const { box, restart } = await start(t, { delay: 12 })
    await box.send({ 116: 'work_idle' })
    await box.setOnline(false)
    await wait(11) // Seen by a check, but not reported yet
    const reports = await restart({ online: false })
    // At the first check after 6 seconds, and not 12 seconds after that
    await waitFor(async () => (await reports()).length, 14000)
    assert.deepEqual(await reports(), ['device-offline'])
  })

  test('a box that came back while the app was stopped is not reported', async (t) => {
    const { box, restart } = await start(t, { delay: 12 })
    await box.send({ 116: 'work_idle' })
    await box.setOnline(false)
    await wait(11) // Seen by a check, but not reported yet
    const reports = await restart({ online: true })
    await wait(14)
    assert.deepEqual(await reports(), [])
  })

  test('the time that the computer was asleep does not count', async (t) => {
    const { box, reports, sleep } = await start(t, { delay: 4 })
    await box.send({ 116: 'work_idle' })
    await wait(2)
    await box.setOnline(false)
    await sleep(3.5) // Less than 3 checks, together with the time since the last one
    await wait(3)
    assert.deepEqual(await reports(), [])
    await waitFor(async () => (await reports()).length)
  })
})
