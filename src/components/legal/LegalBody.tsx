import { Fragment } from "react";
import { parseMarkdown, type Inline } from "@/lib/legal/markdown";

function Inlines({ items }: { items: Inline[] }) {
  return (
    <>
      {items.map((item, i) =>
        item.kind === "link" ? (
          <a key={i} href={item.href} className="underline">
            {item.text}
          </a>
        ) : (
          <Fragment key={i}>{item.text}</Fragment>
        ),
      )}
    </>
  );
}

/** Renders the saved legal text. Everything is rendered as React text, so pasted markup is shown, never run. */
export function LegalBody({ source }: { source: string }) {
  const blocks = parseMarkdown(source);
  return (
    <article className="flex flex-col gap-7">
      {blocks.map((block, i) => {
        if (block.kind === "heading") {
          const Tag = block.level === 2 ? "h2" : "h3";
          return (
            <Tag key={i} className={`m-0 font-display font-extrabold ${block.level === 2 ? "text-[24px] leading-[30px]" : "text-[20px] leading-[26px]"}`}>
              <Inlines items={block.inline} />
            </Tag>
          );
        }
        if (block.kind === "list") {
          return (
            <ul key={i} className="m-0 flex list-disc flex-col gap-2 pl-6 text-[17px] leading-7">
              {block.items.map((item, j) => (
                <li key={j}>
                  <Inlines items={item} />
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i} className="m-0 text-[17px] leading-7">
            <Inlines items={block.inline} />
          </p>
        );
      })}
    </article>
  );
}
