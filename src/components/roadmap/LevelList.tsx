import { LEVEL_DESCRIPTIONS, PAST_ESTIMATE_LINE, moreHoursLine } from "@/lib/hours/copy";
import { LEVEL_NAMES, type LevelNumber, type LevelState, type Thresholds } from "@/lib/levels/rules";

type Props = {
  states: Array<{ level: LevelNumber; state: LevelState }>;
  /** Hour thresholds L1 to L7 (estimates). Null when the language has none: the cards then show no hours. */
  thresholds: Thresholds | null;
  progress: number;
  moreHours: number | null;
  nextLevel: LevelNumber | undefined;
  hasEstimates: boolean;
};

const LABELS: Record<LevelState, string> = { done: "Done", here: "You are here", next: "Next", later: "Later" };

const card: Record<LevelState, string> = {
  done: "bg-teal text-ink",
  here: "border-2 border-ink bg-paper text-ink",
  next: "bg-paper/50 text-ink",
  later: "bg-paper/50 text-ink",
};

const hoursFrom = (hours: number) => `From ${hours.toLocaleString("en-US")} h`;

/** The seven stages with the current position (docs/design/Progress.dc.html). Hours are always called estimates. */
export function LevelList({ states, thresholds, progress, moreHours, nextLevel, hasEstimates }: Props) {
  return (
    <section aria-labelledby="roadmap-heading" className="flex flex-col gap-space-4">
      <div className="flex flex-wrap items-baseline gap-space-3">
        <h2 id="roadmap-heading" className="m-0 font-display text-[26px] leading-8 font-extrabold text-ink">
          Roadmap
        </h2>
        <span className="text-caption text-slate">Seven stages. Hours are estimates from learners using comprehensible input; your pace may differ.</span>
      </div>
      <div className="overflow-x-auto pb-1">
        <ol className="m-0 grid min-w-max list-none grid-cols-[repeat(7,minmax(168px,1fr))] gap-space-3 p-0">
          {states.map(({ level, state }) => {
            const line = state === "here" ? moreHoursLine(moreHours, nextLevel) : null;
            const pastEstimate = state === "here" && hasEstimates && moreHours === null && nextLevel !== undefined;
            const from = thresholds?.[level - 1];
            return (
              <li
                key={level}
                aria-current={state === "here" ? "step" : undefined}
                className={`flex flex-col gap-1.5 rounded-lg p-space-5 ${card[state]}`}
              >
                <span
                  className={`text-caption font-semibold ${state === "here" ? "text-coral-text" : state === "done" ? "text-ink" : "text-slate"}`}
                >
                  {LABELS[state]} · stage {level}
                </span>
                <span className="font-display text-[20px] leading-[26px] font-extrabold">{LEVEL_NAMES[level]}</span>
                {from !== undefined ? (
                  <span className={`text-caption font-semibold ${state === "next" || state === "later" ? "text-slate" : ""}`}>{hoursFrom(from)}</span>
                ) : null}
                <span className={`text-label font-normal ${state === "next" || state === "later" ? "text-slate" : ""}`}>
                  {LEVEL_DESCRIPTIONS[level]}
                </span>
                {state === "here" && hasEstimates ? (
                  <>
                    <span
                      role="progressbar"
                      aria-label={`Progress through ${LEVEL_NAMES[level]}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(progress * 100)}
                      className="block h-2 rounded-pill bg-coral-tint"
                    >
                      <span className="block h-2 rounded-pill bg-coral" style={{ width: `${Math.round(progress * 100)}%` }} />
                    </span>
                    {line ? <span className="text-caption text-slate">{line}</span> : null}
                    {pastEstimate ? <span className="text-caption text-slate">{PAST_ESTIMATE_LINE}</span> : null}
                  </>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
