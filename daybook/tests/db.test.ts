import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { applyMigrations } from "../src/lib/migrate";
import { applyImport, parseImport } from "../src/lib/import";
import { findUser, listConditions, listLungs, listMedications, logsBetween, saveDailyLog } from "../src/lib/records";
import type { Sql } from "../src/lib/sql";

const example = JSON.stringify({
  format: "daybook-import",
  version: 1,
  medications: [{ name: "Example enzyme", dose: "sample dose", withMeals: true }],
  spirometry: [{ date: "2024-03-01", fev1Liters: 2.1, fev1Percent: 70, source: "clinic" }],
  weights: [{ date: "2024-03-01", weightLb: 150, notes: "Example weight" }],
  conditions: [{ name: "Example condition", notes: "Example" }],
  careTeam: [{ name: "Example clinician", role: "CF physician" }],
  appointments: [{ date: "2024-06-01", time: "09:30", where: "Example clinic", with: "Example clinician" }],
  labs: [{ date: "2024-03-01", title: "Example lab", notes: "Example result, not a real lab." }],
});

async function memoryDb(): Promise<Sql & { transaction<T>(fn: (sql: Sql) => Promise<T>): Promise<T> }> {
  const db = new PGlite();
  await applyMigrations((sql) => db.exec(sql), (sql, params) => db.query(sql, params));
  return {
    query: (text, params) => db.query(text, params),
    transaction: (fn) => db.transaction(async (tx) => fn({ query: (text, params) => tx.query(text, params) })),
  };
}

test("import writes only to the chosen account and can be repeated", async () => {
  const db = await memoryDb();
  await db.query(
    `insert into app_user (id, sub, stage, email, name, role) values
     ('production:user:1', 'user:1', 'production', 'owner@example.com', 'Owner', 'owner'),
     ('production:user:2', 'user:2', 'production', 'other@example.com', 'Other', 'member')`,
  );
  const parsed = parseImport(example);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  await db.transaction((tx) => applyImport(tx, "production:user:1", parsed.document));
  await db.transaction((tx) => applyImport(tx, "production:user:1", parsed.document));
  await saveDailyLog(db, "production:user:1", {
    date: "2024-03-01",
    cough: 2, mucusAmount: null, mucusColor: null, sob: null, energy: null,
    sleepHours: null, sleepQuality: null, appetite: null, gi: null,
    weightLb: 150, temperatureF: null, notes: "Kept",
  });
  const meds = await listMedications(db, "production:user:1");
  assert.equal(meds.length, 1);
  assert.equal(meds[0].imported, true);
  assert.equal((await listMedications(db, "production:user:2")).length, 0);
  assert.equal((await listLungs(db, "production:user:2")).length, 0);
  assert.equal((await listConditions(db, "production:user:2")).length, 0);
  const day = (await logsBetween(db, "production:user:1", "2024-03-01", "2024-03-01"))[0];
  assert.equal(day.cough, 2);
  assert.equal(day.notes, "Kept");
  assert.equal(day.weightLb, 150);
  const other = await findUser(db, "production:user:2");
  assert.equal(other?.role, "member");
});
