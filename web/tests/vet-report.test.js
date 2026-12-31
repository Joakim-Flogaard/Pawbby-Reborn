import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createBrowser, registerAdmin, startApp } from './helpers.js'

const DAY = 24 * 3600 * 1000

test('the vet report has the averages, alerts and vet visits of one cat', async (t) => {
  const app = await startApp(t)
  const admin = await registerAdmin(app)
  await admin.request('/api/settings', { method: 'POST', body: { user: { timezone: 'Asia/Tokyo' } } })
  const addPet = async (name) => (await admin.request('/api/pets', { method: 'POST', body: { name, weight: 4, birthDate: '2020-02-03' } })).data.id
  const milo = await addPet('Milo')
  const luna = await addPet('Luna')
  await admin.request('/api/vet-visits', { method: 'POST', body: { petId: milo, date: '2021-03-04', weight: 4.35, reason: 'Check-up' } })
  await admin.request('/api/vet-visits', { method: 'POST', body: { petId: luna, date: '2021-03-05' } })

  // A Wednesday between 1 and 2 months ago. In Tokyo, 16:00 UTC is already the next day
  const day = new Date(Date.now() - 45 * DAY)
  day.setUTCDate(day.getUTCDate() + (3 - day.getUTCDay() + 7) % 7)
  const at = (days, time) => `${new Date(day.getTime() + days * DAY).toISOString().slice(0, 10)}T${time}:00.000Z`
  let id = 0
  const add = (petId, timestamp, { type = 'toileted', weight = null, duration = null, rawData = null } = {}) => app.db.execute({
    sql: 'INSERT INTO LitterEvent (id, petId, type, timestamp, weight, duration, rawData) VALUES (?, ?, ?, ?, ?, ?, ?)',
    args: [`event${id++}`, petId, type, timestamp, weight, duration, rawData]
  })
  await add(milo, at(0, '03:00'), { weight: 4, duration: 40 })
  await add(milo, at(0, '04:00'), { weight: 5, duration: 60 })
  await add(milo, at(0, '16:00'), { duration: 0 }) // Without a weight
  await add(milo, at(3, '16:00'), { weight: 6, duration: 80 }) // Sunday there, which is in the same week
  await add(milo, at(4, '16:00'), { weight: 4, duration: 20 }) // Monday there
  await add(milo, at(1, '03:00'), { type: 'quick-visit', weight: 9 })
  await add(milo, at(1, '03:00'), { type: 'health-weight', weight: 4, rawData: '{"fromWeight":5,"percent":20}' })
  await add(milo, new Date(Date.now() - 100 * DAY).toISOString(), { weight: 3, duration: 30 })
  await add(luna, at(0, '03:00'), { weight: 7, duration: 10 })

  const load = (query, browser = admin) => browser.request(`/api/vet-report?petId=${milo}&${query}`)
  const { data } = await load('days=91')
  assert.deepEqual(data.pet, { id: milo, name: 'Milo', birthDate: '2020-02-03' })
  assert.deepEqual(data.periods, [
    { start: at(-2, '00:00').slice(0, 10), visits: 4, visitsPerDay: 4 / 3, weight: 5, duration: 60 },
    { start: at(5, '00:00').slice(0, 10), visits: 1, visitsPerDay: 1, weight: 4, duration: 20 }
  ])
  assert.deepEqual(data.total, { visits: 5, visitsPerDay: 5 / 4, weight: 4.75, duration: 50 })
  assert.deepEqual(data.alerts, [{ type: 'health-weight', date: at(1, '00:00').slice(0, 10), weight: 4, details: { fromWeight: 5, percent: 20 } }])
  assert.deepEqual(data.vetVisits.map(({ date, weight, reason }) => [date, weight, reason]), [['2021-03-04', 4.35, 'Check-up']])

  const { data: longer } = await load('days=182')
  assert.equal(longer.total.visits, 6)
  assert.ok(longer.periods.every(({ start }) => start.endsWith('-01')))

  for (const query of ['', 'days=0', 'days=100000', 'days=x']) assert.equal((await load(query)).status, 400, query)
  assert.equal((await admin.request('/api/vet-report?petId=missing&days=91')).status, 404)
  assert.equal((await load('days=91', createBrowser(app.url))).status, 401)
})
