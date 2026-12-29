import { execFile } from 'child_process'
import { promisify } from 'util'
import fs from 'fs'
import os from 'os'
import path from 'path'

const execFilePromise = promisify(execFile)

// Simple in-memory mutex to prevent concurrent file generation/corruption
let isExporting = false

export default defineEventHandler(async (event) => {
  if (event.context.userRole !== 'ADMIN') {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden - Admins only' })
  }

  // Basic CSRF Protection: Ensure the request came from our own dashboard
  const referer = getHeader(event, 'referer') || ''
  const host = getHeader(event, 'host') || ''
  
  // If there's no referer or it doesn't match our host, reject it to prevent cross-site execution
  if (!referer || !referer.includes(host)) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden: Invalid Referer'
    })
  }

  if (isExporting) {
    throw createError({
      statusCode: 429,
      statusMessage: 'An export is already in progress. Please wait a moment and try again.'
    })
  }

  // The file has private data until the script is done, so use a folder that only this user can read
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pawbby-export-'))
  isExporting = true
  const cleanUp = () => {
    fs.rmSync(dir, { recursive: true, force: true })
    isExporting = false
  }

  try {
    const file = path.join(dir, 'share.db')
    await execFilePromise(process.execPath, ['scripts/anonymize.js', file])

    setHeader(event, 'Content-Disposition', 'attachment; filename="pawbby-share.db"')
    setHeader(event, 'Content-Type', 'application/x-sqlite3')

    const stream = fs.createReadStream(file)
    stream.on('close', cleanUp) // When the download finishes or fails
    event.node.res.on('close', () => stream.destroy()) // Also when the user cancels it
    return sendStream(event, stream)
  } catch (error) {
    cleanUp()
    console.error('[Anonymize] Error:', error)
    throw createError({
      statusCode: 500,
      statusMessage: 'Failed to export anonymized database'
    })
  }
})
