import fs from 'node:fs'
import { getBackupFile } from '../../utils/backups'

export default defineEventHandler(async (event) => {
  if (event.context.userRole !== 'ADMIN') {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden - Admins only' })
  }
  const { name } = getQuery(event)
  const file = await fs.promises.open(getBackupFile(String(name)))
  const { size } = await file.stat()
  setHeaders(event, {
    'Content-Type': 'application/vnd.sqlite3',
    'Content-Length': size,
    'Content-Disposition': `attachment; filename="${encodeURIComponent(String(name))}"`,
    'Cache-Control': 'no-store' // It has keys and password hashes
  })
  const stream = file.createReadStream()
  event.node.res.on('close', () => stream.destroy()) // Also when the user cancels it
  return sendStream(event, stream)
})
