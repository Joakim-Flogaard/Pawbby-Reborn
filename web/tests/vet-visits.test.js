import assert from 'node:assert/strict'
import { suite, test } from 'node:test'
import { createBrowser, registerAdmin, startApp } from './helpers.js'

const DAY = 24 * 3600 * 1000

async function start(t) {
  const app = await startApp(t)
  const admin = await registerAdmin(app)
  const { data: pet } = await admin.request('/api/pets', { method: 'POST', body: { name: 'Milo', weight: 4 } })
  const save = (body) => admin.request('/api/vet-visits', { method: 'POST', body: { petId: pet.id, ...body } })
  const load = async () => (await admin.request(`/api/vet-visits?petId=${pet.id}`)).data
  return { app, admin, pet, save, load }
}

suite('vet visits', { concurrency: true }, () => {
  test('visits can be added, changed and deleted, and are deleted with the cat', async (t) => {
    const { app, admin, pet, save, load } = await start(t)
    await save({ date: '2021-03-04', weight: 4.35, reason: ' Check-up ', notes: 'Line 1\nLine 2' })
    await save({ date: '2023-05-06' })
    const { data: other } = await admin.request('/api/pets', { method: 'POST', body: { name: 'Luna', weight: 5 } })
    await save({ petId: other.id, date: '2022-01-01' })

    const { visits } = await load()
    assert.deepEqual(visits.map(({ id, petId, ...visit }) => visit), [
      { date: '2023-05-06', weight: null, reason: null, notes: null },
      { date: '2021-03-04', weight: 4.35, reason: 'Check-up', notes: 'Line 1\nLine 2' }
    ])

    // A visit stays with its cat
    const { data: changed } = await save({ id: visits[1].id, petId: other.id, date: '2021-03-05', weight: 4.4 })
    assert.deepEqual(changed, { id: visits[1].id, petId: pet.id, date: '2021-03-05', weight: 4.4, reason: null, notes: null })
    await admin.request(`/api/vet-visits?id=${visits[0].id}`, { method: 'DELETE' })
    assert.deepEqual((await load()).visits, [changed])

    await admin.request(`/api/pets?id=${pet.id}`, { method: 'DELETE' })
    const { rows } = await app.db.execute('SELECT petId FROM VetVisit')
    assert.deepEqual(rows.map(({ petId }) => petId), [other.id])
  })

  test('wrong values and visitors without an account are refused', async (t) => {
    const { app, save, load } = await start(t)
    const inDays = (days) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10)
    for (const date of [undefined, '', 'today', '2023-02-30', '2023-1-1', '1979-12-31', inDays(3), 20230101]) {
      assert.equal((await save({ date })).status, 400, String(date))
    }
    for (const wrong of [{ weight: 0 }, { weight: -1 }, { weight: 51 }, { weight: '4' }, { reason: 'x'.repeat(201) }, { notes: 'x'.repeat(5001) }, { notes: {} }]) {
      assert.equal((await save({ date: '2023-01-01', ...wrong })).status, 400, JSON.stringify(wrong).slice(0, 40))
    }
    assert.equal((await save({ petId: 'missing', date: '2023-01-01' })).status, 404)
    assert.equal((await save({ id: 'missing', date: '2023-01-01' })).status, 404)
    assert.equal((await save({ date: inDays(0) })).status, 200)
    assert.equal((await load()).visits.length, 1)

    const visitor = createBrowser(app.url)
    assert.equal((await visitor.request('/api/vet-visits?petId=x')).status, 401)
    assert.equal((await visitor.request('/api/vet-visits', { method: 'POST', body: { date: '2023-01-01' } })).status, 401)
  })

  test('the charts show the weights of the vet next to those of the box', async (t) => {
    const { app, admin, pet, save, load } = await start(t)
    const visit = (daysAgo, weight) => ({
      sql: "INSERT INTO LitterEvent (id, petId, type, weight, duration, deviceId, timestamp) VALUES (?, ?, 'toileted', ?, 60, 'box', ?)",
      args: [crypto.randomUUID(), pet.id, weight, new Date(Date.now() - daysAgo * DAY).toISOString()]
    })
    await app.db.batch([
      "INSERT INTO Device (id, name, deviceId) VALUES ('box', 'Box', 'device')",
      visit(0, 4), visit(100, 5), visit(100, 5.2), visit(100, 0)
    ], 'write')
    assert.deepEqual((await load()).boxWeights.map(({ weight }) => weight.toFixed(2)), ['5.10', '4.00'])

    const today = new Date().toISOString().slice(0, 10) // The account uses UTC
    await save({ date: today, weight: 4.3 })
    await save({ date: '2020-01-01', weight: 3 })
    const getChart = async () => (await admin.request('/api/history?deviceId=box&days=7')).data.charts.weight
    const [box, vet, ...others] = await getChart()
    assert.equal(others.length, 0)
    assert.deepEqual([box.isVet, box.data.at(-1)], [undefined, 4])
    assert.deepEqual([vet.isVet, vet.label, vet.showLine, vet.data], [true, 'Milo', false, [null, null, null, null, null, null, 4.3]])

    await admin.request('/api/settings', { method: 'POST', body: { user: { weightUnit: 'lb' } } })
    assert.equal((await getChart())[1].data.at(-1), 9.48)
  })
})
