import type { Db } from './db.ts'
import type { Hub } from './realtime.ts'

/** Long-lived services shared by every request. */
export interface App {
  db: Db
  hub: Hub
}

/** Who is acting and on which venue. Every operation receives one. */
export interface Ctx {
  app: App
  venueId: string
  /** A person in the admin, or an agent or script with a token. */
  actor: 'person' | 'agent'
}
