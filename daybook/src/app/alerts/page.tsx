import Link from "next/link";
import { getGate } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { loadHome } from "@/lib/dashboard";
import { NOT_ADVICE } from "@/lib/validate";

export default async function AlertsPage() {
  const gate = await getGate();
  if (!gate.ok) return null;
  const home = await loadHome(await getDb(), gate.viewer);
  return (
    <main>
      <p className="eyebrow">Patterns</p>
      <h1>Alerts</h1>
      <p className="banner call"><strong>{NOT_ADVICE}</strong> These checks look at what you logged. They are not a diagnosis and they do not replace a call to {gate.viewer.clinicName}.</p>
      {home.warnings.length === 0 ? <p className="muted">Nothing in the current rules is flagged.</p> : null}
      {home.warnings.map((warning) => (
        <article className={warning.level === "call" ? "banner call" : "banner watch"} key={warning.id}>
          <strong>{warning.title}</strong>
          {warning.detail}
        </article>
      ))}
      <p className="fine">Fever, blood-tinged mucus, an FEV1 drop of 10% or more from the recent best, a larger weight drop, a rise in cough, mucus, breathing, or GI scores, and several missed treatments are the rules. Energy and appetite are not treated as warning scores.</p>
      <Link className="btn" href="/visit">Open a visit summary</Link>
    </main>
  );
}
