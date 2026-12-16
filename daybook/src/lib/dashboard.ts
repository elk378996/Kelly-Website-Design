import { addDays, formatTimeLabel, greeting, lastNDays, zonedParts } from "./dates";
import { flareWarnings, percentOfBest, personalBest, symptomBurden, type DailyPoint } from "./flare";
import { dueRefills, expandSlots, missedSlots, streakFor } from "./schedule";
import {
  foodsBetween,
  listLungs,
  listMeals,
  listMedications,
  listTreatments,
  logsBetween,
  medChecks,
  treatmentChecks,
  type Viewer,
} from "./records";
import type { Sql } from "./sql";
import { saltGramsFromSodium } from "./validate";

export type HomeTodo = {
  id: string;
  title: string;
  detail: string;
  done: boolean;
  href: string;
  check?: { kind: "treatment" | "med"; parentId: string; date: string; time: string };
};

export async function loadHome(sql: Sql, viewer: Viewer) {
  const clock = zonedParts(viewer.timezone);
  const date = clock.date;
  const logs = await logsBetween(sql, viewer.id, addDays(date, -29), date);
  const treatments = await listTreatments(sql, viewer.id);
  const meds = await listMedications(sql, viewer.id);
  const lungs = await listLungs(sql, viewer.id);
  const foods = await foodsBetween(sql, viewer.id, date, date);
  const meals = (await listMeals(sql, viewer.id, 12)).filter((meal) => meal.date === date);
  const dates = lastNDays(date, 14);
  const slots = expandSlots(
    treatments.filter((item) => item.active),
    dates,
    await treatmentChecks(sql, viewer.id, dates[0], date),
  );
  const medsToday = expandSlots(
    meds.filter((item) => item.active).map((item) => ({ ...item, kind: "med" })),
    [date],
    await medChecks(sql, viewer.id, date, date),
  );
  const todayLog = logs.find((log) => log.date === date);
  const checkedIn = Boolean(todayLog && (todayLog.cough !== null || todayLog.energy !== null || todayLog.appetite !== null || todayLog.notes !== ""));
  const todos: HomeTodo[] = [
    { id: "checkin", title: "Daily check-in", detail: checkedIn ? "Saved for today" : "Cough, weight, and how you feel", done: checkedIn, href: "/log" },
  ];
  for (const slot of slots.filter((slot) => slot.date === date)) {
    todos.push({
      id: slot.id,
      title: slot.name,
      detail: formatTimeLabel(slot.time),
      done: slot.done,
      href: "/care",
      check: { kind: "treatment", parentId: slot.parentId, date: slot.date, time: slot.time },
    });
  }
  for (const slot of medsToday) {
    todos.push({
      id: `med-${slot.id}`,
      title: slot.name,
      detail: formatTimeLabel(slot.time),
      done: slot.done,
      href: "/care/meds",
      check: { kind: "med", parentId: slot.parentId, date: slot.date, time: slot.time },
    });
  }
  const openMeals = meals.filter((meal) => !meal.enzymeAnswered);
  if (openMeals.length) {
    todos.push({
      id: "enzymes",
      title: "Did you take enzymes?",
      detail: openMeals.length === 1 ? "One meal is waiting" : `${openMeals.length} meals are waiting`,
      done: false,
      href: `/nutrition/${openMeals[0].id}?enzymes=1`,
    });
  }
  const points: DailyPoint[] = logs.map((log) => ({
    date: log.date,
    cough: log.cough,
    mucusAmount: log.mucusAmount,
    mucusColor: log.mucusColor,
    sob: log.sob,
    energy: log.energy,
    appetite: log.appetite,
    gi: log.gi,
    weightLb: log.weightLb,
    temperatureF: log.temperatureF,
  }));
  const warnings = flareWarnings({
    today: date,
    nowTime: clock.time,
    logs: points,
    lungs: lungs.map((lung) => ({ date: lung.date, fev1Liters: lung.fev1Liters, fev1Percent: lung.fev1Percent })),
    treatmentSlots: slots.map((slot) => ({ date: slot.date, time: slot.time, done: slot.done })),
  });
  const mealItems = meals.flatMap((meal) => meal.items);
  const calories = foods.reduce((sum, food) => sum + food.calories, 0) + mealItems.reduce((sum, item) => sum + item.calories, 0);
  const sodium = foods.reduce((sum, food) => sum + food.sodiumMg, 0) + mealItems.reduce((sum, item) => sum + item.sodiumMg, 0);
  const fluid = foods.reduce((sum, food) => sum + (food.fluidOz ?? 0), 0);
  const best = personalBest(lungs);
  const latest = [...lungs].reverse().find((lung) => lung.fev1Percent !== null || lung.fev1Liters !== null);
  const weight = lastNDays(date, 14).map((day) => ({ label: day.slice(5), value: logs.find((log) => log.date === day)?.weightLb ?? null }));
  return {
    clock,
    hello: `${greeting(clock.time)}`,
    todos,
    warnings,
    streak: streakFor(date, slots),
    missed: missedSlots(slots, date, clock.time).length,
    refills: dueRefills(meds.filter((med) => med.active), date),
    calories,
    sodium,
    salt: saltGramsFromSodium(sodium),
    fluid,
    weight,
    burden: lastNDays(date, 14).map((day) => {
      const log = logs.find((row) => row.date === day);
      return { label: day.slice(5), value: log ? symptomBurden({
        date: day, cough: log.cough, mucusAmount: log.mucusAmount, mucusColor: log.mucusColor, sob: log.sob,
        energy: log.energy, appetite: log.appetite, gi: log.gi, weightLb: log.weightLb, temperatureF: log.temperatureF,
      }) : null };
    }),
    fev: latest ? {
      label: latest.fev1Percent !== null ? `${latest.fev1Percent}% predicted` : `${latest.fev1Liters} L`,
      ofBest: percentOfBest(latest.fev1Percent ?? latest.fev1Liters, latest.fev1Percent !== null ? best.percent : best.liters),
      date: latest.date,
    } : null,
  };
}
