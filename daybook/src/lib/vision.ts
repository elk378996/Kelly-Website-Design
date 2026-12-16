import "server-only";

export type FoodGuess = {
  name: string;
  portion: string;
  calories: number;
  sodiumMg: number;
  fatG: number | null;
  proteinG: number | null;
};

const PROMPT = `Identify each food in this meal photo for a personal nutrition log.
Reply with JSON only, no markdown, in this shape:
{"items":[{"name":"","portion":"","calories":0,"sodium_mg":0,"fat_g":0,"protein_g":0}]}
Rules:
- One entry per visible food. Skip plates, utensils, and packaging unless the food is inside clear packaging.
- portion is a short household estimate such as "about 1 cup".
- calories and sodium_mg are your best numeric estimate for that portion. sodium_mg is milligrams of sodium, not grams of salt.
- fat_g and protein_g are grams.
- If you are unsure, still estimate. If no food is visible, return {"items":[]}.
- Do not give medical advice.`;

export function visionConfigured(): boolean {
  return Boolean(process.env.VISION_API_KEY?.trim());
}

export function visionModel(): string {
  return process.env.VISION_MODEL?.trim() || "grok-4";
}

export async function identifyFoods(jpeg: Buffer): Promise<{ ok: true; items: FoodGuess[] } | { ok: false; error: string }> {
  const key = process.env.VISION_API_KEY?.trim() ?? "";
  if (!key) {
    return { ok: false, error: "Photo identification needs the VISION_API_KEY secret. You can still type this meal." };
  }
  const base = (process.env.VISION_API_BASE?.trim() || "https://api.x.ai/v1").replace(/\/$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    const response = await fetch(`${base}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: visionModel(),
        temperature: 0.2,
        messages: [{
          role: "user",
          content: [
            { type: "text", text: PROMPT },
            { type: "image_url", image_url: { url: `data:image/jpeg;base64,${jpeg.toString("base64")}` } },
          ],
        }],
      }),
    });
    const raw = await response.text();
    if (!response.ok) {
      return { ok: false, error: safeVisionError(raw, key, response.status) };
    }
    const items = parseFoodGuesses(messageText(raw));
    if (!items) return { ok: false, error: "The vision model didn't return a food list. You can type this meal." };
    return { ok: true, items };
  } catch {
    return { ok: false, error: "Photo identification didn't respond. You can type this meal." };
  } finally {
    clearTimeout(timer);
  }
}

export function parseFoodGuesses(text: string): FoodGuess[] | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const value = JSON.parse(text.slice(start, end + 1)) as { items?: unknown };
    if (!Array.isArray(value.items)) return null;
    const items: FoodGuess[] = [];
    for (const item of value.items.slice(0, 20)) {
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      const name = typeof row.name === "string" ? row.name.trim().slice(0, 200) : "";
      if (!name) continue;
      items.push({
        name,
        portion: typeof row.portion === "string" ? row.portion.trim().slice(0, 200) : "",
        calories: clamp(row.calories, 0, 5000),
        sodiumMg: clamp(row.sodium_mg, 0, 20000),
        fatG: optionalClamp(row.fat_g, 0, 500),
        proteinG: optionalClamp(row.protein_g, 0, 500),
      });
    }
    return items;
  } catch {
    return null;
  }
}

function messageText(raw: string): string {
  try {
    const payload = JSON.parse(raw) as { choices?: { message?: { content?: unknown } }[] };
    const content = payload.choices?.[0]?.message?.content;
    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
      return content.map((part) => (part && typeof part === "object" && "text" in part ? String(part.text ?? "") : "")).join("");
    }
  } catch {
    return raw;
  }
  return "";
}

function clamp(value: unknown, min: number, max: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function optionalClamp(value: unknown, min: number, max: number): number | null {
  if (value === null || value === undefined || value === "") return null;
  return clamp(value, min, max);
}

function safeVisionError(body: string, key: string, status: number): string {
  const cleaned = body.replaceAll(key, "[redacted]").slice(0, 180);
  if (status === 401 || status === 403) return "The vision service rejected VISION_API_KEY. You can still type this meal.";
  if (status === 404) return "VISION_MODEL was not found. Set it to a vision model from your provider. You can still type this meal.";
  if (cleaned.toLowerCase().includes("model")) return "The vision model didn't accept this photo. Check VISION_MODEL. You can still type this meal.";
  return "Photo identification failed. You can still type this meal.";
}
