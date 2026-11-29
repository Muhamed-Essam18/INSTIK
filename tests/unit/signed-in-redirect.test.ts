import { describe, expect, it } from "vitest";
import { signedInDestination } from "@/lib/auth/signed-in-redirect";

const LIBRARY = "/learn/arabic-egyptian";

describe("signedInDestination", () => {
  it("returns a safe returnTo", () => {
    expect(signedInDestination({ returnTo: "/settings" })).toBe("/settings");
    expect(signedInDestination({ returnTo: ["/learn/arabic-egyptian/roadmap", "/x"] })).toBe("/learn/arabic-egyptian/roadmap");
  });

  it("falls back to the Library when returnTo is missing", () => {
    expect(signedInDestination({})).toBe(LIBRARY);
  });

  it.each(["https://evil.example", "//evil.example", "/\evil", "/api/auth/signout", "javascript:alert(1)"])(
    "falls back to the Library for an unsafe returnTo %s",
    (value) => {
      expect(signedInDestination({ returnTo: value })).toBe(LIBRARY);
    },
  );
});
