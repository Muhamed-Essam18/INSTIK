import type { ReactNode } from "react";

const primary = "inline-flex h-[52px] items-center justify-center rounded-md bg-coral px-6 text-[16px] font-semibold text-ink no-underline hover:text-ink focus-visible:outline-ink";
const secondary = "inline-flex h-[52px] items-center justify-center rounded-md border border-ink bg-paper px-6 text-[16px] font-semibold text-ink no-underline hover:text-ink focus-visible:outline-ink";

export const errorButtonClasses = { primary, secondary };

/** The friendly 404 and error body (docs/design/NotFound.dc.html and ErrorPage.dc.html): a big word, a calm line, two buttons. No technical detail. */
export function ErrorCard({ big, title, body, reference, children }: { big: string; title: string; body: ReactNode; reference?: string | null; children: ReactNode }) {
  return (
    <main id="main" tabIndex={-1} className="mx-auto flex w-full max-w-[720px] grow flex-col items-center gap-5 px-8 pt-[72px] pb-24 text-center focus:outline-none">
      <span aria-hidden="true" className="font-display text-[120px] leading-[120px] font-extrabold text-coral">
        {big}
      </span>
      <h1 className="m-0 font-display text-[32px] leading-[38px] font-extrabold md:text-[40px] md:leading-[46px]">{title}</h1>
      <p className="m-0 max-w-[520px] text-[18px] leading-7 text-slate">{body}</p>
      {reference ? <p className="m-0 text-caption text-slate">Reference: {reference}</p> : null}
      <div className="mt-2 flex flex-wrap justify-center gap-3">{children}</div>
    </main>
  );
}
