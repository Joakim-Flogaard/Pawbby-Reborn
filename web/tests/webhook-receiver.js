import http from 'node:http'

// The app refuses local addresses, so it sends to this one (reserved for documentation), and its requests are redirected here.
// The name "rebinding.test" has an allowed and a refused address when it is checked, and only the refused one after that.
// Looking up "silent.test" never ends, and "discord.com" is never contacted.
export const ADDRESS = 'http://192.0.2.1'
const PRELOAD = `
  import dns from 'node:dns'
  import http from 'node:http'
  import { syncBuiltinESMExports } from 'node:module'
  const { fetch } = globalThis, { request } = http, { lookup } = dns, check = dns.promises.lookup
  const redirect = (url) => String(url).replace('${ADDRESS}', 'http://127.0.0.1')
  globalThis.fetch = (url, options) => fetch(redirect(url), options)
  http.request = (url, ...args) => request(redirect(url), ...args)
  dns.promises.lookup = async (name, options) => {
    if (name === 'rebinding.test') return [{ address: '127.0.0.1', family: 4 }, { address: '192.0.2.1', family: 4 }]
    if (name === 'silent.test') return new Promise(() => {})
    if (name === 'discord.com') throw new Error('Looked up discord.com')
    return check(name, options)
  }
  dns.lookup = (name, ...args) => lookup(name === 'rebinding.test' ? '127.0.0.1' : name, ...args)
  syncBuiltinESMExports()`
export const APP_ENV = { NODE_OPTIONS: `--import data:text/javascript,${encodeURIComponent(PRELOAD)}` }

/** Start a server that keeps what it receives. */
export async function startReceiver(t, status = 200, headers = {}) {
  const received = []
  const server = http.createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req.setEncoding('utf8')) body += chunk
    received.push({ type: req.headers['content-type'], body })
    res.writeHead(status, headers).end()
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const { port } = server.address()
  return { url: `${ADDRESS}:${port}/topic`, port, received }
}
