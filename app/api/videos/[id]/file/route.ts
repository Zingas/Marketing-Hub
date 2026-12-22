import { getRecords } from "@/lib/records";
import { disposition, wantsDownload } from "@/lib/serve";
import { getViewer } from "@/lib/session";
import { findUpload, streamUpload } from "@/lib/uploads";
import { mayWatchVideo } from "@/lib/videos";

export const maxDuration = 300;

/** Plays or downloads a finished video, for the people allowed to see it (see mayWatchVideo). */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!viewer) return new Response("Sign in first.", { status: 401 });
  const { id } = await params;
  const records = await getRecords();
  const video = records.videos.find((v) => v.id === id);
  if (!video?.file || !mayWatchVideo(viewer, video, records)) return new Response("Not found.", { status: 404 });
  const file = await findUpload(video.file).catch(() => null);
  const res = file && (await streamUpload(file, request.headers.get("range")).catch(() => null));
  if (!res) return new Response("Not found.", { status: 404 });
  res.headers.set("Content-Disposition", disposition(wantsDownload(request) ? "attachment" : "inline", video.fileName || "video.mp4"));
  return res;
}
