import { deleteLungAction, saveLungAction } from "../actions";
import { FormNote, RangeLinks, rangeOf } from "@/components/bits";
import { LineChart } from "@/components/chart";
import { getGate } from "@/lib/auth";
import { addDays, formatShortDate, zonedParts } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { percentOfBest, personalBest } from "@/lib/flare";
import { listLungs } from "@/lib/records";
import { NOT_ADVICE } from "@/lib/validate";

export default async function LungsPage({ searchParams }: { searchParams: Promise<{ range?: string; e?: string; saved?: string }> }) {
  const gate = await getGate();
  if (!gate.ok) return null;
  const query = await searchParams;
  const range = rangeOf(query.range);
  const today = zonedParts(gate.viewer.timezone).date;
  const lungs = await listLungs(await getDb(), gate.viewer.id);
  const best = personalBest(lungs);
  const start = addDays(today, -(range - 1));
  const shown = lungs.filter((lung) => lung.date >= start && lung.date <= today);
  const days = Array.from({ length: range }, (_, index) => addDays(today, -(range - 1 - index)));
  const percent = days.map((day) => ({ label: day.slice(5), value: shown.find((lung) => lung.date === day)?.fev1Percent ?? null }));
  return (
    <main>
      <p className="eyebrow">Lung function</p>
      <h1>FEV1</h1>
      <FormNote code={query.e} saved={query.saved === "1"} />
      <div className="stats">
        <div className="card stat"><span>Best % predicted</span><b>{best.percent ?? "—"}</b><span>your highest</span></div>
        <div className="card stat"><span>Best liters</span><b>{best.liters ?? "—"}</b><span>your highest</span></div>
      </div>
      <div style={{ height: 12 }} />
      <RangeLinks base="/lungs" range={range} />
      <div className="card" style={{ marginTop: 12 }}>
        <LineChart points={percent} unit="%" caption="FEV1 percent predicted" />
      </div>
      <h2>Readings</h2>
      {[...shown].reverse().map((lung) => {
        const value = lung.fev1Percent ?? lung.fev1Liters;
        const ofBest = percentOfBest(value, lung.fev1Percent !== null ? best.percent : best.liters);
        return (
          <article className="entry" key={lung.id}>
            <div className="spread"><strong>{formatShortDate(lung.date)}</strong><span className="badge">{lung.source}</span></div>
            <span>{lung.fev1Liters ?? "—"} L · {lung.fev1Percent ?? "—"}% predicted · FVC {lung.fvcLiters ?? "—"} L</span>
            {ofBest !== null ? <span>{ofBest}% of your best</span> : null}
            {lung.notes ? <span>{lung.notes}</span> : null}
            <form action={deleteLungAction}>
              <input type="hidden" name="id" value={lung.id} />
              <button className="btn quiet" type="submit">Delete</button>
            </form>
          </article>
        );
      })}
      <h2>Add a reading</h2>
      <form action={saveLungAction} className="stack">
        <label className="field">Date
          <input type="date" name="date" required defaultValue={today} />
        </label>
        <label className="field">Where
          <select name="source" defaultValue="clinic">
            <option value="clinic">Clinic</option>
            <option value="home">Home</option>
          </select>
        </label>
        <div className="grid2">
          <label className="field">FEV1 liters
            <input name="fev1Liters" inputMode="decimal" placeholder="2.40" />
          </label>
          <label className="field">FEV1 % predicted
            <input name="fev1Percent" inputMode="decimal" placeholder="72" />
          </label>
        </div>
        <label className="field">FVC liters
          <input name="fvcLiters" inputMode="decimal" />
        </label>
        <label className="field">Notes
          <input name="notes" maxLength={500} />
        </label>
        <button className="btn primary" type="submit">Save reading</button>
      </form>
      <p className="fine">{NOT_ADVICE} A drop on the chart is a prompt to call the clinic, not a diagnosis.</p>
    </main>
  );
}
