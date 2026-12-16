import assert from "node:assert/strict";
import test from "node:test";
import { CSV_HEADER, csvTemplate, emptyImportDocument, importDocumentToCsv, parseImport } from "../src/lib/import";

const json = {
  format: "daybook-import",
  version: 1,
  medications: [{
    name: "Example enzyme",
    dose: "sample dose",
    frequency: "with meals",
    times: [],
    withMeals: true,
    pharmacy: "Example pharmacy",
    notes: "Example only",
  }],
  spirometry: [{ date: "2024-03-01", fev1Liters: 2.1, fev1Percent: 70, fvcLiters: 3.4, source: "clinic", notes: "Example clinic visit" }],
  weights: [{ date: "2024-03-01", weightLb: 150, notes: "" }],
  conditions: [{ name: "Example condition", notedOn: "2010-01-01", notes: "Example note" }],
  careTeam: [{ name: "Example clinician", role: "CF physician", organization: "Example clinic", phone: "555-0100", notes: "" }],
  appointments: [{ date: "2024-06-01", time: "09:30", where: "Example clinic", with: "Example clinician", reason: "Example visit", notes: "" }],
  labs: [{ date: "2024-03-01", title: "Example lab", notes: "Example result, not a real lab." }],
};

test("accepts a complete example JSON file", () => {
  const parsed = parseImport(JSON.stringify(json));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.counts.medication, 1);
  assert.equal(parsed.counts.lab, 1);
  assert.equal(parsed.document.medications[0].withMeals, true);
  assert.equal(parsed.document.medications[0].remindDays, 7);
  assert.equal(parsed.document.spirometry[0].source, "clinic");
});

test("rejects unknown fields and the wrong version", () => {
  const bad = { ...json, version: 2, medications: [{ name: "Example", dosage: "nope" }] };
  const parsed = parseImport(JSON.stringify(bad));
  assert.equal(parsed.ok, false);
  if (parsed.ok) return;
  assert.ok(parsed.errors.some((error) => error.path === "version"));
  assert.ok(parsed.errors.some((error) => error.message.includes("dosage")));
});

test("CSV header is exact and a valid row round-trips", () => {
  const header = CSV_HEADER.join(",");
  assert.equal(csvTemplate(), `${header}\n`);
  const row = [
    "weight", "2024-04-02", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "151.5", "", "", "", "", "", "", "", "Example weight note", "",
  ];
  assert.equal(row.length, CSV_HEADER.length);
  const parsed = parseImport(`${header}\n${row.join(",")}\n`, "csv");
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.document.weights[0].weightLb, 151.5);
  assert.equal(parsed.document.weights[0].notes, "Example weight note");
});

test("CSV rejects a filled column that does not belong on the row", () => {
  const header = CSV_HEADER.join(",");
  const cells = CSV_HEADER.map(() => "");
  cells[0] = "lab";
  cells[CSV_HEADER.indexOf("date")] = "2024-01-01";
  cells[CSV_HEADER.indexOf("title")] = "Example";
  cells[CSV_HEADER.indexOf("notes")] = "Example note";
  cells[CSV_HEADER.indexOf("weight_lb")] = "150";
  const parsed = parseImport(`${header}\n${cells.join(",")}\n`, "csv");
  assert.equal(parsed.ok, false);
});

test("empty template parses", () => {
  const parsed = parseImport(JSON.stringify(emptyImportDocument()));
  assert.equal(parsed.ok, true);
});

test("CSV serializer round-trips the example JSON", () => {
  const parsed = parseImport(JSON.stringify(json));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const again = parseImport(importDocumentToCsv(parsed.document), "csv");
  assert.equal(again.ok, true);
  if (!again.ok) return;
  assert.deepEqual(again.document, parsed.document);
});
