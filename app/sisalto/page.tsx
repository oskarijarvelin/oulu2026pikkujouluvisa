"use client";
// Sisällönhallinta: visojen, pelien ja pulmien kysymykset ja vastaukset.
// Toimii vain paikallisesti (npm run dev → http://localhost:3000/sisalto). Tallennus kirjoittaa
// content/*.json-tiedostot; tuotantoon muutokset viedään commitilla ja julkaisulla.
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Image as ImageIcon, Music, Play, Plus, Save, Search, Square, Trash2, Upload, Volume2 } from "lucide-react";
import { playMelody } from "@/lib/show/sound";
import { cn } from "@/lib/utils";

type FileKey = "show" | "games" | "pulmat" | "sanat" | "salat";
type Data = Record<FileKey, any>;
type Tab = { id: string; label: string; file: FileKey };

const TABS: Tab[] = [
  { id: "show", label: "Show-peli", file: "show" },
  { id: "soolo", label: "Soolovisa", file: "games" },
  { id: "haaste", label: "Kaksintaistelu", file: "games" },
  { id: "pulmat", label: "Joulupulmat", file: "pulmat" },
  { id: "sanat", label: "Sanapaja", file: "sanat" },
  { id: "salat", label: "Salaisuudet", file: "salat" },
];

const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const move = <T,>(list: T[], i: number, d: number) => {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const next = list.slice();
  [next[i], next[j]] = [next[j], next[i]];
  return next;
};

export default function SisaltoPage() {
  const [data, setData] = useState<Data | null>(null);
  const [saved, setSaved] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState("show");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  /** Kasvaa kun muutokset perutaan, jotta kenttien oma tekstitila alustetaan uudelleen */
  const [rev, setRev] = useState(0);
  const [media, setMedia] = useState<MediaLists>({ audio: [], image: [] });
  useEffect(() => {
    fetch("/api/sisalto/media")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setMedia(j))
      .catch(() => {});
  }, []);
  const upload = async (kind: keyof MediaLists, file: File) => {
    const form = new FormData();
    form.append("kind", kind);
    form.append("file", file);
    const r = await fetch("/api/sisalto/media", { method: "POST", body: form });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || "Lataus epäonnistui");
    setMedia({ audio: j.audio, image: j.image });
    return j.path as string;
  };

  useEffect(() => {
    fetch("/api/sisalto")
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Virhe");
        setData(j);
        setSaved(clone(j));
      })
      .catch((e) => setErr(e.message));
  }, []);

  const dirty = useMemo(() => {
    const out = new Set<FileKey>();
    if (data && saved) (Object.keys(data) as FileKey[]).forEach((k) => JSON.stringify(data[k]) !== JSON.stringify(saved[k]) && out.add(k));
    return out;
  }, [data, saved]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.size) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (err)
    return (
      <Shell>
        <div className="rounded-2xl bg-puolukka/80 p-6">
          <h1 className="mb-2 text-2xl font-black">Sisällönhallinta ei ole käytettävissä</h1>
          <p>{err}. Käynnistä kehityspalvelin koneellasi (<code>npm run dev</code>) ja avaa sivu osoitteessa localhost.</p>
        </div>
      </Shell>
    );
  if (!data) return <Shell>Ladataan sisältöä…</Shell>;

  const current = TABS.find((t) => t.id === tab)!;
  const set = (file: FileKey, value: any) => {
    setStatus(null);
    setData((d) => (d ? { ...d, [file]: value } : d));
  };

  const save = async () => {
    setBusy(true);
    setStatus(null);
    const file = current.file;
    try {
      const r = await fetch("/api/sisalto", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ file, data: data[file] }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Tallennus epäonnistui");
      setSaved((s) => (s ? { ...s, [file]: clone(data[file]) } : s));
      setStatus({
        ok: true,
        text:
          file === "show"
            ? "Tallennettu content/show.json. Lataa kysymykset uudelleen show-pelin juontajapalkista (Lataa kysymykset)."
            : `Tallennettu content/${file}.json. Muutos näkyy paikallisesti heti; tuotantoon se menee commitilla ja julkaisulla.`,
      });
    } catch (e: any) {
      setStatus({ ok: false, text: e.message });
    }
    setBusy(false);
  };

  return (
    <Shell>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-sm uppercase tracking-[0.3em] text-hilla">Vain paikallisesti</div>
          <h1 className="text-4xl font-black">Sisällönhallinta</h1>
          <p className="mt-1 max-w-2xl opacity-75">
            Muokkaa kysymyksiä ja vastauksia. Tallennus kirjoittaa tiedostot <code>content/</code>-kansioon, ja tuotantoon ne menevät commitilla ja
            julkaisulla.
          </p>
        </div>
      </header>

      <nav className="mb-6 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn("rounded-full px-4 py-2 font-semibold", tab === t.id ? "bg-valkoinen text-yotaivas" : "bg-white/10 hover:bg-white/20")}
          >
            {t.label}
            {dirty.has(t.file) && <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-hilla align-middle" title="Tallentamattomia muutoksia" />}
          </button>
        ))}
      </nav>

      <div className="pb-32" key={`${tab}-${rev}`}>
        {tab === "show" && (
          <MediaCtx.Provider value={{ ...media, upload }}>
            <ShowEditor value={data.show} onChange={(v) => set("show", v)} />
          </MediaCtx.Provider>
        )}
        {(tab === "soolo" || tab === "haaste") && (
          <ChoiceList
            key={tab}
            title={tab === "soolo" ? "Soolovisa" : "Kaksintaistelu"}
            note={
              tab === "soolo"
                ? "Jokaiselle pelaajalle arvotaan 10 kysymystä tästä pankista. Pankissa pitää olla vähintään 10 kysymystä."
                : "Jokaiseen kaksintaisteluun valitaan 7 kysymystä, joita pelaajat eivät ole vielä nähneet. Mitä isompi pankki, sitä harvemmin kysymykset toistuvat."
            }
            items={data.games[tab]}
            onChange={(v) => set("games", { ...data.games, [tab]: v })}
          />
        )}
        {tab === "pulmat" && <PulmatEditor items={data.pulmat} onChange={(v) => set("pulmat", v)} />}
        {tab === "sanat" && <SanatEditor value={data.sanat} onChange={(v) => set("sanat", v)} />}
        {tab === "salat" && <SalatEditor value={data.salat} onChange={(v) => set("salat", v)} />}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-yotaivas/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-4 px-6 py-4">
          <div className="min-w-0 flex-1 text-sm">
            {status ? (
              <span className={cn("whitespace-pre-line", status.ok ? "text-jakala" : "text-puolukka")}>{status.text}</span>
            ) : dirty.has(current.file) ? (
              <span className="text-hilla">Tallentamattomia muutoksia tiedostossa content/{current.file}.json</span>
            ) : (
              <span className="opacity-60">Ei muutoksia</span>
            )}
          </div>
          {dirty.has(current.file) && (
            <button onClick={() => {
                if (!saved) return;
                set(current.file, clone(saved[current.file]));
                setRev((r) => r + 1);
              }} className="rounded-xl bg-white/10 px-4 py-3 font-semibold hover:bg-white/20">
              Peru muutokset
            </button>
          )}
          <button
            onClick={save}
            disabled={busy || !dirty.has(current.file)}
            className="flex items-center gap-2 rounded-xl bg-hilla px-6 py-3 font-bold disabled:opacity-40"
          >
            <Save className="h-5 w-5" /> {busy ? "Tallennetaan…" : "Tallenna"}
          </button>
        </div>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="show-bg min-h-screen text-white">
      <div className="mx-auto max-w-5xl px-6 py-8">{children}</div>
    </div>
  );
}

// ---------------- Pienet kentät ----------------

const inputCls = "w-full rounded-xl bg-white px-3 py-2 text-yotaivas placeholder:text-yotaivas/40";

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1", className)}>
      <span className="text-xs font-semibold uppercase tracking-wider opacity-70">{label}</span>
      {children}
    </label>
  );
}

function Text({ value, onChange, placeholder, area }: { value?: string; onChange: (v: string) => void; placeholder?: string; area?: boolean }) {
  return area ? (
    <textarea rows={3} className={inputCls} value={value ?? ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
  ) : (
    <input className={inputCls} value={value ?? ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
  );
}

function Num({ value, onChange, placeholder }: { value?: number; onChange: (v: number | undefined) => void; placeholder?: string }) {
  return (
    <input
      type="number"
      className={inputCls}
      value={value ?? ""}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
    />
  );
}

/** Lista merkkijonoja, yksi per rivi */
function Lines({ value, onChange, placeholder, rows = 4 }: { value?: string[]; onChange: (v: string[]) => void; placeholder?: string; rows?: number }) {
  const [text, setText] = useState((value || []).join("\n"));
  useEffect(() => {
    if ((value || []).join("\n") !== text.split("\n").filter((l) => l.trim()).join("\n")) setText((value || []).join("\n"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <textarea
      rows={rows}
      className={inputCls}
      value={text}
      placeholder={placeholder}
      onChange={(e) => {
        setText(e.target.value);
        onChange(e.target.value.split("\n").map((l) => l.trim()).filter(Boolean));
      }}
    />
  );
}

/** Pilkuin erotettu lista (vastausvaihtoehdot) */
function Commas({ value, onChange, placeholder }: { value?: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [text, setText] = useState((value || []).join(", "));
  return (
    <input
      className={inputCls}
      value={text}
      placeholder={placeholder}
      onChange={(e) => {
        setText(e.target.value);
        onChange(e.target.value.split(",").map((l) => l.trim()).filter(Boolean));
      }}
    />
  );
}

function Card({ index, total, title, onMove, onRemove, children }: { index: number; total: number; title: React.ReactNode; onMove: (d: number) => void; onRemove: () => void; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white/10 p-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-7 min-w-7 items-center justify-center rounded-lg bg-white/15 px-2 text-sm font-bold tabular-nums">{index + 1}</span>
        <div className="min-w-0 flex-1 truncate font-semibold opacity-90">{title}</div>
        <IconBtn label="Siirrä ylös" disabled={index === 0} onClick={() => onMove(-1)}>
          <ArrowUp className="h-4 w-4" />
        </IconBtn>
        <IconBtn label="Siirrä alas" disabled={index === total - 1} onClick={() => onMove(1)}>
          <ArrowDown className="h-4 w-4" />
        </IconBtn>
        <IconBtn
          label="Poista"
          danger
          onClick={() => {
            if (confirm("Poistetaanko tämä?")) onRemove();
          }}
        >
          <Trash2 className="h-4 w-4" />
        </IconBtn>
      </div>
      <div className="flex flex-col gap-3">{children}</div>
    </div>
  );
}

function IconBtn({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn("flex h-8 w-8 items-center justify-center rounded-lg disabled:opacity-30", danger ? "hover:bg-puolukka" : "hover:bg-white/20")}
    >
      {children}
    </button>
  );
}

function AddBtn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/25 py-3 font-semibold hover:bg-white/10">
      <Plus className="h-5 w-5" /> {children}
    </button>
  );
}

/** Monivalinnan vaihtoehdot ja oikea vastaus */
function Options({ q, onChange, noAnswer }: { q: any; onChange: (q: any) => void; noAnswer?: boolean }) {
  const options: string[] = q.options || [];
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-semibold uppercase tracking-wider opacity-70">{noAnswer ? "Vaihtoehdot" : "Vaihtoehdot (valitse oikea)"}</span>
      {options.map((o, i) => (
        <div key={i} className="flex items-center gap-2">
          {!noAnswer && (
            <input
              type="radio"
              className="h-5 w-5 accent-[#F06721]"
              checked={q.answer === i}
              onChange={() => onChange({ ...q, answer: i })}
              aria-label={`Vaihtoehto ${i + 1} on oikein`}
            />
          )}
          <input
            className={cn(inputCls, !noAnswer && q.answer === i && "ring-4 ring-jakala")}
            value={o}
            placeholder={`Vaihtoehto ${i + 1}`}
            onChange={(e) => onChange({ ...q, options: options.map((x, k) => (k === i ? e.target.value : x)) })}
          />
          <IconBtn
            label="Poista vaihtoehto"
            danger
            disabled={options.length <= 2}
            onClick={() => {
              const next = options.filter((_, k) => k !== i);
              const answer = q.answer === i ? 0 : q.answer > i ? q.answer - 1 : q.answer;
              onChange({ ...q, options: next, ...(noAnswer ? {} : { answer }) });
            }}
          >
            <Trash2 className="h-4 w-4" />
          </IconBtn>
        </div>
      ))}
      {options.length < 8 && (
        <button type="button" className="self-start text-sm font-semibold text-jakala" onClick={() => onChange({ ...q, options: [...options, ""] })}>
          + Lisää vaihtoehto
        </button>
      )}
    </div>
  );
}

function Search_({ value, onChange, count }: { value: string; onChange: (v: string) => void; count: string }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-yotaivas/50" />
        <input className={cn(inputCls, "pl-9")} placeholder="Hae…" value={value} onChange={(e) => onChange(e.target.value)} />
      </div>
      <span className="text-sm opacity-70">{count}</span>
    </div>
  );
}

// ---------------- Soolovisa ja kaksintaistelu ----------------

function ChoiceList({ title, note, items, onChange }: { title: string; note: string; items: any[]; onChange: (v: any[]) => void }) {
  const [q, setQ] = useState("");
  const shown = items.map((it, i) => ({ it, i })).filter(({ it }) => !q || JSON.stringify(it).toLowerCase().includes(q.toLowerCase()));
  return (
    <section>
      <h2 className="text-2xl font-black">{title}</h2>
      <p className="mb-4 opacity-75">{note}</p>
      <Search_ value={q} onChange={setQ} count={`${items.length} kysymystä`} />
      <div className="flex flex-col gap-3">
        {shown.map(({ it, i }) => (
          <Card
            key={i}
            index={i}
            total={items.length}
            title={it.text || "Uusi kysymys"}
            onMove={(d) => onChange(move(items, i, d))}
            onRemove={() => onChange(items.filter((_, k) => k !== i))}
          >
            <Field label="Kysymys">
              <Text area value={it.text} onChange={(v) => onChange(items.map((x, k) => (k === i ? { ...x, text: v } : x)))} />
            </Field>
            <Options q={it} onChange={(nq) => onChange(items.map((x, k) => (k === i ? nq : x)))} />
          </Card>
        ))}
        <AddBtn onClick={() => onChange([...items, { text: "", options: ["", "", "", ""], answer: 0 }])}>Lisää kysymys</AddBtn>
      </div>
    </section>
  );
}

// ---------------- Show-peli ----------------

const TYPE_LABEL: Record<string, string> = {
  choice: "Monivalinta",
  closest: "Lähimmäksi arvaus",
  order: "Järjestä oikein",
  vote: "Äänestys",
};

function ShowEditor({ value, onChange }: { value: any; onChange: (v: any) => void }) {
  const rounds: any[] = value.rounds || [];
  const setRound = (ri: number, r: any) => onChange({ ...value, rounds: rounds.map((x, k) => (k === ri ? r : x)) });
  return (
    <section className="flex flex-col gap-6">
      <div>
        <h2 className="text-2xl font-black">Show-peli</h2>
        <p className="opacity-75">
          Kierrokset näytetään järjestyksessä. Tallennuksen jälkeen lataa tiedosto <code>content/show.json</code> show-pelin juontajapalkista (Lataa
          kysymykset), jotta muutokset tulevat peliin.
        </p>
      </div>
      <Field label="Shown otsikko">
        <Text value={value.title} onChange={(v) => onChange({ ...value, title: v })} />
      </Field>
      {rounds.map((r, ri) => (
        <div key={ri} className="rounded-3xl border border-white/15 p-4">
          <div className="mb-4 flex items-center gap-2">
            <span className="text-lg font-black text-hilla">Kierros {ri + 1}</span>
            <span className="flex-1" />
            <IconBtn label="Siirrä kierros ylös" disabled={ri === 0} onClick={() => onChange({ ...value, rounds: move(rounds, ri, -1) })}>
              <ArrowUp className="h-4 w-4" />
            </IconBtn>
            <IconBtn label="Siirrä kierros alas" disabled={ri === rounds.length - 1} onClick={() => onChange({ ...value, rounds: move(rounds, ri, 1) })}>
              <ArrowDown className="h-4 w-4" />
            </IconBtn>
            <IconBtn label="Poista kierros" danger onClick={() => confirm(`Poistetaanko koko kierros ${ri + 1}?`) && onChange({ ...value, rounds: rounds.filter((_, k) => k !== ri) })}>
              <Trash2 className="h-4 w-4" />
            </IconBtn>
          </div>
          <div className="mb-4 grid gap-3 md:grid-cols-2">
            <Field label="Kierroksen nimi">
              <Text value={r.title} onChange={(v) => setRound(ri, { ...r, title: v })} />
            </Field>
            <Field label="Alaotsikko">
              <Text value={r.subtitle} onChange={(v) => setRound(ri, { ...r, subtitle: v })} />
            </Field>
          </div>
          <div className="flex flex-col gap-3">
            {(r.questions || []).map((q: any, qi: number) => (
              <Card
                key={q.id || qi}
                index={qi}
                total={r.questions.length}
                title={
                  <>
                    <span className="mr-2 rounded-md bg-white/15 px-2 py-0.5 text-xs uppercase">{TYPE_LABEL[q.type] || q.type}</span>
                    {(q.audio || q.melody) && (
                      <span className="mr-2 inline-flex items-center gap-1 rounded-md bg-hilla px-2 py-0.5 text-xs uppercase" title={q.audio ? "Äänitiedosto" : "Melodia"}>
                        <Music className="h-3 w-3" /> {q.audio ? "Ääni" : "Melodia"}
                      </span>
                    )}
                    {q.image && <ImageIcon className="mr-2 inline h-4 w-4 align-[-2px]" aria-label="Kuva" />}
                    {q.text || "Uusi kysymys"}
                  </>
                }
                onMove={(d) => setRound(ri, { ...r, questions: move(r.questions, qi, d) })}
                onRemove={() => setRound(ri, { ...r, questions: r.questions.filter((_: any, k: number) => k !== qi) })}
              >
                <ShowQuestion q={q} onChange={(nq) => setRound(ri, { ...r, questions: r.questions.map((x: any, k: number) => (k === qi ? nq : x)) })} />
              </Card>
            ))}
            <AddBtn
              onClick={() =>
                setRound(ri, { ...r, questions: [...(r.questions || []), { id: newId("k"), type: "choice", text: "", options: ["", "", "", ""], answer: 0 }] })
              }
            >
              Lisää kysymys kierrokselle {ri + 1}
            </AddBtn>
          </div>
        </div>
      ))}
      <AddBtn onClick={() => onChange({ ...value, rounds: [...rounds, { title: "Uusi kierros", subtitle: "", questions: [] }] })}>Lisää kierros</AddBtn>
    </section>
  );
}

function ShowQuestion({ q, onChange }: { q: any; onChange: (q: any) => void }) {
  const setType = (type: string) => {
    const base = { ...q, type };
    if (type === "choice" && !q.options?.length) Object.assign(base, { options: ["", "", "", ""], answer: 0 });
    if (type === "vote" && !q.options?.length && !q.optionsFrom) Object.assign(base, { options: ["", ""] });
    if (type === "order" && !q.items?.length) Object.assign(base, { items: ["", "", ""] });
    onChange(base);
  };
  return (
    <>
      <div className="grid gap-3 md:grid-cols-[1fr_12rem]">
        <Field label="Kysymys">
          <Text area value={q.text} onChange={(v) => onChange({ ...q, text: v })} />
        </Field>
        <div className="flex flex-col gap-3">
          <Field label="Tyyppi">
            <select className={inputCls} value={q.type} onChange={(e) => setType(e.target.value)}>
              {Object.entries(TYPE_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Vastausaika (s)">
            <Num value={q.durationSec} placeholder="oletus" onChange={(v) => onChange({ ...q, durationSec: v })} />
          </Field>
        </div>
      </div>

      {q.type === "choice" && <Options q={q} onChange={onChange} />}
      {q.type === "vote" && (
        <>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[#F06721]"
              checked={q.optionsFrom === "players"}
              onChange={(e) => onChange(e.target.checked ? { ...q, optionsFrom: "players", options: undefined } : { ...q, optionsFrom: undefined, options: ["", ""] })}
            />
            Vaihtoehtoina kaikki pelaajat (oikeilla nimillä)
          </label>
          {q.optionsFrom !== "players" && <Options q={q} onChange={onChange} noAnswer />}
        </>
      )}
      {q.type === "closest" && (
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Oikea luku">
            <Num value={q.correct} onChange={(v) => onChange({ ...q, correct: v })} />
          </Field>
          <Field label="Yksikkö">
            <Text value={q.unit} placeholder="esim. km" onChange={(v) => onChange({ ...q, unit: v })} />
          </Field>
        </div>
      )}
      {q.type === "order" && (
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Kohdat oikeassa järjestyksessä (yksi per rivi)">
            <Lines value={q.items} onChange={(v) => onChange({ ...q, items: v })} rows={5} />
          </Field>
          <Field label="Järjestyksen selite">
            <Text value={q.orderHint} placeholder="esim. Vanhimmasta uusimpaan" onChange={(v) => onChange({ ...q, orderHint: v })} />
          </Field>
        </div>
      )}

      <QuestionMedia q={q} onChange={onChange} />

      <Field label="Lisätieto paljastuksessa (vapaaehtoinen)">
        <Text value={q.fact} onChange={(v) => onChange({ ...q, fact: v || undefined })} />
      </Field>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" className="h-5 w-5 accent-[#F06721]" checked={!!q.double} onChange={(e) => onChange({ ...q, double: e.target.checked || undefined })} />
          Tuplapisteet
        </label>
        <span className="opacity-50">Tunniste: {q.id}</span>
      </div>
    </>
  );
}

// ---------------- Show-pelin media ----------------

type MediaLists = { audio: string[]; image: string[] };
const MediaCtx = createContext<MediaLists & { upload: (kind: keyof MediaLists, file: File) => Promise<string> }>({
  audio: [],
  image: [],
  upload: async () => "",
});

const WAVES: { value: string; label: string }[] = [
  { value: "", label: "Kello (oletus)" },
  { value: "sine", label: "Pehmeä" },
  { value: "triangle", label: "Huilu" },
  { value: "square", label: "8-bit" },
  { value: "sawtooth", label: "Terävä" },
];

const soundMode = (q: any) => (q.audio ? "file" : q.melody ? "melody" : "none");

/** Kysymyksen ääni (ei mitään / äänitiedosto / melodia) ja kuva */
function QuestionMedia({ q, onChange }: { q: any; onChange: (q: any) => void }) {
  // Oma tila, jotta "Äänitiedosto" pysyy valittuna ennen kuin tiedosto on valittu
  const [mode, setModeState] = useState(soundMode(q));
  useEffect(() => {
    const m = soundMode(q);
    if (m !== "none") setModeState(m);
    else setModeState((cur) => (cur === "file" ? cur : "none"));
  }, [q.audio, q.melody]); // eslint-disable-line react-hooks/exhaustive-deps
  // Vaihdettaessa tilaa muistetaan edellinen arvo, jotta vahingossa vaihtaminen ei hävitä melodiaa
  const memory = useRef<{ audio?: string; melody?: any }>({});
  const setMode = (m: string) => {
    if (q.audio) memory.current.audio = q.audio;
    if (q.melody) memory.current.melody = q.melody;
    const next = { ...q, audio: undefined, melody: undefined };
    if (m === "file") next.audio = memory.current.audio;
    if (m === "melody") next.melody = memory.current.melody || { notes: "C5:1 E5:1 G5:2", bpm: 120 };
    setModeState(m as ReturnType<typeof soundMode>);
    onChange(next);
  };
  return (
    <div className="grid gap-4 rounded-xl bg-black/15 p-3 md:grid-cols-2">
      <div className="flex flex-col gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider opacity-70">
          <Volume2 className="h-4 w-4" /> Ääni
        </span>
        <div className="flex flex-wrap gap-1 rounded-xl bg-white/10 p-1" role="radiogroup" aria-label="Kysymyksen ääni">
          {[
            ["none", "Ei ääntä"],
            ["file", "Äänitiedosto"],
            ["melody", "Melodia"],
          ].map(([v, l]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={mode === v}
              onClick={() => setMode(v)}
              className={cn("flex-1 rounded-lg px-3 py-1.5 text-sm font-semibold", mode === v ? "bg-valkoinen text-yotaivas" : "hover:bg-white/10")}
            >
              {l}
            </button>
          ))}
        </div>
        {mode === "none" && <p className="text-sm opacity-60">Juontajan näyttö lukee kysymyksen ääneen ja soittaa miettimismusiikkia.</p>}
        {mode === "file" && (
          <>
            <MediaPicker kind="audio" value={q.audio} onChange={(v) => onChange({ ...q, audio: v })} />
            {!q.audio && <p className="text-sm text-hilla">Valitse tai lataa äänitiedosto, muuten kysymys tallentuu ilman ääntä.</p>}
          </>
        )}
        {mode === "melody" && <MelodyEditor value={q.melody} onChange={(v) => onChange({ ...q, melody: v })} />}
        {mode !== "none" && <p className="text-xs opacity-60">Äänikysymystä ei lueta ääneen, vaan ääni soi isolla näytöllä (R toistaa).</p>}
      </div>
      <div className="flex flex-col gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider opacity-70">
          <ImageIcon className="h-4 w-4" /> Kuva
        </span>
        <MediaPicker kind="image" value={q.image} onChange={(v) => onChange({ ...q, image: v })} />
      </div>
    </div>
  );
}

function MediaPicker({ kind, value, onChange }: { kind: keyof MediaLists; value?: string; onChange: (v: string | undefined) => void }) {
  const ctx = useContext(MediaCtx);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const files = ctx[kind];
  const options = value && !files.includes(value) ? [value, ...files] : files;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <select className={inputCls} value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)}>
          <option value="">{kind === "audio" ? "Valitse äänitiedosto…" : "Ei kuvaa"}</option>
          {options.map((f) => (
            <option key={f} value={f}>
              {f.split("/").pop()}
              {!files.includes(f) ? " (puuttuu!)" : ""}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="flex shrink-0 items-center gap-1.5 rounded-xl bg-white/15 px-3 font-semibold hover:bg-white/25 disabled:opacity-50"
        >
          <Upload className="h-4 w-4" /> {busy ? "Ladataan…" : "Lataa"}
        </button>
        <input
          ref={input}
          type="file"
          hidden
          accept={kind === "audio" ? "audio/*" : "image/*"}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setBusy(true);
            setErr(null);
            try {
              onChange(await ctx.upload(kind, file));
            } catch (x: any) {
              setErr(x.message);
            }
            setBusy(false);
          }}
        />
      </div>
      {err && <p className="text-sm text-puolukka">{err}</p>}
      {value && kind === "audio" && <audio key={value} controls src={value} className="w-full" />}
      {value && kind === "image" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value} alt="" className="max-h-40 self-start rounded-xl" />
      )}
      <p className="text-xs opacity-60">
        Tiedostot tallentuvat kansioon public/{kind === "audio" ? "audio" : "kuvat"}. Ne ovat julkisia, joten älä kirjoita vastausta tiedostonimeen.
      </p>
    </div>
  );
}

function MelodyEditor({ value, onChange }: { value: any; onChange: (v: any) => void }) {
  const stop = useRef<(() => void) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const [playing, setPlaying] = useState(false);
  const halt = () => {
    stop.current?.();
    stop.current = null;
    clearTimeout(timer.current);
    setPlaying(false);
  };
  useEffect(() => halt, []);
  const m = value || { notes: "" };
  const play = () => {
    halt();
    if (!m.notes?.trim()) return;
    stop.current = playMelody(m);
    setPlaying(true);
    const beats = m.notes
      .trim()
      .split(/\s+/)
      .reduce((s: number, t: string) => s + (parseFloat(t.split(":")[1] || "1") || 1), 0);
    timer.current = setTimeout(() => setPlaying(false), (beats * 60 * 1000) / (m.bpm || 110) + 800);
  };
  return (
    <div className="flex flex-col gap-2">
      <Field label="Nuotit (nuotti:iskut, tauko -:1)">
        <textarea
          rows={3}
          className={cn(inputCls, "font-mono text-sm")}
          value={m.notes}
          placeholder="E5:1 E5:1 E5:2 -:1 G5:0.5"
          onChange={(e) => onChange({ ...m, notes: e.target.value })}
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Tempo (bpm)">
          <Num value={m.bpm} placeholder="110" onChange={(v) => onChange({ ...m, bpm: v })} />
        </Field>
        <Field label="Soundi">
          <select className={inputCls} value={m.wave ?? ""} onChange={(e) => onChange({ ...m, wave: e.target.value || undefined })}>
            {WAVES.map((w) => (
              <option key={w.value} value={w.value}>
                {w.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-[#F06721]" checked={!!m.reverse} onChange={(e) => onChange({ ...m, reverse: e.target.checked || undefined })} />
          Takaperin
        </label>
        <span className="flex-1" />
        <button
          type="button"
          onClick={playing ? halt : play}
          className="flex items-center gap-1.5 rounded-xl bg-hilla px-3 py-1.5 font-semibold"
        >
          {playing ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />} {playing ? "Pysäytä" : "Kuuntele"}
        </button>
      </div>
    </div>
  );
}

// ---------------- Joulupulmat ----------------

function PulmatEditor({ items, onChange }: { items: any[]; onChange: (v: any[]) => void }) {
  const kinds = Array.from(new Set(items.map((p) => p.kind).filter(Boolean)));
  const total = items.reduce((s, p) => s + (Number(p.points) || 0), 0);
  const upd = (i: number, p: any) => onChange(items.map((x, k) => (k === i ? p : x)));
  return (
    <section>
      <h2 className="text-2xl font-black">Joulupulmat</h2>
      <p className="mb-4 opacity-75">
        Pulmat avautuvat pelaajille tässä järjestyksessä. Vastaukset hyväksytään kirjainkoosta ja ääkkösistä riippumatta. Koko sarja: {items.length} pulmaa,{" "}
        {total.toLocaleString("fi-FI")} p.
      </p>
      <datalist id="pulma-kinds">
        {kinds.map((k) => (
          <option key={k} value={k} />
        ))}
      </datalist>
      <div className="flex flex-col gap-3">
        {items.map((p, i) => (
          <Card key={p.id} index={i} total={items.length} title={p.title || "Uusi pulma"} onMove={(d) => onChange(move(items, i, d))} onRemove={() => onChange(items.filter((_, k) => k !== i))}>
            <div className="grid gap-3 md:grid-cols-[1fr_10rem_8rem]">
              <Field label="Otsikko">
                <Text value={p.title} onChange={(v) => upd(i, { ...p, title: v })} />
              </Field>
              <Field label="Laji">
                <input className={inputCls} list="pulma-kinds" value={p.kind ?? ""} onChange={(e) => upd(i, { ...p, kind: e.target.value })} />
              </Field>
              <Field label="Pisteet">
                <Num value={p.points} onChange={(v) => upd(i, { ...p, points: v })} />
              </Field>
            </div>
            <Field label="Pulma">
              <Text area value={p.text} onChange={(v) => upd(i, { ...p, text: v })} />
            </Field>
            <Field label="Hyväksyttävät vastaukset (pilkuin eroteltuna)">
              <Commas value={p.answers} placeholder="esim. kuoppa, reikä" onChange={(v) => upd(i, { ...p, answers: v })} />
            </Field>
            <Field label="Vihje (puolittaa pisteet)">
              <Text value={p.hint} onChange={(v) => upd(i, { ...p, hint: v })} />
            </Field>
          </Card>
        ))}
        <AddBtn onClick={() => onChange([...items, { id: newId("pulma"), kind: kinds[0] || "arvoitus", title: "", text: "", answers: [], points: 100, hint: "" }])}>
          Lisää pulma
        </AddBtn>
      </div>
    </section>
  );
}

// ---------------- Sanapaja ----------------

function SanatEditor({ value, onChange }: { value: any; onChange: (v: any) => void }) {
  const list: any[] = value.sekoitus || [];
  const upd = (i: number, w: any) => onChange({ ...value, sekoitus: list.map((x, k) => (k === i ? w : x)) });
  return (
    <section className="flex flex-col gap-8">
      <div>
        <h2 className="text-2xl font-black">Sanasekoitus</h2>
        <p className="mb-4 opacity-75">Sanat ratkaistaan tässä järjestyksessä. Kirjaimet sekoitetaan jokaiselle pelaajalle eri järjestykseen.</p>
        <div className="flex flex-col gap-3">
          {list.map((w, i) => (
            <Card key={w.id} index={i} total={list.length} title={w.sana || "Uusi sana"} onMove={(d) => onChange({ ...value, sekoitus: move(list, i, d) })} onRemove={() => onChange({ ...value, sekoitus: list.filter((_, k) => k !== i) })}>
              <div className="grid gap-3 md:grid-cols-[14rem_1fr_8rem]">
                <Field label="Sana">
                  <Text value={w.sana} onChange={(v) => upd(i, { ...w, sana: v.toUpperCase() })} />
                </Field>
                <Field label="Vihje">
                  <Text value={w.vihje} onChange={(v) => upd(i, { ...w, vihje: v })} />
                </Field>
                <Field label="Pisteet">
                  <Num value={w.points} onChange={(v) => upd(i, { ...w, points: v })} />
                </Field>
              </div>
            </Card>
          ))}
          <AddBtn onClick={() => onChange({ ...value, sekoitus: [...list, { id: newId("s"), sana: "", vihje: "", points: 50 }] })}>Lisää sana</AddBtn>
        </div>
      </div>
      <div>
        <h2 className="text-2xl font-black">Sanahaku</h2>
        <p className="mb-4 opacity-75">Sanat piilotetaan ruudukkoon (enintään 14 × 14). Sanan pituus 3–14 kirjainta.</p>
        <div className="grid gap-3 md:grid-cols-[1fr_10rem_10rem]">
          <Field label="Sanat (yksi per rivi)">
            <Lines value={value.haku?.sanat} rows={12} onChange={(v) => onChange({ ...value, haku: { ...value.haku, sanat: v.map((s) => s.toUpperCase()) } })} />
          </Field>
          <Field label="Pisteet / sana">
            <Num value={value.haku?.points} onChange={(v) => onChange({ ...value, haku: { ...value.haku, points: v } })} />
          </Field>
          <Field label="Bonus kaikista">
            <Num value={value.haku?.bonus} onChange={(v) => onChange({ ...value, haku: { ...value.haku, bonus: v } })} />
          </Field>
        </div>
      </div>
    </section>
  );
}

// ---------------- Salaisuudet ----------------

function SalatEditor({ value, onChange }: { value: any; onChange: (v: any) => void }) {
  const riddles: any[] = value.poliisi?.arvoitukset || [];
  const setRiddles = (r: any[]) => onChange({ ...value, poliisi: { ...value.poliisi, arvoitukset: r } });
  return (
    <section className="flex flex-col gap-8">
      <div>
        <h2 className="text-2xl font-black">Revontulisana</h2>
        <p className="mb-4 opacity-75">
          Jokaisessa QR-tontussa on yksi tämän sanan kirjain. Kun pelaaja kirjoittaa sanan chattiin, hän löytää salaisuuden. Jos vaihdat sanan, tulosta
          tonttutarrat uudelleen.
        </p>
        <div className="grid gap-3 md:grid-cols-[1fr_repeat(4,8rem)]">
          <Field label="Salasana">
            <Text value={value.sana} onChange={(v) => onChange({ ...value, sana: v.toUpperCase() })} />
          </Field>
          {[0, 1, 2].map((k) => (
            <Field key={k} label={`${k + 1}. löytäjä`}>
              <Num value={value.sanaPoints?.[k]} onChange={(v) => onChange({ ...value, sanaPoints: [0, 1, 2].map((j) => (j === k ? v ?? 0 : value.sanaPoints?.[j] ?? 0)) })} />
            </Field>
          ))}
          <Field label="Myöhemmät">
            <Num value={value.sanaLater} onChange={(v) => onChange({ ...value, sanaLater: v })} />
          </Field>
        </div>
      </div>
      <div>
        <h2 className="text-2xl font-black">Toripolliisin arvoitukset</h2>
        <p className="mb-4 opacity-75">Kun pelaaja mainitsee Toripolliisin chatissa, hän saa yhden näistä arvoituksista kuiskauksena.</p>
        <div className="mb-3 grid gap-3 md:grid-cols-[10rem_10rem]">
          <Field label="Pisteet arvoituksesta">
            <Num value={value.poliisi?.points} onChange={(v) => onChange({ ...value, poliisi: { ...value.poliisi, points: v } })} />
          </Field>
          <Field label="/glögi-pisteet">
            <Num value={value.glogi} onChange={(v) => onChange({ ...value, glogi: v })} />
          </Field>
        </div>
        <div className="flex flex-col gap-3">
          {riddles.map((r, i) => (
            <Card key={i} index={i} total={riddles.length} title={r.q || "Uusi arvoitus"} onMove={(d) => setRiddles(move(riddles, i, d))} onRemove={() => setRiddles(riddles.filter((_, k) => k !== i))}>
              <Field label="Arvoitus">
                <Text area value={r.q} onChange={(v) => setRiddles(riddles.map((x, k) => (k === i ? { ...x, q: v } : x)))} />
              </Field>
              <Field label="Hyväksyttävät vastaukset (pilkuin eroteltuna)">
                <Commas value={r.a} onChange={(v) => setRiddles(riddles.map((x, k) => (k === i ? { ...x, a: v } : x)))} />
              </Field>
            </Card>
          ))}
          <AddBtn onClick={() => setRiddles([...riddles, { q: "", a: [] }])}>Lisää arvoitus</AddBtn>
        </div>
      </div>
    </section>
  );
}
