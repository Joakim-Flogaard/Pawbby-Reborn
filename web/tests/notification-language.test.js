import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createFakeBox, waitFor } from './fake-box.js'
import { createBrowser, registerAdmin, startApp } from './helpers.js'
import { APP_ENV, startReceiver } from './webhook-receiver.js'

test('notifications use the chosen language and weight unit', async (t) => {
  const box = await createFakeBox()
  const app = await startApp(t, { ...box.env, NODE_OPTIONS: `${APP_ENV.NODE_OPTIONS} ${box.env.NODE_OPTIONS}` })
  const admin = await registerAdmin(app)
  const { url, received } = await startReceiver(t)
  const save = async (user, browser = admin) => (await browser.request('/api/settings', { method: 'POST', body: { user } })).status
  await box.addTo(admin)
  await admin.request('/api/pets', { method: 'POST', body: { name: 'Milo {weight} $&', weight: 4.2 } })
  await save({ webhookUrl: url, webhookTextOnly: true, notifyPushVisit: true, notifyPushError: true })

  /** The notification that `action` causes. */
  const receive = async (action) => {
    const count = received.length
    await action()
    await waitFor(() => received.length > count)
    return received.at(-1).body
  }
  // The box repeats a value that did not change, so use another duration each time
  const visit = (seconds) => receive(() => box.visit(4200, seconds))

  assert.equal(await visit(65), '🐈 Milo {weight} $& just used the litter box!\n- Weight: 4.20 kg\n- Duration: 1m 5s')
  assert.equal(await save({ weightUnit: 'lb' }), 200)
  assert.equal(await visit(50), '🐈 Milo {weight} $& just used the litter box!\n- Weight: 9.3 lbs\n- Duration: 50s')
  assert.equal(await save({ weightUnit: 'kg', webhookLanguage: 'de' }), 200)
  assert.equal(await visit(40), '🐈 Milo {weight} $& hat gerade die Katzentoilette benutzt!\n- Gewicht: 4,20 kg\n- Dauer: 40s')
  assert.equal(await receive(() => box.send({ 116: 'collect_full' })), '🗑️ Der Abfallbehälter ist voll und muss geleert werden.')

  await save({ webhookLanguage: 'nl' })
  const message = await receive(() => admin.request('/api/webhook/test', { method: 'POST', body: { webhookUrl: url } }))
  assert.deepEqual(JSON.parse(message), {
    content: '✅ **PAWBBY Reborn**: de pushmeldingen zijn goed ingesteld!',
    text: '✅ *PAWBBY Reborn*: de pushmeldingen zijn goed ingesteld!'
  })

  for (const webhookLanguage of ['xx', '', null, 'constructor', ['de']]) assert.equal(await save({ webhookLanguage }), 400, String(webhookLanguage))
  await admin.request('/api/users', { method: 'POST', body: { name: 'Member', email: 'member@example.com', password: 'member-password' } })
  const member = createBrowser(app.url)
  await member.request('/api/auth/login', { method: 'POST', body: { email: 'member@example.com', password: 'member-password' } })
  assert.equal(await save({ webhookLanguage: 'fr' }, member), 403)
})
