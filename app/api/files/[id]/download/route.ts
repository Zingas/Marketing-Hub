import { downloadName } from "@/lib/assets";
import { isDemo } from "@/lib/config";
import { fetchContent } from "@/lib/drive";
import { libraryFile } from "@/lib/library";
import { disposition } from "@/lib/serve";
import { getViewer } from "@/lib/session";

// Large videos can take a while to stream through.
export const maxDuration = 300;

/**
 * Streams a file from Drive through the hub, so franchisees don't need their own Drive access.
 * `?inline=1` displays it in the browser (used for video and PDF previews) instead of downloading.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!viewer) return new Response("Sign in to download files.", { status: 401 });
  const asset = await libraryFile(viewer, (await params).id);
  if (asset === "missing") return new Response("Not found", { status: 404 });
  if (asset === "locked") return new Response("This is an old version of the vehicle wrap. The current one is on the Vehicle wrap page.", { status: 403 });

  const inline = new URL(request.url).searchParams.get("inline") === "1";
  const filename = downloadName(asset);

  if (isDemo) {
    return new Response(`This is a demo file standing in for "${asset.name}".\nConnect Google Drive to serve real files (see README).\n`, {
      headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": disposition("attachment", `${filename}.txt`) },
    });
  }

  const upstream = await fetchContent(asset, request.headers.get("Range"));
  if (!upstream.ok && upstream.status !== 206) {
    return new Response("Google Drive couldn't return this file. Try again, or ask the marketing team to check it.", { status: 502 });
  }

  const headers = new Headers({
    "Content-Type": upstream.headers.get("Content-Type") ?? asset.mimeType,
    "Content-Disposition": disposition(inline ? "inline" : "attachment", filename),
    "Cache-Control": "private, max-age=300",
  });
  for (const h of ["Content-Length", "Content-Range", "Accept-Ranges"]) {
    const v = upstream.headers.get(h);
    if (v) headers.set(h, v);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}
