import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteMealAction, enzymesAction } from "../../actions";
import { getGate } from "@/lib/auth";
import { formatShortDate, formatTimeLabel, zonedParts } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { listMeals } from "@/lib/records";
import { saltGramsFromSodium } from "@/lib/validate";

export default async function MealPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ enzymes?: string; e?: string }> }) {
  const gate = await getGate();
  if (!gate.ok) return null;
  const { id } = await params;
  const query = await searchParams;
  const meal = (await listMeals(await getDb(), gate.viewer.id, 200)).find((row) => row.id === id);
  if (!meal) notFound();
  const totals = meal.items.reduce((sum, item) => ({ calories: sum.calories + item.calories, sodium: sum.sodium + item.sodiumMg }), { calories: 0, sodium: 0 });
  const parsed = new Date(meal.at);
  const when = Number.isNaN(parsed.getTime()) ? "" : formatTimeLabel(zonedParts(gate.viewer.timezone, parsed).time);
  return (
    <main>
      <p className="eyebrow"><Link href="/nutrition">Food</Link></p>
      <h1>{formatShortDate(meal.date)}</h1>
      <p className="muted">{when}</p>
      {meal.hasPhoto ? <img className="preview" src={`/api/meals/${meal.id}/photo`} alt="Saved meal" /> : null}
      <p><strong>{totals.calories} kcal</strong> · {totals.sodium} mg sodium · about {saltGramsFromSodium(totals.sodium)} g salt</p>
      {meal.items.map((item) => (
        <article className="entry" key={item.id}>
          <strong>{item.name}</strong>
          <span>{item.portion}</span>
          <span>{item.calories} kcal · {item.sodiumMg} mg sodium{item.fatG !== null ? ` · ${item.fatG} g fat` : ""}{item.proteinG !== null ? ` · ${item.proteinG} g protein` : ""}</span>
        </article>
      ))}
      {meal.notes ? <p>{meal.notes}</p> : null}
      {(query.enzymes === "1" || !meal.enzymeAnswered) ? (
        <form action={enzymesAction} className="card stack">
          <strong>Did you take enzymes?</strong>
          {query.e === "enzymes" ? <p className="error">Enter capsules as a whole number from 0 to 30.</p> : null}
          <input type="hidden" name="mealId" value={meal.id} />
          <input type="hidden" name="date" value={meal.date} />
          <label className="field">Capsules
            <input name="capsules" inputMode="numeric" defaultValue="0" />
          </label>
          <button className="btn primary" name="taken" value="yes" type="submit">Yes, I took them</button>
          <button className="btn" name="taken" value="no" type="submit">Not this meal</button>
        </form>
      ) : (
        <p className="banner ok">{meal.enzymeTaken ? "Enzymes recorded for this meal." : "Marked as no enzymes for this meal."}</p>
      )}
      <form action={deleteMealAction}>
        <input type="hidden" name="id" value={meal.id} />
        <button className="btn danger" type="submit">Delete meal</button>
      </form>
    </main>
  );
}
