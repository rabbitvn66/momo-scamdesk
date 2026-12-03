export function isDefenseTestDatabase(source: Record<string, string | undefined> = process.env) {
  if (source.E2E_WITH_DB !== "1" || source.BASE_URL || !source.E2E_TEST_DATABASE_URL || source.DATABASE_URL !== source.E2E_TEST_DATABASE_URL) return false;
  try {
    const url = new URL(source.DATABASE_URL!);
    return ["postgres:", "postgresql:"].includes(url.protocol)
      && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
      && /^mori_e2e_[a-z0-9_]+$/.test(decodeURIComponent(url.pathname.slice(1))) && Boolean(url.port);
  } catch { return false; }
}

export function assertDefenseTestDatabase(source: Record<string, string | undefined> = process.env) {
  if (!isDefenseTestDatabase(source)) throw new Error("DB test phải loopback, prefix mori_e2e_, port rõ ràng, hai URL khớp và không BASE_URL; từ chối ghi DB.");
}
