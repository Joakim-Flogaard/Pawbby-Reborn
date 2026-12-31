import type { Pet, User } from '@prisma/client'
import prisma from './prisma'
import { formatNotificationWeight, getNotificationText } from './notificationText'
import { sendWebhook } from './webhook'

const HOUR = 3600 * 1000
const DAY = 24 * HOUR
const MAX_SILENCE = 10 * 60 * 1000 // The box answers every 5 minutes, so it was offline when nothing arrived for longer

/** The limits that can be set for a cat. An empty limit turns that check off. */
export const HEALTH_LIMITS = {
  noVisitHours: { min: 6, max: 96 },
  visitIncreasePercent: { min: 25, max: 500 },
  weightChangePercent: { min: 2, max: 50 }
}

export const HEALTH_ALERT_TYPES = ['health-no-visit', 'health-many-visits', 'health-weight'] as const

interface Alert {
  type: typeof HEALTH_ALERT_TYPES[number]
  message: string
  weight?: number
  details: Record<string, number>
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

const getVisits = (petId: string, from: number, to: number) => prisma.litterEvent.findMany({
  where: { petId, type: 'toileted', timestamp: { gte: new Date(from), lte: new Date(to) } },
  orderBy: { timestamp: 'desc' },
  select: { timestamp: true, weight: true, deviceId: true }
})

const wasReported = async (petId: string, type: Alert['type'], since: number) =>
  await prisma.litterEvent.count({ where: { petId, type, timestamp: { gte: new Date(since) } } }) > 0

/** How long a box was connected between two times, in milliseconds. */
async function getOnlineTime(deviceId: string, from: number, to: number): Promise<number> {
  const messages = await prisma.litterEvent.findMany({
    where: { deviceId, type: 'tuya-raw-data', timestamp: { gte: new Date(from), lte: new Date(to) } },
    orderBy: { timestamp: 'asc' },
    select: { timestamp: true }
  })
  let online = 0
  let previous = from
  for (const time of [...messages.map(({ timestamp }) => timestamp.getTime()), to]) {
    if (time - previous <= MAX_SILENCE) online += time - previous
    previous = time
  }
  return online
}

/** Time during which a box was offline does not count, because a visit could have been missed. */
async function checkNoVisit(pet: Pet, now: number, user: User | null): Promise<Alert | null> {
  if (!pet.noVisitHours) return null
  const last = await prisma.litterEvent.findFirst({ where: { petId: pet.id, type: 'toileted' }, orderBy: { timestamp: 'desc' } })
  if (!last) return null
  const since = last.timestamp.getTime()
  const limit = pet.noVisitHours * HOUR
  if (now - since < limit || await wasReported(pet.id, 'health-no-visit', since)) return null

  // The cat could have used any box that it used in the last month, so the one that was online the shortest counts.
  // Not a box that was already offline a day before the last visit, such as an old one: it would stop this alert.
  const recent = await getVisits(pet.id, since - 30 * DAY, now)
  const active = await prisma.litterEvent.groupBy({
    by: ['deviceId'],
    where: { type: 'tuya-raw-data', deviceId: { in: recent.flatMap(({ deviceId }) => deviceId ?? []) }, timestamp: { gte: new Date(since - DAY), lte: new Date(now) } }
  })
  const deviceIds = active.map(({ deviceId }) => deviceId!)
  const from = Math.max(since, now - 7 * DAY)
  const onlineTimes = await Promise.all(deviceIds.map((id) => getOnlineTime(id, from, now)))
  if (!onlineTimes.length || Math.min(...onlineTimes) < limit) return null

  const hours = Math.floor((now - since) / HOUR)
  // In any box: a cat that is not recognized could also have gone to another one
  const pets = await prisma.pet.findMany({ select: { id: true } })
  const unknown = await prisma.litterEvent.count({
    where: { type: 'toileted', timestamp: { gt: last.timestamp }, OR: [{ petId: null }, { petId: { notIn: pets.map(({ id }) => id) } }] }
  })
  const hint = unknown ? ` ${getNotificationText(user, 'noVisitUnknown', { name: pet.name, count: unknown })}` : ''
  return { type: 'health-no-visit', message: getNotificationText(user, 'noVisit', { name: pet.name, hours }) + hint, details: { hours } }
}

/** Compare the last 24 hours with the 14 days before, without the days that have no visits: the box may have been off. */
async function checkManyVisits(pet: Pet, now: number, user: User | null): Promise<Alert | null> {
  if (!pet.visitIncreasePercent || await wasReported(pet.id, 'health-many-visits', now - DAY)) return null
  const visits = await getVisits(pet.id, now - 15 * DAY, now)
  const ages = visits.map(({ timestamp }) => Math.floor((now - timestamp.getTime()) / DAY))
  const count = ages.filter((age) => age === 0).length
  const earlier = ages.filter((age) => age > 0)
  const days = new Set(earlier).size
  if (days < 5) return null

  const usual = earlier.length / days
  // One or two more visits are a large increase for a cat that usually goes twice a day, but not unusual
  if (count < usual * (1 + pet.visitIncreasePercent / 100) || count < usual + 3) return null
  const rounded = Math.round(usual * 10) / 10
  return {
    type: 'health-many-visits',
    message: getNotificationText(user, 'manyVisits', { name: pet.name, count, usual: rounded }),
    details: { count, usual: rounded }
  }
}

/** Compare the weight of the last visits with that of about a month ago. */
async function checkWeight(pet: Pet, now: number, user: User | null): Promise<Alert | null> {
  if (!pet.weightChangePercent || await wasReported(pet.id, 'health-weight', now - 14 * DAY)) return null
  const getWeights = async (from: number, to: number) =>
    (await getVisits(pet.id, from, to)).map(({ weight }) => weight ?? 0).filter((weight) => weight > 0)
  const recent = (await getWeights(now - 7 * DAY, now)).slice(0, 7)
  const earlier = await getWeights(now - 37 * DAY, now - 23 * DAY)
  if (recent.length < 5 || earlier.length < 5) return null

  const weight = median(recent)
  const fromWeight = median(earlier)
  const percent = Math.round(Math.abs(weight - fromWeight) / fromWeight * 1000) / 10
  if (percent < pet.weightChangePercent) return null
  return {
    type: 'health-weight',
    message: getNotificationText(user, weight < fromWeight ? 'weightLost' : 'weightGained', {
      name: pet.name, percent, from: formatNotificationWeight(user, fromWeight), weight: formatNotificationWeight(user, weight)
    }),
    weight,
    details: { fromWeight, percent }
  }
}

/** Check every cat that has health alerts turned on. New alerts are added to the timeline and sent to the webhook. */
export async function checkPetHealth(now = Date.now()) {
  const pets = await prisma.pet.findMany({ where: { healthAlerts: true } })
  if (!pets.length) return
  const user = await prisma.user.findFirst()

  for (const pet of pets) {
    const alerts = [await checkNoVisit(pet, now, user), await checkManyVisits(pet, now, user), await checkWeight(pet, now, user)]
    for (const alert of alerts) {
      if (!alert) continue
      // Shown on the timeline of the box that the cat used last
      const last = await prisma.litterEvent.findFirst({
        where: { petId: pet.id, type: 'toileted', deviceId: { not: null } },
        orderBy: { timestamp: 'desc' }
      })
      const { type, message, weight, details } = alert
      const event = await prisma.litterEvent.create({ data: { type, petId: pet.id, deviceId: last?.deviceId, weight, rawData: JSON.stringify(details) } })
      useNitroApp().hooks.callHook('pet:health-alert' as any, {
        ...details, type, petId: pet.id, pet: pet.name, weight, message: message.replaceAll('**', ''), timestamp: event.timestamp.toISOString()
      })
      if (user?.webhookUrl) {
        sendWebhook(user.webhookUrl, { content: message, text: message }, user.webhookTextOnly)
          .catch((e) => console.error('[Webhook Error]', e.message))
      }
    }
  }
}
