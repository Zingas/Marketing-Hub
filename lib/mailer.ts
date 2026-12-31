import "server-only";
import { config, isDemo } from "./config";
import { checkNotViewing } from "./view-as";

// Sends email through SendGrid. Nothing here decides whether an email should go out: that's
// lib/outbox.ts, which holds each one until HQ approves it.

export function emailEnabled() {
  return isDemo || Boolean(config.emailKey && config.emailFrom);
}

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The same words as the plain text, with links that can be tapped. */
export function toHtml(body: string): string {
  const paragraphs = body
    .split(/\n{2,}/)
    .map((p) => {
      const html = escape(p)
        .replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${url}" style="color:#2f5d5b">${url}</a>`)
        .replace(/\n/g, "<br>");
      return `<p style="margin:0 0 16px">${html}</p>`;
    })
    .join("");
  return `<div style="max-width:560px;font:16px/1.55 Helvetica,Arial,sans-serif;color:#0a1621">${paragraphs}</div>`;
}

export async function sendEmail(message: { to: string[]; subject: string; body: string }): Promise<void> {
  await checkNotViewing();
  if (isDemo) return;
  const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.emailKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      personalizations: [{ to: message.to.map((email) => ({ email })) }],
      from: { email: config.emailFrom, name: "Zinga's Marketing Hub" },
      ...(config.emailReplyTo ? { reply_to: { email: config.emailReplyTo } } : {}),
      subject: message.subject,
      content: [
        { type: "text/plain", value: message.body },
        { type: "text/html", value: toHtml(message.body) },
      ],
      // Keep the hub's links as they are instead of rewriting them.
      tracking_settings: { click_tracking: { enable: false } },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`The email service refused it (${res.status}): ${(await res.text()).slice(0, 200)}`);
}
