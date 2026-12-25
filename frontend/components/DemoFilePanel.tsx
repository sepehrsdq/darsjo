"use client";

import {
  ArrowLeft,
  ArrowRight,
  CaretLeft,
  ChartBar,
  Database,
  DownloadSimple,
  FileImage,
  FilePdf,
  FileText,
  FileVideo,
  FilmSlate,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrives,
  IdentificationCard,
  Info,
  ListBullets,
  LockKey,
  MagnifyingGlass,
  SquaresFour,
  UploadSimple,
  UsersThree,
  X,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { BrandMark } from "@/components/Brand";
import { CreditFooter } from "@/components/CreditFooter";

type FileKind = "pdf" | "image" | "text" | "video";

type DemoFile = {
  name: string;
  kind: FileKind;
  size: string;
  date: string;
};

type DemoFolder = {
  name: string;
  files: DemoFile[];
};

const ROOT_FILES: DemoFile[] = [
  { name: "جزوهٔ درس.pdf", kind: "pdf", size: "۸۲۰ کیلوبایت", date: "۲ روز پیش" },
  { name: "کاربرگ تمرین.png", kind: "image", size: "۱٫۸ مگابایت", date: "۴ روز پیش" },
  { name: "یادداشت کلاس.txt", kind: "text", size: "۴ کیلوبایت", date: "۴ روز پیش" },
];

const FOLDERS: DemoFolder[] = [
  {
    name: "سوم الف-ریاضی",
    files: [
      { name: "جزوهٔ درس.pdf", kind: "pdf", size: "۸۲۰ کیلوبایت", date: "۲ روز پیش" },
      { name: "کاربرگ تمرین.png", kind: "image", size: "۱٫۸ مگابایت", date: "۴ روز پیش" },
      { name: "یادداشت کلاس.txt", kind: "text", size: "۴ کیلوبایت", date: "۴ روز پیش" },
      { name: "ویدیوی درس — کسرها.mp4", kind: "video", size: "۴۲ مگابایت", date: "هفتهٔ پیش" },
    ],
  },
  {
    name: "سوم الف-علوم",
    files: [
      { name: "آزمایش جانوران.png", kind: "image", size: "۲٫۴ مگابایت", date: "دیروز" },
      { name: "خلاصهٔ فصل.pdf", kind: "pdf", size: "۶۴۰ کیلوبایت", date: "۳ روز پیش" },
    ],
  },
  {
    name: "سوم الف-فارسی",
    files: [
      { name: "کاربرگ نشانه‌ها.pdf", kind: "pdf", size: "۵۱۰ کیلوبایت", date: "۵ روز پیش" },
      { name: "متن املا.txt", kind: "text", size: "۹ کیلوبایت", date: "۵ روز پیش" },
    ],
  },
  {
    name: "آزمون‌ها و کاربرگ‌ها",
    files: [
      { name: "آزمون ریاضی — فصل کسرها.pdf", kind: "pdf", size: "۱٫۱ مگابایت", date: "هفتهٔ پیش" },
      { name: "پاسخ‌نامهٔ آزمون.pdf", kind: "pdf", size: "۴۸۰ کیلوبایت", date: "هفتهٔ پیش" },
    ],
  },
];

const KIND_META: Record<
  FileKind,
  { icon: typeof FileText; tone: string; label: string }
> = {
  pdf: { icon: FilePdf, tone: "border-red-100 bg-red-50 text-red-600", label: "PDF" },
  image: { icon: FileImage, tone: "border-sky-100 bg-sky-50 text-sky-600", label: "تصویر" },
  text: { icon: FileText, tone: "border-brand-100 bg-brand-50 text-brand-700", label: "متن" },
  video: { icon: FileVideo, tone: "border-violet-100 bg-violet-50 text-violet-600", label: "ویدیو" },
};

function normalizeFolder(path: string): string | null {
  const raw = decodeURIComponent(path || "").replace(/^\/+|\/+$/g, "");
  if (!raw) return null;
  const last = raw.split("/").filter(Boolean).pop() || "";
  return FOLDERS.some((folder) => folder.name === last) ? last : null;
}

function FileIcon({ kind, size = 20 }: { kind: FileKind; size?: number }) {
  const Icon = KIND_META[kind].icon;
  return <Icon size={size} weight="duotone" aria-hidden="true" />;
}

export function DemoFilePanel({
  owner = "",
  initialPath = "",
}: {
  owner?: string;
  initialPath?: string;
}) {
  const [folderName, setFolderName] = useState<string | null>(() => normalizeFolder(initialPath));
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [notice, setNotice] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function notify(message: string) {
    setNotice(message);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(""), 2800);
  }

  const folder = folderName ? FOLDERS.find((item) => item.name === folderName) || null : null;
  const files = folder ? folder.files : ROOT_FILES;
  const needle = query.trim().toLowerCase();

  const visibleFiles = useMemo(
    () => (needle ? files.filter((file) => file.name.toLowerCase().includes(needle)) : files),
    [files, needle],
  );
  const visibleFolders = useMemo(
    () =>
      folder || !needle
        ? []
        : FOLDERS.filter((item) => item.name.toLowerCase().includes(needle)),
    [folder, needle],
  );

  const isTeacherView = Boolean(owner && owner !== "admin");
  const userName = isTeacherView ? owner : "admin";
  const userLabel = isTeacherView ? "معلم (نمونه)" : "مدیر سامانه";
  const userInitial = isTeacherView ? "م" : "م";

  const navItems = [
    { label: "فایل‌های من", icon: HardDrives, active: true },
    { label: "رسانه‌ها", icon: FilmSlate, active: false },
    { label: "جلسات و ضبط‌ها", icon: FolderOpen, active: false },
    { label: "حساب کاربری", icon: IdentificationCard, active: false },
  ];

  const adminNav = [
    { label: "نمای کلی", icon: ChartBar },
    { label: "کاربران", icon: UsersThree },
    { label: "پشتیبان‌گیری", icon: Database },
  ];

  return (
    <div dir="rtl" className="min-h-dvh bg-[#F4F8F7] text-ink">
      <div className="mx-auto grid min-h-dvh max-w-[1500px] lg:grid-cols-[272px_minmax(0,1fr)]">
        {/* Sidebar — mirrors the real file panel shell. */}
        <aside className="hidden flex-col gap-5 border-l border-white/10 bg-gradient-to-b from-brand-900 via-brand-800 to-brand-950 p-4 text-white lg:flex">
          <div className="flex items-center gap-3 px-1 pt-1">
            <BrandMark className="h-11 w-11" />
            <span className="leading-tight">
              <span className="block font-display text-lg text-white">دبستان مهر</span>
              <span className="block text-[11px] text-white/65">سامانهٔ فایل — نمونه</span>
            </span>
          </div>

          <nav aria-label="منوی پنل فایل" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    if (!item.active) notify("در نسخهٔ نمایشی فقط صفحهٔ «فایل‌های من» باز است.");
                  }}
                  aria-current={item.active ? "page" : undefined}
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-right text-[13px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
                    item.active
                      ? "bg-white/15 text-white shadow-soft"
                      : "text-white/70 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon size={19} weight="duotone" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="border-t border-white/10 pt-4">
            <p className="mb-1.5 px-2 text-[10.5px] font-semibold text-white/45">مدیریت</p>
            <div className="space-y-1">
              {adminNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => notify("در نسخهٔ نمایشی بخش مدیریت پنل فایل فعال نیست.")}
                    className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-right text-[12.5px] text-white/65 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                  >
                    <Icon size={17} weight="duotone" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-auto space-y-3">
            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/10 p-3">
              <div className="relative h-14 w-14 shrink-0">
                <svg viewBox="0 0 40 40" className="h-full w-full -rotate-90" aria-hidden="true">
                  <circle cx="20" cy="20" r="16" fill="none" stroke="rgba(255,255,255,.16)" strokeWidth="4" />
                  <circle
                    cx="20"
                    cy="20"
                    r="16"
                    fill="none"
                    stroke="#2DD4BF"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={`${0.21 * 100.53} 100.53`}
                  />
                </svg>
                <span className="absolute inset-0 grid place-items-center text-[11px] font-semibold text-white">
                  ۲۱٪
                </span>
              </div>
              <div className="min-w-0 leading-tight">
                <span className="block text-[10.5px] text-white/60">فضای مصرفی</span>
                <span className="block text-[12.5px] font-semibold text-white">۳٫۲ گیگابایت</span>
                <span className="block text-[10.5px] text-white/55">از ۱۵ گیگابایت</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/5 p-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-500/30 text-[13px] font-semibold text-white">
                {userInitial}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[12px] font-medium text-white" dir="ltr">
                  {userName}
                </span>
                <span className="block text-[10.5px] text-white/55">{userLabel}</span>
              </span>
              <Link
                href="/dashboard"
                title="خروج از پنل نمونه"
                aria-label="بازگشت به درس‌ها"
                className="grid h-8 w-8 place-items-center rounded-lg text-white/65 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
              >
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </aside>

        {/* Main */}
        <main className="min-w-0 px-4 pb-24 pt-4 sm:px-6 lg:px-8">
          <div className="mb-4 flex items-center justify-between gap-3 lg:hidden">
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <BrandMark className="h-10 w-10" />
              <span className="leading-tight">
                <span className="block font-display text-base text-brand-900">دبستان مهر</span>
                <span className="block text-[10.5px] text-ink-muted">سامانهٔ فایل — نمونه</span>
              </span>
            </Link>
            <Link href="/dashboard" className="btn-ghost px-3 py-2 text-[12px]">
              <ArrowRight size={16} aria-hidden="true" />
              درس‌ها
            </Link>
          </div>

          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-100 pb-4">
            <div>
              <h1 className="font-display text-xl text-brand-900">پنل فایل</h1>
              <p className="text-[11.5px] text-ink-muted">مدیریت فایل‌ها و پوشه‌ها</p>
            </div>
            <label className="relative w-full sm:w-64 lg:w-72">
              <span className="sr-only">جستجوی فایل</span>
              <MagnifyingGlass
                size={17}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted/70"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="جستجو در فایل‌ها…"
                className="input pe-10 ps-4 py-2.5 text-[13px]"
              />
            </label>
            <span className="hidden h-10 w-10 place-items-center rounded-xl bg-brand-100 text-[13px] font-semibold text-brand-800 sm:grid">
              {userInitial}
            </span>
          </header>

          <div className="mt-4 flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-[11.5px] leading-6 text-amber-900">
            <div className="flex items-start gap-2.5">
              <Info size={17} weight="fill" className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
              <p>
                این صفحه <b>نمونهٔ ظاهر</b> سامانهٔ فایل است؛ در نسخهٔ نمایشی آپلود، ساخت پوشه، دانلود و
                FTP به سرویس واقعی وصل نیستند.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/dashboard" className="btn-ghost px-3 py-1.5 text-[11.5px]">
                <ArrowRight size={15} aria-hidden="true" />
                بازگشت به درس‌ها
              </Link>
              <Link href="/demo/classroom" className="btn-soft px-3 py-1.5 text-[11.5px]">
                اتاق کلاس نمونه
                <ArrowLeft size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl text-ink">
                {folder ? folder.name : "فایل‌های من"}
              </h2>
              <p className="mt-1 text-[12px] text-ink-muted">
                {folder
                  ? "فایل‌های این پوشه — فقط برای معلم همان درس"
                  : isTeacherView
                    ? `پوشهٔ اختصاصی ${owner}؛ هیچ معلمی فایل معلم دیگر را نمی‌بیند`
                    : "همهٔ فایل‌ها و پوشه‌های اتاق اختصاصی شما"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="flex rounded-xl border border-[color:var(--line)] bg-white p-0.5"
                role="group"
                aria-label="نوع نمایش"
              >
                <button
                  type="button"
                  onClick={() => setView("grid")}
                  aria-pressed={view === "grid"}
                  aria-label="نمایش شبکه‌ای"
                  className={`rounded-lg p-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ${
                    view === "grid" ? "bg-brand-50 text-brand-700" : "text-ink-muted hover:text-brand-700"
                  }`}
                >
                  <SquaresFour size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setView("list")}
                  aria-pressed={view === "list"}
                  aria-label="نمایش لیستی"
                  className={`rounded-lg p-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ${
                    view === "list" ? "bg-brand-50 text-brand-700" : "text-ink-muted hover:text-brand-700"
                  }`}
                >
                  <ListBullets size={18} aria-hidden="true" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => notify("ساخت پوشه در نسخهٔ نمایشی فعال نیست.")}
                className="btn-ghost px-3 py-2 text-[12px]"
              >
                <FolderPlus size={16} weight="duotone" aria-hidden="true" />
                پوشهٔ جدید
              </button>
              <button
                type="button"
                onClick={() => notify("بارگذاری فایل در نسخهٔ نمایشی فعال نیست.")}
                className="btn-primary px-3 py-2 text-[12px]"
              >
                <UploadSimple size={16} weight="duotone" aria-hidden="true" />
                بارگذاری فایل
              </button>
            </div>
          </div>

          <nav aria-label="مسیر پوشه" className="mt-4 flex flex-wrap items-center gap-1.5 text-[12px]">
            <button
              type="button"
              onClick={() => {
                setFolderName(null);
                setQuery("");
              }}
              className="rounded-lg px-2 py-1 text-brand-700 transition hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
            >
              فایل‌های من
            </button>
            {folder && (
              <>
                <CaretLeft size={13} className="text-ink-muted/60" aria-hidden="true" />
                <span className="rounded-lg bg-brand-50 px-2 py-1 font-medium text-brand-900">
                  {folder.name}
                </span>
              </>
            )}
          </nav>

          <section aria-live="polite" className="mt-4">
            {visibleFolders.length > 0 && (
              <div className="mb-5">
                <h3 className="mb-2 text-[12px] font-semibold text-ink-soft">پوشه‌ها</h3>
                <div className={view === "grid" ? "grid gap-3 sm:grid-cols-2 xl:grid-cols-4" : "space-y-2"}>
                  {visibleFolders.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => {
                        setFolderName(item.name);
                        setQuery("");
                      }}
                      className={`group flex w-full items-center gap-3 rounded-2xl border border-[color:var(--line)] bg-white p-3.5 text-right shadow-soft transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${
                        view === "list" ? "justify-between" : ""
                      }`}
                    >
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-soft">
                        <Folder size={22} weight="duotone" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1 leading-tight">
                        <span className="block truncate text-[13px] font-semibold text-ink">
                          {item.name}
                        </span>
                        <span className="mt-1 block text-[11px] text-ink-muted">
                          {item.files.length} فایل
                        </span>
                      </span>
                      <CaretLeft
                        size={16}
                        className="shrink-0 text-ink-muted/50 transition group-hover:text-brand-600"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[12px] font-semibold text-ink-soft">
                {folder ? "فایل‌ها" : "فایل‌های اصلی"}
              </h3>
              <span className="text-[11px] text-ink-muted">{visibleFiles.length} فایل</span>
            </div>

            {visibleFiles.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-brand-200 bg-white/70 px-4 py-10 text-center">
                <FolderOpen size={34} weight="duotone" className="mx-auto text-brand-400" aria-hidden="true" />
                <p className="mt-2 text-[13px] font-medium text-ink">فایلی پیدا نشد</p>
                <p className="mt-1 text-[11.5px] text-ink-muted">عبارت جستجو را عوض کن یا به پوشهٔ اصلی برگرد.</p>
              </div>
            ) : view === "grid" ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {visibleFiles.map((file) => {
                  const meta = KIND_META[file.kind];
                  return (
                    <article
                      key={file.name}
                      className="card flex items-center gap-3 p-3.5"
                    >
                      <span
                        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border ${meta.tone}`}
                      >
                        <FileIcon kind={file.kind} />
                      </span>
                      <div className="min-w-0 flex-1 leading-tight">
                        <p className="truncate text-[12.5px] font-medium text-ink" title={file.name}>
                          {file.name}
                        </p>
                        <p className="mt-1 text-[10.5px] text-ink-muted">
                          {meta.label} · {file.size} · {file.date}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => notify("دانلود در نسخهٔ نمایشی فعال نیست.")}
                        title="دانلود فایل"
                        aria-label={`دانلود ${file.name}`}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[color:var(--line)] text-ink-muted transition hover:border-brand-300 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
                      >
                        <DownloadSimple size={17} aria-hidden="true" />
                      </button>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="card overflow-hidden">
                <ul className="divide-y divide-brand-50">
                  {visibleFiles.map((file) => {
                    const meta = KIND_META[file.kind];
                    return (
                      <li key={file.name} className="flex items-center gap-3 px-4 py-3">
                        <span
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border ${meta.tone}`}
                        >
                          <FileIcon kind={file.kind} size={18} />
                        </span>
                        <div className="min-w-0 flex-1 leading-tight">
                          <p className="truncate text-[12.5px] font-medium text-ink" title={file.name}>
                            {file.name}
                          </p>
                          <p className="mt-1 text-[10.5px] text-ink-muted">
                            {meta.label} · {file.size}
                          </p>
                        </div>
                        <span className="hidden text-[11px] text-ink-muted sm:block">{file.date}</span>
                        <button
                          type="button"
                          onClick={() => notify("دانلود در نسخهٔ نمایشی فعال نیست.")}
                          title="دانلود فایل"
                          aria-label={`دانلود ${file.name}`}
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-muted transition hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
                        >
                          <DownloadSimple size={17} aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>

          <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-brand-100 pt-4 text-[11px] text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <LockKey size={14} weight="duotone" className="text-brand-600" aria-hidden="true" />
              هر معلم فقط پوشهٔ خودش را می‌بیند؛ مدیر به همه دسترسی دارد.
            </span>
            <CreditFooter />
          </footer>
        </main>
      </div>

      {notice && (
        <div
          role="status"
          className="pointer-events-none fixed inset-x-0 bottom-16 z-[60] flex justify-center px-4"
        >
          <p className="flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-[12px] text-white shadow-lift">
            <X size={14} className="text-white/70" aria-hidden="true" />
            {notice}
          </p>
        </div>
      )}
    </div>
  );
}
