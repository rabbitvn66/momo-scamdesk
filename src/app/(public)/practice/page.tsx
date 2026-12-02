import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { PracticePanel } from "@/components/practice/PracticePanel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Hộp thư công việc", description: "Yêu cầu công việc nội bộ.", openGraph: { title: "Hộp thư công việc", description: "Yêu cầu công việc nội bộ." } };

export default async function PracticePage({ searchParams }: { searchParams: Promise<{ assignment?: string }> }) {
  const session = await getSession();
  if (session.role !== "analyst") redirect("/login");
  const parsed = z.string().uuid().safeParse((await searchParams).assignment);
  return <PracticePanel key={parsed.success ? parsed.data : "inbox"} assignmentId={parsed.success ? parsed.data : undefined} />;
}
