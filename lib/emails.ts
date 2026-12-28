import { formatPlanDate } from "./dates";
import { monthLabel } from "./months";

// What the hub's emails say. HQ reads each one, and can change it, before it goes out.

export interface Draft {
  subject: string;
  body: string;
}

const list = (items: string[]) => items.map((i) => `- ${i}`).join("\n");

export function scriptsEmail(input: { place: string; month: string; titles: string[]; url: string; added: boolean }): Draft {
  const { place, month, titles, url, added } = input;
  const label = monthLabel(month);
  const one = titles.length === 1;
  return {
    subject: added ? `More to film for ${label}` : `Your ${label} video scripts are ready`,
    body: [
      `Hi Zinga's of ${place},`,
      added ? `The list for ${label} has changed. Here's everything on it now:` : `${one ? "One script is" : `${titles.length} scripts are`} ready for you to film in ${label}:`,
      list(titles),
      `Read ${one ? "it" : "them"}, film on your phone and upload your clips here:\n${url}`,
      "Thank you,\nThe Zinga's marketing team",
    ].join("\n\n"),
  };
}

export function reshootEmail(input: { place: string; clip: string; script: string; note: string; url: string }): Draft {
  const { place, clip, script, note, url } = input;
  return {
    subject: `One more take for "${script}"`,
    body: [
      `Hi Zinga's of ${place},`,
      `Thanks for sending ${clip} for "${script}". We'd like one more take.`,
      note ? `What to change: ${note}` : "",
      `Watch your clip and upload the new one here:\n${url}`,
      "Thank you,\nThe Zinga's marketing team",
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}

export function reportEmail(input: { place: string; month: string; url: string }): Draft {
  const { place, month, url } = input;
  const label = monthLabel(month);
  return {
    subject: `Your ${label} marketing report`,
    body: [
      `Hi Zinga's of ${place},`,
      `Your one-page report for ${label} is ready: what was spent, the leads that came in, the videos you posted and what's next.`,
      `Read it here:\n${url}`,
      "Thank you,\nThe Zinga's marketing team",
    ].join("\n\n"),
  };
}

/** To the marketing team, when a location asks something or adds to it. */
export function requestEmail(input: { place: string; kind: string; title: string; by: string; text: string; neededBy: string; url: string; added: boolean }): Draft {
  const { place, kind, title, by, text, neededBy, url, added } = input;
  return {
    subject: `${added ? "More from" : `${kind} from`} ${place}: ${title}`.slice(0, 150),
    body: [
      `${by || "Someone"} at ${place} ${added ? `added to "${title}"` : `sent this: ${title}`}`,
      text,
      neededBy ? `Needed by ${formatPlanDate(neededBy)}` : "",
      `Answer it in the hub, so everyone can see it's been answered:\n${url}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}

/** To the location, when HQ answers or closes what they sent. */
export function answerEmail(input: { place: string; title: string; status: string; text: string; url: string }): Draft {
  const { place, title, status, text, url } = input;
  const news = status === "Waiting on you" ? `We need a bit more from you on "${title}".` : status === "Done" ? `"${title}" is done.` : status === "Declined" ? `We've closed "${title}" without doing it.` : `Here's an answer on "${title}".`;
  return {
    subject: `${status === "Waiting on you" ? "We have a question about" : "About"} "${title}"`.slice(0, 150),
    body: [`Hi Zinga's of ${place},`, news, text, `See all of it, or write back, here:\n${url}`, "Thank you,\nThe Zinga's marketing team"].filter(Boolean).join("\n\n"),
  };
}
