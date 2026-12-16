import { addDays, daysBetween } from "./dates";

export type SlotResult = { date: string; done: boolean; expected: number };

export function adherencePercent(done: number, expected: number): number | null {
  if (expected <= 0) return null;
  return Math.round((done / expected) * 100);
}

/**
 * Consecutive days, ending today if today is complete, otherwise ending yesterday,
 * where every scheduled session was checked off. Days with nothing scheduled are skipped.
 */
export function completionStreak(
  today: string,
  days: { date: string; expected: number; done: number }[],
): number {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const earliest = sorted[0]?.date;
  const byDate = new Map(sorted.map((day) => [day.date, day]));
  const todayRow = byDate.get(today);
  let cursor = todayRow && todayRow.expected > 0 && todayRow.done < todayRow.expected ? addDays(today, -1) : today;
  let streak = 0;
  for (let i = 0; i < 366; i += 1) {
    if (!earliest || cursor < earliest) break;
    const row = byDate.get(cursor);
    cursor = addDays(cursor, -1);
    if (!row || row.expected === 0) continue;
    if (row.done < row.expected) break;
    streak += 1;
  }
  return streak;
}

export type RefillInput = {
  refillOn: string | null;
  daysSupply: number | null;
  supplyStartedOn: string | null;
  remindDays: number;
};

export function refillDaysLeft(med: RefillInput, today: string): number | null {
  if (med.refillOn) return daysBetween(today, med.refillOn);
  if (med.daysSupply !== null && med.supplyStartedOn) {
    const used = daysBetween(med.supplyStartedOn, today);
    return med.daysSupply - used;
  }
  return null;
}

export function refillDue(med: RefillInput, today: string): boolean {
  const left = refillDaysLeft(med, today);
  return left !== null && left <= med.remindDays;
}

export function sumNumbers(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0);
}

export function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}
