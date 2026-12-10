import { describe, expect, it } from "vitest";
import raw from "../../../content/languages.json";

// Level names and hour thresholds live in the database per language and are edited by the owner (constitution IV, spec 017).
// content/languages.json keeps language metadata only.
describe("language data holds no roadmap estimates", () => {
  it("has no roadmap block in any language", () => {
    for (const language of (raw as { languages: Array<Record<string, unknown>> }).languages) {
      expect(language).not.toHaveProperty("roadmap");
    }
  });
});
