import assert from 'node:assert/strict'
import { suite, test } from 'node:test'
import { ADMIN, createBrowser, registerAdmin, startApp } from './helpers.js'

suite('auth', { concurrency: true }, () => {
  test('password login, logout and protected endpoints', async (t) => {
    const app = await startApp(t)
    await registerAdmin(app)
    const browser = createBrowser(app.url)

    assert.equal((await browser.request('/api/pets')).status, 401)
    assert.equal((await browser.request('/api/auth/login', { method: 'POST', body: { ...ADMIN, password: 'wrong' } })).status, 401)

    const login = await browser.request('/api/auth/login', { method: 'POST', body: ADMIN })
    assert.equal(login.status, 200)
    assert.match(login.cookies.join('\n'), /^h3=.*SameSite=Lax/im)
    assert.equal((await browser.request('/api/pets')).status, 200)
    assert.equal((await browser.request('/api/auth/status')).data.isAdmin, true)

    await browser.request('/api/auth/logout', { method: 'POST', body: {} })
    assert.equal((await browser.request('/api/pets')).status, 401)
  })

  test('role changes and deleted accounts take effect without a new login', async (t) => {
    const app = await startApp(t)
    const admin = await registerAdmin(app)
    const member = { name: 'Member', email: 'member@example.com', password: 'member-password' }
    await admin.request('/api/users', { method: 'POST', body: member })

    const browser = createBrowser(app.url)
    await browser.request('/api/auth/login', { method: 'POST', body: member })
    assert.equal((await browser.request('/api/users')).status, 403)

    await app.db.execute({ sql: 'UPDATE User SET role = ? WHERE email = ?', args: ['ADMIN', member.email] })
    assert.equal((await browser.request('/api/users')).status, 200)
    assert.equal((await browser.request('/api/auth/status')).data.isAdmin, true)

    await app.db.execute({ sql: 'DELETE FROM User WHERE email = ?', args: [member.email] })
    assert.equal((await browser.request('/api/users')).status, 401)
  })

  test('a changed password works for the next login', async (t) => {
    const app = await startApp(t)
    const admin = await registerAdmin(app)
    const newPassword = 'new-password'
    const change = (currentPassword) => admin.request('/api/auth/password', { method: 'POST', body: { currentPassword, newPassword } })
    assert.equal((await change('wrong')).status, 403)
    assert.equal((await change(ADMIN.password)).status, 200)

    const browser = createBrowser(app.url)
    assert.equal((await browser.request('/api/auth/login', { method: 'POST', body: { ...ADMIN, password: newPassword } })).status, 200)
  })

  test('the "set password" upgrade flow claims the account when nobody has a password', async (t) => {
    const app = await startApp(t)
    await app.db.execute("INSERT INTO User (id, name, email) VALUES ('1', 'Legacy', 'legacy@example.com')")
    const browser = createBrowser(app.url)

    const { data } = await browser.request('/api/auth/status')
    assert.equal(data.hasPassword, false)
    assert.equal(data.legacyEmail, 'legacy@example.com')

    assert.equal((await browser.request('/api/auth/setup', { method: 'POST', body: ADMIN })).status, 200)
    assert.equal((await browser.request('/api/auth/status')).data.isAdmin, true)
  })

  test('an account without a password cannot be claimed when another account has one', async (t) => {
    const app = await startApp(t)
    // Both orders, because the flow used to look only at the first account
    await app.db.execute("INSERT INTO User (id, name, email) VALUES ('0', 'First', 'first@example.com')")
    await app.db.execute("INSERT INTO User (id, name, email, passwordHash, role) VALUES ('1', 'Admin', 'admin@example.com', 'salt:hash', 'ADMIN')")
    await app.db.execute("INSERT INTO User (id, name, email) VALUES ('2', 'Last', 'last@example.com')")
    const browser = createBrowser(app.url)

    const { data } = await browser.request('/api/auth/status')
    assert.equal(data.hasPassword, true)
    assert.equal(data.legacyEmail, null)
    assert.equal((await browser.request('/api/auth/setup', { method: 'POST', body: { ...ADMIN, email: 'x@example.com' } })).status, 403)
  })
})
