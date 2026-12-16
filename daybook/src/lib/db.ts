import "server-only";
import { mkdirSync } from "node:fs";
import { Pool, type PoolClient } from "pg";
import { applyMigrations } from "./migrate";
import type { Sql } from "./sql";

export type Database = Sql & {
  transaction<T>(fn: (sql: Sql) => Promise<T>): Promise<T>;
};

type Pglite = {
  query: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
  exec: (text: string) => Promise<unknown>;
  transaction: <T>(fn: (tx: Pglite) => Promise<T>) => Promise<T>;
};

let pool: Pool | null = null;
let local: Promise<Database> | null = null;

function url(): string {
  return process.env.DATABASE_URL?.trim() ?? "";
}

export function databaseConfigured(): boolean {
  return url() !== "";
}

export async function getDb(): Promise<Database> {
  const connection = url();
  if (connection) return pgDatabase(connection);
  if (process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL is not configured");
  }
  if (!local) {
    local = pgliteDatabase().catch((error: unknown) => {
      local = null;
      throw error;
    });
  }
  return local;
}

function pgDatabase(connection: string): Database {
  if (!pool) pool = new Pool({ connectionString: connection, max: 5 });
  const active = pool;
  return {
    query: ((text, params) => active.query(text, params as never[])) as Sql["query"],
    transaction: (fn) => withPgClient(active, fn),
  };
}

async function withPgClient<T>(active: Pool, fn: (sql: Sql) => Promise<T>): Promise<T> {
  const client: PoolClient = await active.connect();
  const sql: Sql = { query: ((text, params) => client.query(text, params as never[])) as Sql["query"] };
  try {
    await client.query("begin");
    const result = await fn(sql);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function pgliteDatabase(): Promise<Database> {
  const { PGlite } = await import("@electric-sql/pglite");
  mkdirSync(".data/pglite", { recursive: true });
  const db = new PGlite(".data/pglite") as unknown as Pglite;
  await applyMigrations(
    (sql) => db.exec(sql),
    (sql, params) => db.query(sql, params) as Promise<{ rows: { name: string }[] }>,
  );
  const wrap = (inner: Pglite): Database => ({
    query: ((text, params) => inner.query(text, params)) as Sql["query"],
    transaction: (fn) => inner.transaction(async (tx) => fn(wrap(tx))),
  });
  return wrap(db);
}
