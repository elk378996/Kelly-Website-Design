import { clearLog, saveLog } from "../actions";
import { FormNote, RangeLinks, Scale, rangeOf } from "@/components/bits";
import { LineChart } from "@/components/chart";
import { getGate } from "@/lib/auth";
import { addDays, formatShortDate, zonedParts } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { symptomBurden } from "@/lib/flare";
import { logsBetween } from "@/lib/records";
import { BETTER_LABELS, MUCUS_COLORS, WORSE_LABELS } from "@/lib/validate";

export default async function LogPage({ searchParams }: { searchParams: Promise<{ date?: string; range?: string; e?: string; saved?: string }> }) {
  const gate = await getGate();
  if (!gate.ok) return null;
  const query = await searchParams;
  const today = zonedParts(gate.viewer.timezone).date;
  const date = query.date && /^\d{4}-\d{2}-\d{2}$/.test(query.date) ? query.date : today;
  const range = rangeOf(query.range);
  const logs = await logsBetween(await getDb(), gate.viewer.id, addDays(today, -(range - 1)), today);
  const current = logs.find((log) => log.date === date);
  const days = Array.from({ length: range }, (_, index) => addDays(today, -(range - 1 - index)));
  const burden = days.map((day) => {
    const log = logs.find((row) => row.date === day);
    return { label: day.slice(5), value: log ? symptomBurden({
      date: day, cough: log.cough, mucusAmount: log.mucusAmount, mucusColor: log.mucusColor, sob: log.sob,
      energy: log.energy, appetite: log.appetite, gi: log.gi, weightLb: log.weightLb, temperatureF: log.temperatureF,
    }) : null };
  });
  return (
    <main>
      <p className="eyebrow">Daily log</p>
      <h1>{date === today ? "Today" : formatShortDate(date)}</h1>
      <FormNote code={query.e} saved={query.saved === "1"} />
      <form className="stack" method="get">
        <label className="field">Day
          <input type="date" name="date" defaultValue={date} />
        </label>
        <button className="btn" type="submit">Open this day</button>
      </form>
      <form action={saveLog} className="stack">
        <input type="hidden" name="date" value={date} />
        <Scale name="cough" legend="Cough" labels={WORSE_LABELS} value={current?.cough ?? null} />
        <Scale name="mucus" legend="Mucus amount" labels={WORSE_LABELS} value={current?.mucusAmount ?? null} />
        <label className="field">Mucus color
          <select name="mucusColor" defaultValue={current?.mucusColor ?? ""}>
            <option value="">Not noted</option>
            {MUCUS_COLORS.map((color) => <option key={color} value={color}>{color}</option>)}
          </select>
        </label>
        <Scale name="sob" legend="Shortness of breath" labels={WORSE_LABELS} value={current?.sob ?? null} />
        <Scale name="energy" legend="Energy" labels={BETTER_LABELS} value={current?.energy ?? null} />
        <div className="grid2">
          <label className="field">Sleep hours
            <input name="sleep" inputMode="decimal" defaultValue={current?.sleepHours ?? ""} placeholder="7.5" />
          </label>
          <label className="field">Weight lb
            <input name="weight" inputMode="decimal" defaultValue={current?.weightLb ?? ""} placeholder="150" />
          </label>
        </div>
        <Scale name="sleepQuality" legend="Sleep quality" labels={BETTER_LABELS} value={current?.sleepQuality ?? null} />
        <Scale name="appetite" legend="Appetite" labels={BETTER_LABELS} value={current?.appetite ?? null} />
        <Scale name="gi" legend="GI issues" labels={WORSE_LABELS} value={current?.gi ?? null} />
        <label className="field">Temperature °F
          <input name="temp" inputMode="decimal" defaultValue={current?.temperatureF ?? ""} placeholder="98.6" />
        </label>
        <label className="field">Notes
          <textarea name="notes" defaultValue={current?.notes ?? ""} placeholder="Anything you want your clinic visit to remember" />
        </label>
        <button className="btn primary" type="submit">Save check-in</button>
      </form>
      {current ? (
        <form action={clearLog}>
          <input type="hidden" name="date" value={date} />
          <button className="btn quiet" type="submit">Clear this check-in</button>
        </form>
      ) : null}
      <h2>Trends</h2>
      <RangeLinks base="/log" range={range} />
      <div className="card" style={{ marginTop: 12 }}>
        <LineChart points={burden} caption="Cough, mucus, breathing, and GI, higher means more" />
      </div>
      <div className="card" style={{ marginTop: 12 }}>
        <LineChart points={days.map((day) => ({ label: day.slice(5), value: logs.find((log) => log.date === day)?.weightLb ?? null }))} unit="lb" caption="Weight" />
      </div>
      <p className="fine">Scores are what you notice, not a clinical grade. Cough, mucus, breathing, and GI use None through Severe. Energy, sleep, and appetite use Very low through Great.</p>
    </main>
  );
}
