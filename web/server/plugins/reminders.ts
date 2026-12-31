import prisma from '../utils/prisma'
import { countVisitsSinceDeepClean } from '../utils/deepClean'
import { getNotificationText, type NotificationKey } from '../utils/notificationText'
import { sendWebhook } from '../utils/webhook'

const DAY = 24 * 3600 * 1000
const REMIND_DAYS = 3
const MAX_ATTEMPTS = 6 // Once per check, so for about an hour

interface Reminder {
  deviceId: string
  type: 'deodorizer-low' | 'deodorizer-empty' | 'deep-clean-due'
  since: Date // Report it once after this moment
  rawData?: string // And once for each of these
  text: NotificationKey
  values: Record<string, string | number>
}

/** How often sending was tried, for the messages that still have to be sent. A restart of the app forgets these. */
const unsent = new Map<string, number>()

async function remind({ deviceId, type, since, rawData, text, values }: Reminder) {
  const reported = await prisma.litterEvent.count({ where: { deviceId, type, rawData, timestamp: { gte: since } } })
  const key = `${deviceId} ${type}`
  if (!reported) {
    const event = await prisma.litterEvent.create({ data: { type, deviceId, rawData } })
    useNitroApp().hooks.callHook('device:event' as any, { deviceId, type, timestamp: event.timestamp.toISOString() })
    unsent.set(key, 0)
  }
  const attempts = unsent.get(key)
  if (attempts === undefined) return
  unsent.delete(key)

  const user = await prisma.user.findFirst()
  if (!user?.webhookUrl || !user.notifyPushError) return
  const message = getNotificationText(user, text, values)
  sendWebhook(user.webhookUrl, { content: message, text: message }, user.webhookTextOnly)
    .catch((e) => {
      console.error('[Webhook Error]', e.message)
      if (attempts + 1 < MAX_ATTEMPTS) unsent.set(key, attempts + 1)
    })
}

/** Report a deodorizing pod that is almost used up, and one that is, each once per pod. */
async function checkDeodorizers() {
  const devices = await prisma.device.findMany({ where: { deodorizerLastReset: { not: null } } })
  for (const { id, name, deodorizerLastReset, deodorizerDuration } of devices) {
    const timeLeft = deodorizerLastReset!.getTime() + deodorizerDuration * DAY - Date.now()
    if (timeLeft > REMIND_DAYS * DAY) continue
    const days = Math.ceil(timeLeft / DAY)
    await remind({
      deviceId: id,
      type: timeLeft > 0 ? 'deodorizer-low' : 'deodorizer-empty',
      since: deodorizerLastReset!,
      text: timeLeft <= 0 ? 'podEmpty' : days === 1 ? 'podLastDay' : 'podLow',
      values: { name, days }
    })
  }
}

/** Report once that a box was used often enough for a deep clean, and again when the number is changed. */
async function checkDeepCleans() {
  const devices = await prisma.device.findMany({ where: { deepCleanVisits: { not: null }, deepCleanedAt: { not: null } } })
  for (const device of devices) {
    const { id, name, deepCleanVisits, deepCleanedAt } = device
    const count = await countVisitsSinceDeepClean(device)
    if (count === null || count < deepCleanVisits!) continue
    await remind({
      deviceId: id,
      type: 'deep-clean-due',
      since: deepCleanedAt!,
      rawData: JSON.stringify({ count: deepCleanVisits }),
      text: 'deepClean',
      values: { name, count }
    })
  }
}

export default defineNitroPlugin((nitroApp) => {
  // One check at a time, or two could report the same thing
  let queue = Promise.resolve()
  const check = () => {
    queue = queue.then(checkDeodorizers).then(checkDeepCleans).catch((e) => console.error('[Reminders] Check failed:', e?.message || e))
    return queue
  }

  setInterval(check, 10 * 60 * 1000)
  setTimeout(check, 60 * 1000)
  nitroApp.hooks.hook('reminders:check' as any, check)
})
