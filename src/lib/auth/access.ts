export type AccessRole = "analyst" | "user" | "admin" | "anonymous";

export type AccessDecision =
  | { action: "allow" }
  | { action: "redirect"; to: string };

export function roleHome(role: AccessRole): string {
  if (role === "admin") return "/admin";
  if (role === "analyst") return "/analyst";
  if (role === "user") return "/me";
  return "/login";
}

export function decideAccess(pathname: string, role: AccessRole): AccessDecision {
  if (pathname === "/analyst/login") return { action: "redirect", to: "/login" };

  const protectedPaths = [
    { prefix: "/admin", role: "admin" },
    { prefix: "/analyst", role: "analyst" },
    { prefix: "/me", role: "user" },
    { prefix: "/practice", role: "analyst" },
  ] as const;
  const section = protectedPaths.find(({ prefix }) =>
    pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (!section || role === section.role) return { action: "allow" };
  return {
    action: "redirect",
    to: role === "anonymous" ? `/login?from=${encodeURIComponent(pathname)}` : roleHome(role),
  };
}
