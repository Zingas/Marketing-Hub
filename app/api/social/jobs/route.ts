import { isDemo } from "@/lib/config";
import { MOMENTS, PRODUCTS } from "@/lib/jobs";
import { can } from "@/lib/permissions";
import { sameOrigin } from "@/lib/same-origin";
import { getViewer } from "@/lib/session";
import { resolveJobs } from "@/lib/social";
import { createUploadToken } from "@/lib/upload-token";
import { MAX_UPLOAD_BYTES, findUpload, isMediaFile, startUpload, trashUpload, uploadsEnabled } from "@/lib/uploads";
import { LOOK_ONLY } from "@/lib/view-as";

const json = (body: unknown, status = 200) => Response.json(body, { status });

/** Starts an upload of a job photo or B-roll clip. It needs the homeowner's yes. */
export async function POST(request: Request) {
  const viewer = await getViewer();
  if (!viewer) return json({ error: "Sign in to upload." }, 401);
  if (viewer.viewedBy) return json({ error: LOOK_ONLY }, 403);
  if (!can(viewer, "work")) return json({ error: "Your account can look but not upload." }, 403);
  if (!sameOrigin(request)) return json({ error: "Forbidden" }, 403);
  if (!uploadsEnabled()) return json({ error: "Uploads aren't set up yet." }, 503);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const text = (key: string) => (typeof body?.[key] === "string" ? (body[key] as string).trim() : "");
  const name = text("name").slice(0, 200);
  const size = Number(body?.size);
  const type = text("type");
  if (!name || !Number.isFinite(size) || size <= 0) return json({ error: "Missing file details." }, 400);
  if (size > MAX_UPLOAD_BYTES) return json({ error: `${name} is over 10 GB.` }, 413);
  if (!isMediaFile(name, type)) return json({ error: `${name} isn't a video or photo.` }, 415);
  const product = PRODUCTS.find((p) => p === text("product"));
  const moment = MOMENTS.find((m) => m === text("moment"));
  const town = text("town").slice(0, 80);
  if (!product || !moment || !town) return json({ error: "Pick the product, the town and before or after first." }, 400);
  if (body?.consent !== true) return json({ error: "Tick that the homeowner said yes before you upload." }, 400);

  const target = await resolveJobs(viewer, text("location"));
  if (!target.ok) return json({ error: target.message }, target.status);
  const origin = request.headers.get("origin") ?? new URL(request.url).origin;
  const sessionUrl = await startUpload(target.folderId, { name, size, type }, { email: viewer.email, name: viewer.name }, origin, {
    clip: "broll",
    job: { location: target.location, product, town, moment, consentBy: viewer.name },
  });
  return json({ uploadUrl: isDemo ? null : sessionUrl, token: createUploadToken(sessionUrl, viewer.email) });
}

/** Moves a job photo to the trash: the location's own, or any of them for HQ. */
export async function DELETE(request: Request) {
  const viewer = await getViewer();
  if (!viewer) return json({ error: "Sign in first." }, 401);
  if (viewer.viewedBy) return json({ error: LOOK_ONLY }, 403);
  if (!can(viewer, "work") || !sameOrigin(request)) return json({ error: "Forbidden" }, 403);
  const file = await findUpload(new URL(request.url).searchParams.get("file") ?? "");
  const theirs = file?.job && (can(viewer, "hq") || file.job.location.toLowerCase() === viewer.location.toLowerCase());
  if (!file || !theirs || !(await trashUpload(file.id, file.parentId))) return json({ error: "That file isn't there anymore." }, 404);
  return json({ ok: true });
}
