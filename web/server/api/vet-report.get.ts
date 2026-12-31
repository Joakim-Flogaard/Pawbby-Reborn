import { HEALTH_ALERT_TYPES } from '../utils/petHealth'
import prisma from '../utils/prisma'

const DAY = 24 * 3600 * 1000
const PERIODS = [91, 182, 365]

const average = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null

/** The local date as YYYY-MM-DD. */
function createDateFormat(timeZone: string): Intl.DateTimeFormat {
  const options = { year: 'numeric', month: '2-digit', day: '2-digit' } as const
  try {
    return new Intl.DateTimeFormat('en-CA', { ...options, timeZone })
  } catch {
    return new Intl.DateTimeFormat('en-CA', { ...options, timeZone: 'UTC' })
  }
}

/** The first day of the week (from Monday) or month of a date. */
function getStart(date: string, byWeek: boolean): string {
  if (!byWeek) return `${date.slice(0, 7)}-01`
  const time = Date.parse(date)
  return new Date(time - (new Date(time).getUTCDay() + 6) % 7 * DAY).toISOString().slice(0, 10)
}

/** What a vet wants to know about a cat: its weight, how often it went, health alerts and earlier visits. */
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const days = Number(query.days)
  if (!PERIODS.includes(days)) throw createError({ statusCode: 400, statusMessage: 'Invalid number of days' })
  const pet = await prisma.pet.findUnique({
    where: { id: String(query.petId || '') },
    select: { id: true, name: true, birthDate: true, vetVisits: { orderBy: [{ date: 'desc' }, { id: 'desc' }] } }
  })
  if (!pet) throw createError({ statusCode: 404, statusMessage: 'Pet not found' })

  const user = await prisma.user.findFirst()
  const dateFormat = createDateFormat(user?.timezone || 'UTC')
  const from = new Date(Date.now() - days * DAY)
  const events = await prisma.litterEvent.findMany({
    where: { petId: pet.id, type: { in: ['toileted', ...HEALTH_ALERT_TYPES] }, timestamp: { gte: from } },
    orderBy: { timestamp: 'asc' },
    select: { type: true, timestamp: true, weight: true, duration: true, rawData: true }
  })

  const visits = events.filter(({ type }) => type === 'toileted')
    .map((visit) => ({ ...visit, date: dateFormat.format(visit.timestamp) }))
  const summarize = (part: typeof visits) => ({
    visits: part.length,
    // Without the days that have no visits: the box may have been off
    visitsPerDay: part.length ? part.length / new Set(part.map(({ date }) => date)).size : null,
    weight: average(part.flatMap(({ weight }) => weight && weight > 0 ? [weight] : [])),
    duration: average(part.flatMap(({ duration }) => duration && duration > 0 ? [duration] : []))
  })
  const byWeek = days === PERIODS[0]
  const starts = [...new Set(visits.map(({ date }) => getStart(date, byWeek)))]

  const { vetVisits, ...info } = pet
  return {
    pet: info,
    from: dateFormat.format(from),
    to: dateFormat.format(new Date()),
    byWeek,
    total: summarize(visits),
    periods: starts.map((start) => ({ start, ...summarize(visits.filter(({ date }) => getStart(date, byWeek) === start)) })),
    alerts: events.filter(({ type }) => type !== 'toileted').map(({ type, timestamp, weight, rawData }) => ({
      type, date: dateFormat.format(timestamp), weight, details: JSON.parse(rawData || '{}')
    })),
    vetVisits
  }
})
