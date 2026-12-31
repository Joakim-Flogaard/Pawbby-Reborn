import fs from 'fs'
import path from 'path'

/** The version of the latest release on GitHub. Errors are not cached, so the next check tries again. */
const getLatestVersion = defineCachedFunction(async (repository: string): Promise<string> => {
  const api = repository.replace('https://github.com/', 'https://api.github.com/repos/')
  const response = await fetch(`${api}/releases/latest`, {
    signal: AbortSignal.timeout(5000),
    headers: {
      'User-Agent': 'Pawbby-Reborn-Local-Server',
      'Cache-Control': 'no-cache'
    }
  })
  if (!response.ok) throw new Error(`GitHub answered with status ${response.status}`)

  const release = await response.json()
  if (!release.tag_name) throw new Error('No releases found on GitHub')
  // Extract version from tag (e.g. 'v0.5.5' -> '0.5.5')
  return release.tag_name.replace(/^v/, '')
}, {
  maxAge: 60 * 60, // Cache for 1 hour to prevent GitHub API rate limits
  swr: false, // Do not give an old answer first
  name: 'github-latest-release',
  getKey: () => 'latest'
})

/** Whether remote is strictly newer than local (e.g. 0.6.2 vs 0.5.0) */
const isNewer = (remote: string, local: string) => {
  const r = remote.split('.').map(Number)
  const l = local.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    if (r[i]! > l[i]!) return true
    if (r[i]! < l[i]!) return false
  }
  return false
}

export default defineEventHandler(async () => {
  const { version: localVersion, repository } = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf-8'))
  let remoteVersion: string
  try {
    remoteVersion = await getLatestVersion(repository)
  } catch (error) {
    console.error('[Update Checker] Error checking for updates:', error)
    throw createError({ statusCode: 502, statusMessage: 'Could not check for updates' })
  }

  return {
    updateAvailable: isNewer(remoteVersion, localVersion),
    localVersion,
    remoteVersion,
    // The app only tells that there is an update, and cannot install it, for example in Docker
    disabled: process.env.DISABLE_UPDATES === 'true'
  }
})
