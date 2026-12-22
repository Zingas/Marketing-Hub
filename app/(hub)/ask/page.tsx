import type { Metadata } from "next";
import { AskBox } from "@/components/AskBox";
import { LocationPicker } from "@/components/LocationPicker";
import { aiReady } from "@/lib/ai";
import { activeLocations, findLocation } from "@/lib/locations";
import { can } from "@/lib/permissions";
import { openPlace } from "@/lib/place";

export const metadata: Metadata = { title: "Ask the hub" };
// Reading a long plan can take a minute.
export const maxDuration = 120;

type Props = { searchParams: Promise<{ location?: string }> };

export default async function AskPage({ searchParams }: Props) {
  const params = await searchParams;
  const { viewer, settings, place, canSwitch } = await openPlace("hub", params.location);
  const about = canSwitch ? findLocation(settings, params.location) : place;
  const ai = aiReady();
  const examples = [
    ...(about ? ["What are we filming this month?"] : []),
    ...(about && can(viewer, "money") ? ["How much do we have to spend on local marketing?"] : []),
    "Which logo goes on a dark background?",
    "What do I send the wrap shop?",
  ];
  return (
    <div className="wrap narrow">
      <div className="page-head">
        <h1>Ask the hub</h1>
        <p>
          {ai
            ? "Ask in your own words. It answers from your plan, scripts, brand guide, announcements and vendors, and shows where each answer came from."
            : "Search your plan, scripts, brand guide, announcements and vendors in your own words. Full answers turn on once HQ adds an AI key."}
        </p>
      </div>
      {canSwitch && (
        <div className="toolbar">
          <span className="count">{about ? `About Zinga's of ${about.displayName}` : "About things every location shares"}</span>
          <LocationPicker action="/ask" locations={activeLocations(settings)} current={about?.name ?? ""} all />
        </div>
      )}
      <AskBox key={about?.name ?? ""} location={about?.name ?? ""} examples={examples} ai={ai} />
    </div>
  );
}
