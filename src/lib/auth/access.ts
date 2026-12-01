export type AccessRole = "analyst" | "user" | "anonymous";

export type AccessDecision =
  | { action: "allow" }
  | { action: "redirect"; to: string };

export function decideAccess(
  pathname: string,
  role: AccessRole
): AccessDecision {
  if (pathname === "/analyst/login") {
    return { action: "allow" };
  }

  if (pathname === "/analyst" || pathname.startsWith("/analyst/")) {
    if (role === "analyst") {
      return { action: "allow" };
    }
    return {
      action: "redirect",
      to: `/analyst/login?from=${encodeURIComponent(pathname)}`,
    };
  }

  if (pathname === "/me" || pathname.startsWith("/me/")) {
    if (role === "user") {
      return { action: "allow" };
    }
    if (role === "analyst") {
      return { action: "redirect", to: "/analyst" };
    }
    return { action: "redirect", to: "/login?from=/me" };
  }

  return { action: "allow" };
}
