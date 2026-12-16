import { importDocumentToCsv, type ImportDocument } from "./import";
import {
  enzymesBetween,
  foodsBetween,
  listAppointments,
  listCare,
  listConditions,
  listLabs,
  listLungs,
  listMeals,
  listMedications,
  listQuestions,
  listTreatments,
  logsBetween,
  mealPhoto,
  type Viewer,
} from "./records";
import type { Sql } from "./sql";

export async function importDocumentForUser(sql: Sql, userId: string): Promise<ImportDocument> {
  const [meds, lungs, logs, conditions, care, appointments, labs] = await Promise.all([
    listMedications(sql, userId),
    listLungs(sql, userId),
    logsBetween(sql, userId, "1900-01-01", "2100-12-31"),
    listConditions(sql, userId),
    listCare(sql, userId),
    listAppointments(sql, userId),
    listLabs(sql, userId),
  ]);
  return {
    format: "daybook-import",
    version: 1,
    medications: meds.map((med) => ({
      name: med.name,
      dose: med.dose,
      frequency: med.frequency,
      times: med.times,
      pharmacy: med.pharmacy,
      refillOn: med.refillOn,
      daysSupply: med.daysSupply,
      supplyStartedOn: med.supplyStartedOn,
      remindDays: med.remindDays,
      withMeals: med.withMeals,
      active: med.active,
      notes: med.notes,
    })),
    spirometry: lungs
      .filter((lung) => lung.fev1Liters !== null || lung.fev1Percent !== null || lung.fvcLiters !== null)
      .map((lung) => ({
        date: lung.date,
        fev1Liters: lung.fev1Liters,
        fev1Percent: lung.fev1Percent,
        fvcLiters: lung.fvcLiters,
        source: lung.source,
        notes: lung.notes,
      })),
    weights: logs.flatMap((log) => (log.weightLb === null ? [] : [{ date: log.date, weightLb: log.weightLb, notes: log.notes }])),
    conditions: conditions.map((item) => ({ name: item.name, notedOn: item.notedOn, notes: item.notes })),
    careTeam: care.map((item) => ({
      name: item.name,
      role: item.role,
      organization: item.organization,
      phone: item.phone,
      notes: item.notes,
    })),
    appointments: appointments.map((item) => ({
      date: item.date,
      time: item.time,
      where: item.place,
      with: item.withWhom,
      reason: item.reason,
      notes: item.notes,
    })),
    labs: labs.map((item) => ({ date: item.date, title: item.title, notes: item.notes })),
  };
}

export function historyCsv(document: ImportDocument): string {
  return importDocumentToCsv(document);
}

export async function backupForUser(sql: Sql, viewer: Viewer, photos: boolean) {
  const userId = viewer.id;
  const [logs, treatments, medications, lungs, foods, meals, enzymes, conditions, care, appointments, labs, questions] = await Promise.all([
    logsBetween(sql, userId, "1900-01-01", "2100-12-31"),
    listTreatments(sql, userId),
    listMedications(sql, userId),
    listLungs(sql, userId),
    foodsBetween(sql, userId, "1900-01-01", "2100-12-31"),
    listMeals(sql, userId, 500),
    enzymesBetween(sql, userId, "1900-01-01", "2100-12-31"),
    listConditions(sql, userId),
    listCare(sql, userId),
    listAppointments(sql, userId),
    listLabs(sql, userId),
    listQuestions(sql, userId),
  ]);
  const mealRows = [];
  for (const meal of meals) {
    let photoBase64: string | undefined;
    let photoType: string | undefined;
    if (photos && meal.hasPhoto) {
      const photo = await mealPhoto(sql, userId, meal.id);
      if (photo) {
        photoBase64 = photo.bytes.toString("base64");
        photoType = photo.type;
      }
    }
    mealRows.push({
      date: meal.date,
      at: meal.at,
      notes: meal.notes,
      enzymeAnswered: meal.enzymeAnswered,
      enzymeTaken: meal.enzymeTaken,
      items: meal.items,
      hasPhoto: meal.hasPhoto,
      ...(photoBase64 && photoType ? { photoBase64, photoType } : {}),
    });
  }
  return {
    format: "daybook-backup",
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: {
      email: viewer.email,
      name: viewer.name,
      timezone: viewer.timezone,
      calorieGoal: viewer.calorieGoal,
      sodiumMgGoal: viewer.sodiumMgGoal,
      fluidOzGoal: viewer.fluidOzGoal,
      clinicName: viewer.clinicName,
      checkinTime: viewer.checkinTime,
    },
    dailyLogs: logs,
    treatments,
    medications,
    spirometry: lungs,
    foods,
    meals: mealRows,
    enzymes,
    conditions,
    careTeam: care,
    appointments,
    labs,
    questions,
  };
}

export function backupCsv(backup: Awaited<ReturnType<typeof backupForUser>>): string {
  const rows: string[][] = [["section", "date", "name", "detail", "amount", "notes"]];
  const add = (section: string, date: string, name: string, detail: string, amount: string | number | null, notes: string) => {
    rows.push([section, date, name, detail, amount === null ? "" : String(amount), notes].map(csvCell));
  };
  for (const log of backup.dailyLogs) {
    add("log", log.date, "check-in", `cough ${log.cough ?? ""} mucus ${log.mucusAmount ?? ""} ${log.mucusColor ?? ""}`.trim(), log.weightLb, log.notes);
  }
  for (const item of backup.treatments) add("treatment", "", item.name, item.kind, item.times.join(";"), "");
  for (const item of backup.medications) add("medication", item.refillOn ?? "", item.name, item.dose, item.frequency, item.notes);
  for (const item of backup.spirometry) add("spirometry", item.date, item.source, `${item.fev1Liters ?? ""} L`, item.fev1Percent, item.notes);
  for (const item of backup.foods) add("food", item.date, item.name, `${item.sodiumMg} mg sodium`, item.calories, "");
  for (const meal of backup.meals) {
    for (const item of meal.items) add("meal", meal.date, item.name, item.portion, item.calories, meal.notes);
  }
  for (const item of backup.enzymes) add("enzyme", item.date, item.label, item.taken ? "taken" : "skipped", item.capsules, "");
  for (const item of backup.conditions) add("condition", item.notedOn ?? "", item.name, "", "", item.notes);
  for (const item of backup.careTeam) add("care_team", "", item.name, item.role, item.phone, item.notes);
  for (const item of backup.appointments) add("appointment", item.date, item.withWhom, item.place, item.time ?? "", item.reason);
  for (const item of backup.labs) add("lab", item.date, item.title, "", "", item.notes);
  for (const item of backup.questions) add("question", "", item.body, item.resolved ? "resolved" : "open", "", "");
  return `${rows.map((row) => row.join(",")).join("\n")}\n`;
}

function csvCell(value: string): string {
  let text = value;
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}
