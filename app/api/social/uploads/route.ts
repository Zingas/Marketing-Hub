import { isDemo } from "@/lib/config";
import { can } from "@/lib/permissions";
import { sameOrigin } from "@/lib/same-origin";
import { getViewer } from "@/lib/session";
import { resolveTarget } from "@/lib/social";
import type { ClipKind } from "@/lib/types";
import { createUploadToken } from "@/lib/upload-token";
import { MAX_UPLOAD_BYTES, canPlay, isMediaFile, listUploads, setClipKind, startUpload, trashUpload, uploadsEnabled } from "@/lib/uploads";
import { LOOK_ONLY } from "@/lib/view-as";

const json = (body: unknown, status = 200) => Response.json(body, { status });

const clipKind = (raw: unknown): ClipKind | undefined => (raw === "talking" || raw === "broll" ? raw : undefined);

function targetFrom(params: URLSearchParams) {
  return { month: params.get("month"), script: params.get("script"), location: params.get("location") };
}

/** Lists the files uploaded for one script. */
export async function GET(request: Request) {
  const viewer = await getViewer();
  if (!viewer) return json({ error: "Sign in to see uploads." }, 401);
  if (!can(viewer, "hub")) return json({ error: "Forbidden" }, 403);
  if (!uploadsEnabled()) return json({ error: "Uploads aren't set up yet." }, 503);
  const target = await resolveTarget(viewer, targetFrom(new URL(request.url).searchParams));
  if (!target.ok) return json({ error: target.message }, target.status);
  const files = await listUploads(target.folderId);
  return json({ files: files.map((f) => ({ ...f, playable: canPlay(f) })) });
}

/** Starts an upload for one file and returns where to send its bytes. */
export async function POST(request: Request) {
  const viewer = await getViewer();
  if (!viewer) return json({ error: "Sign in to upload." }, 401);
  if (viewer.viewedBy) return json({ error: LOOK_ONLY }, 403);
  if (!can(viewer, "work")) return json({ error: "Your account can look but not upload. Ask the marketing team if that should change." }, 403);
  if (!sameOrigin(request)) return json({ error: "Forbidden" }, 403);
  if (!uploadsEnabled()) return json({ error: "Uploads aren't set up yet." }, 503);

  const body = (await request.json().catch(() => null)) as {
    month?: string;
    script?: string;
    location?: string;
    name?: string;
    size?: number;
    type?: string;
    clip?: string;
  } | null;
  const name = body?.name?.trim().slice(0, 200);
  const size = Number(body?.size);
  const type = body?.type ?? "";
  if (!name || !Number.isFinite(size)) return json({ error: "Missing file details." }, 400);
  if (size <= 0) return json({ error: `${name} is empty.` }, 400);
  if (size > MAX_UPLOAD_BYTES) return json({ error: `${name} is over 10 GB. Trim it or export at a lower resolution.` }, 413);
  if (!isMediaFile(name, type)) return json({ error: `${name} isn't a video or photo.` }, 415);

  const target = await resolveTarget(viewer, { month: body?.month, script: body?.script, location: body?.location });
  if (!target.ok) return json({ error: target.message }, target.status);

  const origin = request.headers.get("origin") ?? new URL(request.url).origin;
  const sessionUrl = await startUpload(target.folderId, { name, size, type }, { email: viewer.email, name: viewer.name }, origin, { clip: clipKind(body?.clip) });
  return json({
    // In demo mode there's no Google session to upload to directly; everything goes through the relay.
    uploadUrl: isDemo ? null : sessionUrl,
    token: createUploadToken(sessionUrl, viewer.email),
  });
}

/** Changes a clip between talking head and B-roll. */
export async function PATCH(request: Request) {
  const viewer = await getViewer();
  if (!viewer) return json({ error: "Sign in first." }, 401);
  if (viewer.viewedBy) return json({ error: LOOK_ONLY }, 403);
  if (!can(viewer, "work")) return json({ error: "Forbidden" }, 403);
  if (!sameOrigin(request)) return json({ error: "Forbidden" }, 403);
  const params = new URL(request.url).searchParams;
  const clip = clipKind(params.get("clip"));
  const fileId = params.get("file");
  if (!clip || !fileId) return json({ error: "Missing file." }, 400);
  const target = await resolveTarget(viewer, targetFrom(params));
  if (!target.ok) return json({ error: target.message }, target.status);
  if (!(await setClipKind(fileId, target.folderId, clip))) return json({ error: "That file isn't in this script's folder." }, 404);
  return json({ ok: true });
}

/** Moves one uploaded file to the trash. */
export async function DELETE(request: Request) {
  const viewer = await getViewer();
  if (!viewer) return json({ error: "Sign in first." }, 401);
  if (viewer.viewedBy) return json({ error: LOOK_ONLY }, 403);
  if (!can(viewer, "work")) return json({ error: "Forbidden" }, 403);
  if (!sameOrigin(request)) return json({ error: "Forbidden" }, 403);
  const params = new URL(request.url).searchParams;
  const fileId = params.get("file");
  if (!fileId) return json({ error: "Missing file." }, 400);
  const target = await resolveTarget(viewer, targetFrom(params));
  if (!target.ok) return json({ error: target.message }, target.status);
  if (!(await trashUpload(fileId, target.folderId))) return json({ error: "That file isn't in this script's folder." }, 404);
  return json({ ok: true });
}
