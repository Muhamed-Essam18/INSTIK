import Link from "next/link";
import { Thumbnail } from "@/components/thumbnails/Thumbnail";
import { Wrap } from "./Wrap";
import type { PublicHost, LearnerVideo } from "@/lib/content/mappers";
import { levelName, type LevelNumber } from "@/lib/levels/rules";
import { hostPath, libraryPath, onboardingPath, previewPath, signInPath, watchVideoPath } from "@/lib/routes";

export type PreviewMore = { slug: string; title: string; minutes: number; hostName: string; thumbnail: LearnerVideo["thumbnail"] };

type Props = {
  languageSlug: string;
  languageName: string;
  video: Omit<LearnerVideo, "playbackId">;
  description: string | null;
  host: PublicHost;
  minutes: string;
  more: PreviewMore[];
};

const pill = "rounded-pill px-3 py-1 text-caption font-semibold text-ink";
const coralButton = "inline-flex h-[52px] items-center justify-center rounded-md bg-coral px-6 text-[16px] font-semibold text-ink no-underline hover:text-ink focus-visible:outline-ink";

/**
 * The public page for a live video (docs/design/VideoPreview.dc.html): a picture, the title, its stage, the host and a description,
 * and "Sign in to watch". It never plays the video and never shows a playback id: watching needs an account and only signed-in watching
 * counts toward hours.
 */
export function VideoPreview({ languageSlug, languageName, video, description, host, minutes, more }: Props) {
  const level = video.level as LevelNumber;
  const free = video.access === "free";
  const watch = watchVideoPath(languageSlug, video.slug);
  return (
    <Wrap max="max-w-[1000px]" className="flex flex-col gap-7 pt-6 pb-20">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-[14px] text-slate">
        <Link href={libraryPath(languageSlug)} className="inline-flex min-h-11 items-center">
          Library
        </Link>
        <span aria-hidden="true">›</span>
        <span>{languageName}</span>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{levelName(level)}</span>
      </nav>

      <div className="grid gap-8 md:grid-cols-[1.4fr_1fr]">
        <Thumbnail thumbnail={video.thumbnail ?? { kind: "none" }} title={video.title} priority sizes="(min-width: 768px) 600px, 100vw" className="shadow-sm">
          <span className={`${pill} bg-teal`}>{levelName(level)}</span>
          {free ? <span className={`${pill} bg-paper`}>Free</span> : null}
        </Thumbnail>

        <div className="flex flex-col gap-4">
          <h1 className="m-0 font-display text-[32px] leading-[38px] font-extrabold md:text-[40px] md:leading-[46px]">{video.title}</h1>
          <p className="m-0 text-[15px] text-slate">
            {minutes} · {languageName} · Stage {level} of 7: {levelName(level)}
          </p>
          <Link href={hostPath(languageSlug, host.slug)} className="flex min-h-11 items-center gap-3 text-ink no-underline hover:text-ink">
            <span className="font-semibold">{host.name}</span>
          </Link>
          {description ? <p className="m-0 text-[17px] leading-[27px]">{description}</p> : null}
          <p className="m-0 rounded-md bg-paper p-4 text-[15px] leading-[22px]">
            {free
              ? "This one is free. The first 3 videos of every stage are, so you can try your stage before paying."
              : "Part of full access. Sign in, then start a subscription to watch."}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link href={signInPath(watch)} className={coralButton}>
              Sign in to watch
            </Link>
            <Link href={onboardingPath(watch)} className="inline-flex min-h-11 items-center text-[15px] underline">
              New here? Start free
            </Link>
          </div>
          <p className="m-0 text-caption text-slate">Only time spent watching while signed in counts toward your hours.</p>
        </div>
      </div>

      {more.length > 0 ? (
        <section aria-labelledby="more-h" className="flex flex-col gap-4">
          <h2 id="more-h" className="m-0 font-display text-[24px] leading-[30px] font-extrabold">
            More at {levelName(level)}
          </h2>
          <ul className="m-0 grid list-none grid-cols-1 gap-5 p-0 sm:grid-cols-3">
            {more.map((m, i) => (
              <li key={m.slug}>
                <Link href={previewPath(languageSlug, m.slug)} className="flex flex-col gap-2 rounded-lg bg-paper p-3 text-ink no-underline shadow-sm hover:text-ink">
                  <Thumbnail thumbnail={m.thumbnail ?? { kind: "none" }} title={m.title} tone={i} decorative />
                  <span className="text-[17px] leading-6 font-semibold">{m.title}</span>
                  <span className="text-caption text-slate">
                    {m.minutes} min · with {m.hostName}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Wrap>
  );
}
