import { createBackup, deleteOldBackups, renameUndatedBackup } from '../utils/backups'
import prisma from '../utils/prisma'

const runBackup = async () => {
  try {
    const user = await prisma.user.findFirst()
    if (!user || !user.enableAutomatedBackups) {
      console.log('Automated backups are disabled by user.')
      return
    }
    const name = await createBackup()
    console.log(`[Backup] Successfully backed up database to ${name}`)
    deleteOldBackups() // Only after a new one was made
  } catch (error) {
    console.error('[Backup] Failed to run automated backup:', error)
  }
}

const scheduleNextMidnight = () => {
  const now = new Date()
  const midnight = new Date(now)
  midnight.setHours(24, 0, 0, 0)
  
  const msUntilMidnight = midnight.getTime() - now.getTime()
  
  // Set a timeout to run exactly at midnight
  setTimeout(async () => {
    await runBackup()
    // Schedule the next one for the following midnight
    scheduleNextMidnight()
  }, msUntilMidnight)
}

export default defineNitroPlugin(() => {
  console.log('[Backup] Initializing zero-compute midnight backup scheduler...')
  try {
    renameUndatedBackup()
  } catch (error) {
    console.error('[Backup] Failed to rename the previous backup:', error)
  }
  scheduleNextMidnight()
})
