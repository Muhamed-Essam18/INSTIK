import { COOKIES, COOKIE_STATEMENT } from "@/lib/legal/cookies";

/** The cookie section of the privacy page: says there is no banner and why, and lists every cookie (src/lib/legal/cookies.ts). */
export function CookieList() {
  return (
    <section aria-labelledby="cookies-h" className="flex flex-col gap-3">
      <h2 id="cookies-h" className="m-0 font-display text-[24px] leading-[30px] font-extrabold">
        Cookies
      </h2>
      <p className="m-0 text-[17px] leading-7">{COOKIE_STATEMENT}</p>
      <div className="overflow-x-auto rounded-lg bg-paper">
        <table className="w-full border-collapse text-left text-[15px]">
          <caption className="sr-only">Cookies Instik sets</caption>
          <thead>
            <tr>
              <th scope="col" className="px-4 py-3 text-caption text-slate">Cookie</th>
              <th scope="col" className="px-4 py-3 text-caption text-slate">What it does</th>
              <th scope="col" className="px-4 py-3 text-caption text-slate">How long</th>
            </tr>
          </thead>
          <tbody>
            {COOKIES.map((c) => (
              <tr key={c.name} className="border-t border-hairline">
                <td className="px-4 py-3 font-mono text-[14px]">{c.name}</td>
                <td className="px-4 py-3">{c.purpose}</td>
                <td className="px-4 py-3">{c.duration}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
