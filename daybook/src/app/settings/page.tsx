import { allowAction, eraseAction, removeImportedAction, sampleAction, saveSettings } from "../actions";
import { FormNote } from "@/components/bits";
import { ImportPanel } from "@/components/import-panel";
import { PushToggle } from "@/components/push-toggle";
import { getGate } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { listAllowlist } from "@/lib/records";
import { visionConfigured, visionModel } from "@/lib/vision";
import { NOT_ADVICE } from "@/lib/validate";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ e?: string; saved?: string }> }) {
  const gate = await getGate();
  if (!gate.ok) return null;
  const query = await searchParams;
  const owner = gate.viewer.role === "owner";
  const allow = owner ? await listAllowlist(await getDb()) : [];
  return (
    <main>
      <p className="eyebrow">{gate.viewer.email}</p>
      <h1>Settings</h1>
      <FormNote code={query.e} saved={query.saved === "1"} />
      <p className="fine">You are the {owner ? "owner" : "invited guest"} of this record. {NOT_ADVICE}</p>
      <h2>Daily goals</h2>
      <form action={saveSettings} className="stack">
        <label className="field">Time zone
          <input name="timezone" defaultValue={gate.viewer.timezone} />
        </label>
        <label className="field">Clinic name on the visit page
          <input name="clinic" defaultValue={gate.viewer.clinicName} maxLength={200} />
        </label>
        <label className="field">Check-in reminder time
          <input type="time" name="checkin" defaultValue={gate.viewer.checkinTime.slice(0, 5)} />
        </label>
        <label className="field">Calorie goal
          <input name="calories" inputMode="numeric" defaultValue={gate.viewer.calorieGoal ?? ""} placeholder="Leave blank for no goal" />
        </label>
        <label className="field">Sodium goal, mg
          <input name="sodium" inputMode="numeric" defaultValue={gate.viewer.sodiumMgGoal ?? ""} placeholder="Leave blank for no goal" />
        </label>
        <label className="field">Fluid goal, fl oz
          <input name="fluid" inputMode="numeric" defaultValue={gate.viewer.fluidOzGoal ?? ""} placeholder="Optional" />
        </label>
        <button className="btn primary" type="submit">Save settings</button>
      </form>
      <p className="fine">Goals stay empty until you set them. A day over the calorie line is not treated as a problem.</p>
      <h2>Reminders</h2>
      <p className="fine">Today always lists what is due. On iPhone, use Share, then Add to Home Screen. Web push works from that installed icon. Lock-screen text stays general and never names a medicine or a symptom.</p>
      <PushToggle />
      <h2>Photo identification</h2>
      <p className="fine">
        {visionConfigured()
          ? `Photo identification is on (${visionModel()}). The key stays on the server.`
          : "Manual meals work now. To identify foods from a photo, add a secret named VISION_API_KEY on this app. Optional VISION_API_BASE (default https://api.x.ai/v1) and VISION_MODEL (default grok-4). The key is never sent to the phone."}
      </p>
      <h2>Export</h2>
      <div className="stack">
        <a className="btn" href="/api/export?format=json">Backup JSON</a>
        <a className="btn" href="/api/export?format=csv">Backup CSV</a>
        <a className="btn" href="/api/export?format=import">History JSON, import format</a>
        <a className="btn" href="/api/export?format=import-csv">History CSV, import format</a>
      </div>
      <p className="fine">The backup is a full copy of this account. The history files match the import format and cover medicines, lung tests, weights, conditions, care team, appointments, and lab notes. Photos are included only if you add photos=1 to the backup JSON link. Reminders keys are not included.</p>
      {owner ? (
        <>
          <h2>Import history</h2>
          <ImportPanel />
          <h2>Invite</h2>
          <p className="fine">An invited email gets an empty record of their own. They never see this one.</p>
          <form action={allowAction} className="stack">
            <label className="field">Email
              <input name="email" type="email" placeholder="name@example.com" />
            </label>
            <button className="btn" type="submit">Invite</button>
          </form>
          {allow.map((email) => (
            <form action={allowAction} className="spread" key={email}>
              <span>{email}</span>
              <input type="hidden" name="email" value={email} />
              <button className="btn quiet" name="op" value="remove" type="submit" style={{ width: "auto" }}>Remove</button>
            </form>
          ))}
          <h2>Remove imported rows</h2>
          <p className="fine">Deletes rows that still carry an import stamp. A day you later saved in the log keeps its weight. Type REMOVE IMPORTED to confirm.</p>
          <form action={removeImportedAction} className="stack">
            <input name="confirm" autoComplete="off" placeholder="REMOVE IMPORTED" />
            <button className="btn danger" type="submit">Remove imported history</button>
          </form>
        </>
      ) : null}
      <h2>Sample data</h2>
      <p className="fine">Sample rows are labeled Sample. They are invented and can be removed without touching anything you imported or typed.</p>
      <form action={sampleAction}><button className="btn" name="op" value="add" type="submit">Load sample data</button></form>
      <form action={sampleAction}><button className="btn quiet" name="op" value="remove" type="submit">Remove sample data</button></form>
      <h2>Erase this record</h2>
      <p className="fine">Deletes the health entries on this account and keeps the sign-in. Type ERASE to confirm.</p>
      <form action={eraseAction} className="stack">
        <input name="confirm" autoComplete="off" placeholder="ERASE" />
        <button className="btn danger" type="submit">Erase health entries</button>
      </form>
    </main>
  );
}
