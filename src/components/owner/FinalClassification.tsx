"use client";

import { useId, useState } from "react";
import { LEVELS_ALL, levelLabel } from "@/lib/levels/rules";
import { setClassification } from "@/lib/review/actions";
import { SaveStatus, type SaveState } from "./SaveStatus";

const select = "h-[52px] rounded-sm border border-slate bg-paper px-space-3 text-body font-normal text-ink";

/**
 * The final level (pre-filled from the creator's proposal). Saves on change. There is no free or full control: access is
 * derived (the first three videos of each level, by order), and approving puts the video at the end of its level.
 */
export function FinalClassification({ videoId, initialLevel, readOnly }: { videoId: string; initialLevel: number; readOnly: boolean }) {
  const levelId = useId();
  const [level, setLevel] = useState(initialLevel);
  const [state, setState] = useState<SaveState>("idle");
  const [message, setMessage] = useState<string>();

  async function save(next: number) {
    setLevel(next);
    setState("saving");
    setMessage(undefined);
    try {
      const result = await setClassification({ videoId, level: next });
      if (result.ok) setState("saved");
      else {
        setState("error");
        setMessage(result.message);
      }
    } catch {
      setState("error");
      setMessage("Something went wrong. Please try again.");
    }
  }

  return (
    <div className="flex flex-col gap-space-3 rounded-lg border border-hairline bg-paper p-space-6">
      <label htmlFor={levelId} className="flex flex-col gap-1.5 text-label text-ink">
        Stage
        <select id={levelId} value={level} disabled={readOnly} aria-describedby={`${levelId}-hint`} onChange={(e) => void save(Number(e.target.value))} className={select}>
          {LEVELS_ALL.map((l) => (
            <option key={l} value={l}>
              {levelLabel(l)}
            </option>
          ))}
        </select>
      </label>
      <span id={`${levelId}-hint`} className="text-caption font-medium text-slate">
        Approving puts the video at the end of this stage. The first three videos of a stage are free.
      </span>
      <SaveStatus state={state} />
      {message && (
        <p role="alert" className="m-0 text-label text-coral-text">
          {message}
        </p>
      )}
    </div>
  );
}
