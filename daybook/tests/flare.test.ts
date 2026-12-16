import assert from "node:assert/strict";
import test from "node:test";
import { addDays, zonedParts } from "../src/lib/dates";
import { flareWarnings, type DailyPoint, type LungPoint } from "../src/lib/flare";
import { completionStreak } from "../src/lib/stats";

const today = "2026-12-15";

function log(partial: Partial<DailyPoint> & { date: string }): DailyPoint {
  return {
    cough: null, mucusAmount: null, mucusColor: null, sob: null, energy: null,
    appetite: null, gi: null, weightLb: null, temperatureF: null, ...partial,
  };
}

test("flags a fever, blood-tinged mucus, and a 10% FEV1 drop", () => {
  const warnings = flareWarnings({
    today,
    nowTime: "15:00",
    logs: [log({ date: today, temperatureF: 100.6, mucusColor: "blood-tinged" })],
    lungs: [
      { date: "2026-10-01", fev1Percent: 80, fev1Liters: 2.4 },
      { date: "2026-12-10", fev1Percent: 70, fev1Liters: 2.1 },
    ] satisfies LungPoint[],
    treatmentSlots: [],
  });
  assert.deepEqual(warnings.map((warning) => warning.id).sort(), ["blood-mucus", "fever", "fev1-drop"].sort());
});

test("flags a weight drop and rising symptom scores", () => {
  const logs: DailyPoint[] = [];
  for (let i = 14; i >= 3; i -= 1) {
    logs.push(log({
      date: addDays(today, -i),
      weightLb: 160,
      cough: 1, mucusAmount: 1, sob: 1, gi: 1,
    }));
  }
  logs.push(log({ date: addDays(today, -2), weightLb: 156, cough: 3, mucusAmount: 3, sob: 2, gi: 2 }));
  logs.push(log({ date: addDays(today, -1), weightLb: 155.5, cough: 3, mucusAmount: 3, sob: 3, gi: 2 }));
  logs.push(log({ date: today, weightLb: 155, cough: 3, mucusAmount: 2, sob: 3, gi: 2 }));
  const warnings = flareWarnings({ today, nowTime: "12:00", logs, lungs: [], treatmentSlots: [] });
  assert.ok(warnings.some((warning) => warning.id === "weight-drop"));
  assert.ok(warnings.some((warning) => warning.id === "symptoms-rising"));
});

test("does not flag a small FEV1 change", () => {
  const warnings = flareWarnings({
    today,
    nowTime: "12:00",
    logs: [],
    lungs: [
      { date: "2026-11-01", fev1Percent: 70, fev1Liters: null },
      { date: "2026-12-01", fev1Percent: 66, fev1Liters: null },
    ],
    treatmentSlots: [],
  });
  assert.equal(warnings.length, 0);
});

test("streak stops at the first missed day and skips today when today is open", () => {
  const streak = completionStreak(today, [
    { date: addDays(today, -3), expected: 2, done: 2 },
    { date: addDays(today, -2), expected: 2, done: 1 },
    { date: addDays(today, -1), expected: 2, done: 2 },
    { date: today, expected: 2, done: 0 },
  ]);
  assert.equal(streak, 1);
});

test("New York time stays on the local calendar", () => {
  const winter = zonedParts("America/New_York", new Date("2026-12-15T04:30:00Z"));
  assert.equal(winter.date, "2026-12-14");
  assert.equal(winter.time, "23:30");
  const summer = zonedParts("America/New_York", new Date("2026-07-15T16:00:00Z"));
  assert.equal(summer.date, "2026-07-15");
  assert.equal(summer.time, "12:00");
});
