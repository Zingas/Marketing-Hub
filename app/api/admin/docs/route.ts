import { isDemo } from "@/lib/config";
import { docsEnabled, docsFolder } from "@/lib/location-files";
import { findLocation } from "@/lib/locations";
import { getViewer } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { createUploadToken } from "@/lib/upload-token";
import { MAX_UPLOAD_BYTES, startUpload } from "@/lib/uploads";

const json = (body: unknown, status = 200) => Response.json(body, { status });

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

/** HQ only: starts uploading a document into a location's private folder. The bytes go through the same chunked upload as clips. */
export async function POST(request: Request) {
  const viewer = await getViewer();
  if (!viewer) return json({ error: "Sign in first." }, 401);
  if (viewer.role !== "admin") return json({ error: "Only HQ can add location documents." }, 403);
  if (!sameOrigin(request)) return json({ error: "Forbidden" }, 403);
  if (!docsEnabled()) return json({ error: "Set HUB_UPLOADS_FOLDER_ID first (README → Location documents)." }, 503);

  const body = (await request.json().catch(() => null)) as { location?: string; name?: string; size?: number; type?: string } | null;
  const location = findLocation(await getSettings(), body?.location);
  if (!location) return json({ error: "That location doesn't exist." }, 404);
  const name = body?.name?.trim().slice(0, 200);
  const size = Number(body?.size);
  if (!name || !Number.isFinite(size) || size <= 0) return json({ error: "Missing file details." }, 400);
  if (size > MAX_UPLOAD_BYTES) return json({ error: `${name} is over 10 GB.` }, 413);

  const origin = request.headers.get("origin") ?? new URL(request.url).origin;
  const folderId = await docsFolder(location.name);
  const sessionUrl = await startUpload(folderId, { name, size, type: body?.type ?? "" }, { email: viewer.email, name: viewer.name }, origin);
  return json({ uploadUrl: isDemo ? null : sessionUrl, token: createUploadToken(sessionUrl, viewer.email) });
}
