import { isDemo } from "@/lib/config";
import { can } from "@/lib/permissions";
import { getRecordsFresh, SheetWriteError } from "@/lib/records";
import { sameOrigin } from "@/lib/same-origin";
import { getViewer } from "@/lib/session";
import type { Viewer } from "@/lib/types";
import { createUploadToken } from "@/lib/upload-token";
import { MAX_UPLOAD_BYTES, startUpload, uploadsEnabled } from "@/lib/uploads";
import { cutUploaded, finishedFolder } from "@/lib/videos";
import { LOOK_ONLY } from "@/lib/view-as";

const json = (body: unknown, status = 200) => Response.json(body, { status });

type Checked = { viewer: Viewer } | { problem: Response };

async function check(request: Request): Promise<Checked> {
  const viewer = await getViewer();
  if (!viewer) return { problem: json({ error: "Sign in first." }, 401) };
  if (viewer.viewedBy) return { problem: json({ error: LOOK_ONLY }, 403) };
  if (!can(viewer, "editing")) return { problem: json({ error: "Only HQ and video editors can upload finished videos." }, 403) };
  if (!sameOrigin(request)) return { problem: json({ error: "Forbidden" }, 403) };
  if (!uploadsEnabled()) return { problem: json({ error: "Uploads aren't set up yet." }, 503) };
  return { viewer };
}

/** Starts uploading a finished video. The bytes go through the same chunked upload as clips. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const checked = await check(request);
  if ("problem" in checked) return checked.problem;
  const { viewer } = checked;
  const { id } = await params;
  const video = (await getRecordsFresh()).videos.find((v) => v.id === id);
  if (!video) return json({ error: "That video isn't on the board anymore." }, 404);

  const body = (await request.json().catch(() => null)) as { name?: string; size?: number; type?: string } | null;
  const name = body?.name?.trim().slice(0, 200);
  const size = Number(body?.size);
  const type = body?.type ?? "";
  if (!name || !Number.isFinite(size) || size <= 0) return json({ error: "Missing file details." }, 400);
  if (size > MAX_UPLOAD_BYTES) return json({ error: `${name} is over 10 GB.` }, 413);
  if (!/^video\//.test(type) && !/\.(mp4|mov|m4v|webm)$/i.test(name)) return json({ error: `${name} isn't a video.` }, 415);

  const origin = request.headers.get("origin") ?? new URL(request.url).origin;
  const sessionUrl = await startUpload(await finishedFolder(video), { name, size, type }, { email: viewer.email, name: viewer.name }, origin);
  return json({ uploadUrl: isDemo ? null : sessionUrl, token: createUploadToken(sessionUrl, viewer.email) });
}

/** Called once the upload is done: the newest file becomes the video's finished cut. */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const checked = await check(request);
  if ("problem" in checked) return checked.problem;
  try {
    const video = await cutUploaded((await params).id, checked.viewer);
    return json({ name: video.fileName });
  } catch (error) {
    if (error instanceof SheetWriteError) return json({ error: error.message }, 409);
    console.error("Saving the finished video failed:", error);
    return json({ error: "The video uploaded, but the board didn't update. Reload and try again." }, 502);
  }
}
