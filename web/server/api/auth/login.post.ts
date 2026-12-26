import prisma from '../../utils/prisma'
import { verifyPassword } from '../../utils/auth'
import { startSession } from '../../utils/session'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { email, password } = body

  if (!email || !password) {
    throw createError({ statusCode: 400, statusMessage: 'Email and password are required' })
  }

  // 1. Fetch user by email
  const user = await prisma.user.findFirst({ where: { email } })

  if (!user || !user.passwordHash) {
    throw createError({ statusCode: 401, statusMessage: 'Invalid credentials' })
  }

  // 2. Verify password
  if (!verifyPassword(password, user.passwordHash)) {
    throw createError({ statusCode: 401, statusMessage: 'Invalid credentials' })
  }

  // 3. Log the user in
  await startSession(event, user.id)

  return { success: true, user: { id: user.id, name: user.name, email: user.email, role: user.role } }
})
