import Link from "next/link";
import { addFoodAction, deleteFoodAction } from "../actions";
import { FormNote } from "@/components/bits";
import { Meter } from "@/components/chart";
import { MealEditor } from "@/components/meal-editor";
import { getGate } from "@/lib/auth";
import { formatShortDate, formatTimeLabel, weekStartSunday, zonedParts } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { foodsBetween, listMeals, recentFoodNames } from "@/lib/records";
import { saltGramsFromSodium } from "@/lib/validate";
import { visionConfigured } from "@/lib/vision";

export default async function NutritionPage({ searchParams }: { searchParams: Promise<{ e?: string; saved?: string }> }) {
  const gate = await getGate();
  if (!gate.ok) return null;
  const query = await searchParams;
  const today = zonedParts(gate.viewer.timezone).date;
  const sql = await getDb();
  const foods = await foodsBetween(sql, gate.viewer.id, weekStartSunday(today), today);
  const meals = await listMeals(sql, gate.viewer.id, 20);
  const names = await recentFoodNames(sql, gate.viewer.id);
  const todayFoods = foods.filter((food) => food.date === today);
  const todayMeals = meals.filter((meal) => meal.date === today);
  const calories = todayFoods.reduce((sum, food) => sum + food.calories, 0) + todayMeals.flatMap((meal) => meal.items).reduce((sum, item) => sum + item.calories, 0);
  const sodium = todayFoods.reduce((sum, food) => sum + food.sodiumMg, 0) + todayMeals.flatMap((meal) => meal.items).reduce((sum, item) => sum + item.sodiumMg, 0);
  const fluid = todayFoods.reduce((sum, food) => sum + (food.fluidOz ?? 0), 0);
  const weekCalories = foods.reduce((sum, food) => sum + food.calories, 0) + meals.filter((meal) => meal.date >= weekStartSunday(today)).flatMap((meal) => meal.items).reduce((sum, item) => sum + item.calories, 0);
  return (
    <main>
      <p className="eyebrow">Nutrition</p>
      <h1>Food</h1>
      <FormNote code={query.e} saved={query.saved === "1"} />
      <div className="stats">
        <Meter label="Calories" value={calories} goal={gate.viewer.calorieGoal} unit="kcal" />
        <Meter label="Sodium" value={sodium} goal={gate.viewer.sodiumMgGoal} unit="mg" />
      </div>
      <p className="fine">About {saltGramsFromSodium(sodium)} g salt today. Fluid {fluid} fl oz{gate.viewer.fluidOzGoal ? ` of ${gate.viewer.fluidOzGoal}` : ""}. This week {weekCalories.toLocaleString("en-US")} kcal since Sunday. Goals are optional and live in Settings.</p>
      <h2>Photograph a meal</h2>
      <MealEditor visionReady={visionConfigured()} />
      <h2>Quick add</h2>
      <form action={addFoodAction} className="stack">
        <input type="hidden" name="date" value={today} />
        <label className="field">Food
          <input name="name" list="foods" required maxLength={160} />
          <datalist id="foods">{names.map((food) => <option key={food.name} value={food.name} />)}</datalist>
        </label>
        <div className="grid2">
          <label className="field">Calories
            <input name="calories" inputMode="numeric" required />
          </label>
          <label className="field">Salt
            <input name="salt" inputMode="decimal" required />
          </label>
        </div>
        <label className="field">Salt unit
          <select name="saltUnit" defaultValue="mg">
            <option value="mg">milligrams of sodium</option>
            <option value="g">grams of salt</option>
          </select>
        </label>
        <div className="grid2">
          <label className="field">Fat g
            <input name="fat" inputMode="decimal" />
          </label>
          <label className="field">Protein g
            <input name="protein" inputMode="decimal" />
          </label>
        </div>
        <label className="field">Fluid fl oz
          <input name="fluid" inputMode="decimal" />
        </label>
        <button className="btn" type="submit">Add</button>
      </form>
      <h2>Today</h2>
      {todayFoods.map((food) => (
        <article className="entry spread" key={food.id}>
          <div><strong>{food.name}</strong><span>{food.calories} kcal · {food.sodiumMg} mg sodium</span></div>
          <form action={deleteFoodAction}><input type="hidden" name="id" value={food.id} /><button className="btn quiet" type="submit">Remove</button></form>
        </article>
      ))}
      <h2>Diary</h2>
      <div className="timeline">
        {meals.map((meal) => {
          const totals = meal.items.reduce((sum, item) => ({ calories: sum.calories + item.calories, sodium: sum.sodium + item.sodiumMg }), { calories: 0, sodium: 0 });
          return (
            <Link className="entry" key={meal.id} href={`/nutrition/${meal.id}`}>
              {meal.hasPhoto ? <img src={`/api/meals/${meal.id}/photo`} alt="" /> : null}
              <strong>{formatShortDate(meal.date)} · {clockLabel(meal.at, gate.viewer.timezone)}</strong>
              <span>{meal.items.map((item) => item.name).join(", ") || "Meal"}</span>
              <span>{totals.calories} kcal · {totals.sodium} mg sodium{meal.enzymeTaken ? " · enzymes taken" : meal.enzymeAnswered ? " · enzymes skipped" : ""}</span>
            </Link>
          );
        })}
        {meals.length === 0 ? <p className="muted">No meals saved yet.</p> : null}
      </div>
      <p className="fine">Estimates from a photo are a starting point. Change them before they count toward the day. Week window starts {formatShortDate(weekStartSunday(today))} through {formatShortDate(today)}.</p>
    </main>
  );
}

function clockLabel(at: string, zone: string): string {
  const parsed = new Date(at);
  if (Number.isNaN(parsed.getTime())) return "";
  return formatTimeLabel(zonedParts(zone, parsed).time);
}
