import { languageName } from "@/lib/language-name";
import { defaultLanguage } from "@/lib/languages";
import { LEVEL_DESCRIPTIONS } from "@/lib/hours/copy";
import { LEVELS_ALL, LEVEL_NAMES } from "@/lib/levels/rules";
import { landing } from "@/lib/marketing/copy";
import { Wrap } from "./Wrap";

const name = languageName(defaultLanguage);
const fills = ["bg-coral", "bg-sun", "bg-teal", "bg-cream", "bg-coral", "bg-sun", "bg-teal"];

/** The seven stages on the landing page. Hours are shown on the learner's own Roadmap, where they come from the database. */
export function Stages() {
  const { stages } = landing;
  return (
    <section aria-label={stages.label} className="bg-ink text-cream">
      <Wrap className="flex flex-col gap-10 py-16 md:py-24">
        <div className="flex max-w-[640px] flex-col gap-3">
          <h2 className="font-display text-[32px] leading-10 font-extrabold md:text-[40px] md:leading-[46px]">
            {stages.title}
          </h2>
          <p className="text-body-lg">{stages.body(name)}</p>
        </div>
        <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {LEVELS_ALL.map((level) => (
            <li key={level} className={`flex flex-col gap-2 rounded-lg p-6 text-ink ${fills[level - 1]}`}>
              <span className="text-label">Stage {level}</span>
              <span className="font-display text-[28px] leading-[34px] font-extrabold">{LEVEL_NAMES[level]}</span>
              <span className="text-[15px] leading-[22px]">{LEVEL_DESCRIPTIONS[level]}</span>
            </li>
          ))}
        </ol>
      </Wrap>
    </section>
  );
}
