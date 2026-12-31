import prisma from './prisma'

const DAY = 24 * 3600 * 1000
const BATCH = 1000

// Texts of the raw messages that computeDeviceState and the Tuya listener look for. The latest message with each of
// these is kept, because it can be the only one that tells the current state of the box.
const STATE_TEXTS = [
  '"collect_full"', '"collect_normal"', '"cat_litter_little"', '"cat_litter_eno',
  '"103"', '"112"', '"114"', '"115"', '"116"'
]

const findLatest = (deviceId: string, text?: string) => prisma.litterEvent.findFirst({
  where: { deviceId, type: 'tuya-raw-data', ...(text && { rawData: { contains: text } }) },
  orderBy: { timestamp: 'desc' },
  select: { id: true }
})

/** Delete raw messages that are older than a number of days, except those that tell the current state of a box. */
export async function deleteOldRawMessages(days: number): Promise<number> {
  const before = new Date(Date.now() - days * DAY)
  const devices = await prisma.device.findMany({ select: { id: true } })
  const latest = await Promise.all(devices.flatMap(({ id }) => [undefined, ...STATE_TEXTS].map((text) => findLatest(id, text))))
  const keep = [...new Set(latest.flatMap((message) => message ? [message.id] : []))]

  // In small steps, so the app can do other work in between
  let deleted = 0
  while (true) {
    const messages = await prisma.litterEvent.findMany({
      where: { type: 'tuya-raw-data', timestamp: { lt: before }, id: { notIn: keep } },
      select: { id: true },
      take: BATCH
    })
    if (!messages.length) return deleted
    deleted += (await prisma.litterEvent.deleteMany({ where: { id: { in: messages.map(({ id }) => id) } } })).count
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}
