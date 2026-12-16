import Link from "next/link";
import { saveTreatmentAction, toggleTreatmentAction, treatmentState } from "../actions";
import { CheckButton } from "@/components/check";
import { TimesField } from "@/components/times-field";
import { getGate } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatTimeLabel, zonedParts } from "@/lib/dates";
import { adherenceFor, expandSlots, missedSlots, streakFor } from "@/lib/schedule";
import { lastNDays } from "@/lib/dates";
import { listTreatments, treatmentChecks } from "@/lib/records";

export default async function CarePage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const gate = await getGate();
  if (!gate.ok) return null;
  const query = await searchParams;
  const today = zonedParts(gate.viewer.timezone).date;
  const dates = lastNDays(today, 14);
  const treatments = await listTreatments(await getDb(), gate.viewer.id);
  const slots = expandSlots(treatments.filter((item) => item.active), dates, await treatmentChecks(await getDb(), gate.viewer.id, dates[0], today));
  const clock = zonedParts(gate.viewer.timezone);
  const missed = missedSlots(slots, today, clock.time);
  const adherence = adherenceFor(slots.filter((slot) => slot.date < today || (slot.date === today && slot.time <= clock.time)));
  return (
    <main>
      <p className="eyebrow">Airway clearance and nebulizers</p>
      <h1>Treatments</h1>
      <div className="stats">
        <div className="card stat"><span>Streak</span><b>{streakFor(today, slots)}</b><span>days</span></div>
        <div className="card stat"><span>14-day</span><b>{adherence === null ? "—" : `${adherence}%`}</b><span>checked off</span></div>
      </div>
      {query.e === "routine" ? <p className="error" role="alert">Name the treatment and add at least one time.</p> : null}
      <h2>Today</h2>
      {slots.filter((slot) => slot.date === today).map((slot) => (
        <article className="todo" key={slot.id}>
          <CheckButton done={slot.done} label={slot.name} action={toggleTreatmentAction.bind(null, slot.parentId, slot.date, slot.time)} />
          <div className="grow"><strong>{slot.name}</strong><span>{formatTimeLabel(slot.time)}</span></div>
        </article>
      ))}
      {slots.every((slot) => slot.date !== today) ? <p className="muted">No sessions scheduled today.</p> : null}
      {missed.length ? (
        <>
          <h2>Missed</h2>
          {missed.slice(0, 8).map((slot) => (
            <article className="todo" key={slot.id}>
              <CheckButton done={false} label={`Mark ${slot.name}`} action={toggleTreatmentAction.bind(null, slot.parentId, slot.date, slot.time)} />
              <div className="grow"><strong>{slot.name}</strong><span>{slot.date} · {formatTimeLabel(slot.time)}</span></div>
            </article>
          ))}
        </>
      ) : null}
      <h2>Your routine</h2>
      {treatments.map((item) => (
        <article className="entry" key={item.id}>
          <div className="spread">
            <strong>{item.name}</strong>
            <span className="badge">{item.kind}</span>
          </div>
          <span>{item.times.map(formatTimeLabel).join(" · ") || "No times"}{item.active ? "" : " · paused"}</span>
          <div className="row" style={{ marginTop: 10 }}>
            <form action={treatmentState}>
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="op" value={item.active ? "pause" : "resume"} />
              <button className="btn" type="submit">{item.active ? "Pause" : "Resume"}</button>
            </form>
            <form action={treatmentState}>
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="op" value="delete" />
              <button className="btn danger" type="submit">Delete</button>
            </form>
          </div>
        </article>
      ))}
      <h2>Add</h2>
      <form action={saveTreatmentAction} className="stack">
        <label className="field">Name
          <input name="name" placeholder="Vest, hypertonic saline, dornase alfa…" required maxLength={120} />
        </label>
        <label className="field">Kind
          <select name="kind" defaultValue="airway">
            <option value="airway">Airway clearance</option>
            <option value="nebulizer">Nebulizer</option>
            <option value="other">Other</option>
          </select>
        </label>
        <TimesField initial={["08:00", "20:00"]} />
        <button className="btn primary" type="submit">Add treatment</button>
      </form>
      <p className="fine">Names and times are yours. Daybook does not prescribe a routine. <Link href="/care/meds">Medicines and enzymes</Link></p>
    </main>
  );
}
