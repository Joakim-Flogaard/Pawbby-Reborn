import { getFreePort } from './helpers.js'

// Runs inside the app: replaces the connection to a litter box with one that the test controls over HTTP
const PRELOAD = `
  import http from 'node:http'
  import { createRequire } from 'node:module'
  import path from 'node:path'
  const TuyaDevice = createRequire(path.resolve('.output/server/index.mjs'))('tuyapi')
  let online = process.env.FAKE_BOX_ONLINE !== 'false', device
  Object.assign(TuyaDevice.prototype, {
    async find() { if (!online) throw new Error('The box is offline') },
    async connect() { device = this; this.fakeConnected = true; this.emit('connected') },
    isConnected() { return Boolean(this.fakeConnected) },
    disconnect() { this.fakeConnected = false },
    async get() {},
    async set() {}
  })
  http.createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    const { dps, setOnline } = JSON.parse(body)
    if (setOnline !== undefined) online = setOnline
    if (setOnline === false && device?.fakeConnected) { device.fakeConnected = false; device.emit('disconnected') }
    if (dps) device?.emit('data', { dps })
    res.writeHead(!dps || device?.fakeConnected ? 200 : 503).end()
  }).listen(Number(process.env.FAKE_BOX_PORT), '127.0.0.1')`

/** The environment for `startApp` and functions to control the litter box. Add it to the app with `addTo`. */
export async function createFakeBox({ online = true } = {}) {
  const port = await getFreePort()
  const control = async (body) => (await fetch(`http://127.0.0.1:${port}`, { method: 'POST', body: JSON.stringify(body) })).ok

  /** Send values from the box to the app, as soon as it is connected. */
  const send = async (dps) => {
    for (let i = 0; i < 100; i++) {
      if (await control({ dps })) return
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    throw new Error('The app did not connect to the litter box')
  }

  return {
    env: { NODE_OPTIONS: `--import data:text/javascript,${encodeURIComponent(PRELOAD)}`, FAKE_BOX_PORT: String(port), FAKE_BOX_ONLINE: String(online) },
    /** Add the box. */
    addTo: (admin) => admin.request('/api/devices', { method: 'POST', body: { name: 'Box', deviceId: 'fake', localKey: '0123456789abcdef' } })
      .then(({ data }) => data.device.id),
    send,
    setOnline: (value) => control({ setOnline: value }),
    /** A completed visit, with a weight in grams and a duration in seconds. */
    visit: (grams, seconds) => send({ 107: Buffer.from([1, 0, 0, 5, grams >> 8, grams & 255, 0, seconds, 0]).toString('base64') })
  }
}

/** Wait until `check` returns something, and return that. */
export async function waitFor(check, timeout = 10000) {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    const result = await check()
    if (result) return result
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  throw new Error(`Timed out waiting for: ${check}`)
}
