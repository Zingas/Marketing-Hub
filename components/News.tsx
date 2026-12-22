import { gotItAction } from "@/app/(hub)/news/actions";
import { formatPlanDate } from "@/lib/dates";
import type { Announcement } from "@/lib/types";

interface Props {
  items: Announcement[];
  /** Announcements this person has already said they read. */
  read: string[];
  /** Offer the "Got it" button. HQ and people looking at someone else's page don't need it. */
  canMark: boolean;
}

/** The announcements beside a location's page. */
export function News({ items, read, canMark }: Props) {
  if (!items.length) return null;
  return (
    <section className="aside-block" aria-labelledby="news-heading">
      <h2 id="news-heading">From the marketing team</h2>
      <ul className="news">
        {items.map((a) => (
          <li key={a.id}>
            {a.date ? <time dateTime={a.date}>{formatPlanDate(a.date)}</time> : null}
            <h3>{a.title}</h3>
            <p>{a.message}</p>
            {a.url ? (
              <a href={a.url} target="_blank" rel="noreferrer">
                Read more
              </a>
            ) : null}
            {canMark &&
              (read.includes(a.id) ? (
                <p className="muted small">You&rsquo;ve read this.</p>
              ) : (
                <form action={gotItAction}>
                  <input type="hidden" name="announcement" value={a.id} />
                  <button type="submit" className="link-button">
                    Got it<span className="visually-hidden">: {a.title}</span>
                  </button>
                </form>
              ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
