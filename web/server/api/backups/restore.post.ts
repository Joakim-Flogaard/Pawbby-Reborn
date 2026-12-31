import { restoreBackup } from '../../utils/backups'

export default defineEventHandler(async (event) => {
  if (event.context.userRole !== 'ADMIN') {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden - Admins only' })
  }
  const { name } = await readBody(event) ?? {}
  await restoreBackup(String(name))

  // Use the restored litter boxes and settings
  const { hooks } = useNitroApp()
  await hooks.callHook('tuya:restart' as any)
  await hooks.callHook('mqtt:restart' as any)
  return { success: true }
})
