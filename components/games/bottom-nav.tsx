"use client";
// Alanavigaatio kaikille pelaajan sivuille: peukalon ulottuvilla, tonttukoodi keskellä.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useBackend, useValue } from "@/lib/show/hooks";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/brand/icons";

const ITEMS = [
  { href: "/", icon: "home", label: "Koti" },
  { href: "/chat", icon: "chat", label: "Chat" },
  null, // tonttupainike
  { href: "/tori", icon: "tori", label: "Tori" },
  { href: "/tulokset", icon: "tulokset", label: "Tulokset" },
] as const;

const SEEN_KEY = "chatSeenAt";
const SEEN_EVENT = "chat-seen";

/** Chat-sivu kertoo, mihin asti viestit on nähty (lukemattomien merkki) */
export function markChatSeen(at: number) {
  if (typeof window === "undefined" || !at) return;
  if (Number(localStorage.getItem(SEEN_KEY) || 0) >= at) return;
  localStorage.setItem(SEEN_KEY, String(at));
  window.dispatchEvent(new Event(SEEN_EVENT));
}

function useChatSeen() {
  const [seen, setSeen] = useState(0);
  useEffect(() => {
    const read = () => setSeen(Number(localStorage.getItem(SEEN_KEY) || 0));
    read();
    window.addEventListener(SEEN_EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(SEEN_EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, []);
  return seen;
}

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(href + "/");
}

export function BottomNav() {
  const path = usePathname() || "/";
  const { db } = useBackend();
  const hunt = useValue<Record<string, Record<string, number>>>(db, db ? "hunt" : null);
  const tontut = db ? Object.values(hunt || {}).filter((h) => h?.[db.uid]).length : 0;
  const tonttuActive = isActive(path, "/tonttu");
  const chat = useValue<Record<string, { at: number; by: string }>>(db, db ? "chat" : null);
  const seen = useChatSeen();
  const unread = path === "/chat" || !db ? 0 : Object.values(chat || {}).filter((m) => m.at > seen && m.by !== db.uid).length;

  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-yotaivas/85 pb-[env(safe-area-inset-bottom)] text-white backdrop-blur-xl">
      <div className="mx-auto flex max-w-lg items-end px-2">
        {ITEMS.map((it) =>
          it ? (
            <Link
              key={it.href}
              href={it.href}
              aria-current={isActive(path, it.href) ? "page" : undefined}
              className={cn(
                "flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold transition-transform active:scale-90",
                isActive(path, it.href) ? "text-hilla" : "opacity-85"
              )}
            >
              <span className="relative">
                <Icon name={it.icon} className="h-6 w-6" strokeWidth={isActive(path, it.href) ? 2.5 : 2} />
                {it.href === "/chat" && unread > 0 && (
                  <span className="absolute -right-2.5 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-puolukka px-1 text-[9px] font-black text-valkoinen">
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
              </span>
              {it.label}
            </Link>
          ) : (
            <Link
              key="tonttu"
              href="/tonttu"
              aria-label="Syötä tontun koodi"
              aria-current={tonttuActive ? "page" : undefined}
              className={cn("-mt-6 flex flex-1 flex-col items-center gap-0.5 pb-2 text-[11px] font-semibold active:scale-90", tonttuActive && "text-hilla")}
            >
              <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-hilla text-valkoinen shadow-lg shadow-black/40 ring-4 ring-yotaivas">
                <Icon name="tonttu" className="h-7 w-7" />
                {tontut > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-valkoinen px-1 text-[10px] font-black text-yotaivas">
                    {tontut}
                  </span>
                )}
              </span>
              Tonttu
            </Link>
          )
        )}
      </div>
    </nav>
  );
}
