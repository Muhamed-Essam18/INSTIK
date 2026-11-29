import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Checklist } from "@/components/creator/Checklist";
import { CHECKLIST_ITEMS } from "@/lib/creator/rules";

afterEach(cleanup);

describe("Checklist", () => {
  it("shows the six items in order, each a labelled checkbox with a 44 px row", () => {
    render(<Checklist checked={CHECKLIST_ITEMS.map(() => false)} onChange={() => {}} />);
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes).toHaveLength(6);
    CHECKLIST_ITEMS.forEach((item, i) => {
      expect(screen.getByLabelText(item)).toBe(boxes[i]);
      expect(boxes[i].closest("label")!.className).toContain("min-h-11");
      expect(boxes[i].className).toContain("size-5");
    });
    expect(screen.getByLabelText(/My thumbnail, if I add one/)).toBe(boxes[4]);
  });

  it("reports the whole list when one item is ticked", () => {
    const onChange = vi.fn();
    render(<Checklist checked={CHECKLIST_ITEMS.map(() => false)} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText(/My thumbnail/));
    expect(onChange).toHaveBeenCalledWith([false, false, false, false, true, false]);
  });
});
