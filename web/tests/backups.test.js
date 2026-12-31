import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { suite, test } from 'node:test'
import { createClient } from '@libsql/client'
import { ADMIN, createBrowser, registerAdmin, startApp } from './helpers.js'

const getBackupFiles = (app) => fs.readdirSync(path.dirname(app.dbFile)).filter((name) => name.includes('.backup')).sort()
const getPets = async (browser) => (await browser.request('/api/pets')).data.map(({ name }) => name)
const addPet = (browser, name) => browser.request('/api/pets', { method: 'POST', body: { name, weight: 4 } })
const create = async (browser) => (await browser.request('/api/backups', { method: 'POST', body: {} })).data.backups
const restore = (browser, name) => browser.request('/api/backups/restore', { method: 'POST', body: { name } })

suite('backups', { concurrency: true }, () => {
  test('a backup can be restored, and that can be undone', async (t) => {
    const app = await startApp(t)
    const admin = await registerAdmin(app)
    // Alphabetically before the first account, which has to stay the first
    await admin.request('/api/users', { method: 'POST', body: { name: 'Member', email: 'a@example.com', password: 'member-password' } })
    const getUsers = async () => (await app.db.execute('SELECT * FROM User ORDER BY rowid')).rows
    const users = await getUsers()
    await addPet(admin, 'Milo')
    const [backup] = await create(admin)
    assert.ok(backup.size > 0)

    await addPet(admin, 'Luna')
    await admin.request('/api/settings', { method: 'POST', body: { user: { name: 'Changed' } } })
    assert.equal((await restore(admin, backup.name)).status, 200)
    assert.deepEqual(await getPets(admin), ['Milo'])
    assert.deepEqual(await getUsers(), users)

    const { backups } = (await admin.request('/api/backups')).data
    assert.equal(backups.length, 2)
    assert.equal(backups[1].name, backup.name)
    assert.equal((await restore(admin, backups[0].name)).status, 200)
    assert.deepEqual(await getPets(admin), ['Milo', 'Luna'])
    assert.equal((await getUsers())[0].name, 'Changed')

    const login = await createBrowser(app.url).request('/api/auth/login', { method: 'POST', body: ADMIN })
    assert.equal(login.status, 200)
  })

  test('a backup can be downloaded, but no other file', async (t) => {
    const app = await startApp(t)
    const admin = await registerAdmin(app)
    await addPet(admin, 'Milo')
    const [{ name, size }] = await create(admin)
    const download = (browser, file) => browser.request(`/api/backups/download?name=${encodeURIComponent(file)}`)

    // `request` reads text, so get the bytes with the same session
    const res = await fetch(`${app.url}/api/backups/download?name=${encodeURIComponent(name)}`, { headers: { cookie: [...admin.cookies].map((pair) => pair.join('=')).join('; ') } })
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('content-disposition'), `attachment; filename="${name}"`)
    assert.equal(Number(res.headers.get('content-length')), size)
    const bytes = Buffer.from(await res.arrayBuffer())
    assert.deepEqual(bytes, fs.readFileSync(path.join(path.dirname(app.dbFile), name)))

    for (const file of [path.basename(app.dbFile), `../${path.basename(path.dirname(app.dbFile))}/${name}`, `${name}/`, '', 'missing']) {
      assert.equal((await download(admin, file)).status, 404, file)
    }
    await admin.request('/api/users', { method: 'POST', body: { name: 'Member', email: 'member@example.com', password: 'member-password' } })
    const member = createBrowser(app.url)
    await member.request('/api/auth/login', { method: 'POST', body: { email: 'member@example.com', password: 'member-password' } })
    assert.equal((await download(member, name)).status, 403)
    assert.equal((await download(createBrowser(app.url), name)).status, 401)
  })

  test('a backup of an earlier version can be restored', async (t) => {
    const app = await startApp(t)
    const admin = await registerAdmin(app)
    await addPet(admin, 'Milo')
    const [{ name }] = await create(admin)
    const old = createClient({ url: `file:${path.join(path.dirname(app.dbFile), name)}` })
    await old.batch(['ALTER TABLE User DROP COLUMN webhookTextOnly', 'DROP TABLE UserIdentity', 'DROP TABLE OidcConfig'], 'write')
    old.close()

    await addPet(admin, 'Luna')
    assert.equal((await restore(admin, name)).status, 200)
    assert.deepEqual(await getPets(admin), ['Milo'])
    assert.equal((await admin.request('/api/settings')).data.user.webhookTextOnly, false)
  })

  test('backups and restores at the same time wait for each other', async (t) => {
    const app = await startApp(t)
    const admin = await registerAdmin(app)
    await addPet(admin, 'Milo')
    const [{ name }] = await create(admin)
    await addPet(admin, 'Luna')

    const post = () => admin.request('/api/backups', { method: 'POST', body: {} })
    const results = await Promise.all([post(), post(), restore(admin, name), post(), restore(admin, name), post()])
    assert.deepEqual(results.map(({ status }) => status), Array(6).fill(200))
    assert.deepEqual(await getPets(admin), ['Milo'])

    const files = getBackupFiles(app)
    assert.equal(files.length, 7) // Restoring also makes one
    for (const file of files) {
      const db = createClient({ url: `file:${path.join(path.dirname(app.dbFile), file)}` })
      assert.equal((await db.execute('PRAGMA quick_check')).rows[0].quick_check, 'ok', file)
      assert.ok((await db.execute('SELECT name FROM Pet')).rows.length, file)
      db.close()
    }
  })

  test('damaged and other files are refused without changing anything', async (t) => {
    const app = await startApp(t)
    const admin = await registerAdmin(app)
    await addPet(admin, 'Milo')
    const damaged = `${path.basename(app.dbFile)}.backup-2026-01-01_00-00-00`
    fs.writeFileSync(path.join(path.dirname(app.dbFile), damaged), 'not a database'.repeat(100))
    assert.ok((await restore(admin, damaged)).status >= 400)
    for (const name of ['', '../test.db', path.basename(app.dbFile), app.dbFile, undefined]) {
      assert.equal((await restore(admin, name)).status, 404, name)
    }
    assert.deepEqual(await getPets(admin), ['Milo'])
    assert.deepEqual(getBackupFiles(app), [damaged])
  })

  test('only admins can see, make and restore backups', async (t) => {
    const app = await startApp(t)
    const admin = await registerAdmin(app)
    const credentials = { name: 'Member', email: 'member@example.com', password: 'member-password' }
    await admin.request('/api/users', { method: 'POST', body: credentials })
    const [{ name }] = await create(admin)
    const member = createBrowser(app.url)
    assert.equal((await member.request('/api/backups')).status, 401)
    await member.request('/api/auth/login', { method: 'POST', body: credentials })
    assert.equal((await member.request('/api/backups')).status, 403)
    assert.equal((await member.request('/api/backups', { method: 'POST', body: {} })).status, 403)
    assert.equal((await restore(member, name)).status, 403)
    assert.equal(getBackupFiles(app).length, 1)
  })

  test('every night a backup is made and only the last 7 days are kept', async (t) => {
    // Midnight comes 3 seconds after the start, once
    const preload = `const { setTimeout } = globalThis; let done = false
      globalThis.setTimeout = (run, delay, ...args) => {
        const isMidnight = delay > 60000 && !done
        if (isMidnight) done = true
        return setTimeout(run, isMidnight ? 3000 : delay, ...args)
      }`
    const app = await startApp(t, { NODE_OPTIONS: `--import data:text/javascript,${encodeURIComponent(preload)}` })
    const name = (end) => `${path.basename(app.dbFile)}.backup-${end}`
    const old = ['01_00-00-00', '02_00-00-00', '03_00-00-00', '04_00-00-00', '05_00-00-00', '06_00-00-00', '07_00-00-00', '07_12-00-00', '08_00-00-00']
      .map((end) => name(`2026-01-${end}`))
    for (const file of old) fs.writeFileSync(path.join(path.dirname(app.dbFile), file), '')
    await registerAdmin(app)
    await new Promise((resolve) => setTimeout(resolve, 5000))
    const files = getBackupFiles(app)
    assert.deepEqual(files.slice(0, -1), old.slice(2)) // 6 days, one of them with 2 backups
    assert.ok(files.at(-1) > name('2026-02'))
  })
})
