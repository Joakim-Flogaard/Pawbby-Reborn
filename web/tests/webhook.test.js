import assert from 'node:assert/strict'
import http from 'node:http'
import { suite, test } from 'node:test'
import { registerAdmin, startApp } from './helpers.js'

/** Start a server that keeps what it receives. The app refuses 127.0.0.1, so it uses another local address. */
async function startReceiver(t, status = 200) {
  const received = []
  const server = http.createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req.setEncoding('utf8')) body += chunk
    received.push({ type: req.headers['content-type'], body })
    res.writeHead(status).end()
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.2', resolve))
  t.after(() => server.close())
  return { url: `http://127.0.0.2:${server.address().port}/topic`, received }
}

suite('webhook', { concurrency: true }, () => {
  test('sends JSON by default and only the message as text', async (t) => {
    const admin = await registerAdmin(await startApp(t))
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
    const admin = await registerAdmin(await startApp(t))
    const { url } = await startReceiver(t, 403)
    for (const [webhookUrl, status] of [['invalid', 400], ['ftp://example.com', 400], ['http://127.0.0.1/topic', 400], [url, 500]]) {
      assert.equal((await admin.request('/api/webhook/test', { method: 'POST', body: { webhookUrl } })).status, status, webhookUrl)
    }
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
