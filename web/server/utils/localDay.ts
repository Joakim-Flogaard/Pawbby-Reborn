import prisma from './prisma'

/** The time zone of the first account. The server often has another one, such as UTC in Docker. */
export async function getUserTimeZone(): Promise<string> {
  const timeZone = (await prisma.user.findFirst({ select: { timezone: true } }))?.timezone || 'UTC'
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone })
    return timeZone
  } catch {
    return 'UTC'
  }
}

/** Returns a function that gives the local date of a moment, as YYYY-MM-DD. */
export function createLocalDate(timeZone: string): (time: Date | number) => string {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
  return (time) => format.format(time)
}

/** When the current day began. It is searched for, because a day can have 23 or 25 hours, or start at 1:00. */
export function getStartOfToday(timeZone: string, now = Date.now()): Date {
  const getDate = createLocalDate(timeZone)
  const today = getDate(now)
  let before = now - 26 * 3600 * 1000
  let after = now
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2)
    if (getDate(middle) === today) after = middle
    else before = middle
  }
  return new Date(after)
}
