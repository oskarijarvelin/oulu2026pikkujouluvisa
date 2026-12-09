// Sisällönhallinnan mediatiedostot (/sisalto): listaa ja tallentaa show-pelin äänet ja kuvat
// kansioihin public/audio ja public/kuvat. Toimii VAIN kehityspalvelimella.
import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const KINDS = {
  audio: { dir: "audio", ext: [".mp3", ".m4a", ".wav", ".ogg", ".aac"] },
  image: { dir: "kuvat", ext: [".jpg", ".jpeg", ".png", ".webp", ".gif"] },
} as const;
type Kind = keyof typeof KINDS;
const MAX_BYTES = 25 * 1024 * 1024;

const devOnly = () => process.env.NODE_ENV !== "development";
const folder = (k: Kind) => path.join(process.cwd(), "public", KINDS[k].dir);

async function list(k: Kind) {
  const files = await fs.readdir(folder(k)).catch(() => [] as string[]);
  return files
    .filter((f) => (KINDS[k].ext as readonly string[]).includes(path.extname(f).toLowerCase()))
    .sort((a, b) => a.localeCompare(b, "fi"))
    .map((f) => `/${KINDS[k].dir}/${f}`);
}

export async function GET() {
  if (devOnly()) return NextResponse.json({ error: "Ei saatavilla" }, { status: 404 });
  return NextResponse.json({ audio: await list("audio"), image: await list("image") });
}

/** Tiedostonimi turvalliseen muotoon: "Kenen ääni 1.MP3" → "kenen-aani-1.mp3" */
function safeName(name: string) {
  const ext = path.extname(name).toLowerCase();
  const base = path
    .basename(name, path.extname(name))
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return (base || "tiedosto") + ext;
}

export async function POST(req: Request) {
  if (devOnly()) return NextResponse.json({ error: "Ei saatavilla" }, { status: 404 });
  const form = await req.formData().catch(() => null);
  const kind = form?.get("kind") as Kind;
  const file = form?.get("file");
  if (!(kind in KINDS) || !(file instanceof File)) return NextResponse.json({ error: "Tiedosto puuttuu" }, { status: 400 });
  const name = safeName(file.name);
  if (!(KINDS[kind].ext as readonly string[]).includes(path.extname(name)))
    return NextResponse.json({ error: `Sallitut tiedostotyypit: ${KINDS[kind].ext.join(", ")}` }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Tiedosto on liian suuri (enintään 25 Mt)" }, { status: 400 });

  await fs.mkdir(folder(kind), { recursive: true });
  // Ei ylikirjoiteta vanhaa samannimistä tiedostoa: lisätään numero
  let final = name;
  for (let n = 2; await fs.stat(path.join(folder(kind), final)).then(() => true, () => false); n++) {
    final = `${path.basename(name, path.extname(name))}-${n}${path.extname(name)}`;
  }
  await fs.writeFile(path.join(folder(kind), final), Buffer.from(await file.arrayBuffer()));
  return NextResponse.json({ path: `/${KINDS[kind].dir}/${final}`, ...{ audio: await list("audio"), image: await list("image") } });
}
