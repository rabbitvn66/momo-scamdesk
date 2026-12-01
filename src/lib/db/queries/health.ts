import postgres from "postgres";
import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import * as schema from "../schema";

export const HEALTH_TABLES = Object.values(schema).filter(value => is(value, PgTable)).map(table => getTableName(table)).sort();
export interface DatabaseHealth {
  connected: boolean;
  tables: string[] | null;
  counts: { cases: number; eligible: number; confirmed: number } | null;
  limited: boolean;
}
const unavailable = (): DatabaseHealth => ({ connected: false, tables: null, counts: null, limited: false });

/** A short-lived, bounded connection avoids leaving timed-out health queries in the app pool. */
export async function readDatabaseHealth(ipHash?: string): Promise<DatabaseHealth> {
  if (!process.env.DATABASE_URL) return unavailable();
  let client: ReturnType<typeof postgres>;
  try { client = postgres(process.env.DATABASE_URL, { prepare: false, max: 1, connect_timeout: 2, idle_timeout: 1 }); }
  catch { return unavailable(); }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const work = async (): Promise<DatabaseHealth> => {
      await client`select 1`;
      const result: DatabaseHealth = { connected: true, tables: null, counts: null, limited: false };
      if (ipHash) {
        const window = new Date(Math.floor(Date.now() / 60000) * 60000);
        const rows = await client`insert into rate_limits (key, window_start, count) values (${`health:${ipHash}`}, ${window.toISOString()}, 1) on conflict (key, window_start) do update set count = rate_limits.count + 1 returning count`;
        result.limited = Number(rows[0].count) > 30;
        return result;
      }
      try {
        const tables = await client`select table_name from information_schema.tables where table_schema = 'public'`;
        result.tables = tables.map(row => String(row.table_name));
      } catch { /* Analyst sees an unavailable check, never the database error. */ }
      if (result.tables?.includes("cases") && result.tables.includes("entities")) {
        try {
          const rows = await client`select (select count(*) from cases) as cases, (select count(*) from entities where lookup_eligible = true) as eligible, (select count(*) from cases where outcome = 'confirmed_scam') as confirmed`;
          result.counts = { cases: Number(rows[0].cases), eligible: Number(rows[0].eligible), confirmed: Number(rows[0].confirmed) };
        } catch { /* Counts are optional diagnostic checks. */ }
      }
      return result;
    };
    return await Promise.race([work(), new Promise<DatabaseHealth>(resolve => { timer = setTimeout(() => resolve(unavailable()), 4000); })]);
  } catch { return unavailable(); }
  finally { if (timer) clearTimeout(timer); await client.end({ timeout: 0 }).catch(() => {}); }
}
