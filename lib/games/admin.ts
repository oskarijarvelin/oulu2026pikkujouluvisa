// Vain palvelimella: firebase-admin ohittaa tietokantasäännöt.
import "server-only";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getDatabase } from "firebase-admin/database";
import type { Store } from "./logic";

let app: App | null = null;

function adminApp(): App {
  if (app) return app;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT puuttuu palvelimen ympäristömuuttujista");
  const sa = JSON.parse(raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"));
  app =
    getApps()[0] ||
    initializeApp({
      credential: cert(sa),
      databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
    });
  return app;
}

export async function verifyUid(authHeader: string | null): Promise<string> {
  const token = authHeader?.replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Kirjautuminen puuttuu");
  const decoded = await getAuth(adminApp()).verifyIdToken(token);
  return decoded.uid;
}

export function adminStore(): Store {
  const db = getDatabase(adminApp());
  return {
    get: async (path) => (await db.ref(path).get()).val(),
    update: async (values) => {
      await db.ref().update(values);
    },
    transaction: async (path, fn) => {
      const r = await db.ref(path).transaction(fn);
      return { committed: r.committed, value: r.snapshot.val() };
    },
    now: () => Date.now(),
  };
}
