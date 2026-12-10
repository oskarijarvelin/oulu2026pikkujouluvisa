"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { isLocalMode } from "@/lib/show/backend";

/** Paikallinen testitila (?local=1) jää selaimeen päälle. Näytetään se selvästi ja annetaan poistumislinkki. */
export default function LocalModeBanner() {
  const path = usePathname() || "/";
  const [local, setLocal] = useState(false);
  useEffect(() => setLocal(isLocalMode()), [path]);
  // Ison näytön show-sivu kertoo testitilasta omassa näkymässään
  if (!local || path.startsWith("/show")) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-50 bg-jakala px-3 py-1 text-center text-sm font-semibold text-[#002350]">
      Paikallinen testitila –{" "}
      <a href={`${path}?local=0`} className="underline">
        poistu testitilasta
      </a>
    </div>
  );
}
