import { checkPetHealth } from '../utils/petHealth'

export default defineNitroPlugin((nitroApp) => {
  // One check at a time, or two could report the same problem
  let queue = Promise.resolve()
  const check = () => {
    queue = queue.then(() => checkPetHealth()).catch((e) => console.error('[Health] Check failed:', e?.message || e))
    return queue
  }

  setInterval(check, 10 * 60 * 1000)
  setTimeout(check, 60 * 1000)

  nitroApp.hooks.hook('health:check' as any, check)
  nitroApp.hooks.hook('device:event' as any, ({ type }: { type: string }) => {
    if (type === 'toileted') check()
  })
})
