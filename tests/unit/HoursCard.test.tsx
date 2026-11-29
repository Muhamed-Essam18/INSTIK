import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HoursCard } from "@/components/shell/HoursCard";
import { hoursStore } from "@/lib/hours/store";
import { pathname } from "../helpers/next-navigation";

vi.mock("next/navigation", () => import("../helpers/next-navigation"));

const mocks = vi.hoisted(() => ({ getLearner: vi.fn(), getHoursByLanguage: vi.fn() }));
vi.mock("@/lib/session", () => ({ getLearner: mocks.getLearner }));
vi.mock("@/lib/hours/queries", () => ({ getHoursByLanguage: mocks.getHoursByLanguage }));

import { HoursCardSlot, HoursPillSlot } from "@/components/shell/HoursPillSlot";

const languages = [
  { slug: "arabic-egyptian", code: "arz" },
  { slug: "spanish", code: "es" },
];

beforeEach(() => {
  hoursStore.reset();
  pathname.value = "/learn/arabic-egyptian";
  mocks.getLearner.mockReset();
  mocks.getHoursByLanguage.mockReset();
});
afterEach(cleanup);

describe("HoursCard", () => {
  it("shows the hours with a spoken name and links to the Roadmap", () => {
    render(<HoursCard defaultSlug="arabic-egyptian" languages={languages} initialTotals={{ arz: 45_600 }} />);
    const link = screen.getByRole("link", { name: "Hours: 12 hours 40 minutes" });
    expect(link.textContent).toContain("12h 40m");
    expect(link.getAttribute("href")).toBe("/learn/arabic-egyptian/roadmap");
  });

  it("follows the language in the URL", () => {
    pathname.value = "/learn/spanish/watch/x";
    render(<HoursCard defaultSlug="arabic-egyptian" languages={languages} initialTotals={{ arz: 45_600, es: 3_660 }} />);
    expect(screen.getByRole("link").textContent).toContain("1h 1m");
    expect(screen.getByRole("link").getAttribute("href")).toBe("/learn/spanish/roadmap");
  });

  it("is neutral while the total is unknown", () => {
    render(<HoursCard defaultSlug="arabic-egyptian" languages={languages} />);
    const link = screen.getByRole("link", { name: "Hours" });
    expect(link.textContent).toContain("—");
  });

  it("renders the reserved goal place and nothing else when it is empty", () => {
    const { container } = render(
      <HoursCard defaultSlug="arabic-egyptian" languages={languages} initialTotals={{ arz: 0 }} goal={null} />,
    );
    expect(container.querySelectorAll("a")).toHaveLength(1);
    expect(screen.queryByText(/Today/)).toBeNull();
  });
});

describe("Hours slots", () => {
  it("show no Hours card and no pill to a signed-out visitor", async () => {
    mocks.getLearner.mockResolvedValue(null);
    expect(await HoursCardSlot({ defaultSlug: "arabic-egyptian" })).toBeNull();
    expect(await HoursPillSlot({ defaultSlug: "arabic-egyptian" })).toBeNull();
    expect(mocks.getHoursByLanguage).not.toHaveBeenCalled();
  });

  it("read the learner's hours for a signed-in learner", async () => {
    mocks.getLearner.mockResolvedValue({ id: "u1" });
    mocks.getHoursByLanguage.mockResolvedValue({ arz: 3_600 });
    expect(await HoursCardSlot({ defaultSlug: "arabic-egyptian" })).not.toBeNull();
    expect(await HoursPillSlot({ defaultSlug: "arabic-egyptian" })).not.toBeNull();
    expect(mocks.getHoursByLanguage).toHaveBeenCalledWith("u1");
  });
});
