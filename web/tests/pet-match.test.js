import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createFakeBox, waitFor } from './fake-box.js'
import { registerAdmin, startApp } from './helpers.js'

test('cats are recognized by what they weighed on recent visits', async (t) => {
  const box = await createFakeBox()
  const app = await startApp(t, box.env)
  const admin = await registerAdmin(app)
  const deviceId = await box.addTo(admin)
  const addPet = async (name, weight) => (await admin.request('/api/pets', { method: 'POST', body: { name, weight } })).data.id
  const milo = await addPet('Milo', 4)

  let seconds = 10 // Every visit is different, because the app ignores repeated messages
  const visit = async (grams) => {
    const duration = ++seconds
    await box.visit(grams, duration)
    // Not from the database file: reading it can block a write of the app
    return waitFor(async () => (await admin.request(`/api/events?deviceId=${deviceId}`)).data.events
      .find((event) => event.type === 'toileted' && event.duration === duration))
  }

  // Slowly loses 600 g, twice as much as a visit may differ from the profile
  for (const grams of [4000, 3950, 3900, 3850, 3800, 3750, 3700, 3650, 3600, 3550, 3500, 3450, 3400]) {
    assert.equal((await visit(grams)).petId, milo, `${grams} g`)
  }
  // One strange weight does not change what the cat usually weighs
  assert.equal((await visit(3700)).petId, milo)
  assert.equal((await visit(3400)).petId, milo)
  assert.equal((await visit(5000)).petId, null)

  // Changing the profile still works, and so does assigning visits by hand
  await admin.request('/api/pets', { method: 'POST', body: { id: milo, name: 'Milo', weight: 5 } })
  assert.equal((await visit(5010)).petId, milo)
  const luna = await addPet('Luna', 7)
  for (const grams of [6000, 6010, 6020]) {
    const { id, petId } = await visit(grams)
    assert.equal(petId, null)
    await admin.request('/api/events', { method: 'PUT', body: { id, petId: luna } })
  }
  assert.equal((await visit(6015)).petId, luna)

  // Two cats that are about as close are not guessed
  const nova = await addPet('Nova', 6.2)
  assert.equal((await visit(6110)).petId, null)
  assert.equal((await visit(6190)).petId, nova)
})
