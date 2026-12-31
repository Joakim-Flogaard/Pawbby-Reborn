import assert from 'node:assert/strict'
import { test } from 'node:test'
import { waitFor } from './fake-box.js'
import { getFreePort, registerAdmin, startApp } from './helpers.js'

// Runs inside the app: replaces the connections to two litter boxes, and counts how often each was made
const PRELOAD = `
  import http from 'node:http'
  import { createRequire } from 'node:module'
  import path from 'node:path'
  const TuyaDevice = createRequire(path.resolve('.output/server/index.mjs'))('tuyapi')
  const connects = { first: 0, second: 0 }, online = { first: true, second: false }, devices = {}
  Object.assign(TuyaDevice.prototype, {
    async find() { if (!online[this.device.id]) throw new Error('The box is offline') },
    async connect() { devices[this.device.id] = this; connects[this.device.id]++; this.fakeConnected = true; this.emit('connected') },
    isConnected() { return Boolean(this.fakeConnected) },
    // The real one also reports this when the app itself disconnects
    disconnect() { if (this.fakeConnected) { this.fakeConnected = false; this.emit('disconnected') } },
    async get() {},
    async set() {}
  })
  http.createServer((req, res) => {
    const [, action, id] = req.url.split('/')
    if (action === 'online') online[id] = true
    if (action === 'drop') devices[id].disconnect()
    res.end(JSON.stringify(connects))
  }).listen(Number(process.env.BOXES_PORT), '127.0.0.1')`

test('a litter box stays connected while another one is offline or reconnects', async (t) => {
  const port = await getFreePort()
  const control = async (path = '') => (await fetch(`http://127.0.0.1:${port}/${path}`)).json()
  const app = await startApp(t, { NODE_OPTIONS: `--import data:text/javascript,${encodeURIComponent(PRELOAD)}`, BOXES_PORT: String(port) })
  const admin = await registerAdmin(app)
  const add = async (deviceId) => (await admin.request('/api/devices', { method: 'POST', body: { name: deviceId, deviceId, localKey: '0123456789abcdef' } })).data.device
  await new Promise((resolve) => setTimeout(resolve, 1500)) // The app first connects a second after it starts
  await add('first')
  const second = await add('second') // Connects to every box again
  await waitFor(async () => (await control()).first === 2)

  // The second one is tried again every 10 seconds
  await new Promise((resolve) => setTimeout(resolve, 11000))
  assert.deepEqual(await control('online/second'), { first: 2, second: 0 })
  await waitFor(async () => (await control()).second, 12000)

  await control('drop/second')
  await waitFor(async () => (await control()).second === 2)
  const { status } = await admin.request('/api/devices', { method: 'PUT', body: { id: second.id, deodorizerLastReset: new Date().toISOString(), deodorizerDuration: 30 } })
  assert.equal(status, 200)
  await new Promise((resolve) => setTimeout(resolve, 6000)) // Longer than it takes to connect again
  assert.deepEqual(await control(), { first: 2, second: 2 })
})
