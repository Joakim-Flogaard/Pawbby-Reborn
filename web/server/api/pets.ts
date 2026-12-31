import prisma from '../utils/prisma'
import { HEALTH_LIMITS } from '../utils/petHealth'

/** The limits in a request that are allowed. Missing ones stay as they are. */
function readHealthLimits(body: any) {
  return Object.fromEntries(Object.entries(HEALTH_LIMITS).map(([key, { min, max }]) => {
    const value = body[key] === '' ? null : body[key]
    if (value !== undefined && value !== null && (!Number.isInteger(value) || value < min || value > max)) {
      throw createError({ statusCode: 400, statusMessage: `${key} must be a whole number from ${min} to ${max}` })
    }
    return [key, value]
  }))
}

// Refresh MQTT/HA entities (cats map to Home Assistant devices) after a change.
const refreshMqtt = () => useNitroApp().hooks.callHook('mqtt:refresh' as any)

export default defineEventHandler(async (event) => {
  const method = event.method

  if (method === 'GET') {
    return await prisma.pet.findMany()
  }

  if (method === 'POST') {
    const body = await readBody(event)
    const { name, birthDate, weight, imageBase64, healthAlerts } = body
    const safeData = { name, birthDate, weight, imageBase64, healthAlerts, ...readHealthLimits(body) }

    const result = body.id
      ? await prisma.pet.update({ where: { id: body.id }, data: safeData })
      : await prisma.pet.create({ data: safeData })
    await refreshMqtt()
    if (result.healthAlerts) await useNitroApp().hooks.callHook('health:check' as any)
    return result
  }

  if (method === 'DELETE') {

    const query = getQuery(event)
    if (query.id) {
      await prisma.pet.delete({ where: { id: String(query.id) } })
      await refreshMqtt()
    }
    return { success: true }
  }
})
