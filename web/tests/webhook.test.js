import assert from 'node:assert/strict'
import http from 'node:http'
import { suite, test } from 'node:test'
import { registerAdmin, startApp } from './helpers.js'

// The app refuses local addresses, so it sends to this one (reserved for documentation), and its `fetch` is redirected here
const ADDRESS = 'http://192.0.2.1'
const REDIRECT_FETCH = `const original = fetch; globalThis.fetch = (url, options) => original(String(url).replace('${ADDRESS}', 'http://127.0.0.1'), options)`
const APP_ENV = { NODE_OPTIONS: `--import data:text/javascript,${encodeURIComponent(REDIRECT_FETCH)}` }

/** Start a server that keeps what it receives. */
async function startReceiver(t, status = 200, headers = {}) {
  const received = []
  const server = http.createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req.setEncoding('utf8')) body += chunk
    received.push({ type: req.headers['content-type'], body })
    res.writeHead(status, headers).end()
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const { port } = server.address()
  return { url: `${ADDRESS}:${port}/topic`, port, received }
}

suite('webhook', { concurrency: true }, () => {
  test('sends JSON by default and only the message as text', async (t) => {
    const admin = await registerAdmin(await startApp(t, APP_ENV))
    const { url, received } = await startReceiver(t)
    const send = (body) => admin.request('/api/webhook/test', { method: 'POST', body: { webhookUrl: url, ...body } })

    assert.equal((await send({})).status, 200)
    assert.equal(received[0].type, 'application/json')
    assert.match(JSON.parse(received[0].body).content, /^✅ \*\*PAWBBY Reborn\*\*: /)
    assert.match(JSON.parse(received[0].body).text, /^✅ \*PAWBBY Reborn\*: /)

    assert.equal((await send({ webhookTextOnly: true })).status, 200)
    assert.deepEqual(received[1], {
      type: 'text/plain; charset=utf-8',
      body: '✅ PAWBBY Reborn: Webhook push notifications are successfully configured!'
    })
  })

  test('reports invalid addresses and failed notifications', async (t) => {
    const admin = await registerAdmin(await startApp(t, APP_ENV))
    const { url } = await startReceiver(t, 403)
    for (const [webhookUrl, status] of [['invalid', 400], ['ftp://example.com', 400], [url, 500]]) {
      assert.equal((await admin.request('/api/webhook/test', { method: 'POST', body: { webhookUrl } })).status, status, webhookUrl)
    }
  })

  test('never sends to this computer or a metadata address', async (t) => {
    const admin = await registerAdmin(await startApp(t, APP_ENV))
    const { port, received } = await startReceiver(t)
    for (const host of [
      'localhost', 'localhost.', '127.0.0.1', '127.0.0.2', '127.255.255.254', '127.1', '2130706433', '0.0.0.0', '0.0.0.1',
      '[::1]', '[::]', '[::ffff:127.0.0.1]', '[::ffff:7f00:2]', '169.254.169.254', '[::ffff:169.254.169.254]', '[fd00:ec2::254]'
    ]) {
      const { status, data } = await admin.request('/api/webhook/test', { method: 'POST', body: { webhookUrl: `http://${host}:${port}/` } })
      assert.equal(status, 400, host)
      assert.match(data.statusMessage, /^Loopback and metadata/, host)
    }
    assert.equal(received.length, 0)
  })

  test('does not follow redirects, which could lead to a refused address', async (t) => {
    const admin = await registerAdmin(await startApp(t, APP_ENV))
    const target = await startReceiver(t)
    const { url, received } = await startReceiver(t, 307, { location: `http://127.0.0.1:${target.port}/` })
    const { status, data } = await admin.request('/api/webhook/test', { method: 'POST', body: { webhookUrl: url } })
    assert.equal(status, 500)
    assert.match(data.statusMessage, /307/)
    assert.equal(received.length, 1)
    assert.equal(target.received.length, 0)
  })

  test('only admins can change the format, and it is off by default', async (t) => {
    const app = await startApp(t)
    const admin = await registerAdmin(app)
    const save = (browser) => browser.request('/api/settings', { method: 'POST', body: { user: { webhookTextOnly: true } } })
    const load = async () => (await admin.request('/api/settings')).data.user.webhookTextOnly
    assert.equal(await load(), false)

    await app.db.execute("UPDATE User SET role = 'USER'")
    assert.equal((await save(admin)).status, 403)
    assert.equal(await load(), false)

    await app.db.execute("UPDATE User SET role = 'ADMIN'")
    assert.equal((await save(admin)).status, 200)
    assert.equal(await load(), true)
  })
})
