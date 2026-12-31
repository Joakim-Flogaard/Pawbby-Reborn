import prisma from '../utils/prisma'
import { sendWebhook } from '../utils/webhook'

const DAY = 24 * 3600 * 1000
const REMIND_DAYS = 3

/** Report a deodorizing pod that is almost used up, and one that is, each once per pod. */
async function checkDeodorizers() {
  const devices = await prisma.device.findMany({ where: { deodorizerLastReset: { not: null } } })
  for (const { id, name, deodorizerLastReset, deodorizerDuration } of devices) {
    const timeLeft = deodorizerLastReset!.getTime() + deodorizerDuration * DAY - Date.now()
    if (timeLeft > REMIND_DAYS * DAY) continue

    const type = timeLeft > 0 ? 'deodorizer-low' : 'deodorizer-empty'
    const reported = await prisma.litterEvent.count({ where: { deviceId: id, type, timestamp: { gte: deodorizerLastReset! } } })
    if (reported) continue

    const event = await prisma.litterEvent.create({ data: { type, deviceId: id } })
    useNitroApp().hooks.callHook('device:event' as any, { deviceId: id, type, timestamp: event.timestamp.toISOString() })

    const user = await prisma.user.findFirst()
    if (!user?.webhookUrl || !user.notifyPushError) continue
    const days = Math.ceil(timeLeft / DAY)
    const message = timeLeft > 0
      ? `🌸 The deodorizing pod of **${name}** runs out in ${days} ${days === 1 ? 'day' : 'days'}.`
      : `🌸 The deodorizing pod of **${name}** has run out. Replace it and reset its counter.`
    sendWebhook(user.webhookUrl, { content: message, text: message }, user.webhookTextOnly)
      .catch((e) => console.error('[Webhook Error]', e.message))
  }
}

export default defineNitroPlugin((nitroApp) => {
  // One check at a time, or two could report the same pod
  let queue = Promise.resolve()
  const check = () => {
    queue = queue.then(checkDeodorizers).catch((e) => console.error('[Deodorizer] Check failed:', e?.message || e))
    return queue
  }

  setInterval(check, 10 * 60 * 1000)
  setTimeout(check, 60 * 1000)
  nitroApp.hooks.hook('deodorizer:check' as any, check)
})
