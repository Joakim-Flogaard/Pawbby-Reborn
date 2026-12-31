import { deleteOldRawMessages } from '../utils/rawMessages'

export default defineNitroPlugin(() => {
  // 0 keeps everything
  const days = Number(process.env.RAW_MESSAGE_DAYS || 30)
  if (!(days > 0)) return

  const clean = () => deleteOldRawMessages(days)
    .then((count) => { if (count) console.log(`[Cleanup] Deleted ${count} raw messages older than ${days} days`) })
    .catch((e) => console.error('[Cleanup] Failed to delete raw messages:', e?.message || e))
  setTimeout(clean, 5000)
  setInterval(clean, 24 * 3600 * 1000)
})
