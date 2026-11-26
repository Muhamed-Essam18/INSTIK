import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getLearner: vi.fn() }));
vi.mock("@/lib/session", () => ({ getLearner: mocks.getLearner }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/components/onboarding/SignInForm", () => ({ SignInForm: () => <div>form</div> }));

import SignInPage from "@/app/(app)/(shell)/sign-in/page";

afterEach(cleanup);
beforeEach(() => mocks.getLearner.mockReset());

// The page renders its content behind Suspense; call the inner async component through the page element tree.
async function run(query: Record<string, string>) {
  const element = SignInPage({ searchParams: Promise.resolve(query) });
  const content = (element.props as { children: { type: (p: unknown) => Promise<unknown>; props: unknown } }).children;
  return content.type(content.props);
}

describe("sign-in page for a signed-in visitor", () => {
  it("sends them to the safe returnTo", async () => {
    mocks.getLearner.mockResolvedValue({ id: "u1" });
    await expect(run({ returnTo: "/settings" })).rejects.toThrow("REDIRECT:/settings");
  });

  it("sends them to the Library when returnTo is unsafe or missing", async () => {
    mocks.getLearner.mockResolvedValue({ id: "u1" });
    await expect(run({ returnTo: "https://evil.example" })).rejects.toThrow("REDIRECT:/learn/arabic-egyptian");
    await expect(run({})).rejects.toThrow("REDIRECT:/learn/arabic-egyptian");
  });

  it("shows the form to a signed-out visitor", async () => {
    mocks.getLearner.mockResolvedValue(null);
    const node = await run({});
    expect(render(node as never).container.textContent).toContain("Welcome back");
  });
});
