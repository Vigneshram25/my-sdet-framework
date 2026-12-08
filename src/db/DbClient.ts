import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { env } from '@config/env';

/**
 * The ONLY way tests talk to the database.
 * - one connection pool per Playwright worker (see the `db` fixture)
 * - parameterised queries only ($1, $2...), never string-built SQL
 * - logs every query with its row count and duration
 */

export class DbClient {
    private readonly pool: Pool;

    constructor(connectionString: string = env.databaseUrl) {
        this.pool = new Pool({
            connectionString,
            max: 3, // a few connections per worker is plenty for tests
            connectionTimeoutMillis: 5_000, // fail fast if Docker isn't running
        });
    }

    /** Run any SQL; returns the rows. */
    async query<T extends QueryResultRow = QueryResultRow>(sql: string, params: unknown[] = []): Promise<T[]> {
        const started = Date.now();
        const result = await this.pool.query<T>(sql, params);
        console.log(`[DB] ${DbClient.short(sql)} -> ${result.rowCount ?? 0} row(s) (${Date.now() - started} ms)`);
        return result.rows;
    }

    /** Exactly one row expected; anything else is a test failure. */
    async one<T extends QueryResultRow = QueryResultRow>(sql: string, params: unknown[] =[]): Promise<T> {
        const rows = await this.query<T>(sql, params);
        if (rows.length !== 1) {
            throw new Error(`Expected exactly 1 row, got  ${rows.length}: ${DbClient.short(sql)}`);
        }
        return rows[0];
    } 

    /**
   * Runs `fn` inside a transaction and ALWAYS rolls back.
   * Test data created here never leaks into other tests.
   */
  async inTransactionThenRollback<T>(fn: (tx: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
        await client.query('BEGIN');
        return await fn(client);
    } finally {
        await client.query('ROLLBACK');
        client.release();   // give the connection back to the pool
    }
  }

  /** Close all connections (called by the worker fixture). */
  async close(): Promise<void> {
    await this.pool.end();
  }

  private static short(sql: string): string {
    return sql.replace(/\s+/g, ' ').trim().slice(0, 70);
  }
}
