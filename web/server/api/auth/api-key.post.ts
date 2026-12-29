import crypto from 'crypto'
import prisma from '../../utils/prisma'
import { getSessionUser } from '../../utils/session'

export default defineEventHandler(async (event) => {
  // The login check in the middleware does not cover /api/auth/
  if ((await getSessionUser(event))?.role !== 'ADMIN') {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden - Admins only' })
  }

  // Find the primary user
  const user = await prisma.user.findFirst()
  
  if (!user) {
    throw createError({ statusCode: 400, statusMessage: 'No user exists. Please complete setup first.' })
  }

  // Generate a new secure API key
  const newApiKey = crypto.randomBytes(32).toString('hex')

  // Save the key
  await prisma.user.update({
    where: { id: user.id },
    data: { apiKey: newApiKey }
  })

  return { apiKey: newApiKey }
})
