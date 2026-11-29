import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Spec 12: the creator and owner panels keep their own layouts; the learner navigation never appears in them,
// and no learner or marketing page keeps an old header of its own.

function files(path: string): string[] {
  return statSync(path).isFile()
    ? [path]
    : readdirSync(path).flatMap((name) => files(join(path, name)));
}

const panelLayouts = ["src/app/(panel)/layout.tsx", "src/app/(creator)/creator/layout.tsx"];
const learnerNavigation = /AppNav|AppFrame|NavLinks|shell\/UserSlot|HoursPillSlot/;

describe("creator and owner panels", () => {
  it.each(panelLayouts)("%s does not use the learner navigation", (file) => {
    expect(readFileSync(file, "utf8")).not.toMatch(learnerNavigation);
  });

  it("lives outside the (app) route group", () => {
    for (const dir of ["src/app/(panel)", "src/app/(creator)"]) expect(existsSync(dir)).toBe(true);
    expect(existsSync("src/app/(app)/(panel)")).toBe(false);
    expect(existsSync("src/app/(app)/(creator)")).toBe(false);
    for (const file of files("src/app/(panel)").concat(files("src/app/(creator)"))) {
      if (file.endsWith(".tsx")) expect(readFileSync(file, "utf8")).not.toMatch(learnerNavigation);
    }
  });
});

describe("one navigation", () => {
  it("is rendered by the single (app) layout and nowhere else", () => {
    expect(readFileSync("src/app/(app)/layout.tsx", "utf8")).toContain("AppFrame");
    for (const file of ["src/app/(app)/(shell)/layout.tsx", "src/app/(app)/(marketing)/layout.tsx"]) {
      expect(readFileSync(file, "utf8")).not.toMatch(/AppNav|AppFrame|NavLinks/);
    }
  });

  it("has no old header or navigation component left", () => {
    for (const file of [
      "src/components/shell/Header.tsx",
      "src/components/shell/MainNav.tsx",
      "src/components/shell/ShellFrame.tsx",
      "src/components/marketing/MarketingHeader.tsx",
      "src/components/marketing/MarketingNav.tsx",
      "src/components/marketing/MarketingFrame.tsx",
      "src/components/marketing/LogInSlot.tsx",
    ]) {
      expect(existsSync(file)).toBe(false);
    }
  });

  it("is only used by the (app) layout and the 404 page", () => {
    const users = files("src")
      .filter((f) => /\.(tsx|ts)$/.test(f))
      .filter((f) => /AppFrame|AppNav/.test(readFileSync(f, "utf8")))
      .map((f) => f.replaceAll("\\", "/"))
      .sort();
    expect(users).toEqual(
      [
        "src/app/(app)/layout.tsx",
        "src/app/not-found.tsx",
        "src/components/shell/AppFrame.tsx",
        "src/components/shell/AppNav.tsx",
      ].sort(),
    );
  });
});
