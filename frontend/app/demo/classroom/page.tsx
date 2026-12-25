import type { Metadata } from "next";

import { ClassroomRoom } from "@/components/ClassroomRoom";

export const metadata: Metadata = {
  title: "کلاس نمونه — درس‌جو",
  description: "نمایش ظاهر اتاق کلاس در نسخهٔ نمایشی درس‌جو؛ بدون اتصال به BigBlueButton.",
};

type Search = {
  mode?: string;
  role?: string;
  session?: string;
  name?: string;
};

export default async function DemoClassroomPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const params = await searchParams;
  const replay = params.mode === "replay";
  const role = params.role === "moderator" ? "moderator" : "viewer";
  return (
    <ClassroomRoom
      replay={replay}
      role={role}
      session={params.session || ""}
      name={params.name || ""}
    />
  );
}
