import { streamDoc } from "@/lib/location-files";
import { can } from "@/lib/permissions";
import { disposition } from "@/lib/serve";
import { getViewer } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { pickLocation } from "@/lib/social";

// A location's private documents, and with ?shelf=1 the logo, wrap, sign and card files on its
// shelf. People at a location only get their own; HQ can pass ?location= to open any location's.

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!viewer) return new Response("Sign in first.", { status: 401 });
  const { id } = await params;
  const url = new URL(request.url);
  const shelf = url.searchParams.get("shelf") === "1" ? "shelf" : "docs";
  // The documents include the marketing plan and budget.
  if (!can(viewer, shelf === "docs" ? "money" : "hub")) return new Response("Forbidden", { status: 403 });
  const location = pickLocation(viewer, await getSettings(), url.searchParams.get("location"));
  if (!location) return new Response("Your account isn't linked to a location.", { status: 403 });

  const found = await streamDoc(location, id, request.headers.get("range"), shelf).catch((error) => {
    console.error("Location document failed:", error);
    return undefined;
  });
  if (found === undefined) return new Response("Google Drive isn't responding. Try again in a few minutes.", { status: 502 });
  if (!found) return new Response("Not found.", { status: 404 });

  const { res, doc } = found;
  if (!res.ok && res.status !== 206) return new Response("Google Drive couldn't send that file.", { status: 502 });

  const googleNative = doc.mimeType.startsWith("application/vnd.google-apps.");
  const name = googleNative ? `${doc.name}.pdf` : doc.name;
  const inline = url.searchParams.get("inline") === "1";
  const headers = new Headers({
    "Content-Type": res.headers.get("Content-Type") ?? (googleNative ? "application/pdf" : doc.mimeType),
    "Content-Disposition": disposition(inline ? "inline" : "attachment", name),
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  for (const h of ["Content-Length", "Content-Range", "Accept-Ranges"]) {
    const v = res.headers.get(h);
    if (v) headers.set(h, v);
  }
  return new Response(res.body, { status: res.status, headers });
}
