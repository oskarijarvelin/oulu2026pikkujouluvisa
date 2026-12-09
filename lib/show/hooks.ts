"use client";
import { useEffect, useRef, useState } from "react";
import { Backend, getBackend } from "./backend";

export function useBackend() {
  const [db, setDb] = useState<Backend | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    getBackend()
      .then(setDb)
      .catch((e) => setError(e?.message || String(e)));
  }, []);
  return { db, error };
}

/** Kuuntelee polkua. undefined = ei vielä ladattu, null = tyhjä. */
export function useValue<T = any>(db: Backend | null, path: string | null): T | null | undefined {
  const [val, setVal] = useState<T | null | undefined>(undefined);
  useEffect(() => {
    if (!db || !path) return;
    setVal(undefined);
    return db.on(path, (v) => setVal(v));
  }, [db, path]);
  return val;
}

/** Palvelinaika, päivittyy annetulla välillä. */
export function useNow(db: Backend | null, intervalMs = 200) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!db) return;
    const t = setInterval(() => setNow(db.now()), intervalMs);
    return () => clearInterval(t);
  }, [db, intervalMs]);
  return now;
}

export function usePrevious<T>(value: T) {
  const ref = useRef<T>();
  useEffect(() => {
    ref.current = value;
  }, [value]);
  return ref.current;
}

const HOST_KEY = "show-host-key";

/** Juontajaksi tunnistautuminen: kirjoittaa hosts/{uid} = avain. Säännöt tarkistavat avaimen. */
export function useHost(db: Backend | null) {
  const [isHost, setIsHost] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const login = async (key: string) => {
    if (!db) return false;
    setError(null);
    try {
      await db.set(`hosts/${db.uid}`, key);
      // Varmista oikeus yrittämällä lukea yksityistä polkua
      await db.get("private/show");
      localStorage.setItem(HOST_KEY, key);
      setIsHost(true);
      return true;
    } catch (e: any) {
      setError("Väärä juontaja-avain");
      localStorage.removeItem(HOST_KEY);
      setIsHost(false);
      return false;
    }
  };

  useEffect(() => {
    if (!db) return;
    const saved = localStorage.getItem(HOST_KEY);
    if (saved) login(saved).finally(() => setChecking(false));
    else setChecking(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db]);

  return { isHost, checking, error, login };
}
