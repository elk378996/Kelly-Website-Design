import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

export type MigrationFile = { name: string; sql: string };

export async function readMigrations(dir = path.join(process.cwd(), "migrations")): Promise<MigrationFile[]> {
  const names = (await readdir(dir)).filter((name) => name.endsWith(".sql")).sort();
  const files: MigrationFile[] = [];
  for (const name of names) {
    files.push({ name, sql: await readFile(path.join(dir, name), "utf8") });
  }
  return files;
}

export async function applyMigrations(
  exec: (sql: string) => Promise<unknown>,
  query: (sql: string, params?: unknown[]) => Promise<{ rows: { name: string }[] }>,
  dir?: string,
): Promise<string[]> {
  await exec(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set((await query("select name from schema_migrations")).rows.map((row) => row.name));
  const applied: string[] = [];
  for (const file of await readMigrations(dir)) {
    if (done.has(file.name)) continue;
    await exec(file.sql);
    await query("insert into schema_migrations (name) values ($1)", [file.name]);
    applied.push(file.name);
  }
  return applied;
}
