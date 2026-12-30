// Run: node --test supabase/functions/_shared/facts.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { isPublicUrl } from "./facts.ts";

test("public websites are allowed", () => {
  for (const u of ["https://ebservicesks.com", "http://www.klinika.com/kontakt?x=1", "https://site.com:8080"])
    assert.equal(isPublicUrl(u), true, u);
});

test("internal and odd addresses are refused", () => {
  for (const u of [
    "http://localhost:3000",
    "http://127.0.0.1",
    "http://2130706433",
    "http://0x7f.1",
    "http://169.254.169.254/latest/meta-data",
    "http://[::1]/",
    "http://kong:8000",
    "http://metadata.google.internal",
    "http://localhost.",
    "https://user:pw@site.com",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "",
  ])
    assert.equal(isPublicUrl(u), false, u);
});
