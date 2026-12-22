import { disposition, wantsDownload } from "@/lib/serve";
import { getViewer } from "@/lib/session";
import { mayWatch } from "@/lib/social";
import { findUpload, streamUpload } from "@/lib/uploads";

export const maxDuration = 300;

/** Plays or downloads an uploaded clip, for the people allowed to see it (see mayWatch). */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!viewer) return new Response("Sign in first.", { status: 401 });
  const clip = await findUpload((await params).id).catch(() => null);
  // The same answer either way, so nobody can test which clips exist.
  if (!clip || !mayWatch(viewer, clip)) return new Response("Not found.", { status: 404 });
  const res = await streamUpload(clip, request.headers.get("range")).catch(() => null);
  if (!res) return new Response("Not found.", { status: 404 });
  res.headers.set("Content-Disposition", disposition(wantsDownload(request) ? "attachment" : "inline", clip.name));
  return res;
}
