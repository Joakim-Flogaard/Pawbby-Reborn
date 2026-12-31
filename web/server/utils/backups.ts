import fs from 'node:fs'
import path from 'node:path'
import { createClient } from '@libsql/client'
import prisma from './prisma'

const KEEP_DAYS = 7
const NAME_END = /^\.backup-(\d{4}-\d{2}-\d{2})_\d{2}-\d{2}-\d{2}$/

export interface Backup {
  name: string
  createdAt: string
  size: number
}

function getDbFile(): string {
  const url = process.env.DATABASE_URL || 'file:./dev.db'
  return path.resolve(process.cwd(), url.replace(/^file:/, ''))
}

/** The end of the file name of a backup, such as ".backup-2026-12-31_00-00-00" in local time. */
function getNameEnd(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  const day = [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
  return `.backup-${day}_${[date.getHours(), date.getMinutes(), date.getSeconds()].map(pad).join('-')}`
}

/** The backups next to the database, newest first. */
export function listBackups(): Backup[] {
  const dbFile = getDbFile()
  const dbName = path.basename(dbFile)
  return fs.readdirSync(path.dirname(dbFile))
    .filter((name) => name.startsWith(dbName) && NAME_END.test(name.slice(dbName.length)))
    .sort().reverse()
    .map((name) => {
      const { size, mtime } = fs.statSync(path.join(path.dirname(dbFile), name))
      return { name, createdAt: mtime.toISOString(), size }
    })
}

/** The path of a backup. Only a listed name is accepted, so this cannot give another file. */
export function getBackupFile(name: string): string {
  if (!listBackups().some((backup) => backup.name === name)) {
    throw createError({ statusCode: 404, statusMessage: 'Backup not found' })
  }
  return path.join(path.dirname(getDbFile()), name)
}

/** Run one backup or restore at a time. They would use the same files, and a backup could miss what a restore changes. */
let queue: Promise<unknown> = Promise.resolve()
function runAlone<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task)
  queue = result.catch(() => {})
  return result
}

/** Save a copy of the database next to it, and return its name. */
export const createBackup = () => runAlone(saveCopy)

async function saveCopy(): Promise<string> {
  const dbFile = getDbFile()
  const date = new Date()
  while (fs.existsSync(dbFile + getNameEnd(date))) date.setSeconds(date.getSeconds() + 1) // Never replace a backup
  const file = dbFile + getNameEnd(date)
  const unfinished = `${dbFile}.backup-unfinished`
  fs.rmSync(unfinished, { force: true })
  // Unlike copying the file, this is also correct while the database is being changed, and it fails when it is damaged
  await prisma.$executeRawUnsafe(`VACUUM INTO '${unfinished.replaceAll("'", "''")}'`)
  fs.chmodSync(unfinished, fs.statSync(dbFile).mode)
  fs.renameSync(unfinished, file)
  return path.basename(file)
}

/** Delete the backups that are older than the latest 7 days with a backup. */
export function deleteOldBackups() {
  const dbFile = getDbFile()
  const getDay = (name: string) => name.slice(path.basename(dbFile).length).match(NAME_END)![1]
  const backups = listBackups()
  const keep = new Set([...new Set(backups.map(({ name }) => getDay(name)))].slice(0, KEEP_DAYS))
  for (const { name } of backups) {
    if (!keep.has(getDay(name))) fs.rmSync(path.join(path.dirname(dbFile), name))
  }
}

/** Earlier versions had one backup without a date in its name. Give it one, so it is listed and deleted like the others. */
export function renameUndatedBackup() {
  const dbFile = getDbFile()
  const file = `${dbFile}.backup`
  if (fs.existsSync(file)) fs.renameSync(file, dbFile + getNameEnd(fs.statSync(file).mtime))
}

/**
 * Replace everything in the database with a backup, after making a backup of how it is now. The data is copied into the
 * current tables, so the app does not have to restart and a backup of an earlier version also works.
 */
export const restoreBackup = (name: string) => runAlone(() => restoreCopy(name))

async function restoreCopy(name: string) {
  const backupFile = getBackupFile(name)
  const dbFile = getDbFile()
  const db = createClient({ url: `file:${dbFile}`, timeout: 5000, concurrency: 1 })
  const quote = (identifier: string) => `"${identifier.replaceAll('"', '""')}"`
  const getColumns = async (schema: string, table: string) =>
    (await db.execute({ sql: 'SELECT name FROM pragma_table_info(?, ?)', args: [table, schema] })).rows.map((row) => String(row.name))
  try {
    await db.execute('PRAGMA foreign_keys = OFF') // The tables are filled one by one
    await db.execute({ sql: 'ATTACH ? AS backup', args: [backupFile] })
    const problems = (await db.execute('PRAGMA backup.quick_check')).rows
    if (problems.length !== 1 || problems[0]!.quick_check !== 'ok' || !(await getColumns('backup', 'User')).length) {
      throw createError({ statusCode: 422, statusMessage: 'Backup is damaged' })
    }

    const tables = (await db.execute(
      "SELECT name FROM main.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> '_prisma_migrations'"
    )).rows.map((row) => String(row.name))
    const statements: string[] = [] // In the same order, because the first account is special
    for (const table of tables) {
      statements.push(`DELETE FROM main.${quote(table)}`)
      const saved = new Set(await getColumns('backup', table))
      const columns = (await getColumns('main', table)).filter((column) => saved.has(column)).map(quote).join(', ')
      if (columns) statements.push(`INSERT INTO main.${quote(table)} (${columns}) SELECT ${columns} FROM backup.${quote(table)} ORDER BY rowid`)
    }
    await saveCopy()
    await db.batch(statements, 'write')
  } finally {
    db.close()
  }
}
