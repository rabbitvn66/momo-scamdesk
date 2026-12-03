import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { assertDefenseTestDatabase, isDefenseTestDatabase } from "./defense-lab-isolation";

test("@db failed logins produce a real security alert without storing credentials", async ({ request }) => {
  test.skip(!isDefenseTestDatabase(), "Cần PostgreSQL test local cô lập.");
  assertDefenseTestDatabase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  // Documentation-range IP, used only by this isolated local test server.
  const testIp = `198.18.0.${100 + Math.floor(Math.random() * 100)}`;
  const from = new Date();
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      const response = await request.post("/api/auth/login", {
        headers: { "x-forwarded-for": testIp },
        data: { email: "DEMO-unknown@demo.example", password: `DEMO-invalid-password-${attempt}` },
      });
      expect(response.status()).toBe(401);
    }
    const events = await sql`select action, detail from audit_events where action = 'sec_login_failed' and created_at >= ${from} order by created_at`;
    expect(events.length).toBeGreaterThanOrEqual(5);
    for (const event of events) {
      const raw = JSON.stringify(event.detail);
      expect(raw).not.toContain("DEMO-invalid-password");
      expect(raw).not.toContain("DEMO-unknown@demo.example");
      expect(event.detail).toMatchObject({ reason_code: "bad_credentials", scope: "login" });
    }
    const alerts = await sql`select rule_code, severity, event_count from security_alerts where rule_code = 'login_brute_force' and updated_at >= ${from}`;
    expect(alerts.length).toBeGreaterThanOrEqual(1);
    expect(alerts.some(alert => Number(alert.event_count) >= 5)).toBe(true);
  } finally {
    await sql.end();
  }
});

test("@db rejected uploads and unauthorized analyst access emit only real telemetry", async ({ request }) => {
  test.skip(!isDefenseTestDatabase(), "Cần PostgreSQL test local cô lập.");
  assertDefenseTestDatabase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const testIp = `198.18.1.${100 + Math.floor(Math.random() * 100)}`;
  const from = new Date();
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const rejected = await request.post("/api/cases", {
        headers: { "x-forwarded-for": testIp },
        multipart: { text: "DEMO báo cáo thử nghiệm tệp ảnh không hợp lệ.",
          image: { name: `DEMO-invalid-${attempt}.png`, mimeType: "image/png", buffer: Buffer.from("DEMO invalid image bytes") } },
      });
      expect(rejected.status()).toBe(415);
    }
    for (let attempt = 0; attempt < 5; attempt++) {
      expect((await request.get("/api/cases", { headers: { "x-forwarded-for": testIp } })).status()).toBe(401);
    }
    const events = await sql`select action, detail from audit_events where created_at >= ${from}
      and action in ('sec_upload_rejected', 'sec_unauthorized_access') order by created_at`;
    expect(events.filter(event => event.action === "sec_upload_rejected")).toHaveLength(3);
    expect(events.filter(event => event.action === "sec_unauthorized_access")).toHaveLength(5);
    const alerts = await sql`select rule_code, event_count from security_alerts where updated_at >= ${from}
      and rule_code in ('upload_abuse', 'unauthorized_probe')`;
    expect(alerts.some(alert => alert.rule_code === "upload_abuse" && Number(alert.event_count) >= 3)).toBe(true);
    expect(alerts.some(alert => alert.rule_code === "unauthorized_probe" && Number(alert.event_count) >= 5)).toBe(true);
  } finally { await sql.end(); }
});
