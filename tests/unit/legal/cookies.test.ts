import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COOKIES } from "@/lib/legal/cookies";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? (f === "generated" ? [] : files(p)) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

describe("the cookie list", () => {
  it("lists exactly the Auth.js cookies the app uses", () => {
    expect(COOKIES.map((c) => c.name)).toEqual(["authjs.session-token", "authjs.csrf-token", "authjs.callback-url"]);
  });

  it("is the only place the code sets a cookie: no cookie writes, no cookies().set, no document.cookie", () => {
    const offenders = files("src").filter((f) => /document\.cookie\s*=|cookies\(\)\)?\.set|\.cookies\.set\(|Set-Cookie/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("every cookie has a purpose and a duration in plain words", () => {
    for (const c of COOKIES) expect(c.purpose.length > 5 && c.duration.length > 3).toBe(true);
  });
});
