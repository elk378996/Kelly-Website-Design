import "server-only";
import webpush from "web-push";
import { minutesPast, zonedParts } from "./dates";
import { dueRefills } from "./schedule";
import { listMedications, listTreatments, listViewers, logsBetween, medChecks, treatmentChecks, type Viewer } from "./records";
import type { Sql } from "./sql";

type PushRow = { endpoint: string; p256dh: string; auth: string };

export async function publicVapidKey(sql: Sql): Promise<string> {
  const keys = await ensureVapid(sql);
  return keys.publicKey;
}

export async function saveSubscription(sql: Sql, userId: string, input: { endpoint: string; p256dh: string; auth: string }): Promise<void> {
  await sql.query(
    `insert into push_subscription (user_id, endpoint, p256dh, auth)
     values ($1,$2,$3,$4)
     on conflict (endpoint) do update set user_id=$1, p256dh=$3, auth=$4`,
    [userId, input.endpoint, input.p256dh, input.auth],
  );
}

export async function dispatchUser(sql: Sql, viewer: Viewer): Promise<number> {
  const { date, time } = zonedParts(viewer.timezone);
  const due = await dueMessages(sql, viewer, date, time);
  if (due.length === 0) return 0;
  const subs = await sql.query<PushRow>(
    `select endpoint, p256dh, auth from push_subscription where user_id=$1`,
    [viewer.id],
  );
  const keys = subs.rows.length ? await ensureVapid(sql) : null;
  let sent = 0;
  for (const item of due) {
    const marked = await sql.query(
      `insert into reminder_sent (user_id, kind, slot_key, sent_on) values ($1,$2,$3,$4::date)
       on conflict do nothing returning slot_key`,
      [viewer.id, item.kind, item.key, date],
    );
    if (!marked.rows[0]) continue;
    sent += 1;
    if (!keys) continue;
    webpush.setVapidDetails(vapidSubject(viewer.email), keys.publicKey, keys.privateKey);
    for (const sub of subs.rows) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify({ title: "Daybook", body: item.body, url: item.url }),
          { TTL: 60 * 60 },
        );
      } catch (error) {
        const status = typeof error === "object" && error && "statusCode" in error ? Number(error.statusCode) : 0;
        if (status === 404 || status === 410) {
          await sql.query(`delete from push_subscription where endpoint=$1 and user_id=$2`, [sub.endpoint, viewer.id]);
        }
      }
    }
  }
  return sent;
}

export async function dispatchAll(sql: Sql): Promise<number> {
  const viewers = await listViewers(sql);
  let sent = 0;
  for (const viewer of viewers) sent += await dispatchUser(sql, viewer);
  return sent;
}

export async function dueMessages(sql: Sql, viewer: Viewer, date: string, time: string): Promise<{ kind: string; key: string; body: string; url: string }[]> {
  const messages: { kind: string; key: string; body: string; url: string }[] = [];
  const inWindow = (slot: string) => {
    const past = minutesPast(time, slot);
    return past >= 0 && past <= 180;
  };
  const treatments = (await listTreatments(sql, viewer.id)).filter((item) => item.active);
  const done = await treatmentChecks(sql, viewer.id, date, date);
  const doneSet = new Set(done.filter((check) => check.done).map((check) => `${check.parentId}|${check.time}`));
  for (const treatment of treatments) {
    for (const slot of treatment.times) {
      if (!inWindow(slot) || doneSet.has(`${treatment.id}|${slot}`)) continue;
      messages.push({ kind: "treatment", key: `${treatment.id}|${slot}`, body: "A treatment is due.", url: "/care" });
    }
  }
  const meds = (await listMedications(sql, viewer.id)).filter((item) => item.active);
  const medDone = await medChecks(sql, viewer.id, date, date);
  const medSet = new Set(medDone.filter((check) => check.done).map((check) => `${check.parentId}|${check.time}`));
  for (const med of meds) {
    for (const slot of med.times) {
      if (!inWindow(slot) || medSet.has(`${med.id}|${slot}`)) continue;
      messages.push({ kind: "med", key: `${med.id}|${slot}`, body: "A medicine reminder.", url: "/care/meds" });
    }
  }
  if (inWindow(viewer.checkinTime)) {
    const logs = await logsBetween(sql, viewer.id, date, date);
    const log = logs[0];
    const checked = log && (log.cough !== null || log.energy !== null || log.notes !== "");
    if (!checked) messages.push({ kind: "checkin", key: "checkin", body: "Daily check-in is ready.", url: "/log" });
  }
  if (minutesPast(time, "09:00") >= 0) {
    for (const refill of dueRefills(meds, date)) {
      messages.push({ kind: "refill", key: refill.id, body: "A refill is coming up.", url: "/care/meds" });
    }
  }
  return messages;
}

async function ensureVapid(sql: Sql): Promise<{ publicKey: string; privateKey: string }> {
  const existing = await sql.query<{ name: string; value: string }>(
    `select name, value from app_kv where name in ('vapid_public', 'vapid_private')`,
  );
  const publicKey = existing.rows.find((row) => row.name === "vapid_public")?.value;
  const privateKey = existing.rows.find((row) => row.name === "vapid_private")?.value;
  if (publicKey && privateKey) return { publicKey, privateKey };
  const generated = webpush.generateVAPIDKeys();
  await sql.query(
    `insert into app_kv (name, value) values ('vapid_public', $1), ('vapid_private', $2)
     on conflict (name) do nothing`,
    [generated.publicKey, generated.privateKey],
  );
  const again = await sql.query<{ name: string; value: string }>(
    `select name, value from app_kv where name in ('vapid_public', 'vapid_private')`,
  );
  return {
    publicKey: again.rows.find((row) => row.name === "vapid_public")?.value ?? generated.publicKey,
    privateKey: again.rows.find((row) => row.name === "vapid_private")?.value ?? generated.privateKey,
  };
}

function vapidSubject(email: string): string {
  return email.includes("@") ? `mailto:${email}` : "mailto:daybook@example.com";
}
