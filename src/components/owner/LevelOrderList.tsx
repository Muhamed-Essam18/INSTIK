"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveVideoOrder, takeVideoOff } from "@/lib/review/order-actions";
import { FREE_PER_LEVEL } from "@/lib/access/free-set";

const move = "min-h-11 min-w-11 cursor-pointer rounded-sm border border-slate bg-paper px-space-3 text-label text-ink focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-40";

type Item = { id: string; title: string };

/** One stage's live videos in order, with move buttons. The first three are free. Keyboard friendly: only buttons. */
export function LevelOrderList({ languageCode, level, levelName, initial }: { languageCode: string; level: number; levelName: string; initial: Item[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const [removing, setRemoving] = useState<string | null>(null);

  async function remove(id: string) {
    setPending(true);
    setMessage(undefined);
    try {
      const result = await takeVideoOff({ videoId: id });
      setMessage({ ok: result.ok, text: result.message });
      if (result.ok) {
        setItems((prev) => prev.filter((i) => i.id !== id));
        setRemoving(null);
        router.refresh();
      }
    } catch {
      setMessage({ ok: false, text: "That didn't go through. Please try again." });
    }
    setPending(false);
  }

  function swap(from: number, to: number) {
    setItems((prev) => {
      const next = [...prev];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
    setDirty(true);
    setMessage(undefined);
  }

  async function save() {
    setPending(true);
    setMessage(undefined);
    try {
      const result = await saveVideoOrder({ languageCode, level, orderedVideoIds: items.map((i) => i.id) });
      setMessage({ ok: result.ok, text: result.message });
      if (result.ok) {
        setDirty(false);
        router.refresh();
      }
    } catch {
      setMessage({ ok: false, text: "That didn't go through. Please try again." });
    }
    setPending(false);
  }

  return (
    <section aria-label={`Stage ${level}, ${levelName}`} className="flex flex-col gap-space-3 rounded-lg border border-hairline bg-paper p-space-6">
      <h2 className="m-0 font-display text-heading text-ink">{`${level}. ${levelName}`}</h2>
      {items.length === 0 ? (
        <p className="m-0 text-label font-normal text-slate">No live videos at this stage yet.</p>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-space-2 p-0">
          {items.map((item, i) => (
            <li key={item.id} className="flex flex-wrap items-center gap-space-3 rounded-md bg-cream px-space-3 py-space-2">
              <span className="w-6 text-label text-slate">{i + 1}</span>
              <span className="min-w-0 flex-1 text-body text-ink">{item.title}</span>
              {i < FREE_PER_LEVEL ? <span className="rounded-pill bg-teal px-2.5 py-1 text-caption text-ink">Free</span> : null}
              <button type="button" className={move} disabled={i === 0 || pending} onClick={() => swap(i, i - 1)} aria-label={`Move ${item.title} up`}>
                Up
              </button>
              <button type="button" className={move} disabled={i === items.length - 1 || pending} onClick={() => swap(i, i + 1)} aria-label={`Move ${item.title} down`}>
                Down
              </button>
              {removing === item.id ? (
                <span className="flex flex-wrap items-center gap-space-2">
                  <button type="button" className={`${move} text-coral-text`} disabled={pending || dirty} onClick={() => void remove(item.id)} aria-label={`Confirm: take ${item.title} off the site`}>
                    Take off the site
                  </button>
                  <button type="button" className={move} onClick={() => setRemoving(null)}>
                    Keep it
                  </button>
                </span>
              ) : (
                <button type="button" className={move} disabled={pending} onClick={() => setRemoving(item.id)} aria-label={`Take ${item.title} off the site`}>
                  Remove
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
      {items.length > 1 ? (
        <div className="flex flex-wrap items-center gap-space-4">
          <button
            type="button"
            disabled={!dirty || pending}
            onClick={() => void save()}
            className="min-h-11 cursor-pointer rounded-md bg-coral px-space-6 text-label font-bold text-ink focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60"
          >
            Save order
          </button>
        </div>
      ) : null}
      {message ? (
        <p role={message.ok ? "status" : "alert"} className={`m-0 text-label ${message.ok ? "text-teal-text" : "text-coral-text"}`}>
          {message.text}
        </p>
      ) : null}
    </section>
  );
}
