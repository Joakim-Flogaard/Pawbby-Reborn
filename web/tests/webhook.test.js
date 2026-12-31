import assert from 'node:assert/strict'
import net from 'node:net'
import { suite, test } from 'node:test'
import { createBrowser, registerAdmin, startApp } from './helpers.js'
import { ADDRESS, APP_ENV, startReceiver } from './webhook-receiver.js'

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
      const response = await admin.request('/api/webhook/test', { method: 'POST', body: { webhookUrl } })
      assert.equal(response.status, status, webhookUrl)
      // Nothing that the other server wrote
      if (webhookUrl === url) assert.equal(response.data.statusMessage, 'Failed to send webhook: status 403')
    }
  })

  test('never sends to this computer or a metadata address', async (t) => {
    const admin = await registerAdmin(await startApp(t, APP_ENV))
    const { port, received } = await startReceiver(t)
    for (const host of [
      'localhost', 'localhost.', '127.0.0.1', '127.0.0.2', '127.255.255.254', '127.1', '2130706433', '0.0.0.0', '0.0.0.1',
      '[::1]', '[::]', '[::ffff:127.0.0.1]', '[::ffff:7f00:2]', '169.254.169.254', '[::ffff:169.254.169.254]', '[fe80::a9fe:a9fe]', '[fd00:ec2::254]', '[fd00:ec2::23]', '[fd20:ce::254]',
      '100.100.100.200', '168.63.129.16', '192.0.0.192'
    ]) {
      const { status, data } = await admin.request('/api/webhook/test', { method: 'POST', body: { webhookUrl: `http://${host}:${port}/` } })
      assert.equal(status, 400, host)
      assert.match(data.statusMessage, /^Loopback and metadata/, host)
    }
    assert.equal(received.length, 0)
  })

  test('only connects to the addresses it checked', async (t) => {
    const admin = await registerAdmin(await startApp(t, APP_ENV))
    const { port, received } = await startReceiver(t)
    const { status } = await admin.request('/api/webhook/test', { method: 'POST', body: { webhookUrl: `http://rebinding.test:${port}/` } })
    assert.equal(status, 500) // Nothing answers at the allowed address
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

  test('gives up after 5 seconds', { timeout: 20000 }, async (t) => {
    const admin = await registerAdmin(await startApp(t, APP_ENV))
    const upgrading = await startReceiver(t, 101, { connection: 'upgrade', upgrade: 'other' })
    const silent = net.createServer((socket) => socket.on('error', () => {}))
    await new Promise((resolve) => silent.listen(0, '127.0.0.1', resolve))
    t.after(() => silent.close())

    const urls = [upgrading.url, `${ADDRESS}:${silent.address().port}/`, 'http://silent.test/']
    await Promise.all(urls.map(async (webhookUrl) => {
      const start = Date.now()
      const { status } = await admin.request('/api/webhook/test', { method: 'POST', body: { webhookUrl } })
      assert.equal(status, 500, webhookUrl)
      assert.ok(Date.now() - start < 10000, webhookUrl)
    }))
    assert.equal(upgrading.received.length, 1)
  })

  test('strict mode only allows known services over HTTPS', async (t) => {
    const admin = await registerAdmin(await startApp(t, { ...APP_ENV, WEBHOOK_STRICT_MODE: 'true' }))
    const { url, received } = await startReceiver(t)
    const send = (webhookUrl) => admin.request('/api/webhook/test', { method: 'POST', body: { webhookUrl } })
    for (const refused of [url, 'http://discord.com/', 'https://discord.com:8443/', 'https://discord.com.example.com/', 'https://discord.com@example.com/']) {
      const { status, data } = await send(refused)
      assert.equal(status, 400, refused)
      assert.match(data.statusMessage, /^Strict mode/, refused)
    }
    assert.equal(received.length, 0)
    assert.equal((await send('https://discord.com/')).data.statusMessage, 'Looked up discord.com')
  })

  test('only admins can change the format, and it is off by default', async (t) => {
    const app = await startApp(t)
    const admin = await registerAdmin(app)
    const credentials = { name: 'Member', email: 'member@example.com', password: 'member-password' }
    await admin.request('/api/users', { method: 'POST', body: credentials })
    const member = createBrowser(app.url)
    await member.request('/api/auth/login', { method: 'POST', body: credentials })

    const save = (browser) => browser.request('/api/settings', { method: 'POST', body: { user: { webhookTextOnly: true } } })
    const load = async (browser) => (await browser.request('/api/settings')).data.user.webhookTextOnly
    assert.equal((await save(member)).status, 403)
    assert.equal(await load(member), false)
    assert.equal(await load(admin), false)
    assert.equal((await save(admin)).status, 200)
    assert.equal(await load(admin), true)
  })
})
