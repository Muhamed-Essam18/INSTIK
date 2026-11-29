type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  label: string;
  options: readonly Option<T>[];
  value: T | null;
  onChange: (value: T | null) => void;
  /** When set, the menu starts with an entry that clears the choice (value null). */
  allLabel?: string;
};

/** A labelled native select menu: keyboard and screen reader access come from the browser. */
export function FilterSelect<T extends string>({ label, options, value, onChange, allLabel }: Props<T>) {
  return (
    <label className="flex flex-col gap-1.5 text-label text-ink">
      {label}
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? null : (e.target.value as T))}
        className="box-border h-12 min-w-48 cursor-pointer rounded-sm border border-slate bg-paper px-3.5 text-body font-normal text-ink"
      >
        {allLabel ? <option value="">{allLabel}</option> : null}
        {options.map(({ value: v, label: text }) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
