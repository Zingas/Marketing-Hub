import "server-only";
import { headers } from "next/headers";
import { config } from "./config";

/** A full link to a hub page, for emails. */
export async function hubLink(path: string): Promise<string> {
  if (config.hubUrl) return `${config.hubUrl}${path}`;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const local = /^(localhost|127\.)/.test(host);
  return `${local ? "http" : "https"}://${host}${path}`;
}
