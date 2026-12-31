import type { Device } from '@prisma/client'
import prisma from './prisma'

/** How often a box was used since its last deep clean, or null when this is turned off. */
export async function countVisitsSinceDeepClean({ id, deepCleanVisits, deepCleanedAt }: Device): Promise<number | null> {
  if (!deepCleanVisits || !deepCleanedAt) return null
  return await prisma.litterEvent.count({ where: { deviceId: id, type: 'toileted', timestamp: { gte: deepCleanedAt } } })
}
