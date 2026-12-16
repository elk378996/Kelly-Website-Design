import { addDays } from "./dates";
import { samplePlate } from "./png";
import { textArray } from "./sql";
import {
  addFood,
  addQuestion,
  createMeal,
  deleteSample,
  saveAppointment,
  saveCare,
  saveCondition,
  saveDailyLog,
  saveLab,
  saveLung,
  saveMedication,
  saveTreatment,
} from "./records";
import type { Sql } from "./sql";

/** Clearly fake rows, all flagged is_sample, so they can be removed in one step. */
export async function insertSample(sql: Sql, userId: string, today: string): Promise<void> {
  await deleteSample(sql, userId);
  for (let ago = 14; ago >= 0; ago -= 1) {
    const date = addDays(today, -ago);
    const rising = ago <= 2;
    await saveDailyLog(sql, userId, {
      date,
      cough: rising ? 3 : 1,
      mucusAmount: rising ? 3 : 1,
      mucusColor: rising ? "yellow" : "clear",
      sob: rising ? 2 : 1,
      energy: rising ? 1 : 3,
      sleepHours: 7,
      sleepQuality: rising ? 1 : 3,
      appetite: rising ? 2 : 3,
      gi: rising ? 2 : 0,
      weightLb: 160 - (14 - ago) * 0.35,
      temperatureF: 98.4,
      notes: "[Sample] Made-up check-in. Remove sample data in Settings.",
      sample: true,
    });
  }
  await saveTreatment(sql, userId, { name: "[Sample] Vest", kind: "airway", times: ["08:00", "20:00"], sample: true });
  await saveTreatment(sql, userId, { name: "[Sample] Hypertonic saline", kind: "nebulizer", times: ["08:15"], sample: true });
  const treatments = await sql.query(
    `select id::text, times from treatment where user_id=$1 and is_sample`,
    [userId],
  );
  for (const treatment of treatments.rows) {
    const times = textArray(treatment.times);
    for (let ago = 6; ago >= 1; ago -= 1) {
      for (const time of times) {
        if (ago === 3 && time === "20:00") continue;
        await sql.query(
          `insert into treatment_check (user_id, treatment_id, log_date, slot_time, completed_at, is_sample)
           values ($1,$2,$3::date,$4,now(),true) on conflict do nothing`,
          [userId, treatment.id, addDays(today, -ago), time],
        );
      }
    }
  }
  await saveMedication(sql, userId, {
    name: "[Sample] Vitamin",
    dose: "sample dose",
    frequency: "once a day",
    times: ["08:00"],
    pharmacy: "Sample pharmacy",
    refillOn: addDays(today, 5),
    daysSupply: null,
    supplyStartedOn: null,
    remindDays: 7,
    withMeals: false,
    active: true,
    notes: "[Sample] Not a real medicine.",
    sample: true,
  });
  await saveMedication(sql, userId, {
    name: "[Sample] Enzymes",
    dose: "sample dose",
    frequency: "with meals",
    times: [],
    pharmacy: "Sample pharmacy",
    refillOn: null,
    daysSupply: 30,
    supplyStartedOn: addDays(today, -20),
    remindDays: 7,
    withMeals: true,
    active: true,
    notes: "[Sample] Not a real enzyme dose.",
    sample: true,
  });
  await saveLung(sql, userId, {
    date: addDays(today, -70),
    fev1Liters: 2.4,
    fev1Percent: 80,
    fvcLiters: 3.6,
    source: "clinic",
    notes: "[Sample] Made-up clinic spirometry.",
    sample: true,
  });
  await saveLung(sql, userId, {
    date: addDays(today, -3),
    fev1Liters: 2.05,
    fev1Percent: 68,
    fvcLiters: 3.3,
    source: "home",
    notes: "[Sample] Made-up home spirometry, about 15% under the earlier percent.",
    sample: true,
  });
  const mealId = await createMeal(sql, userId, {
    date: today,
    notes: "[Sample] Made-up lunch photo.",
    photo: samplePlate(),
    sample: true,
    items: [
      { name: "[Sample] rice", portion: "about 1 cup", calories: 200, sodiumMg: 2, fatG: 0, proteinG: 4 },
      { name: "[Sample] chicken", portion: "about 4 oz", calories: 180, sodiumMg: 70, fatG: 4, proteinG: 34 },
    ],
  });
  await sql.query(`update meal set photo_type='image/png' where id=$1 and user_id=$2`, [mealId, userId]);
  await addFood(sql, userId, {
    date: today,
    name: "[Sample] salted pretzels",
    calories: 220,
    sodiumMg: 800,
    fatG: 3,
    proteinG: 4,
    fluidOz: 12,
    sample: true,
  });
  await saveCondition(sql, userId, { name: "[Sample] Example condition", notedOn: "2001-01-01", notes: "[Sample] Not a real diagnosis.", sample: true });
  await saveCare(sql, userId, {
    name: "[Sample] Clinician",
    role: "CF physician",
    organization: "[Sample] Example clinic",
    phone: "555-0100",
    notes: "[Sample] Not a real care team.",
    sample: true,
  });
  await saveAppointment(sql, userId, {
    date: addDays(today, 21),
    time: "10:00",
    place: "[Sample] Example clinic",
    withWhom: "[Sample] Clinician",
    reason: "[Sample] Routine visit",
    notes: "",
    sample: true,
  });
  await saveLab(sql, userId, {
    date: addDays(today, -40),
    title: "[Sample] Example lab",
    notes: "[Sample] Made-up lab note. Not a real result.",
    sample: true,
  });
  await addQuestion(sql, userId, "[Sample] Ask about the home spirometer reading.", true);
}
