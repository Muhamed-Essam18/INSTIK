import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// Share images (spec 017, FR-035): the brand card used by the library and the video preview. Colours from docs/design-tokens.json (the image
// renderer cannot read the Tailwind theme). The only font is Nunito ExtraBold, already in the repo for the home image.

export const ogSize = { width: 1200, height: 630 };
const ink = "#1b2340";
const cream = "#fff4e6";
const coral = "#ff6a4d";
const sun = "#ffc83d";
const teal = "#19a38f";

export async function ogCard({ title, subtitle, picture }: { title: string; subtitle: string; picture?: string | null }) {
  const nunito = await readFile(join(process.cwd(), "src/assets/fonts/Nunito-ExtraBold.ttf"));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: cream, color: ink, fontFamily: "Nunito" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 64, width: picture ? 640 : 1200 }}>
          <div style={{ fontSize: 56, display: "flex" }}>instik</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ fontSize: picture ? 64 : 84, lineHeight: 1.05, display: "flex", maxWidth: 900 }}>{title}</div>
            <div style={{ fontSize: 32, display: "flex", color: "#4b5468" }}>{subtitle}</div>
            <div style={{ display: "flex", gap: 14 }}>
              <div style={{ width: 90, height: 16, borderRadius: 8, background: coral, display: "flex" }} />
              <div style={{ width: 90, height: 16, borderRadius: 8, background: sun, display: "flex" }} />
              <div style={{ width: 90, height: 16, borderRadius: 8, background: teal, display: "flex" }} />
            </div>
          </div>
        </div>
        {picture ? (
          <div style={{ display: "flex", width: 560, height: 630 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- the image renderer needs a plain img */}
            <img src={picture} alt="" width={560} height={630} style={{ objectFit: "cover" }} />
          </div>
        ) : null}
      </div>
    ),
    { ...ogSize, fonts: [{ name: "Nunito", data: nunito, style: "normal", weight: 800 }] },
  );
}
