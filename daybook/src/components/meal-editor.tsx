"use client";

import { useMemo, useState, useTransition } from "react";
import { analyzePhoto, saveMealAction } from "@/app/actions";
import { saltGramsFromSodium } from "@/lib/validate";

type Row = { name: string; portion: string; calories: string; sodiumMg: string; fatG: string; proteinG: string };

const blank: Row = { name: "", portion: "", calories: "", sodiumMg: "", fatG: "", proteinG: "" };

export function MealEditor({ visionReady }: { visionReady: boolean }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [items, setItems] = useState<Row[]>([{ ...blank }]);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const totals = useMemo(() => items.reduce((sum, item) => ({
    calories: sum.calories + (Number(item.calories) || 0),
    sodium: sum.sodium + (Number(item.sodiumMg) || 0),
  }), { calories: 0, sodium: 0 }), [items]);

  function choose(next: File | null) {
    setFile(next);
    setPreview(next ? URL.createObjectURL(next) : "");
  }

  function identify() {
    if (!file) {
      setError("Choose a photo first, or type the foods below.");
      return;
    }
    const body = new FormData();
    body.set("photo", file);
    start(async () => {
      const result = await analyzePhoto(body);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(result.items.length ? "" : "No foods were identified. Type them below.");
      if (result.items.length) {
        setItems(result.items.map((item) => ({
          name: item.name,
          portion: item.portion,
          calories: String(item.calories),
          sodiumMg: String(item.sodiumMg),
          fatG: item.fatG === null ? "" : String(item.fatG),
          proteinG: item.proteinG === null ? "" : String(item.proteinG),
        })));
      }
    });
  }

  return (
    <form className="stack" action={(formData) => {
      const names = formData.getAll("itemName").map(String);
      const portions = formData.getAll("itemPortion").map(String);
      const calories = formData.getAll("itemCalories").map(String);
      const sodium = formData.getAll("itemSodium").map(String);
      const fat = formData.getAll("itemFat").map(String);
      const protein = formData.getAll("itemProtein").map(String);
      const filled = names.flatMap((name, index) => {
        const trimmed = name.trim();
        if (!trimmed) return [];
        const fatG = fat[index] === "" ? null : Number(fat[index]);
        const proteinG = protein[index] === "" ? null : Number(protein[index]);
        return [{
          name: trimmed,
          portion: (portions[index] ?? "").trim(),
          calories: Number(calories[index]) || 0,
          sodiumMg: Number(sodium[index]) || 0,
          fatG: fatG !== null && Number.isFinite(fatG) ? fatG : null,
          proteinG: proteinG !== null && Number.isFinite(proteinG) ? proteinG : null,
        }];
      });
      if (filled.length === 0) {
        setError("Add at least one food before saving.");
        return;
      }
      const photos = formData.getAll("photo").filter((entry): entry is File => entry instanceof File && entry.size > 0);
      formData.delete("photo");
      if (photos[0]) formData.set("photo", photos[0]);
      formData.set("items", JSON.stringify(filled));
      formData.set("notes", String(formData.get("mealNotes") ?? "").trim());
      return saveMealAction(formData);
    }}>
      <div className="grid2">
        <label className="btn">
          Camera
          <input name="photo" type="file" accept="image/*" capture="environment" hidden onChange={(event) => choose(event.target.files?.[0] ?? null)} />
        </label>
        <label className="btn">
          Library
          <input name="photo" type="file" accept="image/*" hidden onChange={(event) => choose(event.target.files?.[0] ?? null)} />
        </label>
      </div>
      {preview ? <img className="preview" src={preview} alt="Selected meal" /> : null}
      <button className="btn" type="button" onClick={identify} disabled={pending || !visionReady}>
        {pending ? "Looking…" : "Identify foods"}
      </button>
      <p className="fine">
        {visionReady
          ? "Check the list before saving. Estimates are approximate."
          : "Photo identification is off until a VISION_API_KEY secret is added. The photo can still be saved, and you can type each food."}
      </p>
      {error ? <p className="error" role="alert">{error}</p> : null}
      {items.map((item, index) => (
        <div className="card stack" key={index}>
          <label className="field">Food
            <input name="itemName" value={item.name} onChange={(event) => update(index, "name", event.target.value)} placeholder="Food name" />
          </label>
          <label className="field">Portion
            <input name="itemPortion" value={item.portion} onChange={(event) => update(index, "portion", event.target.value)} placeholder="about 1 cup" />
          </label>
          <div className="grid2">
            <label className="field">Calories
              <input name="itemCalories" inputMode="numeric" value={item.calories} onChange={(event) => update(index, "calories", event.target.value)} />
            </label>
            <label className="field">Sodium mg
              <input name="itemSodium" inputMode="numeric" value={item.sodiumMg} onChange={(event) => update(index, "sodiumMg", event.target.value)} />
            </label>
          </div>
          <div className="grid2">
            <label className="field">Fat g
              <input name="itemFat" inputMode="decimal" value={item.fatG} onChange={(event) => update(index, "fatG", event.target.value)} />
            </label>
            <label className="field">Protein g
              <input name="itemProtein" inputMode="decimal" value={item.proteinG} onChange={(event) => update(index, "proteinG", event.target.value)} />
            </label>
          </div>
          {items.length > 1 ? <button type="button" className="btn quiet" onClick={() => setItems(items.filter((_, i) => i !== index))}>Remove food</button> : null}
        </div>
      ))}
      <button type="button" className="btn quiet" onClick={() => setItems([...items, { ...blank }])}>Add a food</button>
      <p className="fine">{totals.calories} kcal · {totals.sodium} mg sodium · about {saltGramsFromSodium(totals.sodium)} g salt</p>
      <label className="field">Note
        <input name="mealNotes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional" />
      </label>
      <button className="btn primary" type="submit">Save meal</button>
    </form>
  );

  function update(index: number, key: keyof Row, value: string) {
    setItems((current) => current.map((item, i) => (i === index ? { ...item, [key]: value } : item)));
  }
}
