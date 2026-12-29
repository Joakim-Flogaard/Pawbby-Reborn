import prisma from '../../utils/prisma'
import { anyUserHasPassword, hashPassword } from '../../utils/auth'
import { getSessionUser, startSession } from '../../utils/session'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { name, email, password } = body
  const normalizedEmail = String(email).trim().toLowerCase()

  if (!name || !email || !password) {
    throw createError({ statusCode: 400, statusMessage: 'Name, email, and password are required' })
  }

  // 1. Check if user exists
  let user = await prisma.user.findFirst()

  if (user) {
    if (await anyUserHasPassword()) {
      // If any user has a password, we only allow creating a new account if logged in as an ADMIN
      const sessionUser = await getSessionUser(event)
      if (sessionUser?.role !== 'ADMIN') {
        throw createError({ statusCode: 403, statusMessage: 'Only administrators can create new accounts.' })
      }

      const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } })
      if (existing) {
        throw createError({ statusCode: 409, statusMessage: 'Email already in use' })
      }

      // Create new sub-user
      const subUser = await prisma.user.create({
        data: {
          name,
          email: normalizedEmail,
          passwordHash: hashPassword(password),
          role: 'USER'
        }
      })
      
      return { success: true, user: { id: subUser.id, name: subUser.name, email: subUser.email, role: subUser.role } }
    }

    // Users exist but NONE has a password (0.3.0 migration)
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        name,
        email: normalizedEmail,
        passwordHash: hashPassword(password),
        role: 'ADMIN' // Ensure migrated user is admin
      }
    })
  } else {
    // 2. Create the very first user (ADMIN)
    user = await prisma.user.create({
      data: {
        name,
        email: normalizedEmail,
        passwordHash: hashPassword(password),
        role: 'ADMIN'
      }
    })
  }

  // 3. Log the user in
  await startSession(event, user.id)

  return { success: true, user: { id: user.id, name: user.name, email: user.email, role: user.role } }
})
