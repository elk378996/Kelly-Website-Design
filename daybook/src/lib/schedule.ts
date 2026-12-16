import { minutesPast } from "./dates";
import { adherencePercent, completionStreak, refillDaysLeft, refillDue, type RefillInput } from "./stats";

export type Routine = { id: string; name: string; kind: string; times: string[]; active: boolean };
export type Check = { parentId: string; date: string; time: string; done: boolean };

export type Slot = {
  id: string;
  parentId: string;
  name: string;
  kind: string;
  date: string;
  time: string;
  done: boolean;
};

export function expandSlots(items: Routine[], dates: string[], checks: Check[]): Slot[] {
  const done = new Set(checks.filter((check) => check.done).map((check) => `${check.parentId}|${check.date}|${check.time}`));
  const slots: Slot[] = [];
  for (const date of dates) {
    for (const item of items) {
      if (!item.active) continue;
      for (const time of item.times) {
        slots.push({
          id: `${item.id}|${date}|${time}`,
          parentId: item.id,
          name: item.name,
          kind: item.kind,
          date,
          time,
          done: done.has(`${item.id}|${date}|${time}`),
        });
      }
    }
  }
  return slots;
}

export function dayTotals(slots: Slot[]): { date: string; expected: number; done: number }[] {
  const map = new Map<string, { date: string; expected: number; done: number }>();
  for (const slot of slots) {
    const row = map.get(slot.date) ?? { date: slot.date, expected: 0, done: 0 };
    row.expected += 1;
    if (slot.done) row.done += 1;
    map.set(slot.date, row);
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function streakFor(today: string, slots: Slot[]): number {
  return completionStreak(today, dayTotals(slots));
}

export function missedSlots(slots: Slot[], today: string, nowTime: string): Slot[] {
  return slots.filter((slot) => {
    if (slot.done || slot.date > today) return false;
    if (slot.date < today) return true;
    return minutesPast(nowTime, slot.time) >= 90;
  });
}

export function adherenceFor(slots: Slot[]): number | null {
  return adherencePercent(slots.filter((slot) => slot.done).length, slots.length);
}

export type MedRefill = RefillInput & { id: string; name: string };

export function dueRefills(meds: MedRefill[], today: string): { id: string; name: string; daysLeft: number }[] {
  return meds
    .filter((med) => refillDue(med, today))
    .map((med) => ({ id: med.id, name: med.name, daysLeft: refillDaysLeft(med, today) ?? 0 }))
    .sort((a, b) => a.daysLeft - b.daysLeft);
}
