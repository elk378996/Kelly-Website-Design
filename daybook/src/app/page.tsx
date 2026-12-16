import Link from "next/link";
import { toggleMedAction, toggleTreatmentAction } from "./actions";
import { CheckButton } from "@/components/check";
import { LineChart } from "@/components/chart";
import { OpenReminders } from "@/components/open-reminders";
import { getGate } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { loadHome } from "@/lib/dashboard";
import { formatLongDate, formatShortDate, minutesPast } from "@/lib/dates";
import { firstName } from "@/lib/format";
import { NOT_ADVICE } from "@/lib/validate";

export default async function TodayPage() {
  const gate = await getGate();
  if (!gate.ok) return null;
  const home = await loadHome(await getDb(), gate.viewer);
  const urgent = home.warnings.some((warning) => warning.level === "call");
  const delays = home.todos.flatMap((todo) => {
    if (!todo.check || todo.done) return [];
    const past = minutesPast(home.clock.time, todo.check.time);
    if (past >= 0) return [];
    return [{
      ms: -past * 60 * 1000,
      body: todo.check.kind === "treatment" ? "A treatment is due." : "A medicine reminder.",
    }];
  });
  return (
    <main>
      <OpenReminders delays={delays} />
      <p className="eyebrow">{formatLongDate(home.clock.date, gate.viewer.timezone)}</p>
      <h1>{home.hello}, {firstName(gate.viewer.name)}</h1>
      {home.warnings.length ? (
        <Link className={urgent ? "banner call" : "banner watch"} href="/alerts">
          <strong>{home.warnings[0].title}</strong>
          {home.warnings.length > 1 ? `${home.warnings.length} patterns to review. ` : ""}
          {NOT_ADVICE}
        </Link>
      ) : null}
      <h2>Today</h2>
      {home.todos.map((todo) => (
        <article className="todo" key={todo.id}>
          {todo.check ? (
            <CheckButton
              done={todo.done}
              label={`${todo.title} ${todo.detail}`}
              action={todo.check.kind === "treatment"
                ? toggleTreatmentAction.bind(null, todo.check.parentId, todo.check.date, todo.check.time)
                : toggleMedAction.bind(null, todo.check.parentId, todo.check.date, todo.check.time)}
            />
          ) : (
            <Link className={todo.done ? "check on" : "check"} href={todo.href} aria-label={todo.title} />
          )}
          <div className="grow">
            <strong>{todo.title}</strong>
            <span>{todo.detail}</span>
          </div>
        </article>
      ))}
      {home.todos.length === 1 && !home.todos[0].done ? <p className="fine">Add a treatment or medicine routine and it will show up here.</p> : null}
      <h2>Lately</h2>
      <div className="stats">
        <Link className="card stat" href="/lungs">
          <span>FEV1</span>
          <b>{home.fev ? home.fev.label : "—"}</b>
          <span>{home.fev?.ofBest ? `${home.fev.ofBest}% of your best` : "No readings yet"}</span>
        </Link>
        <Link className="card stat" href="/nutrition">
          <span>Today</span>
          <b>{home.calories}</b>
          <span>kcal · {home.sodium} mg sodium</span>
        </Link>
      </div>
      <div className="card" style={{ marginTop: 10 }}>
        <LineChart points={home.weight} unit="lb" caption="Weight, last 14 days" />
      </div>
      <p className="fine" style={{ marginTop: 10 }}>
        {home.streak ? `${home.streak}-day treatment streak. ` : "No treatment streak yet. "}
        {home.missed ? `${home.missed} missed in the last week.` : "No missed sessions in the last week."}
      </p>
      {home.refills.length ? (
        <>
          <h2>Refills</h2>
          {home.refills.map((refill) => (
            <Link className="entry" key={refill.id} href="/care/meds">
              <strong>{refill.name}</strong>
              <span>{refill.daysLeft < 0 ? `${Math.abs(refill.daysLeft)} days overdue` : `${refill.daysLeft} days left`}</span>
            </Link>
          ))}
        </>
      ) : null}
      <p className="fine">Daybook records what you enter. {NOT_ADVICE}</p>
      <p className="fine">{formatShortDate(home.clock.date)}</p>
    </main>
  );
}
