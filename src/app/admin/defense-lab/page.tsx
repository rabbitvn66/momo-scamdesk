import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/access";
import { DefenseLab } from "@/components/defense-lab/DefenseLab";

export default async function DefenseLabPage() {
  const session = await getSession();
  if (session.role !== "admin") redirect(roleHome(session.role));
  return <DefenseLab />;
}
