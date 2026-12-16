import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { getIdentity } from "@/cursor/identity";
import { getDb } from "./db";
import { adoptMember, findUser, hasSampleData, touchIdentity, type Viewer } from "./records";

export type { Viewer };

export type Gate =
  | { ok: true; viewer: Viewer; hasSample: boolean }
  | {
      ok: false;
      state: "signed_out" | "locked" | "claim" | "unavailable";
      name: string;
      email: string;
      message: string;
    };

export const getGate = cache(async (): Promise<Gate> => {
  let identity: Awaited<ReturnType<typeof getIdentity>>;
  try {
    const headerList = await headers();
    identity = await getIdentity({ headers: headerList });
  } catch (error) {
    console.error("gate identity", error);
    return unavailable();
  }
  if (!identity.verified) {
    return {
      ok: false,
      state: "signed_out",
      name: "",
      email: "",
      message: "Sign in with your Grok Build account to open this private record.",
    };
  }
  if (identity.kind !== "person") {
    return {
      ok: false,
      state: "locked",
      name: identity.name,
      email: "",
      message: "Daybook opens for a personal sign-in. API keys cannot read this record.",
    };
  }
  const id = `${identity.stage}:${identity.sub}`;
  try {
    const db = await getDb();
    const existing = await findUser(db, id);
    if (existing) {
      const viewer = await touchIdentity(db, existing, identity.email, identity.name);
      if (viewer.role !== "owner") {
        const allowed = await emailAllowed(db, viewer.email);
        if (!allowed) {
          return {
            ok: false,
            state: "locked",
            name: viewer.name,
            email: viewer.email,
            message: "This email is no longer invited. Ask the owner to add it again.",
          };
        }
      }
      return { ok: true, viewer, hasSample: await hasSampleData(db, viewer.id) };
    }
    const owner = await findOwner(db, identity.stage);
    if (!owner) {
      return {
        ok: false,
        state: "claim",
        name: identity.name,
        email: identity.email,
        message: "The first person to claim Daybook becomes the owner. There is no public sign-up.",
      };
    }
    const email = identity.email.trim().toLowerCase();
    if (email && (await emailAllowed(db, email))) {
      const viewer = await adoptMember(db, {
        id,
        sub: identity.sub,
        stage: identity.stage,
        email,
        name: identity.name,
      });
      if (viewer) return { ok: true, viewer, hasSample: false };
    }
    return {
      ok: false,
      state: "locked",
      name: identity.name,
      email: identity.email,
      message: "This record is private to its owner. Ask them to invite this exact email address. There is no public sign-up.",
    };
  } catch (error) {
    console.error("gate database", error);
    return unavailable();
  }
});

async function findOwner(db: Awaited<ReturnType<typeof getDb>>, stage: string): Promise<boolean> {
  const result = await db.query("select id from app_user where stage = $1 and role = 'owner' limit 1", [stage]);
  return result.rows.length > 0;
}

async function emailAllowed(db: Awaited<ReturnType<typeof getDb>>, email: string): Promise<boolean> {
  const result = await db.query("select email from allowlist where email = $1", [email.trim().toLowerCase()]);
  return result.rows.length > 0;
}

function unavailable(): Gate {
  return {
    ok: false,
    state: "unavailable",
    name: "",
    email: "",
    message: "Daybook can't reach its database right now. Nothing was changed.",
  };
}

export async function requireViewer(): Promise<Viewer | null> {
  const gate = await getGate();
  return gate.ok ? gate.viewer : null;
}
