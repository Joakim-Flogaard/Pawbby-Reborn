import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'

const WEB_DIR = path.resolve(import.meta.dirname, '..')
const read = (file) => fs.readFileSync(path.join(WEB_DIR, file), 'utf8')
const flatten = (texts, prefix = '') => Object.entries(texts).flatMap(([key, value]) =>
  typeof value === 'object' ? flatten(value, `${prefix}${key}.`) : [[prefix + key, value]])

const locales = Object.fromEntries(fs.readdirSync(path.join(WEB_DIR, 'i18n/locales')).map((file) =>
  [path.parse(file).name, new Map(flatten(JSON.parse(read(`i18n/locales/${file}`))))]))
const sources = (dir) => fs.readdirSync(path.join(WEB_DIR, dir), { recursive: true })
  .filter((file) => /\.(vue|ts)$/.test(file)).map((file) => read(path.join(dir, file))).join('\n')

test('every language has the same texts, with the same placeholders, code, links and layout', () => {
  const parts = (text) => [...text.matchAll(/\{\w+\}|`[^`]+`|\]\([^)]+\)|\[\w+\](?!\()|\*+|\n/g)].map(([part]) => part).sort()
  for (const [locale, texts] of Object.entries(locales)) {
    assert.deepEqual([...texts.keys()].sort(), [...locales.en.keys()].sort(), locale)
    for (const [key, text] of texts) {
      assert.ok(text.trim(), `${locale}: ${key} is empty`)
      assert.deepEqual(parts(text), parts(locales.en.get(key)), `${locale}: ${key}`)
    }
  }
})

test('every text that the app uses exists', () => {
  const used = [...sources('app').matchAll(/\bt\('([\w.-]+)'[,)]/g)].map(([, key]) => key)
  assert.ok(used.length > 300)
  assert.deepEqual(used.filter((key) => !locales.en.has(key)), [])
})

test('the errors that pages show are translated', () => {
  const [, map] = read('app/composables/useErrorText.ts').match(/ERROR_KEYS.*?= \{(.*?)\n\}/s)
  const keys = Object.fromEntries([...map.matchAll(/'(.+)': '(\w+)'/g)].map(([, message, key]) => [message, key]))
  for (const key of Object.values(keys)) assert.ok(locales.en.has(`errors.${key}`), key)

  // The server files behind the pages that show the reason of an error
  const files = ['auth/login.post', 'auth/password.post', 'auth/setup.post', 'device-settings.post', 'mqtt/test.post',
    'oidc/config', 'oidc/link', 'oidc/test.post', 'setup/tuya/qr.post', 'setup/tuya/status.get', 'users']
  const messages = files.flatMap((file) => [...read(`server/api/${file}.ts`).matchAll(/(?:statusMessage|error): .*?'([A-Z][^'\n]+)'/g)].map(([, message]) => message))
  assert.ok(messages.length > 25)
  assert.deepEqual(messages.filter((message) => !keys[message]), [])
})
