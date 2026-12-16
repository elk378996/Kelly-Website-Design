import { isIsoDate, isTime, isValidTimeZone } from "./dates";

export const NOT_ADVICE = "This is not medical advice. Contact your CF team.";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

export function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

export function cleanMultiline(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n/g, "\n").trim().slice(0, max);
}

export function optionalInt(value: unknown, min: number, max: number): number | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < min || n > max) return "invalid";
  return n;
}

export function optionalNumber(value: unknown, min: number, max: number): number | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isFinite(n) || n < min || n > max) return "invalid";
  return Math.round(n * 10) / 10;
}

export function scale(value: unknown): number | null | "invalid" {
  return optionalInt(value, 0, 4);
}

export function parseTimes(value: unknown): string[] | "invalid" {
  const raw = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  const times: string[] = [];
  for (const item of raw) {
    const time = String(item).trim();
    if (!time) continue;
    if (!isTime(time)) return "invalid";
    if (!times.includes(time)) times.push(time);
  }
  times.sort();
  if (times.length > 12) return "invalid";
  return times;
}

export function emailOf(value: unknown): string | "invalid" | "" {
  const email = cleanText(value, 200).toLowerCase();
  if (!email) return "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "invalid";
  return email;
}

export function dateOf(value: unknown): string | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  const date = String(value).slice(0, 10);
  return isIsoDate(date) ? date : "invalid";
}

export function zoneOf(value: unknown): string | "invalid" {
  const zone = cleanText(value, 80);
  return isValidTimeZone(zone) ? zone : "invalid";
}

export const MUCUS_COLORS = ["clear", "white", "yellow", "green", "brown", "blood-tinged"] as const;
export type MucusColor = (typeof MUCUS_COLORS)[number];

export function mucusColor(value: unknown): MucusColor | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  const color = String(value);
  return (MUCUS_COLORS as readonly string[]).includes(color) ? (color as MucusColor) : "invalid";
}

export const WORSE_LABELS = ["None", "Mild", "Moderate", "A lot", "Severe"];
export const BETTER_LABELS = ["Very low", "Low", "OK", "Good", "Great"];

export function saltGramsFromSodium(mg: number): number {
  return Math.round((mg / 400) * 10) / 10;
}

export function sodiumFromSaltGrams(grams: number): number {
  return Math.round(grams * 400);
}
