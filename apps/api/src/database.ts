import 'dotenv/config'
import pg from 'pg'
import type { PoolClient } from 'pg'

const pool = process.env.DATABASE_URL ? new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 8,
  statement_timeout: 8000,
}) : null

export class HttpError extends Error {
  constructor(public status: number, public code: string) { super(code) }
}

export function database() {
  if (!pool) throw new HttpError(503, 'database_configuration_required')
  return pool
}

export async function transaction<T>(run: (client: PoolClient) => Promise<T>) {
  const client = await database().connect()
  try {
    await client.query('BEGIN')
    const result = await run(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

