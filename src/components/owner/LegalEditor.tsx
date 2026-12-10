"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { LegalBody } from "@/components/legal/LegalBody";
import { saveLegal } from "@/lib/legal/actions";
import type { LegalKind } from "@/lib/legal/placeholders";

type Props = { kind: LegalKind; title: string; initialBody: string; initialApproved: boolean; lastEdit: string | null };

/** One legal page: a text box (headings with ##, lists with -, links as [text](address)), a preview, and the approved tick. */
export function LegalEditor({ kind, title, initialBody, initialApproved, lastEdit }: Props) {
  const router = useRouter();
  const id = useId();
  const [body, setBody] = useState(initialBody);
  const [approved, setApproved] = useState(initialApproved);
  const [preview, setPreview] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  async function save() {
    setPending(true);
    setMessage(undefined);
    try {
      const result = await saveLegal({ kind, body, approved });
      setMessage({ ok: result.ok, text: result.message });
      if (result.ok) router.refresh();
    } catch {
      setMessage({ ok: false, text: "That didn't go through. Please try again." });
    }
    setPending(false);
  }

  return (
    <section aria-label={title} className="flex flex-col gap-space-3 rounded-lg border border-hairline bg-paper p-space-6">
      <h2 className="m-0 font-display text-heading text-ink">{title}</h2>
      <label htmlFor={`${id}-text`} className="text-label text-ink">
        Text
      </label>
      <textarea
        id={`${id}-text`}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={14}
        aria-describedby={`${id}-help`}
        className="w-full rounded-sm border border-slate bg-paper p-space-3 font-mono text-[14px] leading-6 text-ink focus-visible:outline-ink"
      />
      <p id={`${id}-help`} className="m-0 text-caption text-slate">
        Headings start with ##, list items with -, links look like [text](https://address). Plain text only: no HTML.
      </p>
      <label className="flex min-h-11 items-center gap-space-3 text-label text-ink">
        <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} className="size-5" />
        This text is lawyer-approved (removes the Draft notice)
      </label>
      <div className="flex flex-wrap items-center gap-space-3">
        <button
          type="button"
          disabled={pending}
          onClick={() => void save()}
          className="min-h-11 cursor-pointer rounded-md bg-coral px-space-6 text-label font-bold text-ink focus-visible:outline-ink disabled:opacity-60"
        >
          Save
        </button>
        <button
          type="button"
          aria-pressed={preview}
          onClick={() => setPreview((p) => !p)}
          className="min-h-11 cursor-pointer rounded-md border border-slate bg-paper px-space-6 text-label text-ink focus-visible:outline-ink"
        >
          {preview ? "Hide preview" : "Preview"}
        </button>
        {lastEdit ? <span className="text-caption text-slate">{lastEdit}</span> : null}
      </div>
      {message ? (
        <p role={message.ok ? "status" : "alert"} className={`m-0 text-label ${message.ok ? "text-teal-text" : "text-coral-text"}`}>
          {message.text}
        </p>
      ) : null}
      {preview ? (
        <div className="rounded-md bg-cream p-space-4" aria-label="Preview">
          <LegalBody source={body} />
        </div>
      ) : null}
    </section>
  );
}
