/**
 * Load a Daybook import file into the owner's account.
 *
 *   DATABASE_URL=... npx tsx scripts/import-history.ts /absolute/path/history.json --dry-run
 *   DATABASE_URL=... npx tsx scripts/import-history.ts /absolute/path/history.csv --stage production
 *
 * The file must live outside this repository. The script prints counts and the owner email only.
 */
import { readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import { IMPORT_MAX_BYTES, applyImport, parseImport } from "../src/lib/import";
import type { Sql } from "../src/lib/sql";

const args = process.argv.slice(2);
let dry = false;
let stage = "";
const files: string[] = [];
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === "--dry-run") dry = true;
  else if (args[i] === "--stage") {
    stage = args[i + 1] ?? "";
    i += 1;
  } else if (args[i].startsWith("-")) {
    fail(`Unknown option ${args[i]}`);
  } else files.push(args[i]);
}

if (files.length !== 1) fail("Pass one JSON or CSV file that lives outside the repository.");

const repoRoot = realpathSync(process.cwd());
let filePath = "";
try {
  filePath = realpathSync(path.resolve(files[0]));
} catch {
  fail("That file could not be opened.");
}
const relative = path.relative(repoRoot, filePath);
if (relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))) {
  fail("Refusing to read a file inside the repository. Keep health files outside the repo and pass an absolute path.");
}
const size = statSync(filePath).size;
if (size > IMPORT_MAX_BYTES) fail("File is larger than 2 MB.");
if (!process.env.DATABASE_URL?.trim()) fail("DATABASE_URL is required. This script writes to the deployed database, not a file in the repo.");

const parsed = parseImport(readFileSync(filePath, "utf8"));
if (!parsed.ok) {
  for (const error of parsed.errors.slice(0, 20)) console.error(`${error.path}: ${error.message}`);
  fail("The file does not match the import format. Nothing was written.");
}
const document = parsed.document;

void main();

async function main(): Promise<void> {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const owners = await pool.query<{ id: string; email: string; stage: string }>(
      `select id, email, stage from app_user where role = 'owner' order by stage`,
    );
    const matches = stage ? owners.rows.filter((row) => row.stage === stage) : owners.rows;
    if (matches.length === 0) fail(stage ? "No owner exists for that stage." : "No owner account exists yet. Claim the record in the app first.");
    if (matches.length > 1) fail("More than one owner stage exists. Re-run with --stage production (or the stage you mean).");
    const owner = matches[0];
    console.log(`Owner: ${owner.email} (${owner.stage})`);
    console.log(dry ? "Dry run: file is valid. Nothing will be written." : "Writing into that owner's account.");
    for (const [key, count] of Object.entries(parsed.counts)) console.log(`${key}: ${count}`);
    if (dry) return;
    const client = await pool.connect();
    try {
      await client.query("begin");
      const sql: Sql = {
        query: (async (text, params) => {
          const result = await client.query(text, params);
          return { rows: result.rows as never[] };
        }) as Sql["query"],
      };
      await applyImport(sql, owner.id, document);
      await client.query("commit");
    } catch (error) {
      await client.query("rollback").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
    console.log("Import saved.");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Import failed.";
    if (message.startsWith("No owner") || message.startsWith("More than") || message.startsWith("DATABASE_URL") || message.startsWith("Refusing") || message.startsWith("The file") || message.startsWith("Pass ") || message.startsWith("That file") || message.startsWith("File is") || message.startsWith("Unknown option")) {
      fail(message);
    }
    console.error("Import failed and was rolled back. No row contents were printed.");
    process.exit(1);
  } finally {
    await pool.end();
  }
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
