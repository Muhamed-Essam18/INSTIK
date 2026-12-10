import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ErrorPage from "@/app/error";
import GlobalError from "@/app/global-error";
import NotFound from "@/app/not-found";

vi.mock("@/components/shell/AppFrame", () => ({ AppFrame: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

afterEach(cleanup);

const thrown = Object.assign(new Error("connect ECONNREFUSED postgres://u:secret@db/x for ann@example.com"), { digest: "d1g3st99", stack: "at secretFile.ts:1" });

describe("friendly error pages (FR-010, FR-012)", () => {
  it("shows calm words, a short reference and a working Try again, never the message, address, stack or connection string", () => {
    const retry = vi.fn();
    const { container } = render(<ErrorPage error={thrown} retry={retry} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Something went wrong on our side.");
    expect(screen.getByText(/Reference: d1g3st99/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("link", { name: "Back to the library" })).toBeTruthy();
    for (const leak of ["ECONNREFUSED", "postgres://", "ann@example.com", "secretFile", "secret@"]) expect(container.textContent).not.toContain(leak);
  });

  it("the global error page brings its own html and the same calm words, with no leak", () => {
    const { container } = render(<GlobalError error={thrown} retry={() => {}} />, { container: document.documentElement });
    expect(container.textContent).toContain("Something went wrong on our side.");
    expect(container.textContent).toContain("Reference: d1g3st99");
    for (const leak of ["ECONNREFUSED", "postgres://", "ann@example.com", "secretFile"]) expect(container.textContent).not.toContain(leak);
  });

  it("handles a thrown value that is not an Error", () => {
    render(<ErrorPage error="plain string with ann@example.com" retry={() => {}} />);
    expect(screen.queryByText(/ann@example.com/)).toBeNull();
    expect(screen.queryByText(/Reference:/)).toBeNull();
  });

  it("the 404 offers a way home and to the library, and says hours are safe", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("We couldn't find that page.");
    expect(screen.getByText(/Your hours are safe/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go home" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("link", { name: "Browse the library" }).getAttribute("href")).toBe("/learn/arabic-egyptian");
  });
});
