"use client";

import { Info } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

/**
 * A quiet pill that only appears when the API says DEMO_MODE is on. It is
 * fetched at runtime rather than baked at build time, so the same image works
 * for the real deployment and the public demo.
 */
export function DemoBanner() {
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/health/", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (alive && body && body.demo) setDemo(true);
      })
      .catch(() => {
        /* offline or API down: nothing to show */
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!demo) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-50 flex justify-center px-3 print:hidden">
      <p
        role="note"
        className="pointer-events-auto flex max-w-[94vw] items-center gap-2 rounded-full border border-amber-300/80 bg-amber-50/95 px-3.5 py-1.5 text-[11px] leading-5 text-amber-900 shadow-soft backdrop-blur"
      >
        <Info size={15} weight="fill" className="shrink-0 text-amber-600" aria-hidden="true" />
        <span>نسخهٔ نمایشی درس‌جو — همهٔ داده‌ها ساختگی‌اند و هر دیپلوی از نو ساخته می‌شود.</span>
      </p>
    </div>
  );
}
