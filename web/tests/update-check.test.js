import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import { test } from 'node:test'
import { registerAdmin, startApp } from './helpers.js'

// Runs inside the app: sends requests for GitHub to the test
const PRELOAD = `
  const realFetch = globalThis.fetch
  globalThis.fetch = (url, options) => realFetch(String(url).replace('https://api.github.com', process.env.GITHUB_URL), options)`

async function start(t, env) {
  const github = { status: 200, tag: 'v999.0.0', requests: [] }
  const server = http.createServer((req, res) => {
    github.requests.push(req.url)
    res.writeHead(github.status, { 'content-type': 'application/json' }).end(JSON.stringify({ tag_name: github.tag }))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const app = await startApp(t, {
    NODE_OPTIONS: `--import data:text/javascript,${encodeURIComponent(PRELOAD)}`,
    GITHUB_URL: `http://127.0.0.1:${server.address().port}`,
    ...env
  })
  const admin = await registerAdmin(app)
  return { github, admin, check: () => admin.request('/api/update') }
}

test('an installation that cannot update itself still tells about a new version', async (t) => {
  const { github, admin, check } = await start(t, { DISABLE_UPDATES: 'true' })

  // A failed check is not the same as no update, and is tried again
  github.status = 500
  assert.equal((await check()).status, 502)
  github.status = 200
  const { data } = await check()
  assert.deepEqual([data.updateAvailable, data.remoteVersion, data.disabled], [true, '999.0.0', true])

  // GitHub is not asked again for an hour
  await check()
  const { repository } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  const url = `${repository.replace('https://github.com', '/repos')}/releases/latest`
  assert.deepEqual(github.requests, [url, url])
  assert.equal((await admin.request('/api/update', { method: 'POST', body: {} })).status, 403)
})

test('there is no update when this is the latest version', async (t) => {
  const { github, check } = await start(t, { DISABLE_UPDATES: 'false' })
  github.tag = 'v0.9.9'
  const { data } = await check()
  assert.deepEqual([data.updateAvailable, data.disabled], [false, false])
})
