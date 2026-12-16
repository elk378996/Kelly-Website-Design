/**
 * Rule-based flags from logs the person entered.
 * These are pattern checks for a clinic conversation, not a diagnosis.
 */
import { addDays, daysBetween, minutesPast } from "./dates";

export type DailyPoint = {
  date: string;
  cough: number | null;
  mucusAmount: number | null;
  mucusColor: string | null;
  sob: number | null;
  energy: number | null;
  appetite: number | null;
  gi: number | null;
  weightLb: number | null;
  temperatureF: number | null;
};

export type LungPoint = {
  date: string;
  fev1Liters: number | null;
  fev1Percent: number | null;
};

export type ScheduledSlot = {
  date: string;
  time: string;
  done: boolean;
};

export type Warning = {
  id: string;
  title: string;
  detail: string;
  level: "watch" | "call";
};

export function symptomBurden(point: DailyPoint): number | null {
  const scores = [point.cough, point.mucusAmount, point.sob, point.gi].filter(
    (score): score is number => score !== null,
  );
  if (scores.length === 0) return null;
  return scores.reduce((sum, score) => sum + score, 0) / scores.length;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) return (sorted[mid - 1] + sorted[mid]) / 2;
  return sorted[mid];
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function flareWarnings(input: {
  today: string;
  nowTime: string;
  logs: DailyPoint[];
  lungs: LungPoint[];
  treatmentSlots: ScheduledSlot[];
}): Warning[] {
  const warnings: Warning[] = [];
  const logs = [...input.logs].sort((a, b) => a.date.localeCompare(b.date));
  const recent = logs.filter((log) => daysBetween(log.date, input.today) <= 2 && log.date <= input.today);

  const fever = recent.find((log) => log.temperatureF !== null && log.temperatureF >= 100.4);
  if (fever?.temperatureF) {
    warnings.push({
      id: "fever",
      level: "call",
      title: "Temperature is at or above 100.4°F",
      detail: `${fever.date}: ${round1(fever.temperatureF)}°F. A fever is one of the things CF teams usually want to hear about the same day.`,
    });
  }

  const blood = logs
    .filter((log) => log.date <= input.today && daysBetween(log.date, input.today) <= 3)
    .reverse()
    .find((log) => log.mucusColor === "blood-tinged");
  if (blood) {
    warnings.push({
      id: "blood-mucus",
      level: "call",
      title: "Mucus logged as blood-tinged",
      detail: `${blood.date}: you marked mucus as blood-tinged. Tell your CF team.`,
    });
  }

  const fev = fev1Drop(input.lungs, input.today);
  if (fev) warnings.push(fev);

  const weight = weightDrop(logs, input.today);
  if (weight) warnings.push(weight);

  const rising = risingSymptoms(logs, input.today);
  if (rising) warnings.push(rising);

  const missed = missedTreatments(input.treatmentSlots, input.today, input.nowTime);
  if (missed) warnings.push(missed);

  return warnings;
}

function fev1Drop(lungs: LungPoint[], today: string): Warning | null {
  const window = lungs
    .filter((point) => point.date <= today && daysBetween(point.date, today) <= 120)
    .sort((a, b) => a.date.localeCompare(b.date));
  const latest = [...window].reverse().find((point) => point.fev1Percent !== null || point.fev1Liters !== null);
  if (!latest) return null;
  const usePercent = latest.fev1Percent !== null;
  const latestValue = usePercent ? latest.fev1Percent : latest.fev1Liters;
  if (latestValue === null) return null;
  const prior = window.filter((point) => {
    if (point.date >= latest.date) return false;
    if (daysBetween(point.date, latest.date) > 90) return false;
    return usePercent ? point.fev1Percent !== null : point.fev1Liters !== null;
  });
  if (prior.length === 0) return null;
  const best = Math.max(...prior.map((point) => (usePercent ? point.fev1Percent! : point.fev1Liters!)));
  if (best <= 0) return null;
  const drop = (best - latestValue) / best;
  if (drop < 0.1) return null;
  const unit = usePercent ? "% predicted" : "L";
  return {
    id: "fev1-drop",
    level: "call",
    title: "FEV1 is down 10% or more from a recent best",
    detail: `${latest.date}: ${round1(latestValue)} ${unit}, compared with ${round1(best)} ${unit} in the 90 days before that reading (${Math.round(drop * 100)}% lower).`,
  };
}

function weightDrop(logs: DailyPoint[], today: string): Warning | null {
  const weighed = logs.filter((log) => log.date <= today && log.weightLb !== null);
  const latest = weighed.at(-1);
  if (!latest?.weightLb) return null;
  const prior = weighed.filter(
    (log) => log.date < latest.date && daysBetween(log.date, latest.date) <= 14 && log.weightLb !== null,
  );
  if (prior.length < 3) return null;
  const baseline = median(prior.map((log) => log.weightLb!));
  if (baseline === null) return null;
  const drop = baseline - latest.weightLb;
  const pct = drop / baseline;
  if (drop < 3 && pct < 0.02) return null;
  return {
    id: "weight-drop",
    level: drop >= 5 ? "call" : "watch",
    title: "Weight is down from the last two weeks",
    detail: `${latest.date}: ${round1(latest.weightLb)} lb, about ${round1(drop)} lb under the middle of the earlier weights (${round1(baseline)} lb).`,
  };
}

function risingSymptoms(logs: DailyPoint[], today: string): Warning | null {
  const scored = logs
    .filter((log) => log.date <= today && daysBetween(log.date, today) <= 14)
    .map((log) => ({ date: log.date, burden: symptomBurden(log) }))
    .filter((log): log is { date: string; burden: number } => log.burden !== null);
  const recentStart = addDays(today, -2);
  const recent = scored.filter((log) => log.date >= recentStart);
  const prior = scored.filter((log) => log.date < recentStart && log.date >= addDays(today, -9));
  if (recent.length < 2 || prior.length < 2) return null;
  const recentMean = mean(recent.map((log) => log.burden));
  const priorMean = mean(prior.map((log) => log.burden));
  if (recentMean === null || priorMean === null) return null;
  if (recentMean - priorMean < 1) return null;
  return {
    id: "symptoms-rising",
    level: "watch",
    title: "Cough, mucus, breathing, or GI scores are higher",
    detail: `The last 3 days average ${round1(recentMean)} out of 4, compared with ${round1(priorMean)} over the 7 days before that.`,
  };
}

function missedTreatments(slots: ScheduledSlot[], today: string, nowTime: string): Warning | null {
  const missed = slots.filter((slot) => {
    if (slot.done) return false;
    if (daysBetween(slot.date, today) > 7 || slot.date > today) return false;
    if (slot.date < today) return true;
    return minutesPast(nowTime, slot.time) >= 90;
  });
  if (missed.length === 0) return null;
  return {
    id: "missed-treatments",
    level: missed.length >= 3 ? "call" : "watch",
    title: missed.length === 1 ? "A treatment session was missed" : `${missed.length} treatment sessions were missed`,
    detail: "These are scheduled sessions in the last 7 days with no check-off, including any earlier today that are 90 minutes past their time.",
  };
}

export function personalBest(lungs: LungPoint[]): { liters: number | null; percent: number | null } {
  const liters = lungs.map((point) => point.fev1Liters).filter((value): value is number => value !== null);
  const percent = lungs.map((point) => point.fev1Percent).filter((value): value is number => value !== null);
  return {
    liters: liters.length ? Math.max(...liters) : null,
    percent: percent.length ? Math.max(...percent) : null,
  };
}

export function percentOfBest(value: number | null, best: number | null): number | null {
  if (value === null || best === null || best <= 0) return null;
  return Math.round((value / best) * 100);
}
