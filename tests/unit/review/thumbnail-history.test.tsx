import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ReviewHistory } from "@/components/owner/ReviewHistory";

afterEach(cleanup);

describe("thumbnail entries in the owner's history (FR-015)", () => {
  it("lists each thumbnail change with who and when, together with status entries by time", () => {
    render(
      <ReviewHistory
        items={[{ id: "e1", toStatus: "IN_REVIEW", actorLabel: "Salma", note: null, createdAt: new Date("2026-11-10T09:00:00Z"), emailFailed: false }]}
        thumbnailEvents={[
          { kind: "ADDED", slot: "OWNER", momentSeconds: null, actorId: "boss", actorLabel: "Mohamed", note: null, createdAt: new Date("2026-11-10T10:00:00Z") },
          { kind: "MOMENT_SET", slot: null, momentSeconds: 12, actorId: "boss", actorLabel: "Mohamed", note: null, createdAt: new Date("2026-11-10T11:00:00Z") },
          { kind: "DECLINED", slot: "WAITING", momentSeconds: null, actorId: "boss", actorLabel: "Mohamed", note: "Too much text.", createdAt: new Date("2026-11-10T12:00:00Z") },
        ]}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining("Thumbnail declined"),
      expect.stringContaining("Thumbnail frame set to 12 s"),
      expect.stringContaining("Thumbnail added"),
      expect.stringContaining("Submitted for review"),
    ]);
    expect(items[0].textContent).toContain("Mohamed");
    expect(items[0].textContent).toContain("Too much text.");
    expect(items[0].textContent).toContain("10 Nov");
  });

  it("still says no history when there is none", () => {
    render(<ReviewHistory items={[]} />);
    expect(screen.getByText("No history yet.")).toBeTruthy();
  });
});
