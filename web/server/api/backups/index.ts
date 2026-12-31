import { createBackup, listBackups } from '../../utils/backups'

export default defineEventHandler(async (event) => {
  if (event.context.userRole !== 'ADMIN') {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden - Admins only' })
  }
  if (event.method === 'POST') await createBackup()
  return { backups: listBackups() }
})
