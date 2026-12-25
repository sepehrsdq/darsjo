"use client";

import { Info } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useState } from "react";

/**
 * A quiet pill that only appears when the API says DEMO_MODE is on. It is
 * fetched at runtime rather than baked at build time, so the same image works
 * for the real deployment and the public demo.
 */
export function DemoBanner() {
  const [demo, setDemo] = useState(false);
  const [filesUrl, setFilesUrl] = useState("");

  useEffect(() => {
    let alive = true;
    fetch("/api/health/", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!alive || !body || !body.demo) return;
        setDemo(true);
        if (typeof body.filesUrl === "string") setFilesUrl(body.filesUrl);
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
        className="pointer-events-auto flex max-w-[94vw] flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-2xl border border-amber-300/80 bg-amber-50/95 px-3.5 py-1.5 text-[11px] leading-5 text-amber-900 shadow-soft backdrop-blur sm:rounded-full"
      >
        <Info size={15} weight="fill" className="shrink-0 text-amber-600" aria-hidden="true" />
        <span>نسخهٔ نمایشی درس‌جو — همهٔ داده‌ها ساختگی‌اند.</span>
        <Link
          href="/demo/classroom"
          className="font-semibold text-amber-900 underline decoration-amber-500/60 underline-offset-2 hover:decoration-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          اتاق کلاس نمونه
        </Link>
        <span aria-hidden="true" className="text-amber-500">
          ·
        </span>
        {filesUrl ? (
          <a
            href={filesUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-amber-900 underline decoration-amber-500/60 underline-offset-2 hover:decoration-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            سامانهٔ فایل
          </a>
        ) : (
          <Link
            href="/demo/files"
            className="font-semibold text-amber-900 underline decoration-amber-500/60 underline-offset-2 hover:decoration-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            پنل فایل نمونه
          </Link>
        )}
      </p>
    </div>
  );
}
