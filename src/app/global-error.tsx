"use client";

import { contactEmail } from "@/lib/site";
import { errorReference } from "@/lib/log";

// Replaces the root layout when the layout itself fails, so it brings its own <html>, fonts and colours (inline: no stylesheet is loaded).
// Same calm words as the error page; only the digest is shown, never the message or the stack. Next 16 passes `retry`.

const ink = "#1b2340";
const button = { display: "inline-flex", alignItems: "center", justifyContent: "center", height: 52, padding: "0 24px", borderRadius: 14, fontSize: 16, fontWeight: 600, textDecoration: "none", cursor: "pointer" } as const;

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = typeof error === "object" && error !== null && "digest" in error ? String((error as { digest: unknown }).digest) : undefined;
  const reference = errorReference(digest);
  const email = contactEmail();
  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#fff4e6", color: ink, fontFamily: "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif", fontSize: 16, lineHeight: "24px" }}>
        <title>Something went wrong · Instik</title>
        <main style={{ maxWidth: 720, margin: "0 auto", padding: "72px 32px 96px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 20 }}>
          <span aria-hidden="true" style={{ fontFamily: "Nunito, ui-rounded, system-ui, sans-serif", fontWeight: 800, fontSize: 120, lineHeight: "120px", color: "#ff6a4d" }}>Oops</span>
          <h1 style={{ margin: 0, fontFamily: "Nunito, ui-rounded, system-ui, sans-serif", fontWeight: 800, fontSize: 36, lineHeight: "42px" }}>Something went wrong on our side.</h1>
          <p style={{ margin: 0, fontSize: 18, lineHeight: "28px", color: "#4b5468", maxWidth: 520 }}>
            It&apos;s not you. Try again in a moment. If it keeps happening, write to us at <a href={`mailto:${email}`} style={{ color: ink }}>{email}</a>.
          </p>
          {reference ? <p style={{ margin: 0, fontSize: 14, color: "#4b5468" }}>Reference: {reference}</p> : null}
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 12, marginTop: 8 }}>
            <button type="button" onClick={() => retry()} style={{ ...button, border: "none", background: "#ff6a4d", color: ink }}>Try again</button>
            {/* A plain link on purpose: the root layout failed, so the router may not be there. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ ...button, border: `1px solid ${ink}`, background: "#ffffff", color: ink }}>Go home</a>
          </div>
        </main>
      </body>
    </html>
  );
}
