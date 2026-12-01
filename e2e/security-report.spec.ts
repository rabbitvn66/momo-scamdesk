import { test } from "@playwright/test";

test("@mock security report route pending upstream implementation", async () => {
  test.skip(true, "origin/main has neither /security-report nor /api/security/reports; cannot assert a missing UI");
});
