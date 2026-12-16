"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getIdentity } from "@/cursor/identity";
import { headers } from "next/headers";
import { zonedParts, isIsoDate, isTime } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { getGate } from "@/lib/auth";
import { toJpeg } from "@/lib/photos";
import { insertSample } from "@/lib/sample";
import { identifyFoods, type FoodGuess } from "@/lib/vision";
import {
  addAllowlist,
  addFood,
  addQuestion,
  answerEnzymes,
  claimOwner,
  clearDailyLog,
  createMeal,
  deleteAppointment,
  deleteCare,
  deleteCondition,
  deleteFood,
  deleteLab,
  deleteLung,
  deleteMeal,
  deleteMedication,
  deleteQuestion,
  deleteSample,
  deleteTreatment,
  eraseHealth,
  removeAllowlist,
  removeImported,
  saveAppointment,
  saveCare,
  saveCondition,
  saveDailyLog,
  saveLab,
  saveLung,
  saveMedication,
  saveProfile,
  saveTreatment,
  setMedicationActive,
  setTreatmentActive,
  toggleMedication,
  toggleQuestion,
  toggleTreatment,
} from "@/lib/records";
import { emailOf, isUuid, mucusColor, parseTimes, scale, sodiumFromSaltGrams, zoneOf } from "@/lib/validate";

function refresh() {
  for (const path of ["/", "/log", "/care", "/care/meds", "/lungs", "/nutrition", "/alerts", "/visit", "/history", "/history", "/settings", "/more"]) {
    revalidatePath(path);
  }
}

async function context() {
  const gate = await getGate();
  if (!gate.ok) return null;
  return { db: await getDb(), viewer: gate.viewer, today: zonedParts(gate.viewer.timezone).date };
}

function go(path: string, code?: string): never {
  redirect(code ? `${path}${path.includes("?") ? "&" : "?"}e=${code}` : path);
}

function str(form: FormData, name: string): string {
  return String(form.get(name) ?? "").trim();
}

function optNum(form: FormData, name: string, min: number, max: number): number | null | "bad" {
  const raw = str(form, name);
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) return "bad";
  return Math.round(n * 10) / 10;
}

function optInt(form: FormData, name: string, min: number, max: number): number | null | "bad" {
  const raw = str(form, name);
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) return "bad";
  return n;
}

export async function claimRecord(): Promise<void> {
  const headerList = await headers();
  const identity = await getIdentity({ headers: headerList });
  if (!identity.verified || identity.kind !== "person") go("/");
  const db = await getDb();
  await claimOwner(db, {
    id: `${identity.stage}:${identity.sub}`,
    sub: identity.sub,
    stage: identity.stage,
    email: identity.email,
    name: identity.name,
  });
  refresh();
  redirect("/");
}

export async function saveLog(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) go("/");
  const date = str(form, "date");
  if (!isIsoDate(date)) go("/log", "date");
  const cough = scale(str(form, "cough"));
  const mucusAmount = scale(str(form, "mucus"));
  const sob = scale(str(form, "sob"));
  const energy = scale(str(form, "energy"));
  const sleepQuality = scale(str(form, "sleepQuality"));
  const appetite = scale(str(form, "appetite"));
  const gi = scale(str(form, "gi"));
  const color = mucusColor(str(form, "mucusColor"));
  const weight = optNum(form, "weight", 40, 500);
  const temp = optNum(form, "temp", 90, 110);
  const sleep = optNum(form, "sleep", 0, 24);
  if ([cough, mucusAmount, sob, energy, sleepQuality, appetite, gi].includes("invalid")) go(`/log?date=${date}`, "scale");
  if (color === "invalid") go(`/log?date=${date}`, "color");
  if (weight === "bad") go(`/log?date=${date}`, "weight");
  if (temp === "bad") go(`/log?date=${date}`, "temp");
  if (sleep === "bad") go(`/log?date=${date}`, "sleep");
  await saveDailyLog(ctx.db, ctx.viewer.id, {
    date,
    cough: cough === "invalid" ? null : cough,
    mucusAmount: mucusAmount === "invalid" ? null : mucusAmount,
    mucusColor: color,
    sob: sob === "invalid" ? null : sob,
    energy: energy === "invalid" ? null : energy,
    sleepHours: sleep,
    sleepQuality: sleepQuality === "invalid" ? null : sleepQuality,
    appetite: appetite === "invalid" ? null : appetite,
    gi: gi === "invalid" ? null : gi,
    weightLb: weight,
    temperatureF: temp,
    notes: str(form, "notes").slice(0, 5000),
  });
  refresh();
  redirect(`/log?date=${date}&saved=1`);
}

export async function clearLog(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) go("/");
  const date = str(form, "date");
  if (!isIsoDate(date)) go("/log");
  await clearDailyLog(ctx.db, ctx.viewer.id, date);
  refresh();
  redirect("/log");
}

export async function toggleTreatmentAction(id: string, date: string, time: string): Promise<void> {
  const ctx = await context();
  if (!ctx || !isUuid(id) || !isIsoDate(date) || !isTime(time)) return;
  await toggleTreatment(ctx.db, ctx.viewer.id, id, date, time);
  refresh();
}

export async function toggleMedAction(id: string, date: string, time: string): Promise<void> {
  const ctx = await context();
  if (!ctx || !isUuid(id) || !isIsoDate(date) || !isTime(time)) return;
  await toggleMedication(ctx.db, ctx.viewer.id, id, date, time);
  refresh();
}

export async function saveTreatmentAction(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) go("/care");
  const name = str(form, "name").slice(0, 200);
  const kind = str(form, "kind");
  const times = parseTimes(str(form, "times"));
  const id = str(form, "id");
  if (!name || !["airway", "nebulizer", "other"].includes(kind) || times === "invalid" || times.length === 0) go("/care", "routine");
  if (id && !isUuid(id)) go("/care", "routine");
  await saveTreatment(ctx.db, ctx.viewer.id, { id: id || undefined, name, kind, times: times as string[] });
  refresh();
  redirect("/care");
}

export async function treatmentState(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) return;
  const id = str(form, "id");
  if (!isUuid(id)) return;
  if (str(form, "op") === "delete") await deleteTreatment(ctx.db, ctx.viewer.id, id);
  else await setTreatmentActive(ctx.db, ctx.viewer.id, id, str(form, "op") !== "pause");
  refresh();
}

export async function saveMedAction(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) go("/care/meds");
  const name = str(form, "name").slice(0, 200);
  const times = parseTimes(str(form, "times"));
  const remind = optInt(form, "remindDays", 1, 90);
  const supply = optInt(form, "daysSupply", 1, 3650);
  const refill = str(form, "refillOn");
  const started = str(form, "supplyStartedOn");
  const id = str(form, "id");
  if (!name || times === "invalid" || remind === "bad" || supply === "bad") go("/care/meds", "med");
  if ((refill && !isIsoDate(refill)) || (started && !isIsoDate(started)) || (id && !isUuid(id))) go("/care/meds", "med");
  await saveMedication(ctx.db, ctx.viewer.id, {
    id: id || undefined,
    name,
    dose: str(form, "dose").slice(0, 200),
    frequency: str(form, "frequency").slice(0, 200),
    times: times as string[],
    pharmacy: str(form, "pharmacy").slice(0, 200),
    refillOn: refill || null,
    daysSupply: supply,
    supplyStartedOn: started || null,
    remindDays: remind ?? 7,
    withMeals: form.get("withMeals") === "on",
    active: true,
    notes: str(form, "notes").slice(0, 5000),
  });
  refresh();
  redirect("/care/meds");
}

export async function medState(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) return;
  const id = str(form, "id");
  if (!isUuid(id)) return;
  if (str(form, "op") === "delete") await deleteMedication(ctx.db, ctx.viewer.id, id);
  else await setMedicationActive(ctx.db, ctx.viewer.id, id, str(form, "op") !== "pause");
  refresh();
}

export async function saveLungAction(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) go("/lungs");
  const date = str(form, "date");
  const source = str(form, "source");
  const liters = optNum(form, "fev1Liters", 0.2, 8);
  const percent = optNum(form, "fev1Percent", 5, 200);
  const fvc = optNum(form, "fvcLiters", 0.2, 8);
  if (!isIsoDate(date) || (source !== "clinic" && source !== "home")) go("/lungs", "lung");
  if (liters === "bad" || percent === "bad" || fvc === "bad") go("/lungs", "lung");
  if (liters === null && percent === null && fvc === null) go("/lungs", "lung");
  await saveLung(ctx.db, ctx.viewer.id, {
    date,
    fev1Liters: liters,
    fev1Percent: percent,
    fvcLiters: fvc,
    source,
    notes: str(form, "notes").slice(0, 5000),
  });
  refresh();
  redirect("/lungs?saved=1");
}

export async function deleteLungAction(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) return;
  const id = str(form, "id");
  if (isUuid(id)) await deleteLung(ctx.db, ctx.viewer.id, id);
  refresh();
}

export async function addFoodAction(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) go("/nutrition");
  const name = str(form, "name").slice(0, 200);
  const calories = optInt(form, "calories", 0, 5000);
  const unit = str(form, "saltUnit");
  const saltRaw = optNum(form, "salt", 0, unit === "g" ? 50 : 20000);
  const fluid = optNum(form, "fluid", 0, 300);
  const fat = optNum(form, "fat", 0, 500);
  const protein = optNum(form, "protein", 0, 500);
  if (!name || calories === "bad" || calories === null || saltRaw === "bad" || saltRaw === null) go("/nutrition", "food");
  if (fluid === "bad" || fat === "bad" || protein === "bad") go("/nutrition", "food");
  const sodiumMg = unit === "g" ? sodiumFromSaltGrams(saltRaw) : Math.round(saltRaw);
  await addFood(ctx.db, ctx.viewer.id, {
    date: ctx.today,
    name,
    calories,
    sodiumMg,
    fatG: fat,
    proteinG: protein,
    fluidOz: fluid,
  });
  refresh();
  redirect("/nutrition");
}

export async function deleteFoodAction(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) return;
  const id = str(form, "id");
  if (isUuid(id)) await deleteFood(ctx.db, ctx.viewer.id, id);
  refresh();
}

export async function analyzePhoto(form: FormData): Promise<{ ok: true; items: FoodGuess[] } | { ok: false; error: string }> {
  const ctx = await context();
  if (!ctx) return { ok: false, error: "Sign in to use photo identification." };
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a photo first." };
  if (file.size > 8_000_000) return { ok: false, error: "That photo is too large. Try a closer crop." };
  try {
    const jpeg = await toJpeg(Buffer.from(await file.arrayBuffer()));
    return identifyFoods(jpeg);
  } catch {
    return { ok: false, error: "That photo couldn't be read. Use the camera, or choose a JPEG, and you can still type the meal." };
  }
}

export async function saveMealAction(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) go("/nutrition");
  let items: { name: string; portion: string; calories: number; sodiumMg: number; fatG: number | null; proteinG: number | null }[] = [];
  try {
    const parsed = JSON.parse(str(form, "items")) as unknown[];
    if (!Array.isArray(parsed) || parsed.length > 30) go("/nutrition", "meal");
    items = parsed.map((item) => {
      const row = item as Record<string, unknown>;
      const name = String(row.name ?? "").trim().slice(0, 200);
      if (!name) throw new Error("name");
      const calories = Number(row.calories);
      const sodiumMg = Number(row.sodiumMg);
      if (!Number.isFinite(calories) || calories < 0 || calories > 5000) throw new Error("cal");
      if (!Number.isFinite(sodiumMg) || sodiumMg < 0 || sodiumMg > 20000) throw new Error("salt");
      const fat = row.fatG === null || row.fatG === "" ? null : Number(row.fatG);
      const protein = row.proteinG === null || row.proteinG === "" ? null : Number(row.proteinG);
      return {
        name,
        portion: String(row.portion ?? "").trim().slice(0, 200),
        calories: Math.round(calories),
        sodiumMg: Math.round(sodiumMg),
        fatG: fat !== null && Number.isFinite(fat) ? fat : null,
        proteinG: protein !== null && Number.isFinite(protein) ? protein : null,
      };
    });
  } catch {
    go("/nutrition", "meal");
  }
  if (items.length === 0) go("/nutrition", "meal");
  let photo: Buffer | null = null;
  const file = form.get("photo");
  if (file instanceof File && file.size > 0) {
    if (file.size > 8_000_000) go("/nutrition", "photo");
    try {
      photo = await toJpeg(Buffer.from(await file.arrayBuffer()));
    } catch {
      go("/nutrition", "photo");
    }
  }
  const id = await createMeal(ctx.db, ctx.viewer.id, { date: ctx.today, notes: str(form, "notes").slice(0, 2000), photo, items });
  refresh();
  redirect(`/nutrition/${id}?enzymes=1`);
}

export async function enzymesAction(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) go("/nutrition");
  const mealId = str(form, "mealId");
  const linked = mealId && isUuid(mealId) ? mealId : "";
  const capsules = optInt(form, "capsules", 0, 30);
  if (capsules === "bad") go(linked ? `/nutrition/${linked}?enzymes=1` : "/nutrition", "enzymes");
  const date = str(form, "date");
  const taken = str(form, "taken") === "yes";
  await answerEnzymes(ctx.db, ctx.viewer.id, {
    mealId: linked || null,
    date: isIsoDate(date) ? date : ctx.today,
    label: str(form, "label").slice(0, 80) || "meal",
    taken,
    capsules: taken ? (capsules ?? 0) : 0,
  });
  refresh();
  redirect(linked ? `/nutrition/${linked}` : "/nutrition");
}

export async function deleteMealAction(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) return;
  const id = str(form, "id");
  if (isUuid(id)) await deleteMeal(ctx.db, ctx.viewer.id, id);
  refresh();
  redirect("/nutrition?view=diary");
}

export async function saveQuestion(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) go("/visit");
  const body = str(form, "body").slice(0, 1000);
  if (!body) go("/visit", "question");
  await addQuestion(ctx.db, ctx.viewer.id, body);
  refresh();
  redirect("/visit");
}

export async function questionState(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) return;
  const id = str(form, "id");
  if (!isUuid(id)) return;
  if (str(form, "op") === "delete") await deleteQuestion(ctx.db, ctx.viewer.id, id);
  else await toggleQuestion(ctx.db, ctx.viewer.id, id);
  refresh();
}

export async function saveHistory(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) go("/history");
  const kind = str(form, "kind");
  const name = str(form, "name").slice(0, 200);
  const notes = str(form, "notes").slice(0, 5000);
  const date = str(form, "date");
  if (date && !isIsoDate(date)) go("/history", "history");
  if (kind === "condition") {
    if (!name) go("/history", "history");
    await saveCondition(ctx.db, ctx.viewer.id, { name, notedOn: date || null, notes });
  } else if (kind === "care") {
    if (!name) go("/history", "history");
    await saveCare(ctx.db, ctx.viewer.id, {
      name,
      role: str(form, "role").slice(0, 200),
      organization: str(form, "organization").slice(0, 200),
      phone: str(form, "phone").slice(0, 40),
      notes,
    });
  } else if (kind === "appointment") {
    if (!date) go("/history", "history");
    const time = str(form, "time");
    if (time && !isTime(time)) go("/history", "history");
    await saveAppointment(ctx.db, ctx.viewer.id, {
      date,
      time: time || null,
      place: str(form, "place").slice(0, 200),
      withWhom: str(form, "with").slice(0, 200),
      reason: str(form, "reason").slice(0, 300),
      notes,
    });
  } else if (kind === "lab") {
    const title = str(form, "title").slice(0, 200);
    if (!date || !title || !notes) go("/history", "history");
    await saveLab(ctx.db, ctx.viewer.id, { date, title, notes });
  }
  refresh();
  redirect("/history");
}

export async function deleteHistory(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) return;
  const id = str(form, "id");
  if (!isUuid(id)) return;
  const kind = str(form, "kind");
  if (kind === "condition") await deleteCondition(ctx.db, ctx.viewer.id, id);
  if (kind === "care") await deleteCare(ctx.db, ctx.viewer.id, id);
  if (kind === "appointment") await deleteAppointment(ctx.db, ctx.viewer.id, id);
  if (kind === "lab") await deleteLab(ctx.db, ctx.viewer.id, id);
  refresh();
}

export async function saveSettings(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) go("/settings");
  const zone = zoneOf(str(form, "timezone"));
  const calories = optInt(form, "calories", 500, 10000);
  const sodium = optInt(form, "sodium", 100, 20000);
  const fluid = optInt(form, "fluid", 1, 300);
  const checkin = str(form, "checkin");
  if (zone === "invalid" || !isTime(checkin)) go("/settings", "settings");
  if (calories === "bad" || sodium === "bad" || fluid === "bad") go("/settings", "settings");
  await saveProfile(ctx.db, ctx.viewer.id, {
    timezone: zone,
    calorieGoal: calories,
    sodiumMgGoal: sodium,
    fluidOzGoal: fluid,
    clinicName: str(form, "clinic").slice(0, 200) || "CF clinic",
    checkinTime: checkin,
  });
  refresh();
  redirect("/settings?saved=1");
}

export async function allowAction(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx || ctx.viewer.role !== "owner") go("/settings", "owner");
  if (str(form, "op") === "remove") {
    const email = emailOf(str(form, "email"));
    if (email && email !== "invalid") await removeAllowlist(ctx.db, email);
  } else {
    const email = emailOf(str(form, "email"));
    if (email === "invalid" || !email) go("/settings", "email");
    await addAllowlist(ctx.db, email);
  }
  refresh();
  redirect("/settings");
}

export async function sampleAction(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) go("/settings");
  if (str(form, "op") === "remove") await deleteSample(ctx.db, ctx.viewer.id);
  else await insertSample(ctx.db, ctx.viewer.id, ctx.today);
  refresh();
  redirect(str(form, "op") === "remove" ? "/settings" : "/");
}

export async function removeImportedAction(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx || ctx.viewer.role !== "owner") go("/settings", "owner");
  if (str(form, "confirm") !== "REMOVE IMPORTED") go("/settings", "confirm");
  await removeImported(ctx.db, ctx.viewer.id);
  refresh();
  redirect("/settings?saved=1");
}

export async function eraseAction(form: FormData): Promise<void> {
  const ctx = await context();
  if (!ctx) go("/settings");
  if (str(form, "confirm") !== "ERASE") go("/settings", "confirm");
  await eraseHealth(ctx.db, ctx.viewer.id);
  refresh();
  redirect("/");
}
