import { getSession } from "@/lib/auth/session";
import { SiteChrome } from "@/components/common/SiteChrome";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  return <SiteChrome role={session.role}>{children}</SiteChrome>;
}
