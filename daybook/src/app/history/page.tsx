import { deleteHistory, saveHistory } from "../actions";
import { FormNote } from "@/components/bits";
import { getGate } from "@/lib/auth";
import { formatShortDate, formatTimeLabel, zonedParts } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { listAppointments, listCare, listConditions, listLabs } from "@/lib/records";

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const gate = await getGate();
  if (!gate.ok) return null;
  const query = await searchParams;
  const sql = await getDb();
  const [conditions, care, appointments, labs] = await Promise.all([
    listConditions(sql, gate.viewer.id),
    listCare(sql, gate.viewer.id),
    listAppointments(sql, gate.viewer.id),
    listLabs(sql, gate.viewer.id),
  ]);
  const today = zonedParts(gate.viewer.timezone).date;
  const timeline = [...labs].sort((a, b) => b.date.localeCompare(a.date) || b.title.localeCompare(a.title));
  return (
    <main>
      <p className="eyebrow">Health history</p>
      <h1>History</h1>
      <FormNote code={query.e} />
      <p className="fine">Conditions, the people who care for you, and dated lab notes. Past lung tests and weights stay on Lungs and the daily log. An imported row can be removed from Settings.</p>
      <h2>Conditions</h2>
      {conditions.length === 0 ? <p className="muted">No conditions yet.</p> : null}
      {conditions.map((item) => (
        <article className="entry" key={item.id}>
          <div className="spread">
            <strong>{item.name}</strong>
            {item.imported ? <span className="badge">Imported</span> : null}
          </div>
          {item.notedOn ? <span>Noted {formatShortDate(item.notedOn)}</span> : null}
          {item.notes ? <span>{item.notes}</span> : null}
          <Delete kind="condition" id={item.id} />
        </article>
      ))}
      <details className="card">
        <summary>Add a condition</summary>
        <form action={saveHistory} className="stack">
          <input type="hidden" name="kind" value="condition" />
          <label className="field">Name
            <input name="name" required maxLength={200} />
          </label>
          <label className="field">Noted on
            <input type="date" name="date" />
          </label>
          <label className="field">Notes
            <textarea name="notes" maxLength={5000} />
          </label>
          <button className="btn primary" type="submit">Save condition</button>
        </form>
      </details>
      <h2>Care team</h2>
      {care.length === 0 ? <p className="muted">No care team yet.</p> : null}
      {care.map((item) => (
        <article className="entry" key={item.id}>
          <div className="spread">
            <strong>{item.name}</strong>
            {item.imported ? <span className="badge">Imported</span> : null}
          </div>
          <span>{[item.role, item.organization, item.phone].filter(Boolean).join(" · ")}</span>
          {item.notes ? <span>{item.notes}</span> : null}
          <Delete kind="care" id={item.id} />
        </article>
      ))}
      <details className="card">
        <summary>Add someone</summary>
        <form action={saveHistory} className="stack">
          <input type="hidden" name="kind" value="care" />
          <label className="field">Name
            <input name="name" required maxLength={200} />
          </label>
          <label className="field">Role
            <input name="role" maxLength={200} placeholder="CF physician" />
          </label>
          <label className="field">Organization
            <input name="organization" maxLength={200} defaultValue={gate.viewer.clinicName} />
          </label>
          <label className="field">Phone
            <input name="phone" maxLength={40} />
          </label>
          <label className="field">Notes
            <textarea name="notes" maxLength={5000} />
          </label>
          <button className="btn primary" type="submit">Save contact</button>
        </form>
      </details>
      <h2>Appointments</h2>
      {appointments.length === 0 ? <p className="muted">No appointments yet.</p> : null}
      {appointments.map((item) => (
        <article className="entry" key={item.id}>
          <div className="spread">
            <strong>{formatShortDate(item.date)}{item.time ? ` · ${formatTimeLabel(item.time)}` : ""}</strong>
            {item.imported ? <span className="badge">Imported</span> : null}
          </div>
          <span>{[item.withWhom, item.place, item.reason].filter(Boolean).join(" · ")}</span>
          {item.notes ? <span>{item.notes}</span> : null}
          <Delete kind="appointment" id={item.id} />
        </article>
      ))}
      <details className="card">
        <summary>Add an appointment</summary>
        <form action={saveHistory} className="stack">
          <input type="hidden" name="kind" value="appointment" />
          <div className="grid2">
            <label className="field">Date
              <input type="date" name="date" required defaultValue={today} />
            </label>
            <label className="field">Time
              <input type="time" name="time" />
            </label>
          </div>
          <label className="field">Where
            <input name="place" maxLength={200} />
          </label>
          <label className="field">With
            <input name="with" maxLength={200} />
          </label>
          <label className="field">Reason
            <input name="reason" maxLength={300} />
          </label>
          <label className="field">Notes
            <textarea name="notes" maxLength={5000} />
          </label>
          <button className="btn primary" type="submit">Save appointment</button>
        </form>
      </details>
      <h2>Labs and notes</h2>
      {timeline.length === 0 ? <p className="muted">No dated notes yet. Labs that do not fit a table belong here.</p> : null}
      <div className="timeline">
        {timeline.map((item) => (
          <article className="entry" key={item.id}>
            <div className="spread">
              <strong>{formatShortDate(item.date)} · {item.title}</strong>
              {item.imported ? <span className="badge">Imported</span> : null}
            </div>
            <span>{item.notes}</span>
            <Delete kind="lab" id={item.id} />
          </article>
        ))}
      </div>
      <details className="card">
        <summary>Add a lab note</summary>
        <form action={saveHistory} className="stack">
          <input type="hidden" name="kind" value="lab" />
          <label className="field">Date
            <input type="date" name="date" required defaultValue={today} />
          </label>
          <label className="field">Title
            <input name="title" required maxLength={200} placeholder="What the result was called" />
          </label>
          <label className="field">Notes
            <textarea name="notes" required maxLength={5000} placeholder="The result, in your own words" />
          </label>
          <button className="btn primary" type="submit">Save note</button>
        </form>
      </details>
    </main>
  );
}

function Delete({ kind, id }: { kind: string; id: string }) {
  return (
    <form action={deleteHistory}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <button className="btn quiet" type="submit">Delete</button>
    </form>
  );
}
