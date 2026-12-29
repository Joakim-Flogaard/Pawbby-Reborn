import assert from 'node:assert/strict'
import { suite, test } from 'node:test'
import { createBrowser, registerAdmin, startApp } from './helpers.js'
import { enableOidc, startProvider, useProvider } from './provider.js'

async function startGroupsApp(t, settings) {
  const app = await startApp(t)
  const provider = await startProvider(t)
  const admin = await registerAdmin(app)
  await enableOidc(app, admin, provider, { autoCreateUsers: true, ...settings })

  /** Log in as the provider's user with the given groups. */
  const login = async (groups) => {
    provider.user = { ...provider.user, groups }
    const browser = createBrowser(app.url)
    const { location } = await useProvider(browser)
    const { isAdmin, isAuthenticated } = (await browser.request('/api/auth/status')).data
    return { location, isAdmin, isAuthenticated, browser }
  }
  return { app, provider, admin, login }
}

suite('oidc groups', { concurrency: true }, () => {
  test('the admin group decides the role at every login', async (t) => {
    const { login } = await startGroupsApp(t, { adminGroup: 'pawbby-admins' })
    assert.equal((await login(['family'])).isAdmin, false)

    const session = await login(['family', 'pawbby-admins'])
    assert.equal(session.isAdmin, true)
    assert.equal((await session.browser.request('/api/users')).status, 200)

    // Losing the role also affects sessions that are already open
    assert.equal((await login(['family'])).isAdmin, false)
    assert.equal((await session.browser.request('/api/users')).status, 403)

    assert.equal((await login('pawbby-admins')).isAdmin, true) // A single group as text
    assert.equal((await login(undefined)).isAdmin, false)
    assert.equal((await login(['Pawbby-Admins', 'pawbby-admins-2'])).isAdmin, false)
  })

  test('roles are left alone without an admin group', async (t) => {
    const { app, login } = await startGroupsApp(t)
    assert.equal((await login(['admin', ''])).isAdmin, false)
    await app.db.execute("UPDATE User SET role = 'ADMIN'")
    assert.equal((await login([])).isAdmin, true)
  })

  test('only the allowed group and the admin group can log in', async (t) => {
    const { admin, login } = await startGroupsApp(t, { adminGroup: 'admins', allowedGroup: 'family' })
    for (const groups of [undefined, [], ['guests']]) {
      const { location, isAuthenticated } = await login(groups)
      assert.equal(location, '/login?sso=not_allowed')
      assert.equal(isAuthenticated, false)
    }
    assert.equal((await admin.request('/api/users')).data.length, 1) // Nobody was created

    assert.equal((await login(['family'])).location, '/')
    assert.equal((await login(['admins'])).isAdmin, true)
    assert.equal((await login(['guests'])).location, '/login?sso=not_allowed') // Also for existing users
  })

  test('the first account stays an admin and cannot be deleted', async (t) => {
    const { admin, provider, login } = await startGroupsApp(t, { adminGroup: 'admins' })
    assert.equal((await useProvider(admin, { link: true })).location, '/profile')
    assert.equal((await login([])).isAdmin, true)

    provider.user = { sub: 'user-2', name: 'Second', email: 'second@example.com' }
    const { browser, isAdmin } = await login(['admins'])
    assert.equal(isAdmin, true)
    const { data: users } = await browser.request('/api/users')
    assert.equal((await browser.request(`/api/users?id=${users[0].id}`, { method: 'DELETE' })).status, 400)
    assert.equal((await admin.request(`/api/users?id=${users[1].id}`, { method: 'DELETE' })).status, 200)
  })

  test('a user created while the clock was wrong is not the first account', async (t) => {
    const { app, admin, login } = await startGroupsApp(t, { adminGroup: 'admins' })
    await login([])
    const id = 'c0000000100000000000000000' // Sorts before the admin's ID
    await app.db.execute({ sql: "UPDATE User SET id = ? WHERE role = 'USER'", args: [id] })
    await app.db.execute({ sql: 'UPDATE UserIdentity SET userId = ?', args: [id] })

    assert.equal((await login([])).isAdmin, false)
    assert.equal((await admin.request(`/api/users?id=${id}`, { method: 'DELETE' })).status, 200)
  })

  test('groups can use another claim, and are requested when they have their own scope', async (t) => {
    const { app, provider, admin } = await startGroupsApp(t, { adminGroup: 'admins', groupsClaim: 'roles' })
    const getScope = async () => {
      const { location } = await createBrowser(app.url).request('/api/auth/oidc/login')
      return new URL(location).searchParams.get('scope')
    }
    assert.equal(await getScope(), 'openid profile email')
    provider.scopes = ['openid', 'groups']
    assert.equal(await getScope(), 'openid profile email groups')

    provider.user.roles = ['admins']
    const browser = createBrowser(app.url)
    await useProvider(browser)
    assert.equal((await browser.request('/api/auth/status')).data.isAdmin, true)

    // The client may not be allowed to use the scope, so only ask for it when it is needed
    await enableOidc(app, admin, provider)
    assert.equal(await getScope(), 'openid profile email')
  })
})
