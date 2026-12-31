import prisma from '../utils/prisma'

export default defineEventHandler(async (event) => {
  const method = event.method

  if (method === 'POST') {
    const body = await readBody(event)
    const newEvent = await prisma.litterEvent.create({
      data: {
        deviceId: body.deviceId,
        type: body.type,
        rawData: body.rawData,
        petId: body.petId
      }
    })
    return { success: true, event: newEvent }
  }

  if (method === 'PUT') {
    const body = await readBody(event)
    if (!body.id || body.petId === undefined) {
      return { success: false, error: 'Missing id or petId' }
    }
    const updatedEvent = await prisma.litterEvent.update({
      where: { id: body.id },
      data: { petId: body.petId }
    })
    return { success: true, event: updatedEvent }
  }

  const query = getQuery(event)
  const deviceId = query.deviceId as string

  if (!deviceId) return { events: [] }

  const dbEvents = await prisma.litterEvent.findMany({
    where: { 
      deviceId,
      type: { not: 'tuya-raw-data' }
    },
    orderBy: { timestamp: 'desc' }
  })

  const pets = await prisma.pet.findMany()
  const user = await prisma.user.findFirst()
  const isLbs = user?.weightUnit === 'lb'

  const formatWeight = (w: number) => {
    if (isLbs) {
      return (w * 2.20462).toFixed(1) + 'lbs'
    }
    return w.toFixed(1) + 'kg'
  }

  const mappedLogs = dbEvents.map(e => {
    // The page describes the event in the user's language
    let details: any = null
    if ((e.type === 'reset-deodorizer' || e.type === 'settings-changed' || e.type.startsWith('health-')) && e.rawData) {
      try {
        details = JSON.parse(e.rawData)
        if (details.fromWeight) details.from = formatWeight(details.fromWeight)
      } catch (err) {}
    }

    const timeZone = user?.timezone || 'UTC'
    let timestampStr = ''
    let localDateStr = ''
    try {
      timestampStr = new Date(e.timestamp).toLocaleString('en-US', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone })
      const formatter = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
      localDateStr = formatter.format(new Date(e.timestamp))
    } catch (err) {
      // Fallback if invalid timezone string
      timestampStr = new Date(e.timestamp).toLocaleString('en-US', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
      localDateStr = e.timestamp.toISOString().split('T')[0]
    }

    return {
      id: e.id,
      deviceId: e.deviceId,
      petId: e.petId,
      type: e.type,
      rawTimestamp: e.timestamp.toISOString(),
      localDate: localDateStr,
      // Format to MM/DD HH:mm
      timestamp: timestampStr,
      weight: formatWeight(e.weight || 0),
      duration: e.duration,
      details
    }
  })

  return { events: mappedLogs }
})
