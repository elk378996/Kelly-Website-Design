import Link from "next/link";
import { questionState, saveQuestion } from "../actions";
import { FormNote } from "@/components/bits";
import { LineChart } from "@/components/chart";
import { PrintButton } from "@/components/print-button";
import { getGate } from "@/lib/auth";
import { addDays, dateSpan, daysBetween, formatLongDate, formatShortDate, isIsoDate, zonedParts } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { loadHome } from "@/lib/dashboard";
import { personalBest, symptomBurden } from "@/lib/flare";
import { adherenceFor, expandSlots } from "@/lib/schedule";
import { foodsBetween, listLungs, listMeals, listMedications, listQuestions, listTreatments, logsBetween, medChecks, treatmentChecks } from "@/lib/records";
import { NOT_ADVICE, saltGramsFromSodium } from "@/lib/validate";

export default async function VisitPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; e?: string }> }) {
  const gate = await getGate();
  if (!gate.ok) return null;
  const query = await searchParams;
  const today = zonedParts(gate.viewer.timezone).date;
  let from = query.from && isIsoDate(query.from) ? query.from : addDays(today, -29);
  let to = query.to && isIsoDate(query.to) ? query.to : today;
  if (to < from) [from, to] = [to, from];
  if (daysBetween(from, to) > 366) from = addDays(to, -366);
  const sql = await getDb();
  const userId = gate.viewer.id;
  const [logs, lungs, treatments, meds, foods, meals, questions, checks, medDone] = await Promise.all([
    logsBetween(sql, userId, from, to),
    listLungs(sql, userId),
    listTreatments(sql, userId),
    listMedications(sql, userId),
    foodsBetween(sql, userId, from, to),
    listMeals(sql, userId, 400),
    listQuestions(sql, userId),
    treatmentChecks(sql, userId, from, to),
    medChecks(sql, userId, from, to),
  ]);
  const days = dateSpan(from, to);
  const slots = expandSlots(treatments.filter((item) => item.active), days, checks);
  const medSlots = expandSlots(meds.filter((item) => item.active).map((item) => ({ ...item, kind: "med" })), days, medDone);
  const treatmentAdherence = adherenceFor(slots.filter((slot) => slot.date <= today));
  const medAdherence = adherenceFor(medSlots.filter((slot) => slot.date <= today));
  const inRange = lungs.filter((lung) => lung.date >= from && lung.date <= to);
  const best = personalBest(lungs);
  const weights = logs.flatMap((log) => (log.weightLb === null ? [] : [log.weightLb]));
  const mealItems = meals.filter((meal) => meal.date >= from && meal.date <= to).flatMap((meal) => meal.items);
  const calories = foods.reduce((sum, food) => sum + food.calories, 0) + mealItems.reduce((sum, item) => sum + item.calories, 0);
  const sodium = foods.reduce((sum, food) => sum + food.sodiumMg, 0) + mealItems.reduce((sum, item) => sum + item.sodiumMg, 0);
  const home = await loadHome(sql, gate.viewer);
  const burden = days.map((day) => {
    const log = logs.find((row) => row.date === day);
    return {
      label: day.slice(5),
      value: log ? symptomBurden({
        date: day, cough: log.cough, mucusAmount: log.mucusAmount, mucusColor: log.mucusColor, sob: log.sob,
        energy: log.energy, appetite: log.appetite, gi: log.gi, weightLb: log.weightLb, temperatureF: log.temperatureF,
      }) : null,
    };
  });
  const weightSeries = days.map((day) => ({ label: day.slice(5), value: logs.find((log) => log.date === day)?.weightLb ?? null }));
  const fevSeries = days.map((day) => ({ label: day.slice(5), value: lungs.find((lung) => lung.date === day)?.fev1Percent ?? null }));
  return (
    <main className="visit">
      <p className="eyebrow">{gate.viewer.clinicName}</p>
      <h1>Visit summary</h1>
      <p>{formatLongDate(from, gate.viewer.timezone)} through {formatLongDate(to, gate.viewer.timezone)}</p>
      <p className="banner call"><strong>{NOT_ADVICE}</strong> This page is a record of what was entered, prepared for a conversation with the CF team.</p>
      <form className="stack noprint" method="get">
        <div className="grid2">
          <label className="field">From
            <input type="date" name="from" defaultValue={from} />
          </label>
          <label className="field">To
            <input type="date" name="to" defaultValue={to} />
          </label>
        </div>
        <button className="btn" type="submit">Update range</button>
      </form>
      <PrintButton />
      <h2>At a glance</h2>
      <div className="stats">
        <div className="card stat"><span>Treatments</span><b>{treatmentAdherence === null ? "—" : `${treatmentAdherence}%`}</b><span>checked in range</span></div>
        <div className="card stat"><span>Timed meds</span><b>{medAdherence === null ? "—" : `${medAdherence}%`}</b><span>checked in range</span></div>
        <div className="card stat"><span>Weight</span><b>{weights.length ? `${Math.min(...weights)}–${Math.max(...weights)}` : "—"}</b><span>lb in range</span></div>
        <div className="card stat"><span>Best FEV1</span><b>{best.percent ?? "—"}%</b><span>{best.liters ?? "—"} L all-time</span></div>
      </div>
      <p className="fine">{calories.toLocaleString("en-US")} kcal and {sodium.toLocaleString("en-US")} mg sodium ({saltGramsFromSodium(sodium)} g salt) logged in this range.</p>
      {home.warnings.length ? (
        <>
          <h2>Patterns today</h2>
          {home.warnings.map((warning) => <p className={warning.level === "call" ? "banner call" : "banner watch"} key={warning.id}><strong>{warning.title}</strong> {warning.detail}</p>)}
        </>
      ) : null}
      <h2>Trends</h2>
      <div className="card"><LineChart points={fevSeries} unit="%" caption="FEV1 percent predicted" /></div>
      <div className="card" style={{ marginTop: 12 }}><LineChart points={weightSeries} unit="lb" caption="Weight" /></div>
      <div className="card" style={{ marginTop: 12 }}><LineChart points={burden} caption="Symptom scores, higher means more" /></div>
      <h2>Lung readings in range</h2>
      {inRange.length === 0 ? <p className="muted">No FEV1 readings in this range.</p> : null}
      {[...inRange].reverse().map((lung) => (
        <p className="entry" key={lung.id}><strong>{formatShortDate(lung.date)} · {lung.source}</strong><span>{lung.fev1Liters ?? "—"} L · {lung.fev1Percent ?? "—"}% · FVC {lung.fvcLiters ?? "—"} L</span>{lung.notes ? <span>{lung.notes}</span> : null}</p>
      ))}
      <h2>Notes</h2>
      {logs.filter((log) => log.notes).length === 0 ? <p className="muted">No daily notes in this range.</p> : null}
      {logs.filter((log) => log.notes).map((log) => (
        <p className="entry" key={log.id}><strong>{formatShortDate(log.date)}</strong><span>{log.notes}</span></p>
      ))}
      <h2>Questions for the team</h2>
      <FormNote code={query.e} />
      {questions.map((question) => (
        <article className="entry" key={question.id}>
          <strong>{question.resolved ? "Answered" : "Open"}</strong>
          <span>{question.body}</span>
          <form action={questionState} className="row noprint">
            <input type="hidden" name="id" value={question.id} />
            <button className="btn" name="op" value="toggle" type="submit">{question.resolved ? "Reopen" : "Mark answered"}</button>
            <button className="btn quiet" name="op" value="delete" type="submit">Delete</button>
          </form>
        </article>
      ))}
      <form action={saveQuestion} className="stack noprint">
        <label className="field">Question
          <textarea name="body" maxLength={1000} placeholder="What do you want to ask?" />
        </label>
        <button className="btn" type="submit">Add question</button>
      </form>
      <p className="fine">{NOT_ADVICE}</p>
      <p className="fine noprint"><Link href="/history">Health history</Link> · <Link href="/alerts">Alerts</Link></p>
    </main>
  );
}
