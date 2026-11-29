import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HistoryList } from "@/components/creator/HistoryList";
import { historyItems, mergeHistory, thumbnailHistoryItems } from "@/lib/creator/list";

afterEach(cleanup);

const at = (iso: string) => new Date(`2026-11-${iso}:00Z`);

describe("thumbnail entries in the creator history (FR-015)", () => {
  const status = historyItems([{ fromStatus: null, toStatus: "DRAFT", actorLabel: "Ann", byYou: true, note: null, createdAt: at("10T09:00") }]);
  const thumbs = thumbnailHistoryItems(
    [
      { kind: "ADDED", slot: "CREATOR", momentSeconds: null, actorId: "ann", actorLabel: "Ann", note: null, createdAt: at("10T10:00") },
      { kind: "REPLACED", slot: "CREATOR", momentSeconds: null, actorId: "ann", actorLabel: "Ann", note: null, createdAt: at("10T11:00") },
      { kind: "DECLINED", slot: "WAITING", momentSeconds: null, actorId: "boss", actorLabel: "Mohamed", note: "Too much text.", createdAt: at("10T12:00") },
      { kind: "APPROVED", slot: "CREATOR", momentSeconds: null, actorId: "boss", actorLabel: "Mohamed", note: null, createdAt: at("10T13:00") },
      { kind: "REMOVED", slot: "CREATOR", momentSeconds: null, actorId: "ann", actorLabel: "Ann", note: null, createdAt: at("10T14:00") },
    ],
    "ann",
  );

  it("are merged with status entries by time, newest first", () => {
    expect(mergeHistory(status, thumbs).map((i) => i.label)).toEqual([
      "Thumbnail removed",
      "Thumbnail approved",
      "Thumbnail declined",
      "Thumbnail replaced",
      "Thumbnail added",
      "Draft started",
    ]);
  });

  it("say You for the creator and Instik for an owner, and keep the decline note", () => {
    render(<HistoryList items={mergeHistory(status, thumbs)} />);
    const declined = screen.getByText("Thumbnail declined").closest("li")!;
    expect(declined.textContent).toContain("Instik");
    expect(declined.textContent).toContain("Too much text.");
    expect(screen.getByText("Thumbnail added").closest("li")!.textContent).toContain("You");
  });
});
