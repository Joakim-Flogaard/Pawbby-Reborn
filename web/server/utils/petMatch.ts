import prisma from './prisma'

const MAX_DIFFERENCE = 0.3 // kg between a visit and the weight of the cat
const MIN_LEAD = 0.05 // kg that the best match must be closer than the next cat, or it is a guess
const RECENT_VISITS = 5
const MIN_VISITS = 3 // With fewer visits, one wrong weight could change the typical weight

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

/** The median weight of the latest visits of a cat, or null when there are too few. */
async function getTypicalWeight(petId: string): Promise<number | null> {
  const visits = await prisma.litterEvent.findMany({
    where: { petId, type: 'toileted', weight: { gt: 0 } },
    orderBy: { timestamp: 'desc' },
    take: RECENT_VISITS,
    select: { weight: true }
  })
  return visits.length < MIN_VISITS ? null : median(visits.map((visit) => visit.weight!))
}

function findClosest<T extends { matchWeight: number }>(cats: T[], weight: number): T | null | undefined {
  const [best, next] = cats
    .map((cat) => ({ cat, difference: Math.abs(cat.matchWeight - weight) }))
    .filter(({ difference }) => difference <= MAX_DIFFERENCE)
    .sort((a, b) => a.difference - b.difference)
  if (!best) return undefined
  return next && next.difference - best.difference < MIN_LEAD ? null : best.cat
}

/**
 * Find the cat that a visit belongs to by its weight in kg. Cats are compared by what they weighed on their latest
 * visits, so they are still recognized after they slowly gain or lose weight. When that matches no cat, the weights
 * in the profiles are used, so changing a profile also works. Returns null when no cat, or more than one, fits.
 */
export async function findPetByWeight(weight: number) {
  if (!(weight > 0)) return null
  const pets = await prisma.pet.findMany()
  const cats = await Promise.all(pets.map(async (pet) => ({ pet, matchWeight: await getTypicalWeight(pet.id) ?? pet.weight })))
  let match = findClosest(cats, weight)
  if (match === undefined) match = findClosest(pets.map((pet) => ({ pet, matchWeight: pet.weight })), weight)
  return match?.pet ?? null
}
