import { spawn, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { createClient } from '@libsql/client'

export const SESSION_PASSWORD = 'session-password-for-automated-tests'
const WEB_DIR = path.resolve(import.meta.dirname, '..')

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

function removeDir(dir) {
  try {
    fs.rmSync(dir, { recursive: true, force: true })
  } catch {} // Windows can keep the database locked until this process exits
}

/** Create the database schema once per test file; every app starts with a copy. */
let schemaFile
function getSchemaFile() {
  if (!schemaFile) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pawbby-test-'))
    process.on('exit', () => removeDir(dir))
    schemaFile = path.join(dir, 'schema.db')
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'push'], {
      cwd: WEB_DIR,
      env: { ...process.env, DATABASE_URL: `file:${schemaFile}` },
      stdio: 'pipe'
    })
  }
  return schemaFile
}

/**
 * Start the built app (run `npm run build` first) with its own empty database.
 * It is stopped when test `t` ends. Use `env` to change its environment variables.
 */
export async function startApp(t, env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pawbby-test-'))
  const dbFile = path.join(dir, 'test.db')
  fs.copyFileSync(getSchemaFile(), dbFile)
  const port = await getFreePort()

  const server = spawn(process.execPath, ['.output/server/index.mjs'], {
    cwd: WEB_DIR,
    env: { ...process.env, DATABASE_URL: `file:${dbFile}`, HOST: '127.0.0.1', PORT: String(port), DISABLE_UPDATES: 'true', SESSION_PASSWORD, ...env },
    stdio: 'pipe'
  })
  let output = ''
  server.stdout.on('data', (data) => { output += data })
  server.stderr.on('data', (data) => { output += data })
  const exited = new Promise((resolve) => server.once('exit', resolve))

  const db = createClient({ url: `file:${dbFile}` })
  t.after(async () => {
    db.close()
    server.kill()
    await exited
    removeDir(dir)
  })

  await db.execute('PRAGMA busy_timeout = 5000') // Wait while the app is writing

  const url = `http://127.0.0.1:${port}`
  for (let i = 0; i < 300 && server.exitCode === null; i++) {
    const res = await fetch(`${url}/api/auth/status`).catch(() => null)
    if (res?.ok) return { url, db, dbFile }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`The app did not start. Did you run "npm run build"?\n${output}`)
}

/** A minimal browser: keeps cookies and does not follow redirects. */
export function createBrowser(baseUrl) {
  const cookies = new Map()

  const request = async (target, { method = 'GET', body } = {}) => {
    const res = await fetch(new URL(target, baseUrl), {
      method,
      redirect: 'manual',
      headers: {
        cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; '),
        ...(body && { 'content-type': 'application/json' })
      },
      body: body && JSON.stringify(body)
    })
    for (const cookie of res.headers.getSetCookie()) {
      const [, name, value] = cookie.match(/^([^=]+)=([^;]*)/)
      if (value && !/max-age=0/i.test(cookie)) cookies.set(name, value)
      else cookies.delete(name)
    }
    const text = await res.text()
    let data = text
    try {
      data = JSON.parse(text)
    } catch {}
    return { status: res.status, location: res.headers.get('location'), cookies: res.headers.getSetCookie(), data }
  }

  return { request, cookies }
}

export const ADMIN = { name: 'Admin', email: 'admin@example.com', password: 'admin-password' }

/** Create the first account and return a browser that is logged in with it. */
export async function registerAdmin(app) {
  const browser = createBrowser(app.url)
  const { status, data } = await browser.request('/api/auth/setup', { method: 'POST', body: ADMIN })
  if (status !== 200) throw new Error(`Setup failed: ${JSON.stringify(data)}`)
  return browser
}
