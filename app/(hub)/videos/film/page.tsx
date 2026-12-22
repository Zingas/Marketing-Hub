import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Teleprompter } from "@/components/Teleprompter";
import { scriptsFor } from "@/lib/locations";
import { isMonth } from "@/lib/months";
import { openPlace } from "@/lib/place";

export const metadata: Metadata = { title: "Film" };

type Props = { searchParams: Promise<{ month?: string; script?: string; location?: string }> };

/** The script in large, scrolling type, for a phone or tablet beside the camera. */
export default async function FilmPage({ searchParams }: Props) {
  const params = await searchParams;
  const { settings, place, href } = await openPlace("hub", params.location);
  if (!place || !isMonth(params.month)) notFound();
  const script = scriptsFor(settings, place.name, params.month).find((s) => s.id === params.script);
  if (!script?.script) notFound();
  return <Teleprompter title={script.title} lines={script.script.split(/\n+/).filter((l) => l.trim())} backHref={`${href(`/videos?month=${params.month}`)}#${script.id}`} />;
}
