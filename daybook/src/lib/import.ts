import { createHash } from "node:crypto";
import { isIsoDate, isTime } from "./dates";
import type { Sql } from "./sql";

export const IMPORT_FORMAT = "daybook-import";
export const IMPORT_VERSION = 1;
export const IMPORT_MAX_BYTES = 2_000_000;
export const IMPORT_MAX_ROWS = 5_000;

export const CSV_HEADER = [
  "record_type",
  "date",
  "time",
  "name",
  "dose",
  "frequency",
  "times",
  "pharmacy",
  "refill_on",
  "days_supply",
  "supply_started_on",
  "remind_days",
  "with_meals",
  "active",
  "fev1_liters",
  "fev1_percent",
  "fvc_liters",
  "source",
  "weight_lb",
  "role",
  "organization",
  "phone",
  "where_place",
  "with_whom",
  "reason",
  "title",
  "notes",
  "noted_on",
] as const;

export const RECORD_TYPES = [
  "medication",
  "spirometry",
  "weight",
  "condition",
  "care_team",
  "appointment",
  "lab",
] as const;

export type RecordType = (typeof RECORD_TYPES)[number];

export type MedicationIn = {
  name: string;
  dose: string;
  frequency: string;
  times: string[];
  pharmacy: string;
  refillOn: string | null;
  daysSupply: number | null;
  supplyStartedOn: string | null;
  remindDays: number;
  withMeals: boolean;
  active: boolean;
  notes: string;
};

export type SpirometryIn = {
  date: string;
  fev1Liters: number | null;
  fev1Percent: number | null;
  fvcLiters: number | null;
  source: "clinic" | "home";
  notes: string;
};

export type WeightIn = { date: string; weightLb: number; notes: string };

export type ConditionIn = { name: string; notedOn: string | null; notes: string };

export type CareTeamIn = {
  name: string;
  role: string;
  organization: string;
  phone: string;
  notes: string;
};

export type AppointmentIn = {
  date: string;
  time: string | null;
  where: string;
  with: string;
  reason: string;
  notes: string;
};

export type LabIn = { date: string; title: string; notes: string };

export type ImportDocument = {
  format: typeof IMPORT_FORMAT;
  version: typeof IMPORT_VERSION;
  medications: MedicationIn[];
  spirometry: SpirometryIn[];
  weights: WeightIn[];
  conditions: ConditionIn[];
  careTeam: CareTeamIn[];
  appointments: AppointmentIn[];
  labs: LabIn[];
};

export type ImportIssue = { path: string; message: string };

export type ImportCounts = Record<
  "medication" | "spirometry" | "weight" | "condition" | "careTeam" | "appointment" | "lab",
  number
>;

export type ParseResult =
  | { ok: true; document: ImportDocument; counts: ImportCounts }
  | { ok: false; errors: ImportIssue[]; counts: ImportCounts };

const CSV_FIELDS: Record<RecordType, readonly string[]> = {
  medication: [
    "name",
    "dose",
    "frequency",
    "times",
    "pharmacy",
    "refill_on",
    "days_supply",
    "supply_started_on",
    "remind_days",
    "with_meals",
    "active",
    "notes",
  ],
  spirometry: ["date", "fev1_liters", "fev1_percent", "fvc_liters", "source", "notes"],
  weight: ["date", "weight_lb", "notes"],
  condition: ["name", "noted_on", "notes"],
  care_team: ["name", "role", "organization", "phone", "notes"],
  appointment: ["date", "time", "where_place", "with_whom", "reason", "notes"],
  lab: ["date", "title", "notes"],
};

export function emptyImportDocument(): ImportDocument {
  return {
    format: IMPORT_FORMAT,
    version: IMPORT_VERSION,
    medications: [],
    spirometry: [],
    weights: [],
    conditions: [],
    careTeam: [],
    appointments: [],
    labs: [],
  };
}

export function zeroCounts(): ImportCounts {
  return { medication: 0, spirometry: 0, weight: 0, condition: 0, careTeam: 0, appointment: 0, lab: 0 };
}

export function csvTemplate(): string {
  return `${CSV_HEADER.join(",")}\n`;
}

export function importDocumentToCsv(document: ImportDocument): string {
  const lines = [CSV_HEADER.join(",")];
  const add = (fields: Partial<Record<(typeof CSV_HEADER)[number], string | number | null | undefined>>) => {
    lines.push(CSV_HEADER.map((column) => csvCell(fields[column])).join(","));
  };
  for (const item of document.medications) {
    add({
      record_type: "medication",
      name: item.name,
      dose: item.dose,
      frequency: item.frequency,
      times: item.times.join(";"),
      pharmacy: item.pharmacy,
      refill_on: item.refillOn,
      days_supply: item.daysSupply,
      supply_started_on: item.supplyStartedOn,
      remind_days: item.remindDays,
      with_meals: item.withMeals ? "true" : "false",
      active: item.active ? "true" : "false",
      notes: item.notes,
    });
  }
  for (const item of document.spirometry) {
    add({
      record_type: "spirometry",
      date: item.date,
      fev1_liters: item.fev1Liters,
      fev1_percent: item.fev1Percent,
      fvc_liters: item.fvcLiters,
      source: item.source,
      notes: item.notes,
    });
  }
  for (const item of document.weights) {
    add({ record_type: "weight", date: item.date, weight_lb: item.weightLb, notes: item.notes });
  }
  for (const item of document.conditions) {
    add({ record_type: "condition", name: item.name, noted_on: item.notedOn, notes: item.notes });
  }
  for (const item of document.careTeam) {
    add({
      record_type: "care_team",
      name: item.name,
      role: item.role,
      organization: item.organization,
      phone: item.phone,
      notes: item.notes,
    });
  }
  for (const item of document.appointments) {
    add({
      record_type: "appointment",
      date: item.date,
      time: item.time,
      where_place: item.where,
      with_whom: item.with,
      reason: item.reason,
      notes: item.notes,
    });
  }
  for (const item of document.labs) {
    add({ record_type: "lab", date: item.date, title: item.title, notes: item.notes });
  }
  return `${lines.join("\n")}\n`;
}

function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  if (text === "") return "";
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function parseImport(body: string, kind: "json" | "csv" | "auto" = "auto"): ParseResult {
  const text = body.replace(/^\uFEFF/, "");
  if (text.length > IMPORT_MAX_BYTES) {
    return fail([{ path: "file", message: "File is larger than 2 MB." }]);
  }
  const mode = kind === "auto" ? (text.trimStart().startsWith("{") ? "json" : "csv") : kind;
  return mode === "json" ? parseJson(text) : parseCsvDocument(text);
}

function fail(errors: ImportIssue[]): ParseResult {
  return { ok: false, errors: errors.slice(0, 50), counts: zeroCounts() };
}

function parseJson(text: string): ParseResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return fail([{ path: "file", message: "JSON could not be parsed." }]);
  }
  if (!isObject(value)) return fail([{ path: "file", message: "JSON root must be an object." }]);
  const errors: ImportIssue[] = [];
  const allowed = ["format", "version", "medications", "spirometry", "weights", "conditions", "careTeam", "appointments", "labs"];
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) errors.push({ path: key, message: `Unknown field ${key}.` });
  }
  if (value.format !== IMPORT_FORMAT) {
    errors.push({ path: "format", message: `format must be "${IMPORT_FORMAT}".` });
  }
  if (value.version !== IMPORT_VERSION) {
    errors.push({ path: "version", message: `version must be ${IMPORT_VERSION}.` });
  }
  const medications = readArray(value.medications, "medications", errors, readMedication);
  const spirometry = readArray(value.spirometry, "spirometry", errors, readSpirometry);
  const weights = readArray(value.weights, "weights", errors, readWeight);
  const conditions = readArray(value.conditions, "conditions", errors, readCondition);
  const careTeam = readArray(value.careTeam, "careTeam", errors, readCare);
  const appointments = readArray(value.appointments, "appointments", errors, readAppointment);
  const labs = readArray(value.labs, "labs", errors, readLab);
  const total = medications.length + spirometry.length + weights.length + conditions.length + careTeam.length + appointments.length + labs.length;
  if (total > IMPORT_MAX_ROWS) {
    errors.push({ path: "file", message: `A file can contain at most ${IMPORT_MAX_ROWS} records.` });
  }
  if (errors.length) return fail(errors);
  const document: ImportDocument = {
    format: IMPORT_FORMAT,
    version: IMPORT_VERSION,
    medications,
    spirometry,
    weights,
    conditions,
    careTeam,
    appointments,
    labs,
  };
  return { ok: true, document, counts: countsOf(document) };
}

function parseCsvDocument(text: string): ParseResult {
  const table = parseCsvTable(text);
  if (!table.ok) return fail(table.errors);
  if (table.rows.length === 0) return fail([{ path: "file", message: "CSV has no header row." }]);
  const header = table.rows[0].map((cell) => cell.trim());
  if (header.join(",") !== CSV_HEADER.join(",")) {
    return fail([{
      path: "header",
      message: `CSV header must match the template exactly: ${CSV_HEADER.join(",")}`,
    }]);
  }
  const errors: ImportIssue[] = [];
  const document = emptyImportDocument();
  const index = new Map(CSV_HEADER.map((name, i) => [name, i]));
  for (let r = 1; r < table.rows.length; r += 1) {
    const line = table.rows[r];
    const path = `line ${r + 1}`;
    if (line.length !== CSV_HEADER.length) {
      errors.push({ path, message: `Expected ${CSV_HEADER.length} columns and found ${line.length}.` });
      continue;
    }
    const cell = (name: (typeof CSV_HEADER)[number]) => line[index.get(name) ?? 0] ?? "";
    const recordType = cell("record_type").trim();
    if (!(RECORD_TYPES as readonly string[]).includes(recordType)) {
      errors.push({ path, message: `record_type must be one of: ${RECORD_TYPES.join(", ")}.` });
      continue;
    }
    const type = recordType as RecordType;
    for (const column of CSV_HEADER) {
      if (column === "record_type" || CSV_FIELDS[type].includes(column)) continue;
      if (cell(column).trim() !== "") {
        errors.push({ path, message: `${column} is not used on a ${type} row and must be empty.` });
      }
    }
    const before = errors.length;
    if (type === "medication") document.medications.push(medicationFromCsv(cell, path, errors));
    if (type === "spirometry") document.spirometry.push(spirometryFromCsv(cell, path, errors));
    if (type === "weight") document.weights.push(weightFromCsv(cell, path, errors));
    if (type === "condition") document.conditions.push(conditionFromCsv(cell, path, errors));
    if (type === "care_team") document.careTeam.push(careFromCsv(cell, path, errors));
    if (type === "appointment") document.appointments.push(appointmentFromCsv(cell, path, errors));
    if (type === "lab") document.labs.push(labFromCsv(cell, path, errors));
    if (errors.length > before) {
      if (type === "medication") document.medications.pop();
      if (type === "spirometry") document.spirometry.pop();
      if (type === "weight") document.weights.pop();
      if (type === "condition") document.conditions.pop();
      if (type === "care_team") document.careTeam.pop();
      if (type === "appointment") document.appointments.pop();
      if (type === "lab") document.labs.pop();
    }
  }
  const total = Object.values(countsOf(document)).reduce((sum, n) => sum + n, 0) + errors.length;
  if (total > IMPORT_MAX_ROWS) errors.push({ path: "file", message: `A file can contain at most ${IMPORT_MAX_ROWS} records.` });
  if (errors.length) return fail(errors);
  return { ok: true, document, counts: countsOf(document) };
}

function countsOf(document: ImportDocument): ImportCounts {
  return {
    medication: document.medications.length,
    spirometry: document.spirometry.length,
    weight: document.weights.length,
    condition: document.conditions.length,
    careTeam: document.careTeam.length,
    appointment: document.appointments.length,
    lab: document.labs.length,
  };
}

type CellFn = (name: (typeof CSV_HEADER)[number]) => string;

function medicationFromCsv(cell: CellFn, path: string, errors: ImportIssue[]): MedicationIn {
  return {
    name: requiredText(cell("name"), `${path}.name`, 200, errors),
    dose: optionalText(cell("dose"), 200),
    frequency: optionalText(cell("frequency"), 200),
    times: timesFromCsv(cell("times"), `${path}.times`, errors),
    pharmacy: optionalText(cell("pharmacy"), 200),
    refillOn: optionalDate(cell("refill_on"), `${path}.refill_on`, errors),
    daysSupply: optionalIntCell(cell("days_supply"), `${path}.days_supply`, 1, 3650, errors),
    supplyStartedOn: optionalDate(cell("supply_started_on"), `${path}.supply_started_on`, errors),
    remindDays: optionalIntCell(cell("remind_days"), `${path}.remind_days`, 1, 90, errors) ?? 7,
    withMeals: boolCell(cell("with_meals"), `${path}.with_meals`, false, errors),
    active: boolCell(cell("active"), `${path}.active`, true, errors),
    notes: optionalText(cell("notes"), 5000),
  };
}

function spirometryFromCsv(cell: CellFn, path: string, errors: ImportIssue[]): SpirometryIn {
  const row: SpirometryIn = {
    date: requiredDate(cell("date"), `${path}.date`, errors),
    fev1Liters: optionalNumCell(cell("fev1_liters"), `${path}.fev1_liters`, 0.2, 8, errors),
    fev1Percent: optionalNumCell(cell("fev1_percent"), `${path}.fev1_percent`, 5, 200, errors),
    fvcLiters: optionalNumCell(cell("fvc_liters"), `${path}.fvc_liters`, 0.2, 8, errors),
    source: sourceCell(cell("source"), `${path}.source`, errors),
    notes: optionalText(cell("notes"), 5000),
  };
  if (row.fev1Liters === null && row.fev1Percent === null && row.fvcLiters === null) {
    errors.push({ path, message: "Enter at least one of fev1_liters, fev1_percent, or fvc_liters." });
  }
  return row;
}

function weightFromCsv(cell: CellFn, path: string, errors: ImportIssue[]): WeightIn {
  return {
    date: requiredDate(cell("date"), `${path}.date`, errors),
    weightLb: requiredNumCell(cell("weight_lb"), `${path}.weight_lb`, 40, 500, errors),
    notes: optionalText(cell("notes"), 5000),
  };
}

function conditionFromCsv(cell: CellFn, path: string, errors: ImportIssue[]): ConditionIn {
  return {
    name: requiredText(cell("name"), `${path}.name`, 200, errors),
    notedOn: optionalDate(cell("noted_on"), `${path}.noted_on`, errors),
    notes: optionalText(cell("notes"), 5000),
  };
}

function careFromCsv(cell: CellFn, path: string, errors: ImportIssue[]): CareTeamIn {
  return {
    name: requiredText(cell("name"), `${path}.name`, 200, errors),
    role: optionalText(cell("role"), 200),
    organization: optionalText(cell("organization"), 200),
    phone: optionalText(cell("phone"), 40),
    notes: optionalText(cell("notes"), 5000),
  };
}

function appointmentFromCsv(cell: CellFn, path: string, errors: ImportIssue[]): AppointmentIn {
  return {
    date: requiredDate(cell("date"), `${path}.date`, errors),
    time: optionalTime(cell("time"), `${path}.time`, errors),
    where: optionalText(cell("where_place"), 200),
    with: optionalText(cell("with_whom"), 200),
    reason: optionalText(cell("reason"), 300),
    notes: optionalText(cell("notes"), 5000),
  };
}

function labFromCsv(cell: CellFn, path: string, errors: ImportIssue[]): LabIn {
  const notes = optionalText(cell("notes"), 5000);
  if (!notes) errors.push({ path: `${path}.notes`, message: "Lab notes are required." });
  return {
    date: requiredDate(cell("date"), `${path}.date`, errors),
    title: requiredText(cell("title"), `${path}.title`, 200, errors),
    notes,
  };
}

function readArray<T>(value: unknown, path: string, errors: ImportIssue[], read: (value: unknown, path: string, errors: ImportIssue[]) => T): T[] {
  if (!Array.isArray(value)) {
    errors.push({ path, message: `${path} must be an array.` });
    return [];
  }
  return value.map((item, index) => read(item, `${path}[${index}]`, errors));
}

function readMedication(value: unknown, path: string, errors: ImportIssue[]): MedicationIn {
  const row = objectFields(value, path, errors, [
    "name", "dose", "frequency", "times", "pharmacy", "refillOn", "daysSupply", "supplyStartedOn", "remindDays", "withMeals", "active", "notes",
  ]);
  return {
    name: jsonText(row, "name", path, 200, true, errors),
    dose: jsonText(row, "dose", path, 200, false, errors),
    frequency: jsonText(row, "frequency", path, 200, false, errors),
    times: jsonTimes(row, path, errors),
    pharmacy: jsonText(row, "pharmacy", path, 200, false, errors),
    refillOn: jsonDate(row, "refillOn", path, false, errors),
    daysSupply: jsonInt(row, "daysSupply", path, 1, 3650, false, errors),
    supplyStartedOn: jsonDate(row, "supplyStartedOn", path, false, errors),
    remindDays: jsonInt(row, "remindDays", path, 1, 90, false, errors) ?? 7,
    withMeals: jsonBool(row, "withMeals", path, false, errors),
    active: jsonBool(row, "active", path, true, errors),
    notes: jsonText(row, "notes", path, 5000, false, errors),
  };
}

function readSpirometry(value: unknown, path: string, errors: ImportIssue[]): SpirometryIn {
  const row = objectFields(value, path, errors, ["date", "fev1Liters", "fev1Percent", "fvcLiters", "source", "notes"]);
  const item: SpirometryIn = {
    date: jsonDate(row, "date", path, true, errors) ?? "",
    fev1Liters: jsonNum(row, "fev1Liters", path, 0.2, 8, errors),
    fev1Percent: jsonNum(row, "fev1Percent", path, 5, 200, errors),
    fvcLiters: jsonNum(row, "fvcLiters", path, 0.2, 8, errors),
    source: jsonSource(row, path, errors),
    notes: jsonText(row, "notes", path, 5000, false, errors),
  };
  if (item.fev1Liters === null && item.fev1Percent === null && item.fvcLiters === null) {
    errors.push({ path, message: "Enter at least one of fev1Liters, fev1Percent, or fvcLiters." });
  }
  return item;
}

function readWeight(value: unknown, path: string, errors: ImportIssue[]): WeightIn {
  const row = objectFields(value, path, errors, ["date", "weightLb", "notes"]);
  return {
    date: jsonDate(row, "date", path, true, errors) ?? "",
    weightLb: jsonRequiredNum(row, "weightLb", path, 40, 500, errors),
    notes: jsonText(row, "notes", path, 5000, false, errors),
  };
}

function readCondition(value: unknown, path: string, errors: ImportIssue[]): ConditionIn {
  const row = objectFields(value, path, errors, ["name", "notedOn", "notes"]);
  return {
    name: jsonText(row, "name", path, 200, true, errors),
    notedOn: jsonDate(row, "notedOn", path, false, errors),
    notes: jsonText(row, "notes", path, 5000, false, errors),
  };
}

function readCare(value: unknown, path: string, errors: ImportIssue[]): CareTeamIn {
  const row = objectFields(value, path, errors, ["name", "role", "organization", "phone", "notes"]);
  return {
    name: jsonText(row, "name", path, 200, true, errors),
    role: jsonText(row, "role", path, 200, false, errors),
    organization: jsonText(row, "organization", path, 200, false, errors),
    phone: jsonText(row, "phone", path, 40, false, errors),
    notes: jsonText(row, "notes", path, 5000, false, errors),
  };
}

function readAppointment(value: unknown, path: string, errors: ImportIssue[]): AppointmentIn {
  const row = objectFields(value, path, errors, ["date", "time", "where", "with", "reason", "notes"]);
  return {
    date: jsonDate(row, "date", path, true, errors) ?? "",
    time: jsonTime(row, path, errors),
    where: jsonText(row, "where", path, 200, false, errors),
    with: jsonText(row, "with", path, 200, false, errors),
    reason: jsonText(row, "reason", path, 300, false, errors),
    notes: jsonText(row, "notes", path, 5000, false, errors),
  };
}

function readLab(value: unknown, path: string, errors: ImportIssue[]): LabIn {
  const row = objectFields(value, path, errors, ["date", "title", "notes"]);
  const notes = jsonText(row, "notes", path, 5000, true, errors);
  return {
    date: jsonDate(row, "date", path, true, errors) ?? "",
    title: jsonText(row, "title", path, 200, true, errors),
    notes,
  };
}

function objectFields(value: unknown, path: string, errors: ImportIssue[], allowed: string[]): Record<string, unknown> {
  if (!isObject(value)) {
    errors.push({ path, message: "Record must be an object." });
    return {};
  }
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) errors.push({ path: `${path}.${key}`, message: `Unknown field ${key}.` });
  }
  return value;
}

function jsonText(row: Record<string, unknown>, key: string, path: string, max: number, required: boolean, errors: ImportIssue[]): string {
  const value = row[key];
  if (value === undefined || value === null) {
    if (required) errors.push({ path: `${path}.${key}`, message: `${key} is required.` });
    return "";
  }
  if (typeof value !== "string") {
    errors.push({ path: `${path}.${key}`, message: `${key} must be a string.` });
    return "";
  }
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (required && !cleaned) errors.push({ path: `${path}.${key}`, message: `${key} is required.` });
  if (cleaned.length > max) errors.push({ path: `${path}.${key}`, message: `${key} is longer than ${max} characters.` });
  return cleaned.slice(0, max);
}

function jsonDate(row: Record<string, unknown>, key: string, path: string, required: boolean, errors: ImportIssue[]): string | null {
  const value = row[key];
  if (value === undefined || value === null || value === "") {
    if (required) errors.push({ path: `${path}.${key}`, message: `${key} is required (YYYY-MM-DD).` });
    return null;
  }
  if (typeof value !== "string" || !isIsoDate(value)) {
    errors.push({ path: `${path}.${key}`, message: `${key} must be YYYY-MM-DD.` });
    return null;
  }
  return value;
}

function jsonTime(row: Record<string, unknown>, path: string, errors: ImportIssue[]): string | null {
  const value = row.time;
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !isTime(value)) {
    errors.push({ path: `${path}.time`, message: "time must be HH:MM in 24-hour time, or null." });
    return null;
  }
  return value;
}

function jsonTimes(row: Record<string, unknown>, path: string, errors: ImportIssue[]): string[] {
  const value = row.times;
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    errors.push({ path: `${path}.times`, message: "times must be an array of HH:MM strings." });
    return [];
  }
  const times: string[] = [];
  for (const item of value) {
    if (!isTime(item)) {
      errors.push({ path: `${path}.times`, message: `Invalid time ${item}. Use HH:MM.` });
      continue;
    }
    if (!times.includes(item)) times.push(item);
  }
  if (times.length > 12) errors.push({ path: `${path}.times`, message: "A record can have at most 12 times." });
  return times.sort();
}

function jsonNum(row: Record<string, unknown>, key: string, path: string, min: number, max: number, errors: ImportIssue[]): number | null {
  const value = row[key];
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    errors.push({ path: `${path}.${key}`, message: `${key} must be a number from ${min} to ${max}, or null.` });
    return null;
  }
  return Math.round(value * 100) / 100;
}

function jsonRequiredNum(row: Record<string, unknown>, key: string, path: string, min: number, max: number, errors: ImportIssue[]): number {
  const value = jsonNum(row, key, path, min, max, errors);
  if (value === null && (row[key] === undefined || row[key] === null)) {
    errors.push({ path: `${path}.${key}`, message: `${key} is required.` });
  }
  return value ?? min;
}

function jsonInt(row: Record<string, unknown>, key: string, path: string, min: number, max: number, required: boolean, errors: ImportIssue[]): number | null {
  const value = row[key];
  if (value === undefined || value === null || value === "") {
    if (required) errors.push({ path: `${path}.${key}`, message: `${key} is required.` });
    return null;
  }
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    errors.push({ path: `${path}.${key}`, message: `${key} must be a whole number from ${min} to ${max}.` });
    return null;
  }
  return value;
}

function jsonBool(row: Record<string, unknown>, key: string, path: string, fallback: boolean, errors: ImportIssue[]): boolean {
  const value = row[key];
  if (value === undefined || value === null) return fallback;
  if (typeof value !== "boolean") {
    errors.push({ path: `${path}.${key}`, message: `${key} must be true or false.` });
    return fallback;
  }
  return value;
}

function jsonSource(row: Record<string, unknown>, path: string, errors: ImportIssue[]): "clinic" | "home" {
  const value = row.source;
  if (value === undefined || value === null || value === "") return "clinic";
  if (value !== "clinic" && value !== "home") {
    errors.push({ path: `${path}.source`, message: 'source must be "clinic" or "home".' });
    return "clinic";
  }
  return value;
}

function requiredText(value: string, path: string, max: number, errors: ImportIssue[]): string {
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (!cleaned) errors.push({ path, message: "This field is required." });
  if (cleaned.length > max) errors.push({ path, message: `Must be ${max} characters or fewer.` });
  return cleaned.slice(0, max);
}

function optionalText(value: string, max: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function requiredDate(value: string, path: string, errors: ImportIssue[]): string {
  const date = value.trim();
  if (!isIsoDate(date)) errors.push({ path, message: "Use YYYY-MM-DD." });
  return isIsoDate(date) ? date : "";
}

function optionalDate(value: string, path: string, errors: ImportIssue[]): string | null {
  const date = value.trim();
  if (!date) return null;
  if (!isIsoDate(date)) errors.push({ path, message: "Use YYYY-MM-DD or leave blank." });
  return isIsoDate(date) ? date : null;
}

function optionalTime(value: string, path: string, errors: ImportIssue[]): string | null {
  const time = value.trim();
  if (!time) return null;
  if (!isTime(time)) errors.push({ path, message: "Use HH:MM or leave blank." });
  return isTime(time) ? time : null;
}

function timesFromCsv(value: string, path: string, errors: ImportIssue[]): string[] {
  const times: string[] = [];
  for (const part of value.split(";")) {
    const time = part.trim();
    if (!time) continue;
    if (!isTime(time)) errors.push({ path, message: `Invalid time ${time}. Use HH:MM, separated by semicolons.` });
    else if (!times.includes(time)) times.push(time);
  }
  if (times.length > 12) errors.push({ path, message: "A record can have at most 12 times." });
  return times.sort();
}

function optionalNumCell(value: string, path: string, min: number, max: number, errors: ImportIssue[]): number | null {
  const raw = value.trim();
  if (!raw) return null;
  if (!/^\d+(\.\d+)?$/.test(raw)) {
    errors.push({ path, message: `Must be a number from ${min} to ${max}, or blank.` });
    return null;
  }
  const n = Number(raw);
  if (n < min || n > max) errors.push({ path, message: `Must be from ${min} to ${max}.` });
  return Math.round(n * 100) / 100;
}

function requiredNumCell(value: string, path: string, min: number, max: number, errors: ImportIssue[]): number {
  const n = optionalNumCell(value, path, min, max, errors);
  if (n === null && value.trim() === "") errors.push({ path, message: "This number is required." });
  return n ?? min;
}

function optionalIntCell(value: string, path: string, min: number, max: number, errors: ImportIssue[]): number | null {
  const raw = value.trim();
  if (!raw) return null;
  if (!/^\d+$/.test(raw)) {
    errors.push({ path, message: `Must be a whole number from ${min} to ${max}, or blank.` });
    return null;
  }
  const n = Number(raw);
  if (n < min || n > max) errors.push({ path, message: `Must be from ${min} to ${max}.` });
  return n;
}

function boolCell(value: string, path: string, fallback: boolean, errors: ImportIssue[]): boolean {
  const raw = value.trim().toLowerCase();
  if (!raw) return fallback;
  if (["true", "yes", "1"].includes(raw)) return true;
  if (["false", "no", "0"].includes(raw)) return false;
  errors.push({ path, message: "Use true or false, or leave blank." });
  return fallback;
}

function sourceCell(value: string, path: string, errors: ImportIssue[]): "clinic" | "home" {
  const raw = value.trim().toLowerCase();
  if (!raw) return "clinic";
  if (raw === "clinic" || raw === "home") return raw;
  errors.push({ path, message: "source must be clinic or home." });
  return "clinic";
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseCsvTable(text: string): { ok: true; rows: string[][] } | { ok: false; errors: ImportIssue[] } {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += char;
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === ",") {
      row.push(cell);
      cell = "";
      continue;
    }
    if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      row.push(cell);
      cell = "";
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      continue;
    }
    cell += char;
  }
  if (quoted) return { ok: false, errors: [{ path: "file", message: "A quoted CSV cell was not closed." }] };
  row.push(cell);
  if (row.some((value) => value.trim() !== "")) rows.push(row);
  return { ok: true, rows };
}

function norm(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function importKey(parts: string[]): string {
  return createHash("sha256").update(parts.join("\u001f")).digest("hex").slice(0, 32);
}

export async function applyImport(sql: Sql, userId: string, document: ImportDocument): Promise<ImportCounts> {
  for (const item of document.medications) await upsertMedication(sql, userId, item);
  for (const item of document.spirometry) await upsertSpirometry(sql, userId, item);
  for (const item of document.weights) await upsertWeight(sql, userId, item);
  for (const item of document.conditions) await upsertCondition(sql, userId, item);
  for (const item of document.careTeam) await upsertCare(sql, userId, item);
  for (const item of document.appointments) await upsertAppointment(sql, userId, item);
  for (const item of document.labs) await upsertLab(sql, userId, item);
  return countsOf(document);
}

async function existingId(sql: Sql, statement: string, params: unknown[]): Promise<string | null> {
  const result = await sql.query<{ id: string }>(statement, params);
  return result.rows[0]?.id ?? null;
}

async function upsertMedication(sql: Sql, userId: string, item: MedicationIn): Promise<void> {
  const key = importKey(["medication", norm(item.name), norm(item.dose)]);
  const id = await existingId(
    sql,
    `select id from medication
     where user_id = $1 and (import_key = $2 or (import_key is null and lower(name) = lower($3) and lower(dose) = lower($4)))
     order by case when import_key = $2 then 0 else 1 end
     limit 1`,
    [userId, key, item.name, item.dose],
  );
  const params = [
    item.name, item.dose, item.frequency, item.times, item.pharmacy, item.refillOn, item.daysSupply,
    item.supplyStartedOn, item.remindDays, item.withMeals, item.active, item.notes, key,
  ];
  if (id) {
    await sql.query(
      `update medication set name=$3, dose=$4, frequency=$5, times=$6, pharmacy=$7, refill_on=$8::date,
        days_supply=$9, supply_started_on=$10::date, remind_days=$11, with_meals=$12, active=$13, notes=$14,
        import_key=$15, imported_at=now(), is_sample=false
       where id=$1 and user_id=$2`,
      [id, userId, ...params],
    );
    return;
  }
  await sql.query(
    `insert into medication
      (user_id, name, dose, frequency, times, pharmacy, refill_on, days_supply, supply_started_on, remind_days, with_meals, active, notes, import_key, imported_at)
     values ($1,$2,$3,$4,$5,$6,$7::date,$8,$9::date,$10,$11,$12,$13,$14,now())`,
    [userId, ...params],
  );
}

async function upsertSpirometry(sql: Sql, userId: string, item: SpirometryIn): Promise<void> {
  const key = importKey(["spirometry", item.date, item.source]);
  const id = await existingId(
    sql,
    `select id from spirometry
     where user_id = $1 and (import_key = $2 or (import_key is null and measured_on = $3::date and source = $4))
     order by case when import_key = $2 then 0 else 1 end
     limit 1`,
    [userId, key, item.date, item.source],
  );
  if (id) {
    await sql.query(
      `update spirometry set measured_on=$3::date, fev1_liters=$4, fev1_percent=$5, fvc_liters=$6, source=$7, notes=$8,
        import_key=$9, imported_at=now(), is_sample=false
       where id=$1 and user_id=$2`,
      [id, userId, item.date, item.fev1Liters, item.fev1Percent, item.fvcLiters, item.source, item.notes, key],
    );
    return;
  }
  await sql.query(
    `insert into spirometry (user_id, measured_on, fev1_liters, fev1_percent, fvc_liters, source, notes, import_key, imported_at)
     values ($1,$2::date,$3,$4,$5,$6,$7,$8,now())`,
    [userId, item.date, item.fev1Liters, item.fev1Percent, item.fvcLiters, item.source, item.notes, key],
  );
}

async function upsertWeight(sql: Sql, userId: string, item: WeightIn): Promise<void> {
  await sql.query(
    `insert into daily_log (user_id, log_date, weight_lb, notes, weight_imported)
     values ($1, $2::date, $3, $4, true)
     on conflict (user_id, log_date) do update set
       weight_lb = excluded.weight_lb,
       weight_imported = true,
       is_sample = false,
       cough = case when daily_log.is_sample then null else daily_log.cough end,
       mucus_amount = case when daily_log.is_sample then null else daily_log.mucus_amount end,
       mucus_color = case when daily_log.is_sample then null else daily_log.mucus_color end,
       sob = case when daily_log.is_sample then null else daily_log.sob end,
       energy = case when daily_log.is_sample then null else daily_log.energy end,
       sleep_hours = case when daily_log.is_sample then null else daily_log.sleep_hours end,
       sleep_quality = case when daily_log.is_sample then null else daily_log.sleep_quality end,
       appetite = case when daily_log.is_sample then null else daily_log.appetite end,
       gi = case when daily_log.is_sample then null else daily_log.gi end,
       temperature_f = case when daily_log.is_sample then null else daily_log.temperature_f end,
       notes = case
         when daily_log.is_sample then excluded.notes
         when daily_log.notes = '' and excluded.notes <> '' then excluded.notes
         else daily_log.notes
       end,
       updated_at = now()`,
    [userId, item.date, item.weightLb, item.notes],
  );
}

async function upsertCondition(sql: Sql, userId: string, item: ConditionIn): Promise<void> {
  const key = importKey(["condition", norm(item.name)]);
  const id = await existingId(
    sql,
    `select id from condition
     where user_id = $1 and (import_key = $2 or (import_key is null and lower(name) = lower($3)))
     order by case when import_key = $2 then 0 else 1 end
     limit 1`,
    [userId, key, item.name],
  );
  if (id) {
    await sql.query(
      `update condition set name=$3, noted_on=$4::date, notes=$5, import_key=$6, imported_at=now(), is_sample=false
       where id=$1 and user_id=$2`,
      [id, userId, item.name, item.notedOn, item.notes, key],
    );
    return;
  }
  await sql.query(
    `insert into condition (user_id, name, noted_on, notes, import_key, imported_at)
     values ($1,$2,$3::date,$4,$5,now())`,
    [userId, item.name, item.notedOn, item.notes, key],
  );
}

async function upsertCare(sql: Sql, userId: string, item: CareTeamIn): Promise<void> {
  const key = importKey(["care", norm(item.name), norm(item.role)]);
  const id = await existingId(
    sql,
    `select id from care_contact
     where user_id = $1 and (import_key = $2 or (import_key is null and lower(name) = lower($3) and lower(role) = lower($4)))
     order by case when import_key = $2 then 0 else 1 end
     limit 1`,
    [userId, key, item.name, item.role],
  );
  if (id) {
    await sql.query(
      `update care_contact set name=$3, role=$4, organization=$5, phone=$6, notes=$7, import_key=$8, imported_at=now(), is_sample=false
       where id=$1 and user_id=$2`,
      [id, userId, item.name, item.role, item.organization, item.phone, item.notes, key],
    );
    return;
  }
  await sql.query(
    `insert into care_contact (user_id, name, role, organization, phone, notes, import_key, imported_at)
     values ($1,$2,$3,$4,$5,$6,$7,now())`,
    [userId, item.name, item.role, item.organization, item.phone, item.notes, key],
  );
}

async function upsertAppointment(sql: Sql, userId: string, item: AppointmentIn): Promise<void> {
  const key = importKey(["appointment", item.date, item.time ?? "", norm(item.where), norm(item.with)]);
  const id = await existingId(
    sql,
    `select id from appointment
     where user_id = $1 and (
       import_key = $2 or (
         import_key is null and appt_date = $3::date and coalesce(appt_time, '') = $4
         and lower(place) = lower($5) and lower(with_whom) = lower($6)
       )
     )
     order by case when import_key = $2 then 0 else 1 end
     limit 1`,
    [userId, key, item.date, item.time ?? "", item.where, item.with],
  );
  if (id) {
    await sql.query(
      `update appointment set appt_date=$3::date, appt_time=$4, place=$5, with_whom=$6, reason=$7, notes=$8,
        import_key=$9, imported_at=now(), is_sample=false
       where id=$1 and user_id=$2`,
      [id, userId, item.date, item.time, item.where, item.with, item.reason, item.notes, key],
    );
    return;
  }
  await sql.query(
    `insert into appointment (user_id, appt_date, appt_time, place, with_whom, reason, notes, import_key, imported_at)
     values ($1,$2::date,$3,$4,$5,$6,$7,$8,now())`,
    [userId, item.date, item.time, item.where, item.with, item.reason, item.notes, key],
  );
}

async function upsertLab(sql: Sql, userId: string, item: LabIn): Promise<void> {
  const key = importKey(["lab", item.date, norm(item.title)]);
  const id = await existingId(
    sql,
    `select id from lab_note
     where user_id = $1 and (import_key = $2 or (import_key is null and noted_on = $3::date and lower(title) = lower($4)))
     order by case when import_key = $2 then 0 else 1 end
     limit 1`,
    [userId, key, item.date, item.title],
  );
  if (id) {
    await sql.query(
      `update lab_note set noted_on=$3::date, title=$4, notes=$5, import_key=$6, imported_at=now(), is_sample=false
       where id=$1 and user_id=$2`,
      [id, userId, item.date, item.title, item.notes, key],
    );
    return;
  }
  await sql.query(
    `insert into lab_note (user_id, noted_on, title, notes, import_key, imported_at)
     values ($1,$2::date,$3,$4,$5,now())`,
    [userId, item.date, item.title, item.notes, key],
  );
}
