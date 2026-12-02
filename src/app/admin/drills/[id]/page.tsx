import type { Metadata } from "next";
import { DrillDetailPanel } from "@/components/admin/DrillDetailPanel";

export const metadata: Metadata = { title: "Chi tiết đợt diễn tập | Mori" };

export default async function AdminDrillDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return <DrillDetailPanel id={(await params).id} />;
}
