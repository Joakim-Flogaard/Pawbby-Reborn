import { PrismaLibSql } from '@prisma/adapter-libsql'
import { PrismaClient } from '@prisma/client'

const dbUrl = process.env.DATABASE_URL || 'file:./dev.db'
// Wait when another program is using the database, instead of failing right away
const adapter = new PrismaLibSql({ url: dbUrl, timeout: 5000 })

export const prisma = new PrismaClient({ 
  adapter,
  log: ['error'] 
})

export default prisma