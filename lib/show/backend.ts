"use client";
// Pieni reaaliaikainen tietokantarajapinta kahdella toteutuksella:
//  - Firebase Realtime Database (tuotanto)
//  - "local": selaimen sisäinen tietokanta, joka synkronoituu välilehtien välillä.
//    Kätevä harjoitteluun ja testaukseen ilman Firebasea: avaa ?local=1
//    (jokainen välilehti on oma pelaajansa).

import {
  ref,
  onValue,
  set as fbSet,
  update as fbUpdate,
  get as fbGet,
  serverTimestamp,
  runTransaction,
} from "firebase/database";
import { getDb, ensureAuthenticated, getFirebaseAuth } from "@/lib/firebase";

export interface Backend {
  kind: "firebase" | "local";
  uid: string;
  on(path: string, cb: (val: any) => void): () => void;
  set(path: string, val: any): Promise<void>;
  /** Monipolkupäivitys: avaimet ovat polkuja suhteessa juureen. */
  update(values: Record<string, any>): Promise<void>;
  get(path: string): Promise<any>;
  /** fn palauttaa uuden arvon tai undefined (= peru) */
  transaction(path: string, fn: (cur: any) => any): Promise<{ committed: boolean; value: any }>;
  /** Firebase ID token palvelinkutsuihin (local-tilassa null) */
  idToken(): Promise<string | null>;
  /** Palvelimen aikaleima kirjoitettavaksi */
  ts(): any;
  /** Arvioitu palvelinaika millisekunteina */
  now(): number;
}

// ---------- Firebase ----------

async function createFirebaseBackend(): Promise<Backend> {
  await ensureAuthenticated();
  const db = getDb();
  const uid = getFirebaseAuth().currentUser!.uid;
  let offset = 0;
  onValue(ref(db, ".info/serverTimeOffset"), (s) => {
    offset = s.val() || 0;
  });
  return {
    kind: "firebase",
    uid,
    on(path, cb) {
      return onValue(
        ref(db, path),
        (s) => cb(s.val()),
        (err) => console.warn("Lukuvirhe", path, err.message)
      );
    },
    set: (path, val) => fbSet(ref(db, path), val),
    update: (values) => fbUpdate(ref(db), values),
    get: async (path) => (await fbGet(ref(db, path))).val(),
    transaction: async (path, fn) => {
      const r = await runTransaction(ref(db, path), fn);
      return { committed: r.committed, value: r.snapshot.val() };
    },
    idToken: () => getFirebaseAuth().currentUser!.getIdToken(),
    ts: () => serverTimestamp(),
    now: () => Date.now() + offset,
  };
}

// ---------- Local ----------

const LOCAL_KEY = "show-local-db";
const TS_MARK = "__ts__";

function readTree(): any {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

function split(path: string) {
  return path.split("/").filter(Boolean);
}

function getAt(tree: any, path: string) {
  let node = tree;
  for (const p of split(path)) {
    if (node == null || typeof node !== "object") return null;
    node = node[p];
  }
  return node === undefined ? null : node;
}

function resolveTs(val: any, now: number): any {
  if (val === TS_MARK) return now;
  if (val && typeof val === "object") {
    const out: any = Array.isArray(val) ? [] : {};
    for (const k of Object.keys(val)) out[k] = resolveTs(val[k], now);
    return out;
  }
  return val;
}

function setAt(tree: any, path: string, val: any) {
  const parts = split(path);
  if (!parts.length) return val ?? {};
  let node = tree;
  for (let i = 0; i < parts.length - 1; i++) {
    if (node[parts[i]] == null || typeof node[parts[i]] !== "object") node[parts[i]] = {};
    node = node[parts[i]];
  }
  const last = parts[parts.length - 1];
  if (val === null || val === undefined) delete node[last];
  else node[last] = val;
  return tree;
}

function createLocalBackend(): Backend {
  let uid = sessionStorage.getItem("show-local-uid");
  if (!uid) {
    uid = "local-" + Math.random().toString(36).slice(2, 10);
    sessionStorage.setItem("show-local-uid", uid);
  }
  const listeners = new Set<{ path: string; cb: (v: any) => void; last: string }>();
  const channel = new BroadcastChannel("show-local-db");

  const notify = () => {
    const tree = readTree();
    listeners.forEach((l) => {
      const v = getAt(tree, l.path);
      const s = JSON.stringify(v);
      if (s !== l.last) {
        l.last = s;
        l.cb(v === undefined ? null : JSON.parse(s));
      }
    });
  };
  channel.onmessage = notify;

  // Web Locks estää välilehtiä ylikirjoittamasta toistensa muutoksia
  const withLock = <T,>(fn: () => T): Promise<T> =>
    typeof navigator !== "undefined" && navigator.locks
      ? (navigator.locks.request("show-local-db", async () => fn()) as Promise<T>)
      : Promise.resolve(fn());

  const save = (next: any) => {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
    channel.postMessage("change");
    // asynkronisesti kuten Firebasessa
    setTimeout(notify, 0);
  };

  const write = (mutate: (tree: any) => any) =>
    withLock(() => {
      save(mutate(readTree()));
    });

  return {
    kind: "local",
    uid,
    on(path, cb) {
      const l = { path, cb, last: "\u0000" };
      listeners.add(l);
      setTimeout(notify, 0);
      return () => listeners.delete(l);
    },
    set: (path, val) => write((t) => setAt(t, path, resolveTs(val, Date.now()))),
    update: (values) =>
      write((t) => {
        const now = Date.now();
        for (const [p, v] of Object.entries(values)) t = setAt(t, p, resolveTs(v, now));
        return t;
      }),
    get: async (path) => getAt(readTree(), path),
    transaction: (path, fn) =>
      withLock(() => {
        const tree = readTree();
        const cur = getAt(tree, path);
        const next = fn(cur === null ? null : JSON.parse(JSON.stringify(cur)));
        if (next === undefined) return { committed: false, value: cur };
        save(setAt(tree, path, resolveTs(next, Date.now())));
        return { committed: true, value: next };
      }),
    idToken: async () => null,
    ts: () => TS_MARK,
    now: () => Date.now(),
  };
}

export function isLocalMode(): boolean {
  if (typeof window === "undefined") return false;
  const p = new URLSearchParams(window.location.search).get("local");
  if (p === "1") localStorage.setItem("show-local", "1");
  if (p === "0") localStorage.removeItem("show-local");
  return (
    process.env.NEXT_PUBLIC_SHOW_BACKEND === "local" || localStorage.getItem("show-local") === "1"
  );
}

let backendPromise: Promise<Backend> | null = null;

export function getBackend(): Promise<Backend> {
  if (!backendPromise) {
    backendPromise = isLocalMode()
      ? Promise.resolve(createLocalBackend())
      : createFirebaseBackend();
    backendPromise.catch(() => (backendPromise = null));
  }
  return backendPromise;
}
