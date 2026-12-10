import { describe, expect, it } from "vitest";
import { parseInline, parseMarkdown } from "@/lib/legal/markdown";

describe("parseMarkdown", () => {
  it("reads headings, paragraphs and lists", () => {
    const blocks = parseMarkdown("## Title\nLine one\nline two\n\n- a\n- b\n\n### Sub\nEnd");
    expect(blocks.map((b) => b.kind)).toEqual(["heading", "paragraph", "list", "heading", "paragraph"]);
    expect(blocks[1]).toMatchObject({ kind: "paragraph", inline: [{ kind: "text", text: "Line one line two" }] });
    expect(blocks[2]).toMatchObject({ kind: "list" });
  });

  it("keeps a pasted script tag as plain text, never as markup", () => {
    const blocks = parseMarkdown('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>');
    expect(blocks).toEqual([
      { kind: "paragraph", inline: [{ kind: "text", text: "<script>alert(1)</script>" }] },
      { kind: "paragraph", inline: [{ kind: "text", text: "<img src=x onerror=alert(1)>" }] },
    ]);
  });

  it("turns safe addresses into links and leaves unsafe ones as text", () => {
    expect(parseInline("see [terms](/terms) and [mail](mailto:a@b.co) and [web](https://x.org)").filter((i) => i.kind === "link")).toHaveLength(3);
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "//evil.example", "vbscript:x"]) {
      const parts = parseInline(`[x](${bad})`);
      expect(parts.every((p) => p.kind === "text")).toBe(true);
      expect(parts.map((p) => p.text).join("")).toBe(`[x](${bad})`);
    }
  });

  it("handles empty input and Windows line endings", () => {
    expect(parseMarkdown("")).toEqual([]);
    expect(parseMarkdown("## A\r\ntext\r\n")).toHaveLength(2);
  });
});
