// The shared email layout (spec 017, docs/design/Emails.dc.html): the brand header, a heading, short paragraphs, one button, and a footer
// with the company address and the privacy link. Pure; every dynamic value is escaped. No images (some mail apps block them) and no
// remote fonts: system fonts with the brand colours inline.

export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const ink = "#1b2340";
const cream = "#fff4e6";
const coral = "#ff6a4d";
const slate = "#5b6478";

export type EmailContent = {
  /** The short line mail apps show next to the subject. */
  preview: string;
  heading: string;
  paragraphs: readonly string[];
  button?: { label: string; href: string };
  /** A smaller line under the button (for example "Didn't ask for this?"). */
  note?: string;
  /** From the site: the address line and the privacy address. */
  companyAddress: string;
  privacyUrl: string;
};

export function renderEmail(c: EmailContent): { html: string; text: string } {
  const p = (t: string) => `<p style="margin:0 0 16px;font-size:16px;line-height:24px;color:${ink}">${escapeHtml(t)}</p>`;
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:${cream};font-family:Inter,system-ui,-apple-system,'Segoe UI',sans-serif">
<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(c.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${cream}"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:20px"><tr><td style="padding:32px">
<div style="font-family:Nunito,ui-rounded,system-ui,sans-serif;font-weight:800;font-size:28px;color:${ink};margin-bottom:24px">instik</div>
<h1 style="margin:0 0 16px;font-family:Nunito,ui-rounded,system-ui,sans-serif;font-weight:800;font-size:26px;line-height:32px;color:${ink}">${escapeHtml(c.heading)}</h1>
${c.paragraphs.map(p).join("\n")}
${c.button ? `<p style="margin:8px 0 24px"><a href="${escapeHtml(c.button.href)}" style="display:inline-block;background:${coral};color:${ink};text-decoration:none;font-weight:600;font-size:16px;padding:14px 24px;border-radius:14px">${escapeHtml(c.button.label)}</a></p>` : ""}
${c.note ? `<p style="margin:0 0 8px;font-size:14px;line-height:20px;color:${slate}">${escapeHtml(c.note)}</p>` : ""}
</td></tr></table>
<p style="margin:16px 0 0;font-size:13px;line-height:18px;color:${slate}">Instik · ${escapeHtml(c.companyAddress)} · <a href="${escapeHtml(c.privacyUrl)}" style="color:${slate}">Privacy</a></p>
</td></tr></table></body></html>`;
  const text = [
    "instik",
    "",
    c.heading,
    "",
    ...c.paragraphs.flatMap((t) => [t, ""]),
    ...(c.button ? [`${c.button.label}: ${c.button.href}`, ""] : []),
    ...(c.note ? [c.note, ""] : []),
    `Instik · ${c.companyAddress} · Privacy: ${c.privacyUrl}`,
  ].join("\n");
  return { html, text };
}
