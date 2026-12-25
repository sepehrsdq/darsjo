"use client";

import {
  ArrowLeft,
  ChatCircleDots,
  Hand,
  Microphone,
  MicrophoneSlash,
  Monitor,
  Pause,
  Play,
  UsersThree,
  VideoCamera,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { BrandMark } from "@/components/Brand";

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

function fa(value: number | string): string {
  return String(value).replace(/\d/g, (digit) => FA_DIGITS[Number(digit)]);
}

function clock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = String(Math.floor(safe / 60)).padStart(2, "0");
  const seconds = String(safe % 60).padStart(2, "0");
  return fa(`${minutes}:${seconds}`);
}

function FractionCircle({ filled, total }: { filled: number; total: number }) {
  const radius = 78;
  const center = 100;
  const wedge = (index: number) => {
    const start = (index / total) * Math.PI * 2 - Math.PI / 2;
    const end = ((index + 1) / total) * Math.PI * 2 - Math.PI / 2;
    const x0 = center + radius * Math.cos(start);
    const y0 = center + radius * Math.sin(start);
    const x1 = center + radius * Math.cos(end);
    const y1 = center + radius * Math.sin(end);
    const large = end - start > Math.PI ? 1 : 0;
    return `M${center} ${center} L${x0.toFixed(1)} ${y0.toFixed(1)} A${radius} ${radius} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z`;
  };
  return (
    <svg
      viewBox="0 0 200 200"
      className="h-32 w-32 drop-shadow-sm sm:h-44 sm:w-44"
      role="img"
      aria-label={`دایرهٔ کسری با ${fa(filled)} قسمت رنگ‌شده از ${fa(total)}`}
    >
      {Array.from({ length: total }, (_, index) => (
        <path
          key={index}
          d={wedge(index)}
          fill={index < filled ? "#0D9488" : "#FFFFFF"}
          stroke="#10312E"
          strokeWidth="3"
        />
      ))}
    </svg>
  );
}

function ParticipantTile({
  name,
  role,
  initials,
  micOn = false,
  speaking = false,
  highlight = false,
}: {
  name: string;
  role: string;
  initials: string;
  micOn?: boolean;
  speaking?: boolean;
  highlight?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-3 rounded-2xl border p-3 transition ${
        highlight
          ? "border-brand-400/60 bg-brand-500/15"
          : "border-white/10 bg-white/[0.06]"
      }`}
    >
      <span
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[13px] font-bold ${
          highlight
            ? "bg-brand-400 text-brand-950"
            : "bg-gradient-to-br from-brand-600 to-brand-800 text-white"
        } ${speaking ? "ring-2 ring-emerald-400 ring-offset-2 ring-offset-[#0b1f1d]" : ""}`}
        aria-hidden="true"
      >
        {initials}
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-[12.5px] font-semibold text-white">{name}</p>
        <p className="mt-0.5 text-[10.5px] text-white/55">{role}</p>
      </div>
      <span
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${
          micOn ? "bg-emerald-500/20 text-emerald-300" : "bg-white/10 text-white/55"
        }`}
        aria-label={micOn ? "میکروفون روشن" : "میکروفون بسته"}
      >
        {micOn ? (
          <Microphone size={15} weight="fill" aria-hidden="true" />
        ) : (
          <MicrophoneSlash size={15} aria-hidden="true" />
        )}
      </span>
    </div>
  );
}

function ToolButton({
  icon: Icon,
  label,
  active = false,
  onClick,
}: {
  icon: typeof Microphone;
  label: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3 py-2 text-[12px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
        active
          ? "border-brand-400/60 bg-brand-400/20 text-white"
          : "border-white/10 bg-white/[0.06] text-white/80 hover:border-white/25 hover:bg-white/10"
      }`}
    >
      <Icon size={17} weight={active ? "fill" : "regular"} aria-hidden="true" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

export function ClassroomRoom({
  replay,
  role,
  session,
  name,
}: {
  replay: boolean;
  role: "moderator" | "viewer";
  session: string;
  name: string;
}) {
  const [seconds, setSeconds] = useState(0);
  const total = 18 * 60;
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [notice, setNotice] = useState("");
  const noticeTimer = useRef<number | null>(null);

  useEffect(() => {
    if (replay) return;
    const id = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, [replay]);

  useEffect(() => {
    if (!replay || !playing) return;
    const id = window.setInterval(() => setElapsed((value) => Math.min(total, value + 1)), 1000);
    return () => window.clearInterval(id);
  }, [replay, playing, total]);

  useEffect(() => {
    if (replay && elapsed >= total) setPlaying(false);
  }, [replay, elapsed, total]);

  useEffect(
    () => () => {
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    },
    [],
  );

  function showNotice(text: string) {
    setNotice(text);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 2800);
  }

  const percent = replay ? Math.min(100, (elapsed / total) * 100) : 0;
  const weekLabel = role === "moderator" ? "شما — معلم" : name ? `شما — ${name}` : "شما — مهمان";

  return (
    <div dir="rtl" className="flex min-h-dvh flex-col bg-[#0b1f1d] text-white">
      <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/25 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <BrandMark className="h-9 w-9" />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[13px] font-semibold">
              کلاس نمونه — {replay ? "پخش ضبط" : "کلاس زنده"}
            </p>
            <p className="text-[11px] text-white/55">
              {session ? `جلسهٔ ${fa(session)}` : "کلاس مجازی"}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="chip border border-amber-300/40 bg-amber-300/15 text-amber-200">
            نسخهٔ نمایشی
          </span>
          {replay ? (
            <span className="chip border border-white/15 bg-white/10 text-white/80">
              <Play size={12} weight="fill" aria-hidden="true" />
              پخش ضبط
            </span>
          ) : (
            <span className="chip border border-red-400/40 bg-red-500/15 text-red-200">
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-70 motion-reduce:hidden" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-red-400" />
              </span>
              <span dir="ltr" className="font-mono">
                {clock(seconds)}
              </span>
              در حال ضبط
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1400px] flex-1 gap-4 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="flex min-w-0 flex-col gap-4">
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0f2c29] shadow-2xl">
            <div className="relative mx-auto aspect-video w-full max-w-[1100px] overflow-hidden bg-[#fbfaf5] text-ink">
              <div className="flex h-full flex-col justify-between p-5 sm:p-9">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10.5px] font-semibold tracking-wide text-brand-700 sm:text-[11.5px]">
                      ریاضی · پایهٔ سوم
                    </p>
                    <h1 className="mt-1 font-display text-[28px] leading-none text-ink sm:text-[40px]">
                      کسرها
                    </h1>
                  </div>
                  <span className="rounded-full border border-[color:var(--line)] bg-white px-3 py-1 text-[10px] text-ink-muted sm:text-[11px]">
                    فصل ۲ · جلسهٔ نمونه
                  </span>
                </div>

                <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:gap-6">
                  <ul className="space-y-2.5 text-[12px] leading-6 text-ink-soft sm:text-[14.5px] sm:leading-7">
                    <li className="flex gap-2">
                      <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden="true" />
                      صورت کسر، تعداد قسمت‌های رنگ‌شده را نشان می‌دهد.
                    </li>
                    <li className="flex gap-2">
                      <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden="true" />
                      مخرج کسر، تعداد کل قسمت‌های مساوی است.
                    </li>
                    <li className="flex gap-2">
                      <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden="true" />
                      دو کسر با مخرج برابر را راحت جمع می‌کنیم.
                    </li>
                  </ul>
                  <div className="flex items-center justify-center gap-4 sm:gap-5">
                    <FractionCircle filled={3} total={4} />
                    <span className="font-display text-3xl text-ink sm:text-4xl" aria-hidden="true">
                      =
                    </span>
                    <div className="text-center">
                      <p className="font-display text-3xl leading-none text-brand-700 sm:text-4xl">
                        {fa("3")}/{fa("4")}
                      </p>
                      <p className="mt-1.5 text-[10.5px] text-ink-muted sm:text-[11.5px]">
                        سه قسمت از چهار
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[10px] text-ink-muted sm:text-[11px]">
                  <span>درس‌جو — کلاس نمونه</span>
                  <span dir="ltr" className="font-mono">
                    3 / 4
                  </span>
                </div>
              </div>

              {/* whiteboard strokes drawn over the slide */}
              <svg
                className="pointer-events-none absolute inset-0 h-full w-full"
                viewBox="0 0 960 540"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M84 428 C 156 380, 214 452, 292 404"
                  stroke="#F59E0B"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
                <path
                  d="M742 104 C 800 84, 842 122, 902 98"
                  stroke="#F59E0B"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                <path
                  d="M628 396 C 656 340, 730 332, 764 382 C 790 420, 722 458, 668 436"
                  stroke="#0F766E"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                <path
                  d="M764 382 l 20 -10 m -20 10 l 4 23"
                  stroke="#0F766E"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
              </svg>
              <p className="absolute bottom-5 left-6 -rotate-3 font-display text-[22px] text-sun-600 drop-shadow-sm sm:bottom-8 sm:left-10 sm:text-[31px]">
                مخرج را بشمار!
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-black/25 px-4 py-2.5 text-[11px] text-white/65">
              <span className="flex items-center gap-1.5">
                <Monitor size={14} aria-hidden="true" />
                اسلاید معلم — همان‌طور که بچه‌ها می‌بینند
              </span>
              <span>{replay ? "پخش ضبط نمونه" : "کلاس زنده (شبیه‌سازی)"}</span>
            </div>
          </div>

          <p role="status" aria-live="polite" className="min-h-[18px] text-center text-[11px] text-amber-200">
            {notice || "\u00a0"}
          </p>

          {replay ? (
            <div className="rounded-2xl border border-white/10 bg-black/20 p-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (elapsed >= total) setElapsed(0);
                    setPlaying((value) => !value);
                  }}
                  aria-label={playing ? "توقف پخش" : "پخش"}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-ink transition hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                >
                  {playing ? (
                    <Pause size={18} weight="fill" aria-hidden="true" />
                  ) : (
                    <Play size={18} weight="fill" aria-hidden="true" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-white/75">
                    <span className="truncate">پخش ضبط نمونه — اسلاید، وایت‌برد و صدا</span>
                    <span dir="ltr" className="shrink-0 font-mono">
                      {clock(elapsed)} / {clock(total)}
                    </span>
                  </div>
                  <div
                    className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(percent)}
                    aria-label="پیشرفت پخش"
                  >
                    <div
                      className="h-full rounded-full bg-brand-400 transition-[width] duration-300 motion-reduce:transition-none"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              </div>
              <p className="mt-2 text-[10.5px] leading-5 text-white/50">
                در نسخهٔ واقعی، «تماشا» ضبط بیگ‌بلو را در تب تازه باز می‌کند؛ اینجا فقط ظاهر آن را می‌بینید.
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/10 bg-black/20 p-2.5">
              <ToolButton
                icon={Microphone}
                label="میکروفون"
                active
                onClick={() => showNotice("در نسخهٔ نمایشی، میکروفون فقط شبیه‌سازی شده است.")}
              />
              <ToolButton
                icon={VideoCamera}
                label="دوربین"
                onClick={() => showNotice("در نسخهٔ نمایشی، دوربین فقط شبیه‌سازی شده است.")}
              />
              <ToolButton
                icon={Monitor}
                label="اشتراک صفحه"
                onClick={() => showNotice("اشتراک صفحه در نسخهٔ نمایشی فعال نیست.")}
              />
              <ToolButton
                icon={Hand}
                label="دست"
                onClick={() => showNotice("در نسخهٔ واقعی، دانش‌آموز دستش را بالا می‌برد.")}
              />
              <ToolButton
                icon={ChatCircleDots}
                label="پیام‌ها"
                onClick={() => showNotice("گفت‌وگوی متنی در نسخهٔ نمایشی فعال نیست.")}
              />
              <Link
                href="/"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-red-500/90 px-4 py-2 text-[12px] font-semibold text-white transition hover:bg-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <ArrowLeft size={16} aria-hidden="true" />
                خروج
              </Link>
            </div>
          )}
        </section>

        <aside className="flex flex-col gap-3">
          <div className="flex items-center justify-between text-[11px] text-white/60">
            <span className="flex items-center gap-1.5">
              <UsersThree size={15} aria-hidden="true" />
              حاضرین کلاس
            </span>
            <span>۴ نفر (نمایشی)</span>
          </div>
          <ParticipantTile name="خانم رضایی" role="معلم" initials="خ ر" micOn speaking />
          <ParticipantTile name="زهرا ر." role="دانش‌آموز" initials="ز ر" />
          <ParticipantTile name="محمد ا." role="دانش‌آموز" initials="م ا" />
          <ParticipantTile
            name={weekLabel}
            role={role === "moderator" ? "معلم درس" : "مهمان با لینک ثابت"}
            initials={role === "moderator" ? "ش م" : "ش"}
            micOn={role === "moderator"}
            highlight
          />
          <p className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-[10.5px] leading-5 text-white/55">
            در نسخهٔ واقعی، اتاق با میکروفون بسته شروع می‌شود و معلم از فهرست کاربران، میکروفون هر
            دانش‌آموز را تکی باز می‌کند.
          </p>
        </aside>
      </main>

      <footer className="border-t border-white/10 bg-black/25 px-4 py-2.5 text-center text-[10.5px] leading-5 text-white/45">
        این صفحه بخشی از نسخهٔ نمایشی درس‌جو است؛ هیچ اتصالی به کلاس واقعی یا BigBlueButton ندارد.
      </footer>
    </div>
  );
}
