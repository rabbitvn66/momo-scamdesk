import { readFileSync } from "fs";
import { transformSeedCase } from "../../src/lib/seed/loader";

const cases = JSON.parse(readFileSync("data/seed/cases.new.json", "utf-8"));
let problems = 0;
for (const c of cases) {
  const tag = String(c.id).slice(-3);
  try {
    const t = transformSeedCase(c);
    const verified = t.evidenceRefs.filter((e) => e.verified_verbatim).length;
    const unverified = t.evidenceRefs.length - verified;
    console.log(tag, "ok | entities:", t.entities.length, "| evidence:", verified, "verified,", unverified, "unverified |", t.caseRecord.prompt_version, "|", t.caseRecord.model_name);
    if (unverified > 0) problems++;
  } catch (e) {
    console.log(tag, "LỖI:", (e as Error).message.slice(0, 300));
    problems++;
  }
}
console.log("ca có vấn đề:", problems);
