import Link from "next/link";
import { enzymesAction, medState, saveMedAction, toggleMedAction } from "../../actions";
import { CheckButton } from "@/components/check";
import { TimesField } from "@/components/times-field";
import { getGate } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatShortDate, formatTimeLabel, lastNDays, zonedParts } from "@/lib/dates";
import { adherenceFor, dueRefills, expandSlots } from "@/lib/schedule";
import { enzymesBetween, listMedications, listMeals, medChecks } from "@/lib/records";

export default async function MedsPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const gate = await getGate();
  if (!gate.ok) return null;
  const query = await searchParams;
  const today = zonedParts(gate.viewer.timezone).date;
  const dates = lastNDays(today, 7);
  const sql = await getDb();
  const meds = await listMedications(sql, gate.viewer.id);
  const active = meds.filter((med) => med.active);
  const slots = expandSlots(active.map((med) => ({ ...med, kind: "med" })), [today], await medChecks(sql, gate.viewer.id, today, today));
  const week = expandSlots(active.map((med) => ({ ...med, kind: "med" })), dates, await medChecks(sql, gate.viewer.id, dates[0], today));
  const meals = (await listMeals(sql, gate.viewer.id, 30)).filter((meal) => meal.date >= dates[0]);
  const enzymes = await enzymesBetween(sql, gate.viewer.id, dates[0], today);
  const mealSlots = active.filter((med) => med.withMeals && med.times.length === 0);
  const enzymeDone = meals.filter((meal) => meal.enzymeTaken).length;
  const adherence = adherenceFor(week);
  const refills = dueRefills(active, today);
  return (
    <main>
      <p className="eyebrow"><Link href="/care">Care</Link></p>
      <h1>Medicines</h1>
      {query.e === "med" ? <p className="error" role="alert">Check the medicine name, times, and dates.</p> : null}
      <div className="stats">
        <div className="card stat"><span>7-day doses</span><b>{adherence === null ? "—" : `${adherence}%`}</b><span>of timed doses</span></div>
        <div className="card stat"><span>Enzymes</span><b>{mealSlots.length && meals.length ? `${enzymeDone}/${meals.length}` : enzymes.length}</b><span>{mealSlots.length ? "meals covered" : "logs this week"}</span></div>
      </div>
      <h2>Today</h2>
      {slots.map((slot) => (
        <article className="todo" key={slot.id}>
          <CheckButton done={slot.done} label={slot.name} action={toggleMedAction.bind(null, slot.parentId, slot.date, slot.time)} />
          <div className="grow"><strong>{slot.name}</strong><span>{formatTimeLabel(slot.time)}</span></div>
        </article>
      ))}
      {slots.length === 0 ? <p className="muted">No timed doses today. With-meal enzymes are tracked from meals.</p> : null}
      {refills.length ? (
        <>
          <h2>Refills</h2>
          {refills.map((refill) => (
            <p className="entry" key={refill.id}><strong>{refill.name}</strong><span>{refill.daysLeft < 0 ? `${Math.abs(refill.daysLeft)} days overdue` : `${refill.daysLeft} days left`}</span></p>
          ))}
        </>
      ) : null}
      <h2>Your list</h2>
      {meds.map((med) => (
        <article className="entry" key={med.id}>
          <strong>{med.name}</strong>
          <span>{[med.dose, med.frequency].filter(Boolean).join(" · ") || "No dose noted"}</span>
          <span>{med.times.length ? med.times.map(formatTimeLabel).join(" · ") : med.withMeals ? "With meals" : "No schedule"}</span>
          {med.refillOn ? <span>Refill {formatShortDate(med.refillOn)}</span> : null}
          {med.pharmacy ? <span>{med.pharmacy}</span> : null}
          <div className="row" style={{ marginTop: 10 }}>
            <form action={medState}>
              <input type="hidden" name="id" value={med.id} />
              <input type="hidden" name="op" value={med.active ? "pause" : "resume"} />
              <button className="btn" type="submit">{med.active ? "Pause" : "Resume"}</button>
            </form>
            <form action={medState}>
              <input type="hidden" name="id" value={med.id} />
              <input type="hidden" name="op" value="delete" />
              <button className="btn danger" type="submit">Delete</button>
            </form>
          </div>
        </article>
      ))}
      <h2>Add a medicine</h2>
      <form action={saveMedAction} className="stack">
        <label className="field">Name
          <input name="name" required maxLength={160} placeholder="The name on the label" />
        </label>
        <div className="grid2">
          <label className="field">Dose
            <input name="dose" maxLength={80} />
          </label>
          <label className="field">Frequency
            <input name="frequency" maxLength={80} placeholder="twice daily" />
          </label>
        </div>
        <label className="choice"><input type="checkbox" name="withMeals" /> With meals (enzymes)</label>
        <TimesField initial={[]} />
        <label className="field">Pharmacy
          <input name="pharmacy" maxLength={160} />
        </label>
        <div className="grid2">
          <label className="field">Refill date
            <input type="date" name="refillOn" />
          </label>
          <label className="field">Days supply
            <input name="daysSupply" inputMode="numeric" />
          </label>
        </div>
        <label className="field">Supply started
          <input type="date" name="supplyStartedOn" />
        </label>
        <label className="field">Remind this many days before
          <input name="remindDays" inputMode="numeric" defaultValue="7" />
        </label>
        <label className="field">Notes
          <input name="notes" maxLength={1000} />
        </label>
        <button className="btn primary" type="submit">Save medicine</button>
      </form>
      <h2>Enzyme log</h2>
      <form action={enzymesAction} className="stack">
        <input type="hidden" name="date" value={today} />
        <label className="field">Capsules with a meal
          <input name="capsules" inputMode="numeric" defaultValue="0" />
        </label>
        <button className="btn" type="submit">I took them</button>
      </form>
      {enzymes.slice(0, 8).map((row) => (
        <p className="fine" key={row.id}>{formatShortDate(row.date)} · {row.capsules} capsules{row.mealId ? " · linked to a meal" : ""}</p>
      ))}
      <p className="fine">Medicine names are what you type. This list is a reminder, not a prescription. <Link href="/nutrition">Food diary</Link></p>
    </main>
  );
}
