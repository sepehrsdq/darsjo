import type { Metadata } from "next";

import { DemoFilePanel } from "@/components/DemoFilePanel";

export const metadata: Metadata = {
  title: "پنل فایل نمونه — درس‌جو",
  description: "نمایش ظاهر سامانهٔ فایل در نسخهٔ نمایشی درس‌جو؛ بدون اتصال به سرویس پنل فایل و FTP.",
};

type Search = {
  owner?: string;
  path?: string;
};

export default async function DemoFilesPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const params = await searchParams;
  return <DemoFilePanel owner={params.owner || ""} initialPath={params.path || ""} />;
}
