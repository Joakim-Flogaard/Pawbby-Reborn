import prisma from '../utils/prisma'

const DAY = 24 * 3600 * 1000
const MAX_LENGTH = { reason: 200, notes: 5000 }

const invalid = (field: string) => createError({ statusCode: 400, statusMessage: `Invalid ${field}` })

function readDate(date: unknown): string {
  const time = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date) : NaN
  // It can already be tomorrow where the user is. Dates such as February 30 would become another day
  if (!(time <= Date.now() + DAY) || date < '1980' || new Date(time).toISOString().slice(0, 10) !== date) throw invalid('date')
  return date as string
}

function readWeight(weight: unknown): number | null {
  if (weight === null || weight === undefined || weight === '') return null
  if (typeof weight !== 'number' || !(weight > 0 && weight <= 50)) throw invalid('weight')
  return weight
}

function readText(field: keyof typeof MAX_LENGTH, text: unknown): string | null {
  if (text === null || text === undefined) return null
  if (typeof text !== 'string' || text.length > MAX_LENGTH[field]) throw invalid(field)
  return text.trim() || null
}

/** The average weight per week on the litter boxes, to compare with the vet. */
async function getBoxWeights(petId: string) {
  const events = await prisma.litterEvent.findMany({
    where: { petId, type: 'toileted', weight: { gt: 0 } },
    orderBy: { timestamp: 'asc' },
    select: { timestamp: true, weight: true }
  })
  const weeks = new Map<number, number[]>()
  for (const { timestamp, weight } of events) {
    const week = Math.floor(timestamp.getTime() / (7 * DAY))
    if (!weeks.has(week)) weeks.set(week, [])
    weeks.get(week)!.push(weight!)
  }
  return [...weeks].map(([week, weights]) => ({
    date: new Date(Math.min((week + 0.5) * 7 * DAY, Date.now())).toISOString().slice(0, 10),
    weight: weights.reduce((sum, weight) => sum + weight, 0) / weights.length
  }))
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event)

  if (event.method === 'GET') {
    const petId = String(query.petId || '')
    const visits = await prisma.vetVisit.findMany({ where: { petId }, orderBy: [{ date: 'desc' }, { id: 'desc' }] })
    return { visits, boxWeights: await getBoxWeights(petId) }
  }

  if (event.method === 'POST') {
    const body = await readBody(event) || {}
    const data = {
      date: readDate(body.date),
      weight: readWeight(body.weight),
      reason: readText('reason', body.reason),
      notes: readText('notes', body.notes)
    }
    if (body.id) {
      const id = String(body.id)
      const { count } = await prisma.vetVisit.updateMany({ where: { id }, data })
      if (!count) throw createError({ statusCode: 404, statusMessage: 'Vet visit not found' })
      return await prisma.vetVisit.findUnique({ where: { id } })
    }
    const pet = await prisma.pet.findUnique({ where: { id: String(body.petId || '') } })
    if (!pet) throw createError({ statusCode: 404, statusMessage: 'Pet not found' })
    return await prisma.vetVisit.create({ data: { ...data, petId: pet.id } })
  }

  if (event.method === 'DELETE') {
    await prisma.vetVisit.deleteMany({ where: { id: String(query.id || '') } })
    return { success: true }
  }

  throw createError({ statusCode: 405, statusMessage: 'Method not allowed' })
})
