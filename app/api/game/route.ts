import { NextResponse } from "next/server";
import { adminStore, verifyUid } from "@/lib/games/admin";
import { BANKS } from "@/lib/games/content";
import { GameError } from "@/lib/games/logic";
import { runAction } from "@/lib/games/actions";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const uid = await verifyUid(req.headers.get("authorization"));
    const body = await req.json();
    const result = await runAction(adminStore(), uid, BANKS, body);
    return NextResponse.json(result ?? { ok: true });
  } catch (e: any) {
    const status = e instanceof GameError ? 400 : 500;
    if (status === 500) console.error("game api", e);
    return NextResponse.json({ error: e?.message || "Virhe" }, { status });
  }
}
