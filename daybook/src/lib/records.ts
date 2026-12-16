import type { Sql } from "./sql";
import { bool, dateText, num, text, textArray } from "./sql";

export type Viewer = {
  id: string;
  sub: string;
  stage: string;
  email: string;
  name: string;
  role: "owner" | "member";
  timezone: string;
  calorieGoal: number | null;
  sodiumMgGoal: number | null;
  fluidOzGoal: number | null;
  clinicName: string;
  checkinTime: string;
};

export type DailyLog = {
  id: string;
  date: string;
  cough: number | null;
  mucusAmount: number | null;
  mucusColor: string | null;
  sob: number | null;
  energy: number | null;
  sleepHours: number | null;
  sleepQuality: number | null;
  appetite: number | null;
  gi: number | null;
  weightLb: number | null;
  temperatureF: number | null;
  notes: string;
  sample: boolean;
  weightImported: boolean;
};

export type Treatment = {
  id: string;
  name: string;
  kind: string;
  times: string[];
  active: boolean;
  sample: boolean;
};

export type Medication = {
  id: string;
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
  sample: boolean;
  imported: boolean;
};

export type Lung = {
  id: string;
  date: string;
  fev1Liters: number | null;
  fev1Percent: number | null;
  fvcLiters: number | null;
  source: "clinic" | "home";
  notes: string;
  sample: boolean;
  imported: boolean;
};

export type FoodEntry = {
  id: string;
  at: string;
  date: string;
  name: string;
  calories: number;
  sodiumMg: number;
  fatG: number | null;
  proteinG: number | null;
  fluidOz: number | null;
  sample: boolean;
};

export type MealItem = {
  id: string;
  name: string;
  portion: string;
  calories: number;
  sodiumMg: number;
  fatG: number | null;
  proteinG: number | null;
};

export type Meal = {
  id: string;
  at: string;
  date: string;
  notes: string;
  hasPhoto: boolean;
  enzymeAnswered: boolean;
  sample: boolean;
  items: MealItem[];
  enzymeTaken: boolean | null;
  enzymeCapsules: number | null;
};

export type EnzymeLog = {
  id: string;
  mealId: string | null;
  at: string;
  date: string;
  label: string;
  capsules: number;
  taken: boolean;
  sample: boolean;
};

export type Condition = { id: string; name: string; notedOn: string | null; notes: string; sample: boolean; imported: boolean };
export type CareContact = {
  id: string;
  name: string;
  role: string;
  organization: string;
  phone: string;
  notes: string;
  sample: boolean;
  imported: boolean;
};
export type Appointment = {
  id: string;
  date: string;
  time: string | null;
  place: string;
  withWhom: string;
  reason: string;
  notes: string;
  sample: boolean;
  imported: boolean;
};
export type LabNote = { id: string; date: string; title: string; notes: string; sample: boolean; imported: boolean };
export type Question = { id: string; body: string; at: string; resolved: boolean; sample: boolean };
export type DoneCheck = { parentId: string; date: string; time: string; done: boolean };

const USER_COLS = `id, sub, stage, email, name, role, timezone, calorie_goal, sodium_mg_goal, fluid_oz_goal, clinic_name, checkin_time`;

function mapUser(row: Record<string, unknown>): Viewer {
  return {
    id: text(row.id),
    sub: text(row.sub),
    stage: text(row.stage),
    email: text(row.email),
    name: text(row.name),
    role: row.role === "owner" ? "owner" : "member",
    timezone: text(row.timezone) || "America/New_York",
    calorieGoal: num(row.calorie_goal),
    sodiumMgGoal: num(row.sodium_mg_goal),
    fluidOzGoal: num(row.fluid_oz_goal),
    clinicName: text(row.clinic_name),
    checkinTime: text(row.checkin_time) || "20:00",
  };
}

export async function listViewers(sql: Sql): Promise<Viewer[]> {
  const result = await sql.query(`select ${USER_COLS} from app_user order by created_at`);
  return result.rows.map(mapUser);
}

export async function findUser(sql: Sql, id: string): Promise<Viewer | null> {
  const result = await sql.query(`select ${USER_COLS} from app_user where id = $1`, [id]);
  return result.rows[0] ? mapUser(result.rows[0]) : null;
}

export async function touchIdentity(sql: Sql, viewer: Viewer, email: string, name: string): Promise<Viewer> {
  const nextEmail = email.trim().toLowerCase();
  const nextName = name.trim() || viewer.name;
  if (nextEmail === viewer.email && nextName === viewer.name) return viewer;
  const result = await sql.query(
    `update app_user set email = $2, name = $3 where id = $1 returning ${USER_COLS}`,
    [viewer.id, nextEmail, nextName],
  );
  return result.rows[0] ? mapUser(result.rows[0]) : viewer;
}

export async function claimOwner(sql: Sql, input: { id: string; sub: string; stage: string; email: string; name: string }): Promise<Viewer | null> {
  const result = await sql.query(
    `insert into app_user (id, sub, stage, email, name, role)
     select $1, $2, $3, $4, $5, 'owner'
     where not exists (select 1 from app_user where stage = $3 and role = 'owner')
     returning ${USER_COLS}`,
    [input.id, input.sub, input.stage, input.email.trim().toLowerCase(), input.name.trim() || "Owner"],
  );
  return result.rows[0] ? mapUser(result.rows[0]) : findUser(sql, input.id);
}

export async function adoptMember(sql: Sql, input: { id: string; sub: string; stage: string; email: string; name: string }): Promise<Viewer | null> {
  const email = input.email.trim().toLowerCase();
  const result = await sql.query(
    `insert into app_user (id, sub, stage, email, name, role)
     select $1, $2, $3, $4, $5, 'member'
     where exists (select 1 from allowlist where email = $4)
     returning ${USER_COLS}`,
    [input.id, input.sub, input.stage, email, input.name.trim() || "Member"],
  );
  return result.rows[0] ? mapUser(result.rows[0]) : null;
}

export async function saveProfile(sql: Sql, userId: string, input: {
  timezone: string;
  calorieGoal: number | null;
  sodiumMgGoal: number | null;
  fluidOzGoal: number | null;
  clinicName: string;
  checkinTime: string;
}): Promise<void> {
  await sql.query(
    `update app_user set timezone=$2, calorie_goal=$3, sodium_mg_goal=$4, fluid_oz_goal=$5, clinic_name=$6, checkin_time=$7 where id=$1`,
    [userId, input.timezone, input.calorieGoal, input.sodiumMgGoal, input.fluidOzGoal, input.clinicName, input.checkinTime],
  );
}

export async function listAllowlist(sql: Sql): Promise<string[]> {
  const result = await sql.query<{ email: string }>("select email from allowlist order by email");
  return result.rows.map((row) => row.email);
}

export async function addAllowlist(sql: Sql, email: string): Promise<void> {
  await sql.query("insert into allowlist (email) values ($1) on conflict (email) do nothing", [email]);
}

export async function removeAllowlist(sql: Sql, email: string): Promise<void> {
  await sql.query("delete from allowlist where email = $1", [email]);
}

export async function hasSampleData(sql: Sql, userId: string): Promise<boolean> {
  const result = await sql.query<{ has_sample: boolean }>(
    `select exists (
      select 1 from daily_log where user_id=$1 and is_sample
      union all select 1 from treatment where user_id=$1 and is_sample
      union all select 1 from medication where user_id=$1 and is_sample
      union all select 1 from spirometry where user_id=$1 and is_sample
      union all select 1 from meal where user_id=$1 and is_sample
      union all select 1 from food_entry where user_id=$1 and is_sample
      union all select 1 from condition where user_id=$1 and is_sample
      union all select 1 from care_contact where user_id=$1 and is_sample
      union all select 1 from appointment where user_id=$1 and is_sample
      union all select 1 from lab_note where user_id=$1 and is_sample
      union all select 1 from doctor_question where user_id=$1 and is_sample
    ) as has_sample`,
    [userId],
  );
  return bool(result.rows[0]?.has_sample);
}

function mapLog(row: Record<string, unknown>): DailyLog {
  return {
    id: text(row.id),
    date: dateText(row.date),
    cough: num(row.cough),
    mucusAmount: num(row.mucus_amount),
    mucusColor: row.mucus_color ? text(row.mucus_color) : null,
    sob: num(row.sob),
    energy: num(row.energy),
    sleepHours: num(row.sleep_hours),
    sleepQuality: num(row.sleep_quality),
    appetite: num(row.appetite),
    gi: num(row.gi),
    weightLb: num(row.weight_lb),
    temperatureF: num(row.temperature_f),
    notes: text(row.notes),
    sample: bool(row.is_sample),
    weightImported: bool(row.weight_imported),
  };
}

const LOG_SELECT = `id::text as id, log_date::text as date, cough, mucus_amount, mucus_color, sob, energy,
  sleep_hours, sleep_quality, appetite, gi, weight_lb, temperature_f, notes, is_sample, weight_imported`;

export async function logsBetween(sql: Sql, userId: string, from: string, to: string): Promise<DailyLog[]> {
  const result = await sql.query(
    `select ${LOG_SELECT} from daily_log where user_id=$1 and log_date between $2::date and $3::date order by log_date`,
    [userId, from, to],
  );
  return result.rows.map(mapLog);
}

export async function saveDailyLog(sql: Sql, userId: string, input: Omit<DailyLog, "id" | "sample" | "weightImported"> & { sample?: boolean }): Promise<void> {
  await sql.query(
    `insert into daily_log (
      user_id, log_date, cough, mucus_amount, mucus_color, sob, energy, sleep_hours, sleep_quality,
      appetite, gi, weight_lb, temperature_f, notes, is_sample
    ) values ($1,$2::date,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
    on conflict (user_id, log_date) do update set
      cough=excluded.cough, mucus_amount=excluded.mucus_amount, mucus_color=excluded.mucus_color,
      sob=excluded.sob, energy=excluded.energy, sleep_hours=excluded.sleep_hours, sleep_quality=excluded.sleep_quality,
      appetite=excluded.appetite, gi=excluded.gi, weight_lb=excluded.weight_lb, temperature_f=excluded.temperature_f,
      notes=excluded.notes, is_sample=excluded.is_sample,
      weight_imported=false, updated_at=now()
     where not excluded.is_sample or daily_log.is_sample`,
    [
      userId, input.date, input.cough, input.mucusAmount, input.mucusColor, input.sob, input.energy,
      input.sleepHours, input.sleepQuality, input.appetite, input.gi, input.weightLb, input.temperatureF,
      input.notes, input.sample ?? false,
    ],
  );
}

export async function clearDailyLog(sql: Sql, userId: string, date: string): Promise<void> {
  await sql.query(
    `update daily_log set cough=null, mucus_amount=null, mucus_color=null, sob=null, energy=null,
      sleep_hours=null, sleep_quality=null, appetite=null, gi=null, temperature_f=null, notes='', updated_at=now()
     where user_id=$1 and log_date=$2::date and weight_imported`,
    [userId, date],
  );
  await sql.query(
    `delete from daily_log where user_id=$1 and log_date=$2::date and not weight_imported`,
    [userId, date],
  );
}

export async function listTreatments(sql: Sql, userId: string): Promise<Treatment[]> {
  const result = await sql.query(
    `select id::text, name, kind, times, active, is_sample from treatment where user_id=$1 order by sort_order, created_at`,
    [userId],
  );
  return result.rows.map((row) => ({
    id: text(row.id),
    name: text(row.name),
    kind: text(row.kind),
    times: textArray(row.times),
    active: bool(row.active),
    sample: bool(row.is_sample),
  }));
}

export async function treatmentChecks(sql: Sql, userId: string, from: string, to: string): Promise<DoneCheck[]> {
  const result = await sql.query(
    `select treatment_id::text as parent_id, log_date::text as date, slot_time as time, completed_at
     from treatment_check where user_id=$1 and log_date between $2::date and $3::date`,
    [userId, from, to],
  );
  return result.rows.map((row) => ({
    parentId: text(row.parent_id),
    date: dateText(row.date),
    time: text(row.time),
    done: row.completed_at != null,
  }));
}

export async function saveTreatment(sql: Sql, userId: string, input: { id?: string; name: string; kind: string; times: string[]; sample?: boolean }): Promise<void> {
  if (input.id) {
    await sql.query(
      `update treatment set name=$3, kind=$4, times=$5 where id=$1 and user_id=$2`,
      [input.id, userId, input.name, input.kind, input.times],
    );
    return;
  }
  await sql.query(
    `insert into treatment (user_id, name, kind, times, sort_order, is_sample)
     values ($1,$2,$3,$4, coalesce((select max(sort_order)+1 from treatment where user_id=$1), 0), $5)`,
    [userId, input.name, input.kind, input.times, input.sample ?? false],
  );
}

export async function setTreatmentActive(sql: Sql, userId: string, id: string, active: boolean): Promise<void> {
  await sql.query(`update treatment set active=$3 where id=$1 and user_id=$2`, [id, userId, active]);
}

export async function deleteTreatment(sql: Sql, userId: string, id: string): Promise<void> {
  await sql.query(`delete from treatment where id=$1 and user_id=$2`, [id, userId]);
}

export async function toggleTreatment(sql: Sql, userId: string, id: string, date: string, time: string): Promise<void> {
  await sql.query(
    `insert into treatment_check (user_id, treatment_id, log_date, slot_time, completed_at)
     select $1, id, $3::date, $4, now() from treatment where id=$2 and user_id=$1 and $4 = any(times)
     on conflict (treatment_id, log_date, slot_time) do update
       set completed_at = case when treatment_check.completed_at is null then now() else null end
       where treatment_check.user_id = $1`,
    [userId, id, date, time],
  );
}

function mapMed(row: Record<string, unknown>): Medication {
  return {
    id: text(row.id),
    name: text(row.name),
    dose: text(row.dose),
    frequency: text(row.frequency),
    times: textArray(row.times),
    pharmacy: text(row.pharmacy),
    refillOn: row.refill_on ? dateText(row.refill_on) : null,
    daysSupply: num(row.days_supply),
    supplyStartedOn: row.supply_started_on ? dateText(row.supply_started_on) : null,
    remindDays: num(row.remind_days) ?? 7,
    withMeals: bool(row.with_meals),
    active: bool(row.active),
    notes: text(row.notes),
    sample: bool(row.is_sample),
    imported: row.imported_at != null,
  };
}

export async function listMedications(sql: Sql, userId: string): Promise<Medication[]> {
  const result = await sql.query(
    `select id::text, name, dose, frequency, times, pharmacy, refill_on::text, days_supply, supply_started_on::text,
      remind_days, with_meals, active, notes, is_sample, imported_at
     from medication where user_id=$1 order by active desc, name`,
    [userId],
  );
  return result.rows.map(mapMed);
}

export async function medChecks(sql: Sql, userId: string, from: string, to: string): Promise<DoneCheck[]> {
  const result = await sql.query(
    `select medication_id::text as parent_id, log_date::text as date, slot_time as time, taken_at
     from med_check where user_id=$1 and log_date between $2::date and $3::date`,
    [userId, from, to],
  );
  return result.rows.map((row) => ({
    parentId: text(row.parent_id),
    date: dateText(row.date),
    time: text(row.time),
    done: row.taken_at != null,
  }));
}

export async function saveMedication(sql: Sql, userId: string, input: Omit<Medication, "id" | "sample" | "imported"> & { id?: string; sample?: boolean }): Promise<void> {
  const values = [
    input.name, input.dose, input.frequency, input.times, input.pharmacy, input.refillOn, input.daysSupply,
    input.supplyStartedOn, input.remindDays, input.withMeals, input.notes,
  ];
  if (input.id) {
    await sql.query(
      `update medication set name=$3, dose=$4, frequency=$5, times=$6, pharmacy=$7, refill_on=$8::date,
        days_supply=$9, supply_started_on=$10::date, remind_days=$11, with_meals=$12, notes=$13, imported_at=null
       where id=$1 and user_id=$2`,
      [input.id, userId, ...values],
    );
    return;
  }
  await sql.query(
    `insert into medication (user_id, name, dose, frequency, times, pharmacy, refill_on, days_supply, supply_started_on, remind_days, with_meals, notes, is_sample)
     values ($1,$2,$3,$4,$5,$6,$7::date,$8,$9::date,$10,$11,$12,$13)`,
    [userId, ...values, input.sample ?? false],
  );
}

export async function setMedicationActive(sql: Sql, userId: string, id: string, active: boolean): Promise<void> {
  await sql.query(`update medication set active=$3 where id=$1 and user_id=$2`, [id, userId, active]);
}

export async function deleteMedication(sql: Sql, userId: string, id: string): Promise<void> {
  await sql.query(`delete from medication where id=$1 and user_id=$2`, [id, userId]);
}

export async function toggleMedication(sql: Sql, userId: string, id: string, date: string, time: string): Promise<void> {
  await sql.query(
    `insert into med_check (user_id, medication_id, log_date, slot_time, taken_at)
     select $1, id, $3::date, $4, now() from medication where id=$2 and user_id=$1 and $4 = any(times)
     on conflict (medication_id, log_date, slot_time) do update
       set taken_at = case when med_check.taken_at is null then now() else null end
       where med_check.user_id = $1`,
    [userId, id, date, time],
  );
}

export async function listLungs(sql: Sql, userId: string): Promise<Lung[]> {
  const result = await sql.query(
    `select id::text, measured_on::text as date, fev1_liters, fev1_percent, fvc_liters, source, notes, is_sample, imported_at
     from spirometry where user_id=$1 order by measured_on, created_at`,
    [userId],
  );
  return result.rows.map((row) => ({
    id: text(row.id),
    date: dateText(row.date),
    fev1Liters: num(row.fev1_liters),
    fev1Percent: num(row.fev1_percent),
    fvcLiters: num(row.fvc_liters),
    source: row.source === "home" ? "home" : "clinic",
    notes: text(row.notes),
    sample: bool(row.is_sample),
    imported: row.imported_at != null,
  }));
}

export async function saveLung(sql: Sql, userId: string, input: Omit<Lung, "id" | "sample" | "imported"> & { sample?: boolean }): Promise<void> {
  await sql.query(
    `insert into spirometry (user_id, measured_on, fev1_liters, fev1_percent, fvc_liters, source, notes, is_sample)
     values ($1,$2::date,$3,$4,$5,$6,$7,$8)`,
    [userId, input.date, input.fev1Liters, input.fev1Percent, input.fvcLiters, input.source, input.notes, input.sample ?? false],
  );
}

export async function deleteLung(sql: Sql, userId: string, id: string): Promise<void> {
  await sql.query(`delete from spirometry where id=$1 and user_id=$2`, [id, userId]);
}

export async function foodsBetween(sql: Sql, userId: string, from: string, to: string): Promise<FoodEntry[]> {
  const result = await sql.query(
    `select id::text, logged_at, log_date::text as date, name, calories, sodium_mg, fat_g, protein_g, fluid_oz, is_sample
     from food_entry where user_id=$1 and log_date between $2::date and $3::date order by logged_at`,
    [userId, from, to],
  );
  return result.rows.map((row) => ({
    id: text(row.id),
    at: text(row.logged_at),
    date: dateText(row.date),
    name: text(row.name),
    calories: num(row.calories) ?? 0,
    sodiumMg: num(row.sodium_mg) ?? 0,
    fatG: num(row.fat_g),
    proteinG: num(row.protein_g),
    fluidOz: num(row.fluid_oz),
    sample: bool(row.is_sample),
  }));
}

export async function addFood(sql: Sql, userId: string, input: Omit<FoodEntry, "id" | "sample" | "at"> & { at?: string; sample?: boolean }): Promise<void> {
  await sql.query(
    `insert into food_entry (user_id, logged_at, log_date, name, calories, sodium_mg, fat_g, protein_g, fluid_oz, is_sample)
     values ($1, coalesce($2::timestamptz, now()), $3::date, $4, $5, $6, $7, $8, $9, $10)`,
    [userId, input.at ?? null, input.date, input.name, input.calories, input.sodiumMg, input.fatG, input.proteinG, input.fluidOz, input.sample ?? false],
  );
}

export async function deleteFood(sql: Sql, userId: string, id: string): Promise<void> {
  await sql.query(`delete from food_entry where id=$1 and user_id=$2`, [id, userId]);
}

export async function recentFoodNames(sql: Sql, userId: string): Promise<{ name: string; calories: number; sodiumMg: number }[]> {
  const result = await sql.query(
    `select distinct on (lower(name)) name, calories, sodium_mg
     from food_entry where user_id=$1 order by lower(name), logged_at desc limit 8`,
    [userId],
  );
  return result.rows.map((row) => ({ name: text(row.name), calories: num(row.calories) ?? 0, sodiumMg: num(row.sodium_mg) ?? 0 }));
}

export async function listMeals(sql: Sql, userId: string, limit = 60): Promise<Meal[]> {
  const meals = await sql.query(
    `select id::text, logged_at, log_date::text as date, notes, (photo is not null) as has_photo, enzyme_answered, is_sample
     from meal where user_id=$1 order by logged_at desc limit $2`,
    [userId, limit],
  );
  if (meals.rows.length === 0) return [];
  const ids = meals.rows.map((row) => text(row.id));
  const items = await sql.query(
    `select id::text, meal_id::text, name, portion, calories, sodium_mg, fat_g, protein_g, sort_order
     from meal_item where user_id=$1 and meal_id = any($2::uuid[]) order by sort_order`,
    [userId, ids],
  );
  const enzymes = await sql.query(
    `select meal_id::text, taken, capsules from enzyme_log where user_id=$1 and meal_id = any($2::uuid[])`,
    [userId, ids],
  );
  const byMeal = new Map<string, MealItem[]>();
  for (const row of items.rows) {
    const mealId = text(row.meal_id);
    const list = byMeal.get(mealId) ?? [];
    list.push({
      id: text(row.id),
      name: text(row.name),
      portion: text(row.portion),
      calories: num(row.calories) ?? 0,
      sodiumMg: num(row.sodium_mg) ?? 0,
      fatG: num(row.fat_g),
      proteinG: num(row.protein_g),
    });
    byMeal.set(mealId, list);
  }
  const enzymeByMeal = new Map(enzymes.rows.map((row) => [text(row.meal_id), row]));
  return meals.rows.map((row) => {
    const id = text(row.id);
    const enzyme = enzymeByMeal.get(id);
    return {
      id,
      at: text(row.logged_at),
      date: dateText(row.date),
      notes: text(row.notes),
      hasPhoto: bool(row.has_photo),
      enzymeAnswered: bool(row.enzyme_answered),
      sample: bool(row.is_sample),
      items: byMeal.get(id) ?? [],
      enzymeTaken: enzyme ? bool(enzyme.taken) : null,
      enzymeCapsules: enzyme ? num(enzyme.capsules) : null,
    };
  });
}

export async function mealPhoto(sql: Sql, userId: string, id: string): Promise<{ bytes: Buffer; type: string } | null> {
  const result = await sql.query<{ photo: Buffer | Uint8Array | null; photo_type: string | null }>(
    `select photo, photo_type from meal where id=$1 and user_id=$2`,
    [id, userId],
  );
  const photo = result.rows[0]?.photo;
  if (!photo) return null;
  const bytes = Buffer.isBuffer(photo) ? photo : Buffer.from(photo);
  return { bytes, type: result.rows[0]?.photo_type || "image/jpeg" };
}

export async function createMeal(sql: Sql, userId: string, input: {
  date: string;
  notes: string;
  photo: Buffer | null;
  items: Omit<MealItem, "id">[];
  sample?: boolean;
}): Promise<string> {
  const inserted = await sql.query<{ id: string }>(
    `insert into meal (user_id, logged_at, log_date, notes, photo, photo_type, is_sample)
     values ($1, now(), $2::date, $3, $4, $5, $6) returning id::text`,
    [userId, input.date, input.notes, input.photo, input.photo ? "image/jpeg" : null, input.sample ?? false],
  );
  const id = inserted.rows[0].id;
  for (const [index, item] of input.items.entries()) {
    await sql.query(
      `insert into meal_item (user_id, meal_id, name, portion, calories, sodium_mg, fat_g, protein_g, sort_order)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [userId, id, item.name, item.portion, item.calories, item.sodiumMg, item.fatG, item.proteinG, index],
    );
  }
  return id;
}

export async function deleteMeal(sql: Sql, userId: string, id: string): Promise<void> {
  await sql.query(`delete from meal where id=$1 and user_id=$2`, [id, userId]);
}

export async function answerEnzymes(sql: Sql, userId: string, input: {
  mealId: string | null;
  date: string;
  label: string;
  taken: boolean;
  capsules: number;
  sample?: boolean;
}): Promise<void> {
  if (input.mealId) {
    const updated = await sql.query(
      `update meal set enzyme_answered=true where id=$1 and user_id=$2 returning id`,
      [input.mealId, userId],
    );
    if (!updated.rows[0]) return;
    await sql.query(`delete from enzyme_log where user_id=$1 and meal_id=$2`, [userId, input.mealId]);
  }
  await sql.query(
    `insert into enzyme_log (user_id, meal_id, logged_at, log_date, meal_label, capsules, taken, is_sample)
     values ($1,$2,now(),$3::date,$4,$5,$6,$7)`,
    [userId, input.mealId, input.date, input.label, input.capsules, input.taken, input.sample ?? false],
  );
}

export async function enzymesBetween(sql: Sql, userId: string, from: string, to: string): Promise<EnzymeLog[]> {
  const result = await sql.query(
    `select id::text, meal_id::text, logged_at, log_date::text as date, meal_label, capsules, taken, is_sample
     from enzyme_log where user_id=$1 and log_date between $2::date and $3::date order by logged_at`,
    [userId, from, to],
  );
  return result.rows.map((row) => ({
    id: text(row.id),
    mealId: row.meal_id ? text(row.meal_id) : null,
    at: text(row.logged_at),
    date: dateText(row.date),
    label: text(row.meal_label),
    capsules: num(row.capsules) ?? 0,
    taken: bool(row.taken),
    sample: bool(row.is_sample),
  }));
}

export async function listConditions(sql: Sql, userId: string): Promise<Condition[]> {
  const result = await sql.query(
    `select id::text, name, noted_on::text, notes, is_sample, imported_at from condition where user_id=$1 order by name`,
    [userId],
  );
  return result.rows.map((row) => ({
    id: text(row.id),
    name: text(row.name),
    notedOn: row.noted_on ? dateText(row.noted_on) : null,
    notes: text(row.notes),
    sample: bool(row.is_sample),
    imported: row.imported_at != null,
  }));
}

export async function saveCondition(sql: Sql, userId: string, input: { id?: string; name: string; notedOn: string | null; notes: string; sample?: boolean }): Promise<void> {
  if (input.id) {
    await sql.query(
      `update condition set name=$3, noted_on=$4::date, notes=$5, imported_at=null where id=$1 and user_id=$2`,
      [input.id, userId, input.name, input.notedOn, input.notes],
    );
    return;
  }
  await sql.query(
    `insert into condition (user_id, name, noted_on, notes, is_sample) values ($1,$2,$3::date,$4,$5)`,
    [userId, input.name, input.notedOn, input.notes, input.sample ?? false],
  );
}

export async function deleteCondition(sql: Sql, userId: string, id: string): Promise<void> {
  await sql.query(`delete from condition where id=$1 and user_id=$2`, [id, userId]);
}

export async function listCare(sql: Sql, userId: string): Promise<CareContact[]> {
  const result = await sql.query(
    `select id::text, name, role, organization, phone, notes, is_sample, imported_at from care_contact where user_id=$1 order by name`,
    [userId],
  );
  return result.rows.map((row) => ({
    id: text(row.id),
    name: text(row.name),
    role: text(row.role),
    organization: text(row.organization),
    phone: text(row.phone),
    notes: text(row.notes),
    sample: bool(row.is_sample),
    imported: row.imported_at != null,
  }));
}

export async function saveCare(sql: Sql, userId: string, input: Omit<CareContact, "id" | "sample" | "imported"> & { id?: string; sample?: boolean }): Promise<void> {
  if (input.id) {
    await sql.query(
      `update care_contact set name=$3, role=$4, organization=$5, phone=$6, notes=$7, imported_at=null where id=$1 and user_id=$2`,
      [input.id, userId, input.name, input.role, input.organization, input.phone, input.notes],
    );
    return;
  }
  await sql.query(
    `insert into care_contact (user_id, name, role, organization, phone, notes, is_sample) values ($1,$2,$3,$4,$5,$6,$7)`,
    [userId, input.name, input.role, input.organization, input.phone, input.notes, input.sample ?? false],
  );
}

export async function deleteCare(sql: Sql, userId: string, id: string): Promise<void> {
  await sql.query(`delete from care_contact where id=$1 and user_id=$2`, [id, userId]);
}

export async function listAppointments(sql: Sql, userId: string): Promise<Appointment[]> {
  const result = await sql.query(
    `select id::text, appt_date::text as date, appt_time, place, with_whom, reason, notes, is_sample, imported_at
     from appointment where user_id=$1 order by appt_date, appt_time nulls last`,
    [userId],
  );
  return result.rows.map((row) => ({
    id: text(row.id),
    date: dateText(row.date),
    time: row.appt_time ? text(row.appt_time) : null,
    place: text(row.place),
    withWhom: text(row.with_whom),
    reason: text(row.reason),
    notes: text(row.notes),
    sample: bool(row.is_sample),
    imported: row.imported_at != null,
  }));
}

export async function saveAppointment(sql: Sql, userId: string, input: Omit<Appointment, "id" | "sample" | "imported"> & { id?: string; sample?: boolean }): Promise<void> {
  if (input.id) {
    await sql.query(
      `update appointment set appt_date=$3::date, appt_time=$4, place=$5, with_whom=$6, reason=$7, notes=$8, imported_at=null
       where id=$1 and user_id=$2`,
      [input.id, userId, input.date, input.time, input.place, input.withWhom, input.reason, input.notes],
    );
    return;
  }
  await sql.query(
    `insert into appointment (user_id, appt_date, appt_time, place, with_whom, reason, notes, is_sample)
     values ($1,$2::date,$3,$4,$5,$6,$7,$8)`,
    [userId, input.date, input.time, input.place, input.withWhom, input.reason, input.notes, input.sample ?? false],
  );
}

export async function deleteAppointment(sql: Sql, userId: string, id: string): Promise<void> {
  await sql.query(`delete from appointment where id=$1 and user_id=$2`, [id, userId]);
}

export async function listLabs(sql: Sql, userId: string): Promise<LabNote[]> {
  const result = await sql.query(
    `select id::text, noted_on::text as date, title, notes, is_sample, imported_at
     from lab_note where user_id=$1 order by noted_on desc, title`,
    [userId],
  );
  return result.rows.map((row) => ({
    id: text(row.id),
    date: dateText(row.date),
    title: text(row.title),
    notes: text(row.notes),
    sample: bool(row.is_sample),
    imported: row.imported_at != null,
  }));
}

export async function saveLab(sql: Sql, userId: string, input: Omit<LabNote, "id" | "sample" | "imported"> & { id?: string; sample?: boolean }): Promise<void> {
  if (input.id) {
    await sql.query(
      `update lab_note set noted_on=$3::date, title=$4, notes=$5, imported_at=null where id=$1 and user_id=$2`,
      [input.id, userId, input.date, input.title, input.notes],
    );
    return;
  }
  await sql.query(
    `insert into lab_note (user_id, noted_on, title, notes, is_sample) values ($1,$2::date,$3,$4,$5)`,
    [userId, input.date, input.title, input.notes, input.sample ?? false],
  );
}

export async function deleteLab(sql: Sql, userId: string, id: string): Promise<void> {
  await sql.query(`delete from lab_note where id=$1 and user_id=$2`, [id, userId]);
}

export async function listQuestions(sql: Sql, userId: string): Promise<Question[]> {
  const result = await sql.query(
    `select id::text, body, created_at, resolved, is_sample from doctor_question where user_id=$1 order by resolved, created_at desc`,
    [userId],
  );
  return result.rows.map((row) => ({
    id: text(row.id),
    body: text(row.body),
    at: text(row.created_at),
    resolved: bool(row.resolved),
    sample: bool(row.is_sample),
  }));
}

export async function addQuestion(sql: Sql, userId: string, body: string, sample = false): Promise<void> {
  await sql.query(`insert into doctor_question (user_id, body, is_sample) values ($1,$2,$3)`, [userId, body, sample]);
}

export async function toggleQuestion(sql: Sql, userId: string, id: string): Promise<void> {
  await sql.query(`update doctor_question set resolved = not resolved where id=$1 and user_id=$2`, [id, userId]);
}

export async function deleteQuestion(sql: Sql, userId: string, id: string): Promise<void> {
  await sql.query(`delete from doctor_question where id=$1 and user_id=$2`, [id, userId]);
}

export async function removeImported(sql: Sql, userId: string): Promise<void> {
  await sql.query(`delete from medication where user_id=$1 and imported_at is not null`, [userId]);
  await sql.query(`delete from spirometry where user_id=$1 and imported_at is not null`, [userId]);
  await sql.query(`delete from condition where user_id=$1 and imported_at is not null`, [userId]);
  await sql.query(`delete from care_contact where user_id=$1 and imported_at is not null`, [userId]);
  await sql.query(`delete from appointment where user_id=$1 and imported_at is not null`, [userId]);
  await sql.query(`delete from lab_note where user_id=$1 and imported_at is not null`, [userId]);
  await sql.query(
    `delete from daily_log where user_id=$1 and weight_imported
      and cough is null and mucus_amount is null and mucus_color is null and sob is null
      and energy is null and sleep_hours is null and sleep_quality is null
      and appetite is null and gi is null and temperature_f is null and notes = ''`,
    [userId],
  );
  await sql.query(
    `update daily_log set weight_lb=null, weight_imported=false, updated_at=now() where user_id=$1 and weight_imported`,
    [userId],
  );
}

export async function eraseHealth(sql: Sql, userId: string): Promise<void> {
  await sql.query(`delete from treatment_check where user_id=$1`, [userId]);
  await sql.query(`delete from treatment where user_id=$1`, [userId]);
  await sql.query(`delete from med_check where user_id=$1`, [userId]);
  await sql.query(`delete from medication where user_id=$1`, [userId]);
  await sql.query(`delete from meal_item where user_id=$1`, [userId]);
  await sql.query(`delete from enzyme_log where user_id=$1`, [userId]);
  await sql.query(`delete from meal where user_id=$1`, [userId]);
  await sql.query(`delete from food_entry where user_id=$1`, [userId]);
  await sql.query(`delete from spirometry where user_id=$1`, [userId]);
  await sql.query(`delete from daily_log where user_id=$1`, [userId]);
  await sql.query(`delete from condition where user_id=$1`, [userId]);
  await sql.query(`delete from care_contact where user_id=$1`, [userId]);
  await sql.query(`delete from appointment where user_id=$1`, [userId]);
  await sql.query(`delete from lab_note where user_id=$1`, [userId]);
  await sql.query(`delete from doctor_question where user_id=$1`, [userId]);
  await sql.query(`delete from push_subscription where user_id=$1`, [userId]);
  await sql.query(`delete from reminder_sent where user_id=$1`, [userId]);
}

export async function deleteSample(sql: Sql, userId: string): Promise<void> {
  await sql.query(`delete from meal_item where user_id=$1 and meal_id in (select id from meal where user_id=$1 and is_sample)`, [userId]);
  await sql.query(`delete from treatment_check where user_id=$1 and is_sample`, [userId]);
  await sql.query(`delete from treatment where user_id=$1 and is_sample`, [userId]);
  await sql.query(`delete from med_check where user_id=$1 and is_sample`, [userId]);
  await sql.query(`delete from medication where user_id=$1 and is_sample and imported_at is null`, [userId]);
  await sql.query(`delete from enzyme_log where user_id=$1 and is_sample`, [userId]);
  await sql.query(`delete from meal where user_id=$1 and is_sample`, [userId]);
  await sql.query(`delete from food_entry where user_id=$1 and is_sample`, [userId]);
  await sql.query(`delete from spirometry where user_id=$1 and is_sample and imported_at is null`, [userId]);
  await sql.query(
    `update daily_log set cough=null, mucus_amount=null, mucus_color=null, sob=null, energy=null,
      sleep_hours=null, sleep_quality=null, appetite=null, gi=null, temperature_f=null,
      notes=case when notes like '[Sample]%' then '' else notes end,
      is_sample=false, updated_at=now()
     where user_id=$1 and is_sample and weight_imported`,
    [userId],
  );
  await sql.query(`delete from daily_log where user_id=$1 and is_sample and not weight_imported`, [userId]);
  await sql.query(`delete from condition where user_id=$1 and is_sample and imported_at is null`, [userId]);
  await sql.query(`delete from care_contact where user_id=$1 and is_sample and imported_at is null`, [userId]);
  await sql.query(`delete from appointment where user_id=$1 and is_sample and imported_at is null`, [userId]);
  await sql.query(`delete from lab_note where user_id=$1 and is_sample and imported_at is null`, [userId]);
  await sql.query(`delete from doctor_question where user_id=$1 and is_sample`, [userId]);
}
