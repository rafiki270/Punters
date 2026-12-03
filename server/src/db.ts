import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { MIGRATIONS } from './migrations.ts'

export type Row = Record<string, unknown>

/** Thin wrapper over SQLite: migrations, typed helpers and transactions. */
export class Db {
  readonly sql: DatabaseSync

  constructor(file: string) {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true })
    this.sql = new DatabaseSync(file)
    this.sql.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;')
    this.migrate()
  }

  private migrate(): void {
    const current = (this.get<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0) as number
    MIGRATIONS.slice(current).forEach((statements, index) => {
      this.tx(() => {
        this.sql.exec(statements)
        this.sql.exec(`PRAGMA user_version = ${current + index + 1}`)
      })
    })
  }

  all<T = Row>(query: string, ...params: SQLInputValue[]): T[] {
    return this.sql.prepare(query).all(...params) as T[]
  }

  get<T = Row>(query: string, ...params: SQLInputValue[]): T | undefined {
    return this.sql.prepare(query).get(...params) as T | undefined
  }

  run(query: string, ...params: SQLInputValue[]): void {
    this.sql.prepare(query).run(...params)
  }

  /** Runs `fn` atomically. Nested calls join the outer transaction. */
  tx<T>(fn: () => T): T {
    if (this.depth > 0) return fn()
    this.depth += 1
    this.sql.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.sql.exec('COMMIT')
      return result
    } catch (error) {
      this.sql.exec('ROLLBACK')
      throw error
    } finally {
      this.depth -= 1
    }
  }

  private depth = 0

  close(): void {
    this.sql.close()
  }
}
