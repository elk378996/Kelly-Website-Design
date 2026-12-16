export type Row = Record<string, unknown>;

export type Sql = {
  query<T = Row>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
};

export function num(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export function text(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

export function dateText(value: unknown): string {
  if (value instanceof Date) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const d = String(value.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return text(value).slice(0, 10);
}

export function bool(value: unknown): boolean {
  return value === true || value === "t" || value === "true" || value === 1;
}

export function textArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item));
  if (typeof value !== "string" || value.length < 2) return [];
  const body = value.slice(1, -1);
  if (!body) return [];
  return body.split(",").map((item) => item.replace(/^"|"$/g, "").replace(/\\"/g, '"'));
}
