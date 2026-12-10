"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveLevels } from "@/lib/levels/actions";
import { LEVELS_ALL, LEVEL_NAMES } from "@/lib/levels/rules";

const field = "min-h-11 w-full rounded-sm border border-slate bg-paper px-space-3 text-body text-ink focus-visible:outline-ink";

/** The seven hour thresholds of one language (estimates), editable by an owner. Stage 1 is always 0. */
export function LevelsForm({ languageCode, languageName, initial, lastChange }: { languageCode: string; languageName: string; initial: number[]; lastChange: string | null }) {
  const router = useRouter();
  const [values, setValues] = useState(initial.map(String));
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  async function submit() {
    setPending(true);
    setMessage(undefined);
    try {
      const result = await saveLevels({ languageCode, thresholds: values.map((v) => (v.trim() === "" ? NaN : Number(v))) });
      setMessage({ ok: result.ok, text: result.message });
      if (result.ok) router.refresh();
    } catch {
      setMessage({ ok: false, text: "That didn't go through. Please try again." });
    }
    setPending(false);
  }

  return (
    <form
      aria-label={`${languageName} stages`}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-space-4 rounded-lg border border-hairline bg-paper p-space-6"
    >
      <h2 className="m-0 font-display text-heading text-ink">{languageName}</h2>
      <p className="m-0 text-label font-normal text-slate">Hours at which each stage starts. Learners always see these as estimates.</p>
      <ol className="m-0 grid list-none gap-space-3 p-0 sm:grid-cols-2 lg:grid-cols-4">
        {LEVELS_ALL.map((level) => (
          <li key={level}>
            <label className="flex flex-col gap-space-1 text-label text-ink">
              {`Stage ${level}, ${LEVEL_NAMES[level]}`}
              <input
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={values[level - 1]}
                disabled={level === 1}
                onChange={(e) => setValues((prev) => prev.map((v, i) => (i === level - 1 ? e.target.value : v)))}
                className={field}
              />
            </label>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-space-4">
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 cursor-pointer rounded-md bg-coral px-space-6 text-label font-bold text-ink focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60"
        >
          Save estimates
        </button>
        {lastChange ? <span className="text-caption text-slate">{lastChange}</span> : null}
      </div>
      {message ? (
        <p role={message.ok ? "status" : "alert"} className={`m-0 text-label ${message.ok ? "text-teal-text" : "text-coral-text"}`}>
          {message.text}
        </p>
      ) : null}
    </form>
  );
}
