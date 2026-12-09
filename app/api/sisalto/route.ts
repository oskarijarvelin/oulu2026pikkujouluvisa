// Sisällönhallinta (/sisalto): lukee ja kirjoittaa content/*.json-tiedostoja.
// Toimii VAIN kehityspalvelimella (npm run dev). Tuotannossa rajapinta vastaa 404,
// koska tiedostot sisältävät oikeat vastaukset eikä tuotannossa voi kirjoittaa levylle.
import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { buildGrid, normWord } from "@/lib/games/sanat";

export const dynamic = "force-dynamic";

const FILES = ["show", "games", "pulmat", "sanat", "salat"] as const;
type FileKey = (typeof FILES)[number];

const dir = () => path.join(process.cwd(), "content");
const devOnly = () => process.env.NODE_ENV !== "development";

async function readAll() {
  const out: Record<string, unknown> = {};
  for (const f of FILES) out[f] = JSON.parse(await fs.readFile(path.join(dir(), `${f}.json`), "utf8"));
  return out;
}

export async function GET() {
  if (devOnly()) return NextResponse.json({ error: "Sisällönhallinta toimii vain paikallisesti" }, { status: 404 });
  return NextResponse.json(await readAll());
}

export async function PUT(req: Request) {
  if (devOnly()) return NextResponse.json({ error: "Sisällönhallinta toimii vain paikallisesti" }, { status: 404 });
  const body = await req.json().catch(() => null);
  const file = body?.file as FileKey;
  if (!FILES.includes(file)) return NextResponse.json({ error: "Tuntematon tiedosto" }, { status: 400 });
  const problems = validate(file, body.data);
  if (file === "show") problems.push(...(await missingMedia(body.data)));
  if (problems.length) return NextResponse.json({ error: problems.slice(0, 8).join("\n") }, { status: 400 });

  await fs.writeFile(path.join(dir(), `${file}.json`), pretty(body.data) + "\n", "utf8");
  // Saavutusten ja edistymispalkkien lukumäärät (eivät sisällä vastauksia, joten ne saavat näkyä selaimessa)
  if (file === "pulmat" || file === "sanat") {
    const all = (await readAll()) as any;
    const counts = { pulmat: all.pulmat.length, sekoitus: all.sanat.sekoitus.length, haku: all.sanat.haku.sanat.length };
    await fs.writeFile(path.join(dir(), "counts.json"), JSON.stringify(counts, null, 2) + "\n", "utf8");
  }
  return NextResponse.json({ ok: true });
}

/** Kuten JSON.stringify(v, null, 2), mutta lyhyet listat (vastaukset, vaihtoehdot) pysyvät yhdellä rivillä, jotta git-diffit pysyvät siisteinä. */
function pretty(v: unknown, indent = ""): string {
  const inner = indent + "  ";
  if (Array.isArray(v)) {
    if (!v.length) return "[]";
    const flat = v.every((x) => x === null || typeof x !== "object");
    const one = `[${v.map((x) => JSON.stringify(x)).join(", ")}]`;
    if (flat && one.length + indent.length <= 100) return one;
    return `[\n${v.map((x) => inner + pretty(x, inner)).join(",\n")}\n${indent}]`;
  }
  if (v && typeof v === "object") {
    const entries = Object.entries(v).filter(([, x]) => x !== undefined);
    if (!entries.length) return "{}";
    if (entries.every(([, x]) => x === null || typeof x !== "object")) {
      const one = `{ ${entries.map(([k, x]) => `${JSON.stringify(k)}: ${JSON.stringify(x)}`).join(", ")} }`;
      if (one.length + indent.length <= 110) return one;
    }
    return `{\n${entries.map(([k, x]) => `${inner}${JSON.stringify(k)}: ${pretty(x, inner)}`).join(",\n")}\n${indent}}`;
  }
  return JSON.stringify(v);
}

// ---------------- Tarkistukset ----------------

/** Show-kysymysten kuvat ja äänet pitää löytyä public-kansiosta */
async function missingMedia(d: any) {
  const out: string[] = [];
  for (const [ri, r] of (d?.rounds || []).entries())
    for (const [qi, q] of (r.questions || []).entries())
      for (const p of [q.image, q.audio].filter(Boolean)) {
        const ok = typeof p === "string" && p.startsWith("/") && !p.includes("..");
        const exists = ok && (await fs.stat(path.join(process.cwd(), "public", p)).then(() => true, () => false));
        if (!exists) out.push(`Kierros ${ri + 1}, kysymys ${qi + 1}: tiedostoa ${p} ei löydy`);
      }
  return out;
}


const str = (v: unknown) => typeof v === "string" && v.trim().length > 0;
const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);

function dupIds(list: { id?: string }[], where: string, out: string[]) {
  const seen = new Set<string>();
  for (const x of list) {
    if (!str(x.id)) out.push(`${where}: tunniste puuttuu`);
    else if (seen.has(x.id!)) out.push(`${where}: tunniste “${x.id}” on kahdesti`);
    seen.add(x.id!);
  }
}

function choiceProblems(q: any, where: string, out: string[]) {
  if (!str(q.text)) out.push(`${where}: kysymysteksti puuttuu`);
  if (!Array.isArray(q.options) || q.options.length < 2 || !q.options.every(str)) out.push(`${where}: tarvitaan vähintään 2 täytettyä vaihtoehtoa`);
  else if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) out.push(`${where}: valitse oikea vastaus`);
}

function validate(file: FileKey, d: any): string[] {
  const out: string[] = [];
  if (!d || typeof d !== "object") return ["Tyhjä sisältö"];
  if (file === "games") {
    for (const k of ["soolo", "haaste"] as const) {
      if (!Array.isArray(d[k])) out.push(`${k}: lista puuttuu`);
      else d[k].forEach((q: any, i: number) => choiceProblems(q, `${k === "soolo" ? "Soolovisa" : "Kaksintaistelu"} ${i + 1}`, out));
    }
    if (d.soolo?.length < 10) out.push("Soolovisassa pitää olla vähintään 10 kysymystä");
    if (d.haaste?.length < 7) out.push("Kaksintaistelussa pitää olla vähintään 7 kysymystä");
  }
  if (file === "show") {
    if (!Array.isArray(d.rounds) || !d.rounds.length) return ["Show-pelissä pitää olla vähintään yksi kierros"];
    const all = d.rounds.flatMap((r: any) => r.questions || []);
    dupIds(all, "Show-peli", out);
    d.rounds.forEach((r: any, ri: number) => {
      if (!str(r.title)) out.push(`Kierros ${ri + 1}: otsikko puuttuu`);
      (r.questions || []).forEach((q: any, qi: number) => {
        const where = `Kierros ${ri + 1}, kysymys ${qi + 1}`;
        if (!str(q.text)) out.push(`${where}: kysymysteksti puuttuu`);
        if (q.type === "choice") choiceProblems(q, where, out);
        else if (q.type === "closest") {
          if (!num(q.correct)) out.push(`${where}: oikea luku puuttuu`);
        } else if (q.type === "order") {
          if (!Array.isArray(q.items) || q.items.length < 3 || !q.items.every(str)) out.push(`${where}: järjestettäviä kohtia pitää olla vähintään 3`);
        } else if (q.type === "vote") {
          if (q.optionsFrom !== "players" && (!Array.isArray(q.options) || q.options.length < 2 || !q.options.every(str)))
            out.push(`${where}: äänestykseen tarvitaan vähintään 2 vaihtoehtoa tai pelaajat vaihtoehtoina`);
        } else out.push(`${where}: tuntematon kysymystyyppi`);
      });
    });
  }
  if (file === "pulmat") {
    if (!Array.isArray(d) || !d.length) return ["Pulmia pitää olla vähintään yksi"];
    dupIds(d, "Pulmat", out);
    d.forEach((p: any, i: number) => {
      const where = `Pulma ${i + 1}`;
      if (!str(p.title) || !str(p.text)) out.push(`${where}: otsikko ja teksti tarvitaan`);
      if (!Array.isArray(p.answers) || !p.answers.some(str)) out.push(`${where}: anna vähintään yksi hyväksyttävä vastaus`);
      if (!num(p.points) || p.points <= 0) out.push(`${where}: pisteet puuttuvat`);
    });
  }
  if (file === "sanat") {
    if (!Array.isArray(d.sekoitus) || !d.haku || !Array.isArray(d.haku.sanat)) return ["Sanapajan rakenne on rikki"];
    dupIds(d.sekoitus, "Sanasekoitus", out);
    d.sekoitus.forEach((w: any, i: number) => {
      if (normWord(w.sana || "").length < 3) out.push(`Sanasekoitus ${i + 1}: sanassa pitää olla vähintään 3 kirjainta`);
      if (!num(w.points)) out.push(`Sanasekoitus ${i + 1}: pisteet puuttuvat`);
    });
    const words = d.haku.sanat.map((w: string) => normWord(String(w || "")));
    if (words.some((w: string) => w.length < 3 || w.length > 14)) out.push("Sanahaku: sanojen pituus 3–14 kirjainta");
    if (new Set(words).size !== words.length) out.push("Sanahaku: sama sana on kahdesti");
    if (!out.length) {
      try {
        buildGrid(words);
      } catch {
        out.push("Sanahaku: sanat eivät mahdu ruudukkoon. Vähennä tai lyhennä sanoja.");
      }
    }
  }
  if (file === "salat") {
    if (normWord(d.sana || "").length < 3) out.push("Salasanassa pitää olla vähintään 3 kirjainta");
    if (!Array.isArray(d.poliisi?.arvoitukset) || !d.poliisi.arvoitukset.length) out.push("Toripolliisille tarvitaan vähintään yksi arvoitus");
    (d.poliisi?.arvoitukset || []).forEach((a: any, i: number) => {
      if (!str(a.q) || !Array.isArray(a.a) || !a.a.some(str)) out.push(`Arvoitus ${i + 1}: kysymys ja vastaus tarvitaan`);
    });
  }
  return out;
}
